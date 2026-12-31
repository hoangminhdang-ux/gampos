package vn.gam.printbridge

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import vn.gam.printbridge.core.ConnectionUrl

class ConnectionUrlTest {
    private val key = "Qm9yZWRTdHVkaW8tYWJjZGVmZ2hpamts"

    @Test
    fun nhan_ma_https_cua_gampos() {
        val p = ConnectionUrl.parse("  https://gc.gampos.com/api/pc/$key \n", allowDev = false)
        assertEquals("https://gc.gampos.com/api/pc/$key", p.url)
        assertNull(p.error)
        assertNotNull(ConnectionUrl.parse("https://GC.GAMPOS.COM:443/api/pc/$key", false).url)
    }

    @Test
    fun tu_choi_http_ten_mien_khac_va_duong_dan_la() {
        for (bad in listOf(
            "",
            "http://gc.gampos.com/api/pc/$key",
            "https://gc.gampos.com.evil.com/api/pc/$key",
            "https://evilgampos.com/api/pc/$key",
            "https://gc.gampos.com:8443/api/pc/$key",
            "https://gc.gampos.com/api/epson/$key",
            "https://gc.gampos.com/api/pc/$key?x=1",
            "https://user@gc.gampos.com/api/pc/$key",
            "https://gc.gampos.com/api/pc/",
            "gc.gampos.com/api/pc/$key",
            "http://10.0.2.2:4200/api/pc/$key",
            "http://192.168.1.10:4200/api/pc/$key",
        )) {
            val p = ConnectionUrl.parse(bad, allowDev = false)
            assertNull(bad, p.url)
            assertNotNull(bad, p.error)
        }
    }

    @Test
    fun ban_debug_nhan_them_may_phat_trien() {
        assertEquals("http://10.0.2.2:4200/api/pc/$key", ConnectionUrl.parse("http://10.0.2.2:4200/api/pc/$key", allowDev = true).url)
        assertNotNull(ConnectionUrl.parse("http://localhost:4200/api/pc/$key", true).url)
        assertNull(ConnectionUrl.parse("http://192.168.1.10:4200/api/pc/$key", true).url)
        assertNull(ConnectionUrl.parse("http://gc.gampos.com/api/pc/$key", true).url)
    }

    @Test
    fun che_khoa_khi_hien_thi_va_ghi_log() {
        val url = "https://gc.gampos.com/api/pc/$key"
        assertEquals("https://gc.gampos.com/api/pc/…", ConnectionUrl.redact(url))
        assertEquals("http://10.0.2.2:4200/api/pc/…", ConnectionUrl.redact("http://10.0.2.2:4200/api/pc/$key"))
        val scrubbed = ConnectionUrl.scrub("unexpected end of stream on $url (khoa $key)", url)
        assertFalse(scrubbed, scrubbed.contains(key))
    }
}
