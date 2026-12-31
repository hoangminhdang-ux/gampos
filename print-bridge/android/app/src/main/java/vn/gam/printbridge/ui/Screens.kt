package vn.gam.printbridge.ui

import android.graphics.BitmapFactory
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import vn.gam.printbridge.BridgeRuntime
import vn.gam.printbridge.BuildConfig
import vn.gam.printbridge.core.LanScan
import vn.gam.printbridge.core.Link
import vn.gam.printbridge.core.LogBus
import vn.gam.printbridge.model.JobRecord
import vn.gam.printbridge.model.KIND_LABEL
import vn.gam.printbridge.model.LabelSize
import vn.gam.printbridge.model.PRINT_MODES
import vn.gam.printbridge.model.PROTOCOLS
import vn.gam.printbridge.model.Printer
import vn.gam.printbridge.model.ROLES
import vn.gam.printbridge.model.ROLE_LABEL
import vn.gam.printbridge.model.ST_FAILED
import vn.gam.printbridge.model.ST_PRINTED
import vn.gam.printbridge.model.ST_PRINTING
import vn.gam.printbridge.model.ST_UNPRINTABLE
import vn.gam.printbridge.service.BridgeService
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// Bang mau chung voi app Windows va trang web (theo gampos.com): chu den am, xanh thuong hieu, nen xanh rat nhat.
internal val INK = Color(0xFF1C1B1A)
internal val MUTE = Color(0xFF5D5954)
internal val BLUE = Color(0xFF1E55F5)
internal val PAGE = Color(0xFFF2F6FD)
internal val EDGE = Color(0xFFCFCAC4)
internal val LINE = Color(0xFFDDE3EE)
private val SOFT = Color(0xFFF0EEEB)
private val OK_BG = Color(0xFFE3F6EE)
private val OK_FG = Color(0xFF12805C)
private val BAD_BG = Color(0xFFFDE8E6)
private val BAD_FG = Color(0xFFB3261E)
private val WARN_BG = Color(0xFFFFF4D6)
private val WARN_FG = Color(0xFF9A6700)
private val TIME = SimpleDateFormat("HH:mm:ss", Locale.US)

private fun roleTitle(role: String) = if (role == ROLE_LABEL) "Tem dán ly" else "Bill và phiếu bếp"

@Composable
private fun Pill(text: String, bg: Color = SOFT, fg: Color = INK) {
    Text(text, color = fg, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false, modifier = Modifier.background(bg, RoundedCornerShape(50)).padding(horizontal = 10.dp, vertical = 3.dp))
}

/** Trang thai ket noi dang vien thuoc o dau trang, giong app Windows. */
@Composable
fun StatusBadge(runtime: BridgeRuntime) {
    val status by runtime.status.collectAsState()
    when {
        status.connection == null -> Pill("Chưa có mã", WARN_BG, WARN_FG)
        !status.running -> Pill("Đang tắt")
        status.link == Link.CONNECTED -> Pill("Đã kết nối", OK_BG, OK_FG)
        status.link == Link.WRONG_CODE -> Pill("Sai mã", BAD_BG, BAD_FG)
        status.link == Link.OFFLINE -> Pill("Mất kết nối", BAD_BG, BAD_FG)
        else -> Pill("Đang kết nối…", WARN_BG, WARN_FG)
    }
}

@Composable
private fun StatusPill(status: String) = when (status) {
    ST_PRINTED -> Pill("Đã in", OK_BG, OK_FG)
    ST_FAILED -> Pill("Lỗi", BAD_BG, BAD_FG)
    ST_UNPRINTABLE -> Pill("Không in được", BAD_BG, BAD_FG)
    ST_PRINTING -> Pill("Đang in", WARN_BG, WARN_FG)
    else -> Pill(status)
}

@Composable
private fun Section(title: String, content: @Composable () -> Unit) {
    // Khung trang bo goc, vien manh, dat tren nen xanh nhat.
    Card(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp), shape = RoundedCornerShape(14.dp), colors = CardDefaults.cardColors(containerColor = Color.White), border = BorderStroke(1.dp, LINE)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(title, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = INK)
            content()
        }
    }
}

/** Danh sach chon don gian (khong dung API thu nghiem cua Material3). */
@Composable
private fun <T> Picker(label: String, items: List<T>, selected: T?, text: (T) -> String, onPick: (T) -> Unit, modifier: Modifier = Modifier) {
    var open by remember { mutableStateOf(false) }
    Box(modifier) {
        OutlinedButton(onClick = { open = true }, modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)) {
            Text("$label: ${selected?.let(text) ?: "—"}", maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
            Text(" ▾")
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            items.forEach { item ->
                DropdownMenuItem(text = { Text(text(item)) }, onClick = { onPick(item); open = false })
            }
        }
    }
}

