package vn.gam.printbridge.core

import java.io.ByteArrayOutputStream
import java.net.InetSocketAddress
import java.net.Socket

/**
 * Tim lai may in LAN khi dia chi IP cua no doi (may in de DHCP).
 * Bridge ghi nho "nhan dien" cua may in sau lan gui thanh cong dau tien; khi khong ket noi duoc thi quet mang tim dung may do.
 * Tach thanh interface de test PollEngine ma khong can mang.
 */
interface Locator {
    /** Nhan dien cua thiet bi o dia chi nay ("name:…"), hoac "" neu khong hoi duoc. */
    fun identify(host: String): String

    /** Thiet bi o dia chi nay co dung la may in mang nhan dien do khong. */
    fun matches(ident: String, host: String): Boolean

    /** Quet mang noi bo, tra ve dia chi cua may in mang nhan dien do, hoac null. */
    fun find(ident: String, port: Int): String?
}

/**
 * Android khong cho app doc dia chi MAC cua thiet bi khac, nen nhan dien bang ten may in tren trang cau hinh web (cong 80) cua no.
 * Co voi may in dung firmware ho TSC (TSC, 4BARCODE, APOS…), vi du "4B-FF8068". May in khong co trang nay thi khong tu tim lai duoc.
 */
object LanLocator : Locator {
    override fun identify(host: String): String = httpName(host).let { if (it.isEmpty()) "" else "name:$it" }

    override fun matches(ident: String, host: String): Boolean = ident.startsWith("name:") && httpName(host) == ident.substring(5)

    override fun find(ident: String, port: Int): String? {
        val hosts = LanScan.subnets().flatMap { n -> (1..254).map { "$n.$it" } }
        return LanScan.probe(hosts, port, 600).firstOrNull { matches(ident, it) }
    }

    fun httpName(host: String): String = try {
        Socket().use { s ->
            s.connect(InetSocketAddress(host, 80), 1500)
            s.soTimeout = 1500
            s.getOutputStream().apply { write("GET /cgi-bin/network.cgi HTTP/1.0\r\nHost: $host\r\n\r\n".toByteArray(Charsets.US_ASCII)); flush() }
            val all = ByteArrayOutputStream()
            val buf = ByteArray(4096)
            val input = s.getInputStream()
            try {
                while (all.size() < 32768) { val n = input.read(buf); if (n <= 0) break; all.write(buf, 0, n) }
            } catch (_: Exception) { /* het gio doc: dung phan da nhan */ }
            parseName(all.toString("US-ASCII"))
        }
    } catch (_: Exception) { "" }

    private val INPUT = Regex("<input\\b[^>]{0,300}>", RegexOption.IGNORE_CASE)
    private val IS_NAME = Regex("\\sname=['\"]?name['\"]?[\\s>]", RegexOption.IGNORE_CASE)
    private val VALUE = Regex("\\svalue=['\"]?([A-Za-z0-9_.-]{3,40})['\"]?[\\s>]", RegexOption.IGNORE_CASE)

    /** Lay gia tri o nhap co name=name: <INPUT size=20 value='4B-FF8068' name=name>. */
    fun parseName(html: String): String {
        for (tag in INPUT.findAll(html)) {
            if (!IS_NAME.containsMatchIn(tag.value)) continue
            VALUE.find(tag.value)?.let { return it.groupValues[1] }
        }
        return ""
    }
}
