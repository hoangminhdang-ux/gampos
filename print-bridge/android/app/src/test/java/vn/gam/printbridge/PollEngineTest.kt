package vn.gam.printbridge

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import vn.gam.printbridge.core.HttpResult
import vn.gam.printbridge.core.LanLocator
import vn.gam.printbridge.core.Link
import vn.gam.printbridge.core.Locator
import vn.gam.printbridge.core.PollEngine
import vn.gam.printbridge.core.PollHttp
import vn.gam.printbridge.core.PrintBackend
import vn.gam.printbridge.data.JobStore
import vn.gam.printbridge.model.Config
import vn.gam.printbridge.model.Printer
import vn.gam.printbridge.model.ROLE_LABEL
import vn.gam.printbridge.model.ROLE_RECEIPT
import vn.gam.printbridge.model.ST_FAILED
import vn.gam.printbridge.model.ST_PRINTED
import vn.gam.printbridge.model.ST_UNPRINTABLE
import vn.gam.printbridge.model.Settings
import java.io.IOException
import java.util.Base64

class PollEngineTest {
    @get:Rule val tmp = TemporaryFolder()

    private val key = "Qm9yZWRTdHVkaW8tYWJjZGVmZ2hpamts"
    private var url: String? = "https://gc.gampos.com/api/pc/$key"
    private var clock = 1_000_000L
    private var config = Config(
        Settings(printMode = "real"),
        listOf(
            Printer(id = "bill", name = "Bill", role = ROLE_RECEIPT, host = "10.0.0.5", protocol = "escpos"),
            Printer(id = "tem", name = "Tem", role = ROLE_LABEL, host = "10.0.0.6", protocol = "tspl"),
        ),
    )
    private val sent = mutableListOf<Pair<String, ByteArray>>() // "host:port" -> du lieu
    private val requests = mutableListOf<JSONObject>()
    private val replies = ArrayDeque<Any>()                    // HttpResult hoac Exception
    private var failSend = false
    private var deadHost: String? = null
    private val where = HashMap<String, String>()               // nhan dien -> dia chi hien tai cua may in do
    private var scans = 0
    private val locator = object : Locator {
        override fun identify(host: String) = where.entries.firstOrNull { it.value == host }?.key ?: ""
        override fun matches(ident: String, host: String) = where[ident] == host
        override fun find(ident: String, port: Int): String? { scans++; return where[ident] }
    }
    private lateinit var store: JobStore
    private lateinit var engine: PollEngine

    private val backend = object : PrintBackend {
        override fun send(host: String, port: Int, data: ByteArray): Long {
            if (failSend || host == deadHost) throw IOException("TCP $host:$port: ECONNREFUSED")
            sent += "$host:$port" to data
            return 3
        }
    }
    private val http = PollHttp { u, body ->
        assertEquals(url, u)
        requests += JSONObject(body)
        when (val r = replies.removeFirstOrNull() ?: ok()) {
            is Exception -> throw r
            else -> r as HttpResult
        }
    }

    @Before
    fun setUp() {
        store = JobStore(tmp.root.resolve("jobs.json"))
        engine = newEngine(store)
    }

    private fun newEngine(s: JobStore) = PollEngine(
        { config }, { url }, s, backend, http, tmp.root.resolve("jobs"), 9910, { clock },
        locator = locator,
        patch = { id, change -> config = config.copy(printers = config.printers.map { if (it.id == id) change(it) else it }) },
    )

    @Test
    fun ip_doi_thi_tim_lai_may_in_va_in_toi_dia_chi_moi() {
        where["name:4B-AA"] = "10.0.0.6"
        replies += ok(job("m1", "tem"))
        engine.pollOnce()
        assertEquals("name:4B-AA", config.printer("tem")!!.ident)
        where["name:4B-AA"] = "10.0.0.77"; deadHost = "10.0.0.6" // may in nhan IP moi tu DHCP
        replies += ok(job("m2", "tem"), job("m3", "tem"))
        engine.pollOnce()
        assertEquals("10.0.0.77", config.printer("tem")!!.host)
        assertEquals(listOf("10.0.0.6:9100", "10.0.0.77:9100", "10.0.0.77:9100"), sent.map { it.first })
        assertEquals(ST_PRINTED, store.get("m2")!!.status)
        assertEquals(1, scans)
        assertEquals("10.0.0.5", config.printer("bill")!!.host)
    }

