package vn.gam.printbridge.label

import vn.gam.printbridge.model.Printer
import java.io.ByteArrayOutputStream
import kotlin.math.floor
import kotlin.math.roundToInt

/** Bitmap 1-bit: bit 1 = diem den, MSB truoc, moi dong width/8 byte, khong padding (dung dinh dang GAMPOS). */
class Mono(val width: Int, val height: Int, val bits: ByteArray) {
    val bytesPerRow: Int get() = width / 8

    init {
        require(width > 0 && width % 8 == 0) { "width phai la boi cua 8" }
        require(bits.size == bytesPerRow * height) { "so byte khong khop kich thuoc" }
    }

    fun black(x: Int, y: Int): Boolean = (bits[y * bytesPerRow + (x shr 3)].toInt() and (0x80 shr (x and 7))) != 0
}

class Encoded(val data: ByteArray, val format: String)

/** Chuyen bitmap thanh lenh may in. Thuan Kotlin, khong phu thuoc Android. */
object Encoder {
    /** Mo ket tien: ESC p 0 25 250. Gui TRUOC khi in bill. */
    val DRAWER: ByteArray = byteArrayOf(0x1B, 0x70, 0, 25, 250.toByte())
    /** ESC @: dat lai may in. */
    val INIT: ByteArray = byteArrayOf(0x1B, 0x40)
    private const val RASTER_ROWS = 800

    /** Kich thuoc tem theo dot cua may in. Chieu rong lam tron ve boi cua 8. */
    fun labelDots(printer: Printer): Pair<Int, Int> {
        val w = (printer.labelSize.width / 25.4 * printer.dpi / 8).roundToInt() * 8
        val h = (printer.labelSize.height / 25.4 * printer.dpi).roundToInt()
        return maxOf(8, w) to maxOf(8, h)
    }

    /** pixels: ARGB, moi phan tu mot diem anh, theo hang. */
    fun toMono(pixels: IntArray, width: Int, height: Int): Mono {
        require(width % 8 == 0) { "width phai la boi cua 8" }
        val bytesPerRow = width / 8
        val bits = ByteArray(bytesPerRow * height)
        for (y in 0 until height) {
            for (x in 0 until width) {
                val c = pixels[y * width + x]
                val lum = 0.299 * ((c shr 16) and 0xFF) + 0.587 * ((c shr 8) and 0xFF) + 0.114 * (c and 0xFF)
                if (lum < 140) {
                    val i = y * bytesPerRow + (x shr 3)
                    bits[i] = (bits[i].toInt() or (0x80 shr (x and 7))).toByte()
                }
            }
        }
        return Mono(width, height, bits)
    }

    /**
     * Thu nho cho vua maxW x maxH, giu ty le; khong bao gio phong to. Vua san thi tra nguyen ban (in 1:1).
     * Diem dich den khi it nhat 35% vung nguon tuong ung la den, de net chu manh khong mat.
     */
    fun fit(src: Mono, maxW: Int, maxH: Int): Mono {
        if (src.width <= maxW && src.height <= maxH) return src
        val k = minOf(maxW.toDouble() / src.width, maxH.toDouble() / src.height)
        val w = maxOf(8, (src.width * k).toInt() / 8 * 8)
        val h = (src.height.toDouble() * w / src.width).roundToInt().coerceIn(1, maxH)
        val bits = ByteArray(w / 8 * h)
        for (dy in 0 until h) {
            val y0 = dy * src.height / h
            val y1 = maxOf(y0 + 1, (dy + 1) * src.height / h)
            for (dx in 0 until w) {
                val x0 = dx * src.width / w
                val x1 = maxOf(x0 + 1, (dx + 1) * src.width / w)
                var on = 0
                for (y in y0 until y1) for (x in x0 until x1) if (src.black(x, y)) on++
                if (on * 100 >= (y1 - y0) * (x1 - x0) * 35) {
                    val i = dy * (w / 8) + (dx shr 3)
                    bits[i] = (bits[i].toInt() or (0x80 shr (dx and 7))).toByte()
                }
            }
        }
        return Mono(w, h, bits)
    }

