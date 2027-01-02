package vn.gam.printbridge.transport

import vn.gam.printbridge.core.LogBus
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.net.SocketException
import kotlin.concurrent.thread

/** May in gia: lang nghe TCP tren loopback, luu moi ket noi thanh 1 file .raw de soi. */
class MockPrinter(val port: Int, private val outDir: File, private val onChange: () -> Unit = {}) {
    @Volatile var listening = false; private set
    @Volatile var received = 0; private set
    @Volatile var lastFile: File? = null; private set
    @Volatile var error: String? = null; private set
    private var server: ServerSocket? = null

    @Synchronized
    fun start() {
        if (server != null) return
        outDir.mkdirs()
        try {
            val s = ServerSocket(port, 50, InetAddress.getByName("127.0.0.1"))
            server = s
            listening = true
            error = null
            LogBus.info("mock9100", "Máy in giả lắng nghe 127.0.0.1:$port")
            thread(name = "mock-printer", isDaemon = true) { acceptLoop(s) }
        } catch (e: Exception) {
            error = e.message
            listening = false
            LogBus.error("mock9100", "Không mở được máy in giả 127.0.0.1:$port: ${e.message}")
        }
        onChange()
    }

    private fun acceptLoop(s: ServerSocket) {
        while (!s.isClosed) {
            try {
                val socket = s.accept()
                thread(isDaemon = true) {
                    try {
                        val data = socket.use { it.getInputStream().readBytes() }
                        if (data.isNotEmpty()) { // ket noi probe khong co du lieu
                            val n = synchronized(this) { ++received }
                            val file = File(outDir, "mock9100-${System.currentTimeMillis()}-$n.raw")
                            file.writeBytes(data)
                            lastFile = file
                            if (n % 20 == 0) prune()
                            LogBus.info("mock9100", "Máy in giả nhận ${data.size} byte -> ${file.name}")
                            onChange()
                        }
                    } catch (_: Exception) {
                    }
                }
            } catch (_: SocketException) {
                break // server da dong
            } catch (_: Exception) {
            }
        }
    }

    /** Chi giu KEEP file .raw moi nhat: che do may in gia la mac dinh, de lau se day bo nho. Tra ve so file da xoa. */
    fun prune(): Int {
        val files = outDir.listFiles { f -> f.isFile && f.name.endsWith(".raw") }.orEmpty().sortedByDescending { it.lastModified() }
        return files.drop(KEEP).count { it.delete() }
    }

    companion object {
        const val KEEP = 50
    }

    @Synchronized
    fun stop() {
        try { server?.close() } catch (_: Exception) {}
        server = null
        listening = false
        onChange()
    }
}