    @Test
    fun may_in_con_o_dia_chi_cu_hoac_khong_thay_thi_khong_doi_cau_hinh() {
        where["name:4B-AA"] = "10.0.0.6"; deadHost = "10.0.0.6"
        config = config.copy(printers = config.printers.map { if (it.id == "tem") it.copy(ident = "name:4B-AA") else it })
        replies += ok(job("b1", "tem"))
        engine.pollOnce()
        assertEquals(0, scans)                                   // may in con do (dang ban): khong quet
        assertEquals(ST_FAILED, store.get("b1")!!.status)
        where.clear(); clock += 120_000                          // may in tat han
        replies += ok(job("b1", "tem"))
        engine.pollOnce()
        assertEquals(1, scans)
        assertEquals("10.0.0.6", config.printer("tem")!!.host)
        clock += 30_000
        replies += ok(job("b1", "tem"))
        engine.pollOnce()
        assertEquals(1, scans)                                   // khong quet lai trong vong mot phut
    }

    @Test
    fun don_dep_xoa_thu_muc_job_mo_coi_va_job_qua_han() {
        clock = System.currentTimeMillis()
        replies += ok(job("s1", "tem"), job("s2", "tem"))
        engine.pollOnce()
        val orphan = tmp.root.resolve("jobs/mo-coi").apply { mkdirs(); resolve("payload.bin").writeText("x") }
        engine.jobDir("s1").setLastModified(clock - 40L * 86_400_000L)
        assertEquals(2, engine.sweep())
        assertFalse(orphan.exists()); assertFalse(engine.jobDir("s1").exists()); assertTrue(engine.jobDir("s2").exists())
        assertEquals(0, engine.sweep())
    }

    @Test
    fun job_bi_day_khoi_danh_sach_thi_xoa_luon_thu_muc() {
        for (i in 0..JobStore.MAX_JOBS + 1) { replies += ok(job("e$i", "tem")); engine.pollOnce() }
        assertNull(store.get("e0")); assertFalse(engine.jobDir("e0").exists())
        assertTrue(engine.jobDir("e${JobStore.MAX_JOBS + 1}").exists())
    }

    @Test
    fun doc_ten_may_in_tu_trang_cau_hinh_web() {
        assertEquals("4B-FF8068", LanLocator.parseName("<TD><INPUT size=20 value='4B-FF8068' name=name></TD><INPUT size=20 value='10.10.70.60' name=address>"))
        assertEquals("", LanLocator.parseName("<html><input name=address value=1.2.3.4></html>"))
        assertEquals("name:X-1", Printer.fromJson(Printer(id = "a", name = "A", host = "1.2.3.4", ident = "name:X-1").toJson()).ident)
    }

    private fun page(width: Int, height: Int): JSONArray {
        val half = height / 2
        val band = { h: Int -> JSONArray().put(h).put(Base64.getEncoder().encodeToString(ByteArray(h * width / 8) { 0x01 })) }
        return JSONArray().put(width).put(JSONArray().put(band(half)).put(band(height - half)))
    }

    private fun job(id: String, kind: String, drawer: Boolean = false, width: Int = if (kind == "tem") 384 else 576, pages: Int = 1) =
        JSONObject().put("id", id).put("kind", kind).put("drawer", drawer).put("pages", JSONArray((0 until pages).map { page(width, 40) }))

    private fun ok(vararg jobs: JSONObject) = HttpResult(200, JSONObject().put("store", "NGT").put("jobs", JSONArray(jobs.toList())).toString())
    private fun list(o: JSONObject, k: String) = o.getJSONArray(k).let { a -> (0 until a.length()).map { a.getString(it) } }