// ---------------------------------------------------------------- Ket noi

/**
 * Android mac dinh "toi uu pin" moi app: khi tat man hinh hoac roi app, mang va CPU cua app bi ngat nen bridge ngung in.
 * The nay hien cho toi khi nguoi dung cho app mien toi uu pin. May Xiaomi con can bat "Tu khoi chay" trong cai dat ung dung.
 */
@Composable
fun BackgroundNotice() {
    val context = LocalContext.current
    val power = remember { context.getSystemService(android.os.PowerManager::class.java) }
    var exempt by remember { mutableStateOf(power.isIgnoringBatteryOptimizations(context.packageName)) }
    LaunchedEffect(Unit) {
        while (true) { exempt = power.isIgnoringBatteryOptimizations(context.packageName); kotlinx.coroutines.delay(1500) }
    }
    if (exempt) return
    val pkg = android.net.Uri.parse("package:${context.packageName}")
    val xiaomi = android.os.Build.MANUFACTURER.lowercase().let { it.contains("xiaomi") || it.contains("redmi") || it.contains("poco") }
    Section("Chưa được phép chạy nền") {
        Text("Android đang giới hạn pin cho app này: khi tắt màn hình hoặc chuyển sang app khác, bill và tem sẽ ngừng in.", color = BAD_FG, fontSize = 13.sp)
        if (xiaomi) Text("Máy Xiaomi/Redmi đóng băng app ngay khi app khác mở lên, trừ khi bật \"Tự khởi chạy\" cho GAM Print Bridge. Làm cả hai nút bên dưới, và cho phép thông báo của app.", fontSize = 13.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = {
                try {
                    context.startActivity(android.content.Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkg))
                } catch (_: Exception) {
                    try { context.startActivity(android.content.Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) } catch (_: Exception) {}
                }
            }) { Text("Cho phép chạy nền") }
            OutlinedButton(onClick = {
                // Xiaomi: mo thang trang "Tu khoi chay". May khac hoac khong mo duoc thi mo trang cai dat cua app.
                val autostart = android.content.Intent().setClassName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")
                try { if (xiaomi) context.startActivity(autostart) else throw IllegalStateException() } catch (_: Exception) {
                    try { context.startActivity(android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkg)) } catch (_: Exception) {}
                }
            }) { Text(if (xiaomi) "Bật Tự khởi chạy" else "Cài đặt ứng dụng") }
        }
    }
}

