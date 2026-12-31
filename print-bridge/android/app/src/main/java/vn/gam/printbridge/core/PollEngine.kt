package vn.gam.printbridge.core

import org.json.JSONArray
import org.json.JSONObject
import vn.gam.printbridge.data.JobStore
import vn.gam.printbridge.label.Encoder
import vn.gam.printbridge.label.Mono
import vn.gam.printbridge.model.Config
import vn.gam.printbridge.model.Printer
import vn.gam.printbridge.model.ST_FAILED
import vn.gam.printbridge.model.ST_PRINTED
import vn.gam.printbridge.model.ST_UNPRINTABLE
import vn.gam.printbridge.model.kindTitle
import java.io.File
import java.util.Base64
import java.util.concurrent.atomic.AtomicInteger

class HttpResult(val status: Int, val body: String)

/** POST JSON, tra ve ma HTTP + than. Nem exception khi loi mang. */
fun interface PollHttp {
    fun post(url: String, body: String): HttpResult
}

/** Cac phu thuoc co Android/mang, tach ra de test tren JVM. */
interface PrintBackend {
    /** Gui raw toi may in, tra ve thoi gian (ms). Nem exception neu loi. */
    fun send(host: String, port: Int, data: ByteArray): Long

    /** Luu anh xem truoc trang dau cua job. */
    fun savePreview(page: Mono, file: File) {}
}

class BadJob(message: String) : Exception(message)

/** Mot job GAMPOS: moi trang la mot lan cat giay (bill, phieu bep) hoac mot con tem. */
class PrintJob(val id: String, val kind: String, val drawer: Boolean, val pages: List<Mono>) {
    companion object {
        val WIDTHS = setOf(280, 384, 576)

        /** pages = [[widthPx, [[heightPx, base64], ...]], ...]; cac dai ghep doc thanh mot trang. */
        fun parse(o: JSONObject): PrintJob {
            val arr = o.optJSONArray("pages") ?: throw BadJob("job không có trang nào")
            if (arr.length() == 0) throw BadJob("job không có trang nào")
            val pages = (0 until arr.length()).map { i ->
                val p = arr.optJSONArray(i) ?: throw BadJob("trang ${i + 1} sai định dạng")
                val width = p.optInt(0)
                if (width !in WIDTHS) throw BadJob("khổ ${width}px không được hỗ trợ (chỉ 280, 384, 576)")
                val bands = p.optJSONArray(1) ?: throw BadJob("trang ${i + 1} sai định dạng")
                val parts = ArrayList<ByteArray>()
                var height = 0
                for (b in 0 until bands.length()) {
                    val band = bands.optJSONArray(b) ?: throw BadJob("trang ${i + 1} sai định dạng")
                    val h = band.optInt(0)
                    val data = try { Base64.getDecoder().decode(band.optString(1)) } catch (_: IllegalArgumentException) { throw BadJob("trang ${i + 1}: base64 hỏng") }
                    if (h <= 0 || data.size != h * width / 8) throw BadJob("trang ${i + 1}: dữ liệu ảnh không khớp kích thước")
                    parts += data; height += h
                }
                if (height == 0) throw BadJob("trang ${i + 1} rỗng")
                val bits = ByteArray(height * width / 8)
                var at = 0
                for (part in parts) { part.copyInto(bits, at); at += part.size }
                Mono(width, height, bits)
            }
            return PrintJob(o.optString("id"), o.optString("kind"), o.optBoolean("drawer", false), pages)
        }
    }
}

enum class Link { NO_CODE, CONNECTING, CONNECTED, WRONG_CODE, OFFLINE }

class Counters {
    val polls = AtomicInteger()
    val printed = AtomicInteger()
    val failed = AtomicInteger()
    val duplicates = AtomicInteger()
    val unprintable = AtomicInteger()
    val tcpSends = AtomicInteger()
    val dryRunFiles = AtomicInteger()
}

/**
 * Giao thuc GAM Print: POST <ma ket noi> voi {want, ok, bad}; nhan {store, jobs}.
 * Moi lan poll: bao ket qua lan truoc, nhan toi da 5 job, in lan luot, roi hen lan poll ke.
 * Id job la khoa chong trung: job da in xong ma server dua lai (ACK bi mat) thi tra "ok", khong in.
 */
