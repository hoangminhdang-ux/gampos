package vn.gam.printbridge.model

import org.json.JSONArray
import org.json.JSONObject

val PROTOCOLS = listOf("escpos", "tspl", "zpl")
val PRINT_MODES = listOf("real", "mock_tcp_9100", "dry_run")

const val ROLE_RECEIPT = "receipt"
const val ROLE_LABEL = "label"
val ROLES = listOf(ROLE_RECEIPT, ROLE_LABEL)

/** GAMPOS: kind "" = may in bill (bill + phieu bep + ket tien), "tem" = may in tem dan ly. */
const val KIND_RECEIPT = ""
const val KIND_LABEL = "tem"

fun kindOf(role: String): String = if (role == ROLE_LABEL) KIND_LABEL else KIND_RECEIPT
fun kindTitle(kind: String): String = if (kind == KIND_LABEL) "Tem dán ly" else "Bill và phiếu bếp"

data class LabelSize(val width: Double = 50.0, val height: Double = 30.0)

/** Cau hinh may in. Chi luu tren thiet bi: GAMPOS khong biet host, giao thuc hay kho tem. */
data class Printer(
    val id: String,
    val name: String,
    val role: String = ROLE_LABEL,
    val host: String,
    val port: Int = 9100,
    val protocol: String = "tspl",
    /** Chi dung cho TSPL/ZPL: kho mot con tem. */
    val labelSize: LabelSize = LabelSize(),
    val gapMm: Double = 2.0,
    val dpi: Int = 203,
    /**
     * Chi TSPL. Khoang cach tu mep trai dau in toi mep trai con tem. 0 = cuon tem nam dung cho may mong doi.
     * Khac 0: khai bao SIZE rong bang ca dau in ([headMm]) roi dat anh lech sang phai chung nay mm
     * (may canh giua nhu APOS 420B dat vung in vao giua dau in, cuon tem hep nam lech thi anh bi lech theo).
     */
    val leftMm: Double = 0.0,
    val headMm: Double = 104.0,
    val enabled: Boolean = true,
    /** Nhan dien cua may in ("name:…"), bridge tu ghi sau lan gui thanh cong dau tien. Dung de tim lai may in khi IP doi. */
    val ident: String = "",
) {
    val kind: String get() = kindOf(role)

    fun validate(): List<String> {
        val errors = mutableListOf<String>()
        if (!Regex("^[a-zA-Z0-9_-]{1,64}$").matches(id)) errors += "id chỉ gồm chữ, số, \"-\", \"_\""
        if (name.isBlank()) errors += "thiếu tên"
        if (role !in ROLES) errors += "vai trò phải là bill hoặc tem"
        if (host.isBlank()) errors += "thiếu host"
        if (port !in 1..65535) errors += "port không hợp lệ"
        if (protocol !in PROTOCOLS) errors += "giao thức phải là escpos, tspl hoặc zpl"
        if (labelSize.width !in 10.0..200.0 || labelSize.height !in 10.0..300.0) errors += "khổ tem không hợp lệ"
        if (dpi !in 100..600) errors += "dpi không hợp lệ"
        if (gapMm !in 0.0..20.0) errors += "gap không hợp lệ"
        if (headMm !in 20.0..220.0) errors += "bề rộng đầu in không hợp lệ"
        if (leftMm < 0.0 || (leftMm > 0.0 && leftMm + labelSize.width > headMm)) errors += "lề trái phải từ 0 tới ${headMm - labelSize.width} mm"
        return errors
    }

    fun toJson(): JSONObject = JSONObject()
        .put("id", id).put("name", name).put("role", role).put("kind", kind).put("transport", "tcp")
        .put("host", host).put("port", port).put("protocol", protocol)
        .put("label_size_mm", JSONObject().put("width", labelSize.width).put("height", labelSize.height))
        .put("gap_mm", gapMm).put("dpi", dpi).put("left_mm", leftMm).put("head_mm", headMm).put("enabled", enabled).put("ident", ident)

    companion object {
        fun fromJson(o: JSONObject): Printer {
            val size = o.optJSONObject("label_size_mm")
            val role = o.optString("role", ROLE_LABEL).takeIf { it in ROLES } ?: ROLE_LABEL
            val protocol = o.optString("protocol").lowercase().takeIf { it in PROTOCOLS } ?: if (role == ROLE_LABEL) "tspl" else "escpos"
            return Printer(
                id = o.optString("id").trim(),
                name = o.optString("name").trim(),
                role = role,
                host = o.optString("host").trim(),
                port = o.optInt("port", 9100),
                protocol = protocol,
                labelSize = LabelSize(size?.optDouble("width", 50.0) ?: 50.0, size?.optDouble("height", 30.0) ?: 30.0),
                gapMm = o.optDouble("gap_mm", 2.0),
                dpi = o.optInt("dpi", 203),
                leftMm = o.optDouble("left_mm", 0.0),
                headMm = o.optDouble("head_mm", 104.0),
                enabled = o.optBoolean("enabled", true),
                ident = o.optString("ident").trim(),
            )
        }
    }
}