/** Noi dung man hinh Ket noi, khong tu cuon (de ghep vao cot cua tablet). */
@Composable
fun ConnectionContent(runtime: BridgeRuntime) {
    val context = LocalContext.current
    val status by runtime.status.collectAsState()
    val config by runtime.configStore.config.collectAsState()
    var code by remember { mutableStateOf("") }
    var editing by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    val paired = status.connection != null

    BackgroundNotice()
    Section("Kết nối GAMPOS") {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Switch(checked = status.running, onCheckedChange = { on -> if (on) BridgeService.start(context) else BridgeService.stop(context) })
            Text(if (status.running) "Đang chạy (cả khi tắt màn hình)" else "Đang tắt: bill và tem sẽ không in")
        }
        when {
            !paired -> Pill("Chưa có mã kết nối", WARN_BG, WARN_FG)
            !status.running -> Pill("Đang tắt")
            status.link == Link.CONNECTED -> Pill("Đã kết nối ${status.storeName ?: ""}", OK_BG, OK_FG)
            status.link == Link.WRONG_CODE -> Pill("Mã kết nối không đúng", BAD_BG, BAD_FG)
            status.link == Link.OFFLINE -> Pill("Mất kết nối, đang thử lại", BAD_BG, BAD_FG)
            else -> Pill("Đang kết nối…", WARN_BG, WARN_FG)
        }
        if (status.running && status.error != null) Text(status.error!!, color = BAD_FG, fontSize = 12.sp)
        if (config.kinds().isEmpty()) Text("Chưa bật máy in nào: bridge chỉ báo có mặt, không nhận phiếu.", color = WARN_FG, fontSize = 12.sp)
        if (status.pauses > 0) Text(
            "Hệ thống đã tạm dừng app ${status.pauses} lần khi chạy nền (gần nhất ${TIME.format(Date(status.lastPauseAt))}, ${status.lastPauseMs / 1000} giây). Trong lúc đó phiếu không in. Vào Cài đặt ứng dụng: Tiết kiệm pin → Không hạn chế, bật Tự khởi chạy, và khóa app trong màn hình đa nhiệm.",
            color = BAD_FG, fontSize = 13.sp,
        )
        if (status.lastPrintAt > 0) Text("Vừa in: ${status.lastPrint} lúc ${TIME.format(Date(status.lastPrintAt))}", fontSize = 13.sp)

        if (paired && !editing) {
            Text("Mã kết nối: ${status.connection}", fontSize = 13.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { editing = true; code = ""; message = "" }) { Text("Đổi mã") }
                TextButton(onClick = { runtime.clearConnection(); message = "Đã xóa mã kết nối" }) { Text("Xóa mã", color = BAD_FG) }
            }
        } else {
            Text("Chép Mã kết nối từ Admin › Thiết lập › Cửa hàng › Máy in rồi dán vào đây.", fontSize = 13.sp)
            OutlinedTextField(code, { code = it }, label = { Text("Mã kết nối") }, placeholder = { Text("https://….gampos.com/api/pc/…") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = {
                    val error = runtime.setConnection(code)
                    if (error == null) { code = ""; editing = false; message = "Đã lưu mã kết nối" } else message = error
                }) { Text("Kết nối") }
                if (editing) TextButton(onClick = { editing = false; code = ""; message = "" }) { Text("Hủy") }
            }
            if (BuildConfig.DEBUG) Text("Bản debug: nhận cả http://10.0.2.2:4200/api/pc/… của mock GAMPOS.", fontSize = 12.sp)
        }
        if (message.isNotEmpty()) Text(message, fontSize = 13.sp)

        Row(verticalAlignment = Alignment.CenterVertically) {
            Checkbox(config.settings.autoStart, { on -> runtime.configStore.updateSettings { it.copy(autoStart = on) } })
            Text("Tự bật khi mở app và khi khởi động máy", fontSize = 13.sp)
        }
        Text("Đã in: ${status.printed} · lỗi: ${status.failed} · gửi lại bỏ qua: ${status.duplicates} · chờ báo máy chủ: ${status.acksPending}", fontSize = 12.sp)
    }

    Section("Chế độ thử") {
        PRINT_MODES.forEach { mode ->
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable { runtime.configStore.updateSettings { it.copy(printMode = mode) } }) {
                RadioButton(selected = config.settings.printMode == mode, onClick = { runtime.configStore.updateSettings { it.copy(printMode = mode) } })
                Text(
                    when (mode) {
                        "real" -> "Máy in thật (gửi tới IP của máy in)"
                        "mock_tcp_9100" -> "Máy in giả trong app"
                        else -> "Không gửi, chỉ lưu file lệnh"
                    },
                )
            }
        }
        if (config.settings.printMode != "real") {
            Text("Đang ở chế độ thử: không có gì ra giấy, nhưng máy chủ vẫn được báo là đã in.", color = WARN_FG, fontSize = 12.sp)
            Text("Máy in giả: " + if (status.mockListening) "đang nghe cổng ${BridgeRuntime.MOCK_PORT}, đã nhận ${status.mockReceived}" else (status.mockError ?: "tắt"), fontSize = 12.sp)
        }
    }
}

@Composable
fun ConnectionScreen(runtime: BridgeRuntime, modifier: Modifier = Modifier) {
    Column(modifier.verticalScroll(rememberScrollState())) { ConnectionContent(runtime) }
}

// ---------------------------------------------------------------- May in