    @Test
    fun khong_co_ma_ket_noi_thi_khong_goi_mang() {
        url = null
        assertEquals(1000L, engine.pollOnce())
        assertEquals(Link.NO_CODE, engine.link)
        assertTrue(requests.isEmpty())
    }

    @Test
    fun in_tem_roi_bao_ok_o_lan_poll_ke() {
        replies += ok(job("gam1", "tem", pages = 2))
        assertEquals(PollEngine.AFTER_PRINT_MS, engine.pollOnce())
        assertEquals(listOf("", "tem"), list(requests[0], "want"))
        assertEquals(Link.CONNECTED, engine.link)
        assertEquals("NGT", engine.storeName)
        assertEquals(listOf("10.0.0.6:9100"), sent.map { it.first })
        assertTrue(String(sent[0].second, Charsets.ISO_8859_1).startsWith("SIZE 50 mm,30 mm"))
        assertEquals(ST_PRINTED, store.get("gam1")!!.status)
        assertEquals(2, store.get("gam1")!!.pages)
        assertTrue(engine.payloadFile("gam1").exists())

        assertEquals(PollEngine.IDLE_MS, engine.pollOnce())
        assertEquals(listOf("gam1"), list(requests[1], "ok"))
        assertEquals(0, store.pendingAcks)
        engine.pollOnce()
        assertTrue(list(requests[2], "ok").isEmpty())
    }

    @Test
    fun bill_tien_mat_mo_ket_truoc_khi_in_va_cat_tung_trang() {
        replies += ok(job("gam2", "", drawer = true, pages = 2))
        engine.pollOnce()
        val (dest, data) = sent.single()
        assertEquals("10.0.0.5:9100", dest)
        assertArrayEquals(byteArrayOf(0x1B, 0x40, 0x1B, 0x70, 0, 25, 250.toByte(), 0x1B, 0x40, 0x1D, 0x76, 0x30, 0, 72, 0, 40, 0), data.copyOfRange(0, 17))
        assertArrayEquals(byteArrayOf(0x1D, 0x56, 66, 0), data.copyOfRange(data.size - 4, data.size))
        // File luu de in lai tai cho khong kem lenh mo ket.
        assertEquals(data.size - 7, engine.payloadFile("gam2").readBytes().size)
    }

    @Test
    fun chi_xin_loai_phieu_co_may_in_dang_bat() {
        config = config.copy(printers = config.printers.map { if (it.id == "bill") it.copy(enabled = false) else it })
        engine.pollOnce()
        assertEquals(listOf("tem"), list(requests[0], "want"))
        config = config.copy(printers = emptyList())
        engine.pollOnce()
        assertTrue(list(requests[1], "want").isEmpty())
    }

    @Test
    fun server_dua_lai_job_da_in_thi_bao_ok_khong_in_lai() {
        replies += ok(job("gam3", "tem"))
        engine.pollOnce()
        replies += ok(job("gam3", "tem")) // ACK bi mat, het lease
        assertEquals(PollEngine.IDLE_MS, engine.pollOnce())
        assertEquals(1, sent.size)
        assertEquals(1, store.get("gam3")!!.duplicates)
        engine.pollOnce()
        assertEquals(listOf("gam3"), list(requests[2], "ok"))
    }

    @Test
    fun tat_app_sau_khi_in_truoc_khi_bao_van_khong_in_trung() {
        replies += ok(job("gam4", "tem"))
        engine.pollOnce()
        // "Tat app": mo lai kho tu file, engine moi.
        val reopened = JobStore(tmp.root.resolve("jobs.json"))
        assertTrue(reopened.failInterrupted().isEmpty())
        val again = newEngine(reopened)
        replies += ok(job("gam4", "tem"))
        again.pollOnce()
        assertEquals(listOf("gam4"), list(requests[1], "ok")) // ok da luu duoc gui ngay lan poll dau
        assertEquals(1, sent.size)
        assertEquals(ST_PRINTED, reopened.get("gam4")!!.status)
    }