    private fun num(d: Double): String = if (d == floor(d)) d.toLong().toString() else d.toString()
    private fun ByteArrayOutputStream.ascii(s: String) = write(s.toByteArray(Charsets.US_ASCII))

    /**
     * ESC/POS: ESC @, moi trang la cac lenh raster GS v 0 (toi da 800 dong moi lenh) roi GS V 66 0 (day giay + cat).
     * Bit 1 = den, in 1:1. Khong kem lenh mo ket: xem [DRAWER].
     */
    fun escpos(pages: List<Mono>): ByteArray {
        val out = ByteArrayOutputStream()
        out.write(byteArrayOf(0x1B, 0x40))
        for (page in pages) {
            var y = 0
            while (y < page.height) {
                val rows = minOf(RASTER_ROWS, page.height - y)
                val bpr = page.bytesPerRow
                out.write(byteArrayOf(0x1D, 0x76, 0x30, 0, (bpr and 0xFF).toByte(), (bpr shr 8).toByte(), (rows and 0xFF).toByte(), (rows shr 8).toByte()))
                out.write(page.bits, y * bpr, rows * bpr)
                y += rows
            }
            out.write(byteArrayOf(0x1D, 0x56, 66, 0))
        }
        return out.toByteArray()
    }

    /** TSPL: moi trang mot con tem. Trong BITMAP bit 0 = den nen dao bit. Anh duoc thu vua tem va canh giua. */
    fun tspl(pages: List<Mono>, printer: Printer): ByteArray {
        val (w, h) = labelDots(printer)
        // Le trai > 0: khai bao rong bang ca dau in de goc toa do la mep dau in, roi dich anh toi mep tem.
        val shifted = printer.leftMm > 0
        val sizeW = if (shifted) printer.headMm else printer.labelSize.width
        val left = if (shifted) (printer.leftMm / 25.4 * printer.dpi).roundToInt() else 0
        val out = ByteArrayOutputStream()
        for (page in pages) {
            val m = fit(page, w, h)
            out.ascii(
                "SIZE ${num(sizeW)} mm,${num(printer.labelSize.height)} mm\r\n" +
                    "GAP ${num(printer.gapMm)} mm,0 mm\r\nDIRECTION 1\r\nCLS\r\n" +
                    "BITMAP ${left + (w - m.width) / 2},${(h - m.height) / 2},${m.bytesPerRow},${m.height},0,",
            )
            out.write(ByteArray(m.bits.size) { (m.bits[it].toInt().inv() and 0xFF).toByte() })
            out.ascii("\r\nPRINT 1,1\r\n")
        }
        return out.toByteArray()
    }

    /** ZPL: ^GFA,tong_byte,tong_byte,byte_moi_dong,hex — bit 1 = den, khong dao. */
    fun zpl(pages: List<Mono>, printer: Printer): ByteArray {
        val (w, h) = labelDots(printer)
        val digits = "0123456789ABCDEF"
        val out = StringBuilder()
        for (page in pages) {
            val m = fit(page, w, h)
            val total = m.bits.size
            out.append("^XA^PW$w^LL$h^LH0,0^FO${(w - m.width) / 2},${(h - m.height) / 2}^GFA,$total,$total,${m.bytesPerRow},")
            for (b in m.bits) {
                val v = b.toInt() and 0xFF
                out.append(digits[v shr 4]).append(digits[v and 15])
            }
            out.append("^FS^PQ1^XZ\r\n")
        }
        return out.toString().toByteArray(Charsets.US_ASCII)
    }

    fun encode(pages: List<Mono>, printer: Printer): Encoded = when (printer.protocol) {
        "zpl" -> Encoded(zpl(pages, printer), "zpl")
        "tspl" -> Encoded(tspl(pages, printer), "tspl")
        else -> Encoded(escpos(pages), "escpos")
    }
}