@Composable
fun PrintersContent(runtime: BridgeRuntime) {
    val scope = rememberCoroutineScope()
    val config by runtime.configStore.config.collectAsState()
    var editing by remember { mutableStateOf<Printer?>(null) }
    var adding by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }

    Section("Máy in") {
        Text("Mỗi loại phiếu dùng máy in đang bật đầu tiên của loại đó.", fontSize = 12.sp)
        if (config.printers.isEmpty()) Text("Chưa có máy in nào.")
        config.printers.forEach { p ->
            Column(Modifier.fillMaxWidth().border(1.dp, LINE, RoundedCornerShape(12.dp)).padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(p.name, fontWeight = FontWeight.Bold)
                        Text(
                            "${roleTitle(p.role)} · ${p.host}:${p.port} · ${p.protocol.uppercase()}" +
                                if (p.protocol == "escpos") "" else " · tem ${p.labelSize.width}×${p.labelSize.height} mm",
                            fontSize = 12.sp,
                        )
                        if (p.ident.isNotEmpty()) Text("Tự tìm lại khi IP đổi", fontSize = 12.sp, color = MUTE)
                    }
                    Switch(checked = p.enabled, onCheckedChange = { runtime.configStore.upsertPrinter(p.copy(enabled = it), isNew = false) })
                }
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedButton(contentPadding = PaddingValues(horizontal = 10.dp), onClick = {
                        scope.launch {
                            val r = runtime.probe(p)
                            message = when {
                                r == null -> "${p.id}: chế độ không gửi, không mở kết nối"
                                r.ok -> "${p.id}: kết nối được ${r.host}:${r.port} (${r.latencyMs} ms)"
                                else -> "${p.id}: LỖI ${r.host}:${r.port} — ${r.error}"
                            }
                            LogBus.info("bridge", "Test kết nối $message")
                        }
                    }) { Text("Test") }
                    OutlinedButton(contentPadding = PaddingValues(horizontal = 10.dp), onClick = { scope.launch { message = runtime.testPrint(p) } }) { Text("In thử") }
                    OutlinedButton(contentPadding = PaddingValues(horizontal = 10.dp), onClick = { editing = p }) { Text("Sửa") }
                    TextButton(onClick = { runtime.configStore.removePrinter(p.id) }) { Text("Xóa", color = BAD_FG) }
                }
            }
        }
        if (message.isNotEmpty()) Text(message, fontSize = 13.sp)
        Button(onClick = { adding = true }) { Text("Thêm máy in") }
    }

    if (adding || editing != null) {
        PrinterDialog(
            initial = editing,
            onDismiss = { adding = false; editing = null },
            onSave = { printer ->
                val errors = runtime.configStore.upsertPrinter(printer, isNew = editing == null)
                if (errors.isEmpty()) { adding = false; editing = null }
                errors
            },
        )
    }
}

@Composable
fun PrintersScreen(runtime: BridgeRuntime, modifier: Modifier = Modifier) {
    Column(modifier.verticalScroll(rememberScrollState())) { PrintersContent(runtime) }
}

