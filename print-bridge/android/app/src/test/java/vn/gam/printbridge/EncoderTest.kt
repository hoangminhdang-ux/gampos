package vn.gam.printbridge

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.gam.printbridge.label.Encoder
import vn.gam.printbridge.label.Mono
import vn.gam.printbridge.model.LabelSize
import vn.gam.printbridge.model.Printer

class EncoderTest {
    private val printer = Printer(id = "p1", name = "P1", host = "192.168.1.50")
    private val black = 0xFF000000.toInt()
    private val white = 0xFFFFFFFF.toInt()

    /** Trang w x h, den o cac diem (x, y) cho truoc. */
    private fun mono(w: Int, h: Int, vararg on: Pair<Int, Int>): Mono {
        val bits = ByteArray(w / 8 * h)
        for ((x, y) in on) bits[y * (w / 8) + (x shr 3)] = (bits[y * (w / 8) + (x shr 3)].toInt() or (0x80 shr (x and 7))).toByte()
        return Mono(w, h, bits)
    }

    private fun count(haystack: ByteArray, needle: ByteArray): Int =
        (0..haystack.size - needle.size).count { i -> needle.indices.all { haystack[i + it] == needle[it] } }

    @Test
    fun labelDots_50x30mm_203dpi_la_400x240() {
        assertEquals(400 to 240, Encoder.labelDots(printer))
        assertEquals(320 to 240, Encoder.labelDots(printer.copy(labelSize = LabelSize(40.0, 30.0))))
    }

    @Test
    fun toMono_bit1_la_den_MSB_truoc() {
        val px = IntArray(16) { white }.also { it[0] = black; it[9] = black }
        val m = Encoder.toMono(px, 16, 1)
        assertEquals(2, m.bytesPerRow)
        assertArrayEquals(byteArrayOf(0x80.toByte(), 0x40), m.bits)
        assertTrue(m.black(0, 0) && m.black(9, 0) && !m.black(1, 0))
    }

    @Test
    fun escpos_raster_tung_trang_roi_cat_khong_dao_bit() {
        val out = Encoder.escpos(listOf(mono(16, 2, 0 to 0), mono(16, 1)))
        val expected = byteArrayOf(
            0x1B, 0x40,
            0x1D, 0x76, 0x30, 0, 2, 0, 2, 0, 0x80.toByte(), 0, 0, 0,
            0x1D, 0x56, 66, 0,
            0x1D, 0x76, 0x30, 0, 2, 0, 1, 0, 0, 0,
            0x1D, 0x56, 66, 0,
        )
        assertArrayEquals(expected, out)
    }

    @Test
    fun escpos_trang_dai_chia_lenh_toi_da_800_dong() {
        val out = Encoder.escpos(listOf(mono(576, 1700)))
        // 3 lenh raster: 800 + 800 + 100 dong, moi dong 72 byte.
        assertEquals(2 + 3 * 8 + 1700 * 72 + 4, out.size)
        assertArrayEquals(byteArrayOf(0x1D, 0x76, 0x30, 0, 72, 0, 0x20, 0x03), out.copyOfRange(2, 10))
        val last = 2 + 2 * (8 + 800 * 72)
        assertArrayEquals(byteArrayOf(0x1D, 0x76, 0x30, 0, 72, 0, 100, 0), out.copyOfRange(last, last + 8))
    }

    @Test
    fun tspl_dao_bit_canh_giua_va_moi_trang_mot_tem() {
        // Tem 50x30mm = 400x240 dot; anh 384x100 -> x = 8, y = 70.
        val out = Encoder.tspl(listOf(mono(384, 100, 0 to 0), mono(384, 100)), printer)
        val header = "SIZE 50 mm,30 mm\r\nGAP 2 mm,0 mm\r\nDIRECTION 1\r\nCLS\r\nBITMAP 8,70,48,100,0,"
        val text = String(out, Charsets.ISO_8859_1)
        assertTrue(text.startsWith(header))
        assertTrue(text.endsWith("\r\nPRINT 1,1\r\n"))
        assertEquals(2, count(out, "PRINT 1,1".toByteArray()))
        // TSPL: bit 0 = in. Diem den dau tien -> 0x7F, con lai trang -> 0xFF.
        assertEquals(0x7F.toByte(), out[header.length])
        assertEquals(0xFF.toByte(), out[header.length + 1])
    }

    @Test
    fun tspl_le_trai_khai_bao_ca_dau_in_va_dich_anh() {
        // Da kiem tren APOS 420B: tem 40x30mm nam tu vach 10mm cua dau in 104mm. 10mm = 80 dot; anh 280 trong 320 -> +20.
        val p = printer.copy(labelSize = LabelSize(40.0, 30.0), leftMm = 10.0)
        val text = String(Encoder.tspl(listOf(mono(280, 240)), p), Charsets.ISO_8859_1)
        assertTrue(text, text.startsWith("SIZE 104 mm,30 mm\r\nGAP 2 mm,0 mm\r\nDIRECTION 1\r\nCLS\r\nBITMAP 100,0,35,240,0,"))
        assertTrue(p.validate().isEmpty())
        assertTrue(p.copy(leftMm = 70.0).validate().isNotEmpty())
        assertEquals(10.0, Printer.fromJson(p.toJson()).leftMm, 0.0)
    }

    @Test
    fun tspl_anh_cao_hon_tem_thi_thu_nho_giu_ty_le() {
        // 384x300 vao tem 400x240: k = 0.8 -> rong 304 (boi cua 8), cao 238.
        val text = String(Encoder.tspl(listOf(mono(384, 300)), printer), Charsets.ISO_8859_1)
        assertTrue(text, text.contains("BITMAP 48,1,38,238,0,"))
    }

    @Test
    fun fit_vua_san_thi_giu_nguyen_va_thu_nho_giu_net_den() {
        val small = mono(384, 200)
        assertSame(small, Encoder.fit(small, 400, 240))
        // Duong ke ngang day 2 dong tren anh 16x8, thu con 8x4: van con den.
        val src = mono(16, 8, *(0 until 16).flatMap { x -> listOf(x to 2, x to 3) }.toTypedArray())
        val half = Encoder.fit(src, 8, 4)
        assertEquals(8 to 4, half.width to half.height)
        assertArrayEquals(byteArrayOf(0, 0xFF.toByte(), 0, 0), half.bits)
    }

    @Test
    fun zpl_giu_bit1_la_den() {
        val p = printer.copy(protocol = "zpl", labelSize = LabelSize(2.0, 0.125)) // 16x1 dot
        val text = String(Encoder.zpl(listOf(mono(16, 1, 0 to 0)), p.copy(labelSize = LabelSize(10.0, 10.0))), Charsets.US_ASCII)
        assertEquals("^XA^PW80^LL80^LH0,0^FO32,39^GFA,2,2,2,8000^FS^PQ1^XZ\r\n", text)
    }

    @Test
    fun encode_chon_dung_dinh_dang() {
        val pages = listOf(mono(8, 1))
        assertEquals("tspl", Encoder.encode(pages, printer).format)
        assertEquals("zpl", Encoder.encode(pages, printer.copy(protocol = "zpl")).format)
        assertEquals("escpos", Encoder.encode(pages, printer.copy(protocol = "escpos")).format)
    }
}
