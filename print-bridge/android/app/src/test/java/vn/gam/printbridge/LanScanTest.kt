package vn.gam.printbridge

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.gam.printbridge.core.LanScan
import java.net.InetAddress
import java.net.ServerSocket

class LanScanTest {
    @Test
    fun thay_cong_dang_mo_va_bo_qua_cong_dong() {
        val server = ServerSocket(0, 5, InetAddress.getByName("127.0.0.1"))
        val port = server.localPort
        try {
            assertEquals(listOf("127.0.0.1"), LanScan.probe(listOf("127.0.0.1"), port, 500))
        } finally {
            server.close()
        }
        assertEquals(emptyList<String>(), LanScan.probe(listOf("127.0.0.1"), port, 500))
        assertEquals(emptyList<String>(), LanScan.probe(emptyList(), port, 500))
    }

    @Test
    fun chi_lay_dai_rieng_tu() {
        for (n in LanScan.subnets()) assertTrue(n, n.startsWith("10.") || n.startsWith("172.") || n.startsWith("192.168."))
    }
}
