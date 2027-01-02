package vn.gam.printbridge.transport

import vn.gam.printbridge.core.LogBus
import java.io.IOException
import java.net.ConnectException
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.ConcurrentHashMap

class ProbeResult(val ok: Boolean, val host: String, val port: Int, val latencyMs: Long, val error: String? = null)

/** Gui raw payload toi may in qua TCP (RAW port 9100). Cac ham nay chan luong: goi tren Dispatchers.IO. */
object Tcp9100 {
    /** May in o host:port co tu dong ket noi khi bridge bao het du lieu khong (ghi nhan tu lan gui truoc). */
    private val closing = ConcurrentHashMap<String, Boolean>()

    private fun refused(e: IOException) = e is ConnectException && (e.message ?: "").contains("refused", ignoreCase = true)

    /** Mo ket noi. Bi tu choi (may in dang het cho nhan ket noi) thi thu lai 2 lan, cach nhau 0,7 giay. */
    private fun connect(host: String, port: Int, timeoutMs: Int): Socket {
        var attempt = 1
        while (true) {
            val socket = Socket()
            try {
                socket.connect(InetSocketAddress(host, port), timeoutMs)
                return socket
            } catch (e: IOException) {
                try { socket.close() } catch (_: IOException) {}
                if (!refused(e)) throw e
                if (attempt++ >= 3) throw IOException("máy in từ chối kết nối: đang bận hoặc hết chỗ nhận kết nối", e)
                Thread.sleep(700)
            }
        }
    }

    /** Tra ve thoi gian gui (ms). Nem IOException kem host:port neu loi. */
    fun send(host: String, port: Int, data: ByteArray, timeoutMs: Int = 5000): Long {
        val started = System.currentTimeMillis()
        try {
            connect(host, port, timeoutMs).use { socket ->
                socket.soTimeout = timeoutMs
                socket.getOutputStream().apply { write(data); flush() }
                // Bao het du lieu roi cho may in dong phia no: du lieu khong bi cat, va may in khong giu lai ket noi treo
                // (nhieu may in chi nhan vai ket noi cung luc; het cho la tu choi moi lenh in cho toi khi khoi dong lai).
                socket.shutdownOutput()
                val key = "$host:$port"
                val known = closing[key]
                socket.soTimeout = if (known == false) 300 else 2000 // may in da biet la khong tu dong thi khong cho lau
                val closed = try {
                    val junk = ByteArray(256)
                    val input = socket.getInputStream()
                    while (input.read(junk) > 0) { /* bo qua trang thai may in gui ve */ }
                    true
                } catch (_: IOException) { false }
                if (closed || known == null) closing[key] = closed
                else if (known) LogBus.warn("print", "Máy in $key không xác nhận đóng kết nối sau khi nhận lệnh; nếu lặp lại, máy in có thể hết chỗ nhận kết nối")
            }
        } catch (e: IOException) {
            throw IOException("TCP $host:$port: ${e.message ?: e.javaClass.simpleName}", e)
        }
        return System.currentTimeMillis() - started
    }

    /** Chi thu mo ket noi (nut "Test ket noi"), khong gui du lieu. */
    fun probe(host: String, port: Int, timeoutMs: Int = 3000): ProbeResult {
        val started = System.currentTimeMillis()
        return try {
            Socket().use { it.connect(InetSocketAddress(host, port), timeoutMs) }
            ProbeResult(true, host, port, System.currentTimeMillis() - started)
        } catch (e: IOException) {
            ProbeResult(false, host, port, System.currentTimeMillis() - started, e.message ?: e.javaClass.simpleName)
        }
    }
}
