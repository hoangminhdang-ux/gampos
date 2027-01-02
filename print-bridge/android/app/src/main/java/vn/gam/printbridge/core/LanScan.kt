package vn.gam.printbridge.core

import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.Socket
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Tim may in trong mang noi bo: thu mo cong (mac dinh 9100) tren 254 dia chi cung dai /24 voi thiet bi.
 * Chi ket noi roi dong ngay, khong gui byte nao nen may in khong in gi. Thuan JVM, khong can quyen rieng.
 */
object LanScan {
    class Result(val subnets: List<String>, val found: List<String>, val ms: Long)

    private val SKIP = listOf("rmnet", "ccmni", "pdp", "tun", "ppp", "dummy", "p2p") // du lieu di dong, VPN: khong co may in

    private fun private4(b: ByteArray): Boolean {
        val a = b[0].toInt() and 0xFF
        val c = b[1].toInt() and 0xFF
        return a == 10 || (a == 172 && c in 16..31) || (a == 192 && c == 168)
    }

    /** Cac dai /24 rieng tu ma thiet bi dang noi (Wi-Fi, Ethernet), dang "10.10.70". Toi da 4 dai. */
    fun subnets(): List<String> {
        val out = LinkedHashSet<String>()
        val nics = try { NetworkInterface.getNetworkInterfaces()?.toList().orEmpty() } catch (_: Exception) { emptyList() }
        for (nic in nics) {
            val usable = try { nic.isUp && !nic.isLoopback && !nic.isVirtual } catch (_: Exception) { false }
            if (!usable || SKIP.any { nic.name.lowercase().startsWith(it) }) continue
            for (addr in nic.inetAddresses) {
                if (addr !is Inet4Address) continue
                val b = addr.address
                if (private4(b) && out.size < 4) out += "${b[0].toInt() and 0xFF}.${b[1].toInt() and 0xFF}.${b[2].toInt() and 0xFF}"
            }
        }
        return out.toList()
    }

    /** Thu ket noi TCP toi tung dia chi, 48 luong song song. Tra ve cac dia chi mo cong, theo thu tu da cho. */
    fun probe(hosts: List<String>, port: Int, timeoutMs: Int): List<String> {
        if (hosts.isEmpty()) return emptyList()
        val pool = Executors.newFixedThreadPool(minOf(48, hosts.size))
        try {
            val tasks = hosts.map { host ->
                pool.submit<Boolean> {
                    try { Socket().use { it.connect(InetSocketAddress(host, port), timeoutMs); true } } catch (_: Exception) { false }
                }
            }
            return hosts.filterIndexed { i, _ -> try { tasks[i].get() } catch (_: Exception) { false } }
        } finally {
            pool.shutdownNow()
            pool.awaitTermination(1, TimeUnit.SECONDS)
        }
    }

    /** Quet moi dai cua thiet bi. Chay tren luong nen: mat vai giay. */
    fun run(port: Int, timeoutMs: Int = 600): Result {
        val t = System.currentTimeMillis()
        val nets = subnets()
        val found = probe(nets.flatMap { n -> (1..254).map { "$n.$it" } }, port, timeoutMs)
        val ms = System.currentTimeMillis() - t
        LogBus.info("scan", "Quét cổng $port trên ${if (nets.isEmpty()) "(không có mạng nội bộ)" else nets.joinToString { "$it.0/24" }}: thấy ${found.size} thiết bị trong $ms ms")
        return Result(nets, found, ms)
    }
}