    @Test
    fun may_in_loi_bao_bad_roi_tam_ngung_xin_loai_do_va_in_duoc_khi_thu_lai() {
        failSend = true
        replies += ok(job("gam5", "tem"))
        assertEquals(PollEngine.IDLE_MS, engine.pollOnce())
        assertEquals(ST_FAILED, store.get("gam5")!!.status)
        assertTrue(store.get("gam5")!!.error!!.contains("10.0.0.6:9100"))

        engine.pollOnce()
        assertEquals(listOf("gam5"), list(requests[1], "bad"))
        assertEquals(listOf(""), list(requests[1], "want")) // tem dang trong thoi gian cho thu lai

        failSend = false
        clock += 2001
        replies += ok(job("gam5", "tem"))
        engine.pollOnce()
        assertEquals(listOf("", "tem"), list(requests[2], "want"))
        assertEquals(1, sent.size)
        assertEquals(ST_PRINTED, store.get("gam5")!!.status)
        assertEquals(2, store.get("gam5")!!.attempts)
        engine.pollOnce()
        assertEquals(listOf("gam5"), list(requests[3], "ok"))
        assertTrue(list(requests[3], "bad").isEmpty())
    }

    @Test
    fun job_khong_the_in_thi_bao_ok_de_server_khong_gui_lai_mai() {
        replies += ok(job("gam6", "tem", width = 400), JSONObject().put("id", "gam7").put("kind", "").put("pages", JSONArray()))
        engine.pollOnce()
        assertTrue(sent.isEmpty())
        assertEquals(ST_UNPRINTABLE, store.get("gam6")!!.status)
        assertTrue(store.get("gam6")!!.error!!.contains("400px"))
        engine.pollOnce()
        assertEquals(listOf("gam6", "gam7"), list(requests[1], "ok"))
    }

    @Test
    fun sai_ma_404_va_mat_mang_giu_lai_ket_qua_chua_bao() {
        replies += ok(job("gam8", "tem"))
        engine.pollOnce()
        replies += IOException("timeout https://gc.gampos.com/api/pc/$key")
        assertEquals(PollEngine.ERROR_MS, engine.pollOnce())
        assertEquals(Link.OFFLINE, engine.link)
        assertFalse(engine.error!!.contains(key))
        assertEquals(1, store.pendingAcks)
        replies += HttpResult(500, "")
        assertEquals(6000L, engine.pollOnce())
        replies += HttpResult(404, "{\"error\":\"Mã kết nối không đúng\"}")
        engine.pollOnce()
        assertEquals(Link.WRONG_CODE, engine.link)
        assertEquals(1, store.pendingAcks)
        engine.pollOnce()
        assertEquals(Link.CONNECTED, engine.link)
        assertNull(engine.error)
        assertEquals(0, store.pendingAcks)
        assertEquals(listOf("gam8"), list(requests.last(), "ok"))
    }

    @Test
    fun job_dang_in_do_khi_app_bi_tat_se_in_lai_khi_server_dua_lai() {
        store.begin("gam9", "tem", false, 1, 384)
        val reopened = JobStore(tmp.root.resolve("jobs.json"))
        assertEquals(listOf("gam9"), reopened.failInterrupted().map { it.jobId })
        assertEquals(0, reopened.pendingAcks)
        val again = newEngine(reopened)
        replies += ok(job("gam9", "tem"))
        again.pollOnce()
        assertEquals(1, sent.size)
        assertEquals(ST_PRINTED, reopened.get("gam9")!!.status)
    }

    @Test
    fun dry_run_khong_mo_socket_va_mock_gui_toi_loopback() {
        config = config.copy(settings = Settings(printMode = "dry_run"))
        replies += ok(job("gam10", "tem"))
        engine.pollOnce()
        assertTrue(sent.isEmpty())
        assertEquals(ST_PRINTED, store.get("gam10")!!.status)
        config = config.copy(settings = Settings(printMode = "mock_tcp_9100"))
        replies += ok(job("gam11", ""))
        engine.pollOnce()
        assertEquals(listOf("127.0.0.1:9910"), sent.map { it.first })
    }
}
