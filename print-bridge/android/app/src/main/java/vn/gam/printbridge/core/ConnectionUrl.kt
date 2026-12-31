package vn.gam.printbridge.core

import java.net.URI

/**
 * Ma ket noi GAMPOS: https://<quan>.gampos.com/api/pc/<pkey>. Day la bi mat dai han, khong het han.
 * Khong bao gio ghi ca duong dan vao log: dung [redact].
 */
object ConnectionUrl {
    class Parsed(val url: String?, val error: String?)

    private val PATH = Regex("^/api/pc/[A-Za-z0-9_-]{8,128}$")
    private val DEV_HOSTS = setOf("localhost", "127.0.0.1", "10.0.2.2")

    /** [allowDev]: chi ban debug, cho phep http toi may dang phat trien (mock GAMPOS). */
    fun parse(input: String, allowDev: Boolean): Parsed {
        val text = input.trim()
        if (text.isEmpty()) return Parsed(null, "Dán mã kết nối chép từ Admin › Thiết lập › Cửa hàng › Máy in")
        val uri = try { URI(text) } catch (_: Exception) { return Parsed(null, WRONG) }
        val scheme = uri.scheme?.lowercase()
        val host = uri.host?.lowercase() ?: return Parsed(null, WRONG)
        if (uri.userInfo != null || uri.rawQuery != null || uri.rawFragment != null) return Parsed(null, WRONG)
        if (!PATH.matches(uri.rawPath ?: "")) return Parsed(null, WRONG)
        val gampos = host == "gampos.com" || host.endsWith(".gampos.com")
        val dev = allowDev && host in DEV_HOSTS
        return when {
            gampos && scheme == "https" && (uri.port == -1 || uri.port == 443) -> Parsed("https://$host${uri.rawPath}", null)
            gampos -> Parsed(null, "Mã kết nối phải bắt đầu bằng https://")
            dev && (scheme == "http" || scheme == "https") -> Parsed("$scheme://$host${if (uri.port == -1) "" else ":${uri.port}"}${uri.rawPath}", null)
            else -> Parsed(null, "Chỉ nhận mã kết nối của gampos.com")
        }
    }

    private const val WRONG = "Mã kết nối chưa đúng, chép lại từ Admin"

    /** Chi giu may chu; khoa trong duong dan bi che. */
    fun redact(url: String?): String {
        if (url.isNullOrBlank()) return "(chưa có)"
        val host = try { URI(url).let { "${it.scheme}://${it.host}${if (it.port == -1) "" else ":${it.port}"}" } } catch (_: Exception) { "?" }
        return "$host/api/pc/…"
    }

    /** Xoa khoa khoi mot thong bao loi bat ky truoc khi ghi log. */
    fun scrub(message: String?, url: String?): String {
        var m = message ?: ""
        val path = try { URI(url ?: "").rawPath } catch (_: Exception) { null }
        if (!url.isNullOrBlank()) m = m.replace(url, redact(url))
        if (!path.isNullOrBlank()) m = m.replace(path, "/api/pc/…").replace(path.substringAfterLast('/'), "…")
        return m
    }
}
