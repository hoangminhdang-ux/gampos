package vn.gam.printbridge

import android.content.Context
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import vn.gam.printbridge.cloud.GamposHttp
import vn.gam.printbridge.core.ConnectionUrl
import vn.gam.printbridge.core.LanLocator
import vn.gam.printbridge.core.Link
import vn.gam.printbridge.core.LogBus
import vn.gam.printbridge.core.PollEngine
import vn.gam.printbridge.core.PrintBackend
import vn.gam.printbridge.data.ConfigStore
import vn.gam.printbridge.data.ConnectionStore
import vn.gam.printbridge.data.JobStore
import vn.gam.printbridge.label.Encoder
import vn.gam.printbridge.label.Mono
import vn.gam.printbridge.label.Pages
import vn.gam.printbridge.model.KIND_LABEL
import vn.gam.printbridge.model.Printer
import vn.gam.printbridge.model.kindTitle
import vn.gam.printbridge.transport.MockPrinter
import vn.gam.printbridge.transport.ProbeResult
import vn.gam.printbridge.transport.Tcp9100
import java.io.File

data class BridgeStatus(
    val running: Boolean = false,
    val link: Link = Link.NO_CODE,
    val storeName: String? = null,
    val error: String? = null,
    /** Ma ket noi da che khoa, chi de hien thi. */
    val connection: String? = null,
    val lastPrint: String? = null,
    val lastPrintAt: Long = 0,
    val acksPending: Int = 0,
    val mockListening: Boolean = false,
    val mockReceived: Int = 0,
    val mockError: String? = null,
    val printed: Int = 0,
    val failed: Int = 0,
    val duplicates: Int = 0,
    val tcpSends: Int = 0,
    val dryRunFiles: Int = 0,
    /** So lan he thong tam dung app khi chay nen (vong poll ngu qua han), lan gan nhat luc nao va bao lau. */
    val pauses: Int = 0,
    val lastPauseAt: Long = 0,
    val lastPauseMs: Long = 0,
)