@Composable
private fun PrinterDialog(initial: Printer?, onDismiss: () -> Unit, onSave: (Printer) -> List<String>) {
    var id by remember { mutableStateOf(initial?.id ?: "") }
    var name by remember { mutableStateOf(initial?.name ?: "") }
    var role by remember { mutableStateOf(initial?.role ?: ROLE_LABEL) }
    var host by remember { mutableStateOf(initial?.host ?: "") }
    var port by remember { mutableStateOf((initial?.port ?: 9100).toString()) }
    var protocol by remember { mutableStateOf(initial?.protocol ?: "tspl") }
    var width by remember { mutableStateOf((initial?.labelSize?.width ?: 50.0).toString()) }
    var height by remember { mutableStateOf((initial?.labelSize?.height ?: 30.0).toString()) }
    var gap by remember { mutableStateOf((initial?.gapMm ?: 2.0).toString()) }
    var dpi by remember { mutableIntStateOf(initial?.dpi ?: 203) }
    var left by remember { mutableStateOf((initial?.leftMm ?: 0.0).toString()) }
    var errors by remember { mutableStateOf<List<String>>(emptyList()) }
    var scanning by remember { mutableStateOf(false) }
    var scanned by remember { mutableStateOf<LanScan.Result?>(null) }
    val scope = rememberCoroutineScope()
    val number = KeyboardOptions(keyboardType = KeyboardType.Decimal)

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial == null) "Thêm máy in" else "Sửa máy in ${initial.id}") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedTextField(id, { id = it }, label = { Text("id") }, singleLine = true, enabled = initial == null, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(name, { name = it }, label = { Text("Tên") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Picker("In", ROLES, role, ::roleTitle, { role = it; if (initial == null) protocol = if (it == ROLE_LABEL) "tspl" else "escpos" })
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedTextField(host, { host = it }, label = { Text("Host (IP máy in)") }, singleLine = true, modifier = Modifier.weight(2f))
                    OutlinedTextField(port, { port = it }, label = { Text("Port") }, singleLine = true, keyboardOptions = number, modifier = Modifier.weight(1f))
                }
                OutlinedButton(enabled = !scanning, onClick = {
                    val p = port.toIntOrNull()?.takeIf { it in 1..65535 } ?: 9100
                    scanning = true; scanned = null
                    scope.launch {
                        scanned = try { withContext(Dispatchers.IO) { LanScan.run(p) } } catch (_: Exception) { LanScan.Result(emptyList(), emptyList(), 0) }
                        scanning = false
                    }
                }) { Text(if (scanning) "Đang quét…" else "Tìm máy in trong mạng") }
                scanned?.let { r ->
                    val nets = r.subnets.joinToString { "$it.x" }
                    Text(
                        when {
                            r.subnets.isEmpty() -> "Thiết bị chưa nối Wi-Fi hoặc mạng dây nội bộ."
                            r.found.isEmpty() -> "Không thấy thiết bị nào mở cổng này trong $nets. Kiểm tra máy in đã bật và cùng mạng."
                            else -> "Thấy ${r.found.size} thiết bị trong $nets. Chạm để chọn, lưu rồi bấm In thử để biết đúng máy."
                        },
                        fontSize = 12.sp,
                    )
                    for (ip in r.found) TextButton(onClick = { host = ip }, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp)) {
                        Text(ip + if (ip == host) "  ✓" else "", fontFamily = FontFamily.Monospace)
                    }
                }
                Picker("Giao thức", PROTOCOLS, protocol, { it.uppercase() }, { protocol = it })
                if (protocol != "escpos") {
                    Text("Khổ một con tem. Ảnh từ GAMPOS được canh giữa và thu nhỏ nếu lớn hơn tem.", fontSize = 12.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        OutlinedTextField(width, { width = it }, label = { Text("Rộng mm") }, singleLine = true, keyboardOptions = number, modifier = Modifier.weight(1f))
                        OutlinedTextField(height, { height = it }, label = { Text("Cao mm") }, singleLine = true, keyboardOptions = number, modifier = Modifier.weight(1f))
                        OutlinedTextField(gap, { gap = it }, label = { Text("Gap mm") }, singleLine = true, keyboardOptions = number, modifier = Modifier.weight(1f))
                    }
                    Picker("dpi", listOf(203, 300), dpi, { it.toString() }, { dpi = it })
                    if (protocol == "tspl") {
                        OutlinedTextField(left, { left = it }, label = { Text("Lề trái mm") }, singleLine = true, keyboardOptions = number, modifier = Modifier.fillMaxWidth())
                        Text("Để 0 nếu tem in đúng vị trí. Nếu ảnh bị lệch sang phải vì cuộn tem hẹp nằm sát một bên, nhập khoảng cách từ mép đầu in tới mép trái con tem.", fontSize = 12.sp)
                    }
                }
                errors.forEach { Text("• $it", color = BAD_FG, fontSize = 13.sp) }
            }
        },
        confirmButton = {
            Button(onClick = {
                errors = onSave(
                    Printer(
                        id = id.trim(), name = name.trim(), role = role, host = host.trim(),
                        port = port.trim().toIntOrNull() ?: -1, protocol = protocol,
                        labelSize = LabelSize(width.replace(',', '.').toDoubleOrNull() ?: 0.0, height.replace(',', '.').toDoubleOrNull() ?: 0.0),
                        gapMm = gap.replace(',', '.').toDoubleOrNull() ?: -1.0, dpi = dpi,
                        leftMm = left.replace(',', '.').toDoubleOrNull() ?: -1.0, headMm = initial?.headMm ?: 104.0,
                        enabled = initial?.enabled ?: true,
                    ),
                )
            }) { Text("Lưu") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Hủy") } },
    )
}

// ---------------------------------------------------------------- Job

private fun detailText(job: JobRecord): String {
    job.error?.let { return it }
    val d = job.detail?.let { runCatching { JSONObject(it) }.getOrNull() } ?: return ""
    val dest = if (d.has("host")) "${d.optString("host")}:${d.optInt("port")}" else "không gửi"
    return "${d.optString("protocol").uppercase()} · ${d.optInt("bytes")} byte → $dest" + if (d.optBoolean("drawer")) " · mở két" else ""
}