data class Settings(
    val printMode: String = "mock_tcp_9100",
    /** Tu bat bridge khi mo app va khi thiet bi khoi dong xong. */
    val autoStart: Boolean = true,
) {
    fun toJson(): JSONObject = JSONObject().put("print_mode", printMode).put("auto_start", autoStart)

    companion object {
        fun fromJson(o: JSONObject?): Settings {
            val d = Settings()
            if (o == null) return d
            return Settings(
                printMode = o.optString("print_mode", d.printMode).takeIf { it in PRINT_MODES } ?: d.printMode,
                autoStart = o.optBoolean("auto_start", d.autoStart),
            )
        }
    }
}

data class Config(val settings: Settings = Settings(), val printers: List<Printer> = DEFAULT_PRINTERS) {
    fun printer(id: String): Printer? = printers.firstOrNull { it.id == id }

    /** May in dang bat dau tien cho loai phieu nay. */
    fun printerFor(kind: String): Printer? = printers.firstOrNull { it.enabled && it.kind == kind }

    /** Gia tri "want" gui len GAMPOS: cac loai phieu dang co may in bat. */
    fun kinds(): List<String> = listOf(KIND_RECEIPT, KIND_LABEL).filter { printerFor(it) != null }

    fun toJson(): JSONObject = JSONObject()
        .put("settings", settings.toJson())
        .put("printers", JSONArray(printers.map { it.toJson() }))

    companion object {
        val DEFAULT_PRINTERS = listOf(
            Printer(id = "bill-01", name = "Máy in bill - Quầy", role = ROLE_RECEIPT, host = "192.168.1.60", protocol = "escpos"),
            Printer(id = "tem-01", name = "Máy in tem dán ly - Quầy bar", role = ROLE_LABEL, host = "192.168.1.50", protocol = "tspl"),
        )

        fun fromJson(o: JSONObject): Config {
            val arr = o.optJSONArray("printers") ?: JSONArray()
            val printers = (0 until arr.length()).map { Printer.fromJson(arr.getJSONObject(it)) }
            return Config(Settings.fromJson(o.optJSONObject("settings")), printers)
        }
    }
}

const val ST_PRINTING = "printing"
const val ST_PRINTED = "printed"
const val ST_FAILED = "failed"
/** Job khong the in (sai dinh dang/kho): da bao nguoi dung va tra "ok" de server khong dua lai mai. */
const val ST_UNPRINTABLE = "unprintable"

/** Job da nhan tu GAMPOS + ket qua in. Khong luu bitmap; lenh may in nam trong thu muc cua job. */
data class JobRecord(
    val jobId: String,
    val kind: String,
    val drawer: Boolean = false,
    val pages: Int = 0,
    val width: Int = 0,
    val status: String,
    val detail: String? = null,
    val error: String? = null,
    val attempts: Int = 0,
    val duplicates: Int = 0,
    val receivedAt: Long,
    val updatedAt: Long,
) {
    /** Da xong: server dua lai id nay thi tra "ok", khong in lai. */
    val isDone: Boolean get() = status == ST_PRINTED || status == ST_UNPRINTABLE

    fun toJson(): JSONObject = JSONObject()
        .put("id", jobId).put("kind", kind).put("drawer", drawer).put("pages", pages).put("width", width)
        .put("status", status).put("detail", detail ?: JSONObject.NULL).put("error", error ?: JSONObject.NULL)
        .put("attempts", attempts).put("duplicates", duplicates).put("received_at", receivedAt).put("updated_at", updatedAt)

    companion object {
        private fun JSONObject.strOrNull(key: String): String? = if (isNull(key)) null else optString(key)

        fun fromJson(o: JSONObject) = JobRecord(
            jobId = o.getString("id"),
            kind = o.optString("kind"),
            drawer = o.optBoolean("drawer"),
            pages = o.optInt("pages"),
            width = o.optInt("width"),
            status = o.optString("status", ST_FAILED),
            detail = o.strOrNull("detail"),
            error = o.strOrNull("error"),
            attempts = o.optInt("attempts"),
            duplicates = o.optInt("duplicates"),
            receivedAt = o.optLong("received_at"),
            updatedAt = o.optLong("updated_at"),
        )
    }
}