class PollEngine(
    private val config: () -> Config,
    private val connectionUrl: () -> String?,
    private val store: JobStore,
    private val backend: PrintBackend,
    private val http: PollHttp,
    private val jobsDir: File,
    private val mockPort: Int,
    private val now: () -> Long = System::currentTimeMillis,
    val counters: Counters = Counters(),
    /** Tim lai may in LAN khi IP doi. null = tat. patch(id, sua): cap nhat mot may in trong cau hinh da luu. */
    private val locator: Locator? = null,
    private val patch: ((String, (Printer) -> Printer) -> Unit)? = null,
) {
    companion object {
        const val IDLE_MS = 2000L
        const val AFTER_PRINT_MS = 50L
        const val ERROR_MS = 4000L
        const val MAX_ERROR_MS = 10_000L
        const val MAX_PRINTER_RETRY_MS = 30_000L
        /** Moi may in: quet tim lai IP nhieu nhat mot lan moi phut; hoi nhan dien that bai thi 10 phut sau moi hoi lai. */
        const val RELOCATE_EVERY_MS = 60_000L
        const val LEARN_EVERY_MS = 600_000L
        /** Lenh in va anh xem truoc cua mot job giu toi da chung nay ngay. */
        const val JOB_FILES_DAYS = 30
    }

    private val relocateAt = HashMap<String, Long>()
    private val learnAt = HashMap<String, Long>()

    @Volatile var link = Link.NO_CODE; private set
    @Volatile var storeName: String? = null; private set
    @Volatile var error: String? = null; private set
    @Volatile var lastPrint: String? = null; private set
    @Volatile var lastPrintAt: Long = 0; private set

    private var netFailures = 0
    private val printerFailures = HashMap<String, Int>()
    private val retryAt = HashMap<String, Long>()

    private fun safe(s: String) = s.replace(Regex("[^a-zA-Z0-9_-]"), "_")
    fun jobDir(jobId: String) = File(jobsDir, safe(jobId))
    fun previewFile(jobId: String) = File(jobDir(jobId), "preview.png")
    fun payloadFile(jobId: String) = File(jobDir(jobId), "payload.bin")

    init {
        store.evicted = { id -> jobDir(id).deleteRecursively() }
    }

    /**
     * Don thu muc jobs de app chay nhieu thang khong lam day bo nho: xoa thu muc khong thuoc job nao trong danh sach
     * va file cua job qua JOB_FILES_DAYS ngay (job van con trong danh sach, chi khong in lai tai cho duoc nua).
     * Goi luc khoi dong va moi ngay mot lan. Tra ve so thu muc da xoa.
     */
    fun sweep(): Int {
        val keep = store.ids().map { jobDir(it).name }.toSet()
        val limit = now() - JOB_FILES_DAYS * 86_400_000L
        var gone = 0
        for (d in jobsDir.listFiles().orEmpty()) {
            if (d.name in keep && d.lastModified() >= limit) continue
            if (d.deleteRecursively()) gone++
        }
        return gone
    }

    /** Goi khi doi ma ket noi. */
    fun reset() {
        link = if (connectionUrl() == null) Link.NO_CODE else Link.CONNECTING
        storeName = null; error = null; netFailures = 0
        printerFailures.clear(); retryAt.clear()
    }

    private fun setLink(next: Link, message: String?) {
        if (next != link || message != error) {
            when (next) {
                Link.CONNECTED -> LogBus.info("cloud", "Đã kết nối ${storeName ?: ""} (${ConnectionUrl.redact(connectionUrl())})")
                Link.WRONG_CODE -> LogBus.error("cloud", "Mã kết nối không đúng (HTTP 404)")
                Link.OFFLINE -> LogBus.warn("cloud", "Mất kết nối: $message")
                else -> {}
            }
        }
        link = next; error = message
    }

    private fun netError(message: String): Long {
        setLink(Link.OFFLINE, message)
        return minOf(MAX_ERROR_MS, ERROR_MS + 2000L * netFailures++)
    }

    /** Mot vong poll. Tra ve so mili giay cho toi lan poll ke tiep. */
    fun pollOnce(): Long {
        val url = connectionUrl()
        if (url == null) { setLink(Link.NO_CODE, null); return 1000 }
        val cfg = config()
        val t = now()
        // May in vua loi: tam khong xin loai phieu do, tranh in-loi-in-loi moi 2 giay.
        val want = cfg.kinds().filter { (retryAt[it] ?: 0L) <= t }
        val (ok, bad) = store.acks()
        val body = JSONObject().put("want", JSONArray(want)).put("ok", JSONArray(ok)).put("bad", JSONArray(bad)).toString()
        counters.polls.incrementAndGet()

        val res = try { http.post(url, body) } catch (e: Exception) { return netError(ConnectionUrl.scrub(e.message ?: e.javaClass.simpleName, url)) }
        if (res.status == 404) { setLink(Link.WRONG_CODE, "Mã kết nối không đúng, chép lại từ Admin"); return MAX_ERROR_MS }
        if (res.status == 400) {
            // Server tu choi danh sach id: bo di de khong ket mai o day.
            store.clearAcks(ok, bad)
            return netError("Máy chủ từ chối yêu cầu (HTTP 400)")
        }
        if (res.status !in 200..299) return netError("HTTP ${res.status}")
        val json = try { JSONObject(res.body) } catch (_: Exception) { return netError("Phản hồi của máy chủ không hợp lệ") }

        store.clearAcks(ok, bad)
        netFailures = 0
        storeName = json.optString("store").ifBlank { null }
        setLink(Link.CONNECTED, null)

        val jobs = json.optJSONArray("jobs") ?: JSONArray()
        var printed = false
        for (i in 0 until jobs.length()) {
            val j = jobs.optJSONObject(i) ?: continue
            if (handle(j)) printed = true
        }
        return if (printed || store.pendingAcks > 50) AFTER_PRINT_MS else IDLE_MS
    }

    /** Tra ve true neu vua in xong mot job. */
    private fun handle(j: JSONObject): Boolean {
        val cfg = config() // job truoc trong cung lan poll co the vua cap nhat IP may in
        val id = j.optString("id")
        if (id.isBlank()) return false
        val kind = j.optString("kind")
        if (store.get(id)?.isDone == true) {
            store.duplicate(id)
            counters.duplicates.incrementAndGet()
            LogBus.warn("print", "Máy chủ gửi lại job $id đã in xong: báo ok, không in lại")
            return false
        }
        val job = try { PrintJob.parse(j) } catch (e: BadJob) {
            store.begin(id, kind, j.optBoolean("drawer"), 0, 0)
            // Khong the in duoc: tra "ok" de server khong dua lai moi lan poll cho toi khi het han.
            store.complete(id, ST_UNPRINTABLE, ackOk = true, error = "Không in được: ${e.message}")
            counters.unprintable.incrementAndGet()
            LogBus.error("print", "Job $id không in được (${e.message}); đã báo ok để máy chủ không gửi lại")
            return false
        }
        store.begin(id, kind, job.drawer, job.pages.size, job.pages[0].width)
        try {
            val printer = cfg.printerFor(kind) ?: throw IllegalStateException("Chưa bật máy in cho ${kindTitle(kind).lowercase()}")
            val encoded = Encoder.encode(job.pages, printer)
            jobDir(id).mkdirs()
            payloadFile(id).writeBytes(encoded.data)
            try { backend.savePreview(job.pages[0], previewFile(id)) } catch (_: Exception) { /* anh xem truoc khong quan trong */ }
            val drawer = job.drawer && printer.protocol == "escpos"
            val detail = deliver(cfg, printer, if (drawer) Encoder.INIT + Encoder.DRAWER + encoded.data else encoded.data)
                .put("protocol", encoded.format).put("pages", job.pages.size).put("drawer", drawer)
            store.complete(id, ST_PRINTED, ackOk = true, detail = detail.toString())
            counters.printed.incrementAndGet()
            printerFailures.remove(kind); retryAt.remove(kind)
            lastPrint = kindTitle(kind); lastPrintAt = now()
            LogBus.info("print", "Đã in ${kindTitle(kind).lowercase()} $id: ${job.pages.size} trang, ${encoded.data.size} byte ${encoded.format.uppercase()}${if (drawer) ", mở két" else ""}")
            return true
        } catch (e: Exception) {
            val message = e.message ?: e.javaClass.simpleName
            store.complete(id, ST_FAILED, ackOk = false, error = message)
            counters.failed.incrementAndGet()
            val n = printerFailures.merge(kind, 1, Int::plus)!!
            val wait = minOf(MAX_PRINTER_RETRY_MS, 2000L shl minOf(n - 1, 4))
            retryAt[kind] = now() + wait
            LogBus.error("print", "In thất bại ${kindTitle(kind).lowercase()} $id: $message; thử lại sau ${wait / 1000} giây")
            return false
        }
    }

    /** Gui lenh toi may in theo print_mode hien tai. Nem exception neu loi. */
    fun deliver(cfg: Config, printer: Printer, data: ByteArray): JSONObject {
        val mode = cfg.settings.printMode
        val detail = JSONObject().put("mode", mode).put("bytes", data.size)
        if (mode == "dry_run") {
            counters.dryRunFiles.incrementAndGet()
            return detail
        }
        if (mode == "mock_tcp_9100") {
            val ms = backend.send("127.0.0.1", mockPort, data)
            counters.tcpSends.incrementAndGet()
            return detail.put("host", "127.0.0.1").put("port", mockPort).put("duration_ms", ms)
        }
        var host = printer.host
        val ms = try {
            backend.send(host, printer.port, data).also { learn(printer) }
        } catch (e: Exception) {
            host = relocate(printer) ?: throw e
            backend.send(host, printer.port, data)
        }
        counters.tcpSends.incrementAndGet()
        return detail.put("host", host).put("port", printer.port).put("duration_ms", ms)
    }

    /** Tra ve dia chi moi cua may in. null: may in con o dia chi cu (chi dang ban) hoac khong tim thay trong mang. */
    @Synchronized
    private fun relocate(printer: Printer): String? {
        val loc = locator ?: return null
        val save = patch ?: return null
        if (printer.ident.isEmpty()) return null
        val t = now()
        if ((relocateAt[printer.id] ?: 0L) > t) return null
        relocateAt[printer.id] = t + RELOCATE_EVERY_MS
        return try {
            if (loc.matches(printer.ident, printer.host)) return null
            LogBus.warn("print", "Không thấy máy in ${printer.name} ở ${printer.host}; quét mạng tìm lại (${printer.ident})")
            val host = loc.find(printer.ident, printer.port)
            if (host == null || host == printer.host) {
                LogBus.warn("print", "Không tìm thấy máy in ${printer.name} trong mạng: máy in tắt, rút dây mạng, hoặc ở mạng khác")
                return null
            }
            save(printer.id) { if (it.ident == printer.ident) it.copy(host = host) else it }
            LogBus.warn("print", "Máy in ${printer.name} đã đổi địa chỉ ${printer.host} → $host; đã cập nhật cấu hình")
            host
        } catch (e: Exception) {
            LogBus.warn("print", "Tìm lại máy in ${printer.name} thất bại: ${e.message ?: e.javaClass.simpleName}")
            null
        }
    }

    /** Sau lan gui thanh cong: ghi nho nhan dien cua may in de sau nay tim lai duoc khi IP doi. */
    @Synchronized
    private fun learn(printer: Printer) {
        val loc = locator ?: return
        val save = patch ?: return
        if (printer.ident.isNotEmpty()) return
        val t = now()
        if ((learnAt[printer.id] ?: 0L) > t) return
        learnAt[printer.id] = t + LEARN_EVERY_MS
        try {
            val ident = loc.identify(printer.host)
            if (ident.isEmpty()) return
            save(printer.id) { if (it.host == printer.host) it.copy(ident = ident) else it }
            LogBus.info("print", "Đã ghi nhận nhận diện máy in ${printer.name} ($ident): bridge sẽ tự tìm lại khi IP đổi")
        } catch (_: Exception) { /* khong quan trong: lan sau hoi lai */ }
    }
}
