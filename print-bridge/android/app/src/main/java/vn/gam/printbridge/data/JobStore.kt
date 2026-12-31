package vn.gam.printbridge.data

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONArray
import org.json.JSONObject
import vn.gam.printbridge.model.JobRecord
import vn.gam.printbridge.model.ST_FAILED
import vn.gam.printbridge.model.ST_PRINTING
import java.io.File

/**
 * Job da nhan, ket qua in va danh sach id cho bao len GAMPOS (ok / bad).
 * Tat ca luu xuong dia trong mot lan ghi: tat app ngay sau khi in xong van khong in trung
 * va van bao "ok" o lan poll dau tien sau khi mo lai.
 */
class JobStore(private val file: File, private val now: () -> Long = System::currentTimeMillis) {
    private val jobs = LinkedHashMap<String, JobRecord>() // id -> record, theo thu tu nhan
    private val ok = LinkedHashSet<String>()
    private val bad = LinkedHashSet<String>()
    private val _list = MutableStateFlow<List<JobRecord>>(emptyList())

    /** Goi khi mot job cu bi day khoi danh sach, de xoa thu muc cua no. */
    @Volatile var evicted: ((String) -> Unit)? = null

    /** Moi nhat truoc. */
    val list: StateFlow<List<JobRecord>> = _list
    val pendingAcks: Int @Synchronized get() = ok.size + bad.size

    init {
        if (file.exists()) {
            try {
                val o = JSONObject(file.readText())
                val arr = o.optJSONArray("jobs") ?: JSONArray()
                for (i in 0 until arr.length()) JobRecord.fromJson(arr.getJSONObject(i)).let { jobs[it.jobId] = it }
                o.optJSONArray("ok")?.let { a -> for (i in 0 until a.length()) ok += a.getString(i) }
                o.optJSONArray("bad")?.let { a -> for (i in 0 until a.length()) bad += a.getString(i) }
            } catch (_: Exception) {
                jobs.clear(); ok.clear(); bad.clear() // file hong hoac dinh dang cu: bat dau lai
            }
        }
        _list.value = jobs.values.reversed()
    }

    private fun persist() {
        _list.value = jobs.values.reversed()
        try {
            val text = JSONObject()
                .put("jobs", JSONArray(jobs.values.map { it.toJson() }))
                .put("ok", JSONArray(ok.toList())).put("bad", JSONArray(bad.toList())).toString()
            val tmp = File(file.parentFile, file.name + ".tmp")
            tmp.writeText(text)
            if (!tmp.renameTo(file)) { file.writeText(text); tmp.delete() }
        } catch (_: Exception) {
            // Mat ghi 1 lan khong lam hong luong in; lan ghi sau se bu.
        }
    }

    @Synchronized
    fun get(jobId: String): JobRecord? = jobs[jobId]

    /** Bat dau in (lan dau hoac server dua lai sau khi loi). */
    @Synchronized
    fun begin(jobId: String, kind: String, drawer: Boolean, pages: Int, width: Int): JobRecord {
        val t = now()
        val prev = jobs[jobId]
        val rec = prev?.copy(status = ST_PRINTING, error = null, attempts = prev.attempts + 1, updatedAt = t)
            ?: JobRecord(jobId = jobId, kind = kind, drawer = drawer, pages = pages, width = width, status = ST_PRINTING, attempts = 1, receivedAt = t, updatedAt = t)
        jobs[jobId] = rec
        val gone = ArrayList<String>()
        while (jobs.size > MAX_JOBS) jobs.keys.first().let { gone += it; jobs.remove(it) }
        persist()
        for (id in gone) try { evicted?.invoke(id) } catch (_: Exception) {}
        return rec
    }

    /** Ghi ket qua va xep id vao danh sach bao len server, trong cung mot lan ghi. */
    @Synchronized
    fun complete(jobId: String, status: String, ackOk: Boolean, detail: String? = null, error: String? = null) {
        jobs[jobId]?.let { jobs[jobId] = it.copy(status = status, detail = detail ?: it.detail, error = error, updatedAt = now()) }
        queue(jobId, ackOk)
        persist()
    }

    /** Server dua lai job da in xong (ACK truoc bi mat): dem trung va bao "ok" lai, khong in. */
    @Synchronized
    fun duplicate(jobId: String) {
        jobs[jobId]?.let { jobs[jobId] = it.copy(duplicates = it.duplicates + 1, updatedAt = now()) }
        queue(jobId, true)
        persist()
    }

    private fun queue(jobId: String, isOk: Boolean) {
        if (isOk) { bad.remove(jobId); ok.add(jobId) } else { ok.remove(jobId); bad.add(jobId) }
    }

    /** Toi da [max] id moi loai cho lan poll ke tiep. */
    @Synchronized
    fun acks(max: Int = 50): Pair<List<String>, List<String>> = ok.take(max) to bad.take(max)

    /** Goi sau khi server tra 200 cho lan poll da mang cac id nay. */
    @Synchronized
    fun clearAcks(sentOk: List<String>, sentBad: List<String>) {
        if (sentOk.isEmpty() && sentBad.isEmpty()) return
        ok.removeAll(sentOk.toSet()); bad.removeAll(sentBad.toSet())
        persist()
    }

    /**
     * Job dang in do khi app bi tat: khong biet tem da ra giay chua. Danh dau failed va KHONG bao gi len server;
     * neu server dua lai thi in lai (thà in trung mot tem con hon mat tem).
     */
    @Synchronized
    fun failInterrupted(): List<JobRecord> {
        val hit = jobs.values.filter { it.status == ST_PRINTING }
        for (r in hit) jobs[r.jobId] = r.copy(status = ST_FAILED, error = "App bị tắt giữa lúc in; sẽ in lại nếu máy chủ gửi lại", updatedAt = now())
        if (hit.isNotEmpty()) persist()
        return hit
    }

    @Synchronized
    fun ids(): Set<String> = jobs.keys.toSet()

    companion object {
        const val MAX_JOBS = 200
    }
}