@Composable
fun JobsScreen(runtime: BridgeRuntime, modifier: Modifier = Modifier) {
    val scope = rememberCoroutineScope()
    val jobs by runtime.jobStore.list.collectAsState()
    var message by remember { mutableStateOf("") }
    var zoom by remember { mutableStateOf<String?>(null) }
    var confirm by remember { mutableStateOf<JobRecord?>(null) }
    val listState = rememberLazyListState()
    // Job moi nam dau danh sach: cuon len de thay.
    LaunchedEffect(jobs.firstOrNull()?.jobId) { if (jobs.isNotEmpty()) listState.scrollToItem(0) }

    Column(modifier.padding(horizontal = 12.dp, vertical = 6.dp)) {
        Text("Phiếu đã nhận (${jobs.size})", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = INK, modifier = Modifier.padding(4.dp))
        if (message.isNotEmpty()) Text(message, fontSize = 13.sp, modifier = Modifier.padding(4.dp))
        LazyColumn(state = listState, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            items(jobs, key = { it.jobId }) { job ->
                Row(
                    Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(12.dp)).border(1.dp, LINE, RoundedCornerShape(12.dp)).padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    val thumb = remember(job.jobId, job.status) {
                        val f = runtime.engine.previewFile(job.jobId)
                        if (f.exists()) BitmapFactory.decodeFile(f.path, BitmapFactory.Options().apply { inSampleSize = 4 })?.asImageBitmap() else null
                    }
                    if (thumb != null) {
                        Image(thumb, "Phiếu", Modifier.width(88.dp).heightIn(max = 110.dp).border(1.dp, LINE).clickable { zoom = job.jobId }, contentScale = ContentScale.FillWidth, alignment = Alignment.TopCenter)
                    } else {
                        Spacer(Modifier.width(88.dp))
                    }
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(if (job.kind == KIND_LABEL) "Tem dán ly · ${job.pages} tem" else "Bill · ${job.pages} trang", fontWeight = FontWeight.Bold)
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            StatusPill(job.status)
                            Text(TIME.format(Date(job.updatedAt)), fontSize = 12.sp)
                            if (job.duplicates > 0) Pill("${job.duplicates}× gửi lại", WARN_BG, WARN_FG)
                            if (job.attempts > 1) Pill("thử ${job.attempts} lần", WARN_BG, WARN_FG)
                        }
                        Text(detailText(job), fontSize = 12.sp, maxLines = 2, overflow = TextOverflow.Ellipsis, color = if (job.error != null) BAD_FG else Color.Unspecified)
                        Text("${job.jobId} · ${job.width}px", fontSize = 11.sp, color = MUTE, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    OutlinedButton(onClick = { confirm = job }, contentPadding = PaddingValues(horizontal = 10.dp)) { Text("In lại") }
                }
            }
        }
    }

    confirm?.let { job ->
        AlertDialog(
            onDismissRequest = { confirm = null },
            title = { Text("In lại phiếu này?") },
            text = { Text("In lại ngay trên máy này, không mở két. Máy chủ GAMPOS không ghi nhận lần in này.") },
            confirmButton = { Button(onClick = { confirm = null; scope.launch { message = runtime.reprint(job.jobId) } }) { Text("In lại") } },
            dismissButton = { TextButton(onClick = { confirm = null }) { Text("Hủy") } },
        )
    }

    zoom?.let { id ->
        val full = remember(id) { BitmapFactory.decodeFile(runtime.engine.previewFile(id).path)?.asImageBitmap() }
        AlertDialog(
            onDismissRequest = { zoom = null },
            confirmButton = { TextButton(onClick = { zoom = null }) { Text("Đóng") } },
            text = {
                if (full != null) Image(full, "Phiếu", Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), contentScale = ContentScale.FillWidth)
                else Text("Không đọc được ảnh phiếu")
            },
        )
    }
}

// ---------------------------------------------------------------- Log

@Composable
fun LogScreen(modifier: Modifier = Modifier) {
    val entries by LogBus.entries.collectAsState()
    val listState = rememberLazyListState()
    LaunchedEffect(entries.size) { if (entries.isNotEmpty()) listState.scrollToItem(entries.size - 1) }

    Column(modifier.padding(horizontal = 12.dp, vertical = 6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Nhật ký", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = INK, modifier = Modifier.weight(1f).padding(4.dp))
            TextButton(onClick = { LogBus.clear() }) { Text("Xóa") }
        }
        LazyColumn(state = listState, modifier = Modifier.fillMaxWidth().weight(1f).background(Color.White, RoundedCornerShape(12.dp)).border(1.dp, LINE, RoundedCornerShape(12.dp)).padding(10.dp)) {
            items(entries) { e ->
                Text(
                    "${TIME.format(Date(e.at))} [${e.scope}] ${e.message}",
                    color = when (e.level) { "error" -> BAD_FG; "warn" -> WARN_FG; else -> INK },
                    fontFamily = FontFamily.Monospace,
                    fontSize = 11.sp,
                )
            }
        }
    }
}