/** Toan bo bridge: cau hinh, ma ket noi, vong poll GAMPOS, may in gia. Song theo tien trinh app. */
class BridgeRuntime(context: Context) {
    companion object {
        const val MOCK_PORT = 9100
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val dataDir: File = context.filesDir
    private val jobsDir = File(dataDir, "jobs")
    val configStore = ConfigStore(File(dataDir, "printers.json"))
    val jobStore = JobStore(File(dataDir, "jobs.json"))
    private val connection = ConnectionStore(context)

    private val _status = MutableStateFlow(BridgeStatus())
    val status: StateFlow<BridgeStatus> = _status

    private val mock = MockPrinter(MOCK_PORT, File(dataDir, "mock-printer")) { refresh() }

    private val backend = object : PrintBackend {
        override fun send(host: String, port: Int, data: ByteArray): Long = Tcp9100.send(host, port, data)
        override fun savePreview(page: Mono, file: File) = Pages.savePng(page, file)
    }

    val engine = PollEngine(
        config = { configStore.current },
        connectionUrl = { connection.url },
        store = jobStore,
        backend = backend,
        http = GamposHttp(),
        jobsDir = jobsDir,
        mockPort = MOCK_PORT,
        locator = LanLocator,
        patch = { id, change -> configStore.patchPrinter(id, change) },
    )

    @Volatile private var running = false
    @Volatile private var pauses = 0
    @Volatile private var lastPauseAt = 0L
    @Volatile private var lastPauseMs = 0L
    private var loop: Job? = null

    init {
        engine.reset()
        refresh()
    }

    private fun refresh() {
        val c = engine.counters
        _status.value = BridgeStatus(
            running = running,
            link = engine.link,
            storeName = engine.storeName,
            error = engine.error,
            connection = connection.url?.let { ConnectionUrl.redact(it) },
            lastPrint = engine.lastPrint,
            lastPrintAt = engine.lastPrintAt,
            acksPending = jobStore.pendingAcks,
            mockListening = mock.listening,
            mockReceived = mock.received,
            mockError = mock.error,
            printed = c.printed.get(),
            failed = c.failed.get(),
            duplicates = c.duplicates.get(),
            tcpSends = c.tcpSends.get(),
            dryRunFiles = c.dryRunFiles.get(),
            pauses = pauses, lastPauseAt = lastPauseAt, lastPauseMs = lastPauseMs,
        )
    }

    private fun startLoop() {
        loop?.cancel()
        engine.reset()
        loop = scope.launch(Dispatchers.IO) {
            var cleaned = 0L
            while (isActive) {
                // Luc khoi dong va moi ngay mot lan: don thu muc job cu va file cua may in gia.
                if (System.currentTimeMillis() - cleaned >= 86_400_000L) {
                    cleaned = System.currentTimeMillis()
                    try {
                        val dirs = engine.sweep()
                        val raws = mock.prune()
                        if (dirs + raws > 0) LogBus.info("bridge", "Dọn dẹp: xóa $dirs thư mục job cũ, $raws file máy in giả")
                    } catch (e: Exception) { LogBus.warn("bridge", "Dọn dẹp thất bại: ${e.javaClass.simpleName}") }
                }
                val wait = try { engine.pollOnce() } catch (e: Exception) {
                    LogBus.error("bridge", "Lỗi vòng poll: ${e.javaClass.simpleName}")
                    PollEngine.ERROR_MS
                }
                refresh()
                // Do xem he thong co dong bang app khi chay nen khong: ngu qua han hon 10 giay nghia la tien trinh bi tam dung.
                val slept = System.currentTimeMillis()
                delay(wait)
                val late = System.currentTimeMillis() - slept - wait
                if (late > 10_000) {
                    pauses++; lastPauseAt = System.currentTimeMillis(); lastPauseMs = late
                    LogBus.warn("bridge", "Hệ thống đã tạm dừng app ${late / 1000} giây khi chạy nền: trong lúc đó bridge không nhận được phiếu. Cần cho phép chạy nền trong cài đặt pin của máy")
                }
            }
        }
    }

    @Synchronized
    fun start() {
        if (running) return
        running = true
        LogBus.info("bridge", "Khởi động bridge (${ConnectionUrl.redact(connection.url)})")
        mock.start()
        for (rec in jobStore.failInterrupted()) LogBus.warn("bridge", "Job ${rec.jobId} đang in dở từ lần chạy trước")
        startLoop()
        refresh()
    }

    @Synchronized
    fun stop() {
        if (!running) return
        running = false
        loop?.cancel(); loop = null
        mock.stop()
        LogBus.info("bridge", "Đã dừng bridge")
        refresh()
    }

    /** Luu ma ket noi moi. Tra ve thong bao loi, hoac null neu da luu. */
    @Synchronized
    fun setConnection(input: String): String? {
        val parsed = ConnectionUrl.parse(input, allowDev = BuildConfig.DEBUG)
        val url = parsed.url ?: return parsed.error
        if (!connection.save(url)) return "Không lưu được mã kết nối trên thiết bị"
        LogBus.info("config", "Đã lưu mã kết nối ${ConnectionUrl.redact(url)}")
        if (running) startLoop() else engine.reset()
        refresh()
        return null
    }

    @Synchronized
    fun clearConnection() {
        connection.save(null)
        LogBus.info("config", "Đã xóa mã kết nối")
        if (running) startLoop() else engine.reset()
        refresh()
    }

    suspend fun probe(printer: Printer): ProbeResult? = withContext(Dispatchers.IO) {
        when (configStore.current.settings.printMode) {
            "dry_run" -> null
            "mock_tcp_9100" -> Tcp9100.probe("127.0.0.1", MOCK_PORT)
            else -> Tcp9100.probe(printer.host, printer.port)
        }
    }

    private suspend fun sendNow(printer: Printer, data: ByteArray, what: String): String = withContext(Dispatchers.IO) {
        try {
            val d = engine.deliver(configStore.current, printer, data)
            val dest = if (d.has("host")) "${d.optString("host")}:${d.optInt("port")}" else "dry_run, không mở socket"
            "$what: đã gửi ${data.size} byte → $dest"
        } catch (e: Exception) {
            "$what: LỖI ${e.message ?: e.javaClass.simpleName}"
        }.also { LogBus.info("bridge", it); refresh() }
    }

    /** In thu mot trang ve tai cho, khong qua GAMPOS. */
    suspend fun testPrint(printer: Printer): String {
        val page = Pages.sample(if (printer.kind == KIND_LABEL) 384 else 576, kindTitle(printer.kind))
        return sendNow(printer, Encoder.encode(listOf(page), printer).data, "In thử ${printer.id}")
    }

    /**
     * In lai tai cho tu lenh da luu (khong mo ket, GAMPOS khong biet).
     * Cach chinh thuc van la bam "In lai" trong Admin: GAMPOS tao job moi.
     */
    suspend fun reprint(jobId: String): String {
        val rec = jobStore.get(jobId) ?: return "Không tìm thấy job"
        val file = engine.payloadFile(jobId)
        if (!file.exists()) return "Không còn dữ liệu in của job này; bấm In lại trong Admin"
        val printer = configStore.current.printerFor(rec.kind) ?: return "Chưa bật máy in cho ${kindTitle(rec.kind).lowercase()}"
        return sendNow(printer, withContext(Dispatchers.IO) { file.readBytes() }, "In lại $jobId")
    }
}
