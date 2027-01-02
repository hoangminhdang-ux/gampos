package vn.gam.printbridge.data

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONObject
import vn.gam.printbridge.core.LogBus
import vn.gam.printbridge.model.Config
import vn.gam.printbridge.model.Printer
import vn.gam.printbridge.model.Settings
import java.io.File

/** Cau hinh may in + settings, luu trong printers.json cua app. Thay doi co hieu luc ngay. */
class ConfigStore(private val file: File) {
    private val _config = MutableStateFlow(load())
    val config: StateFlow<Config> = _config
    val current: Config get() = _config.value

    private fun load(): Config {
        if (!file.exists()) return Config()
        return try {
            Config.fromJson(JSONObject(file.readText()))
        } catch (e: Exception) {
            LogBus.error("config", "Không đọc được ${file.name}, dùng cấu hình mặc định: ${e.message}")
            Config()
        }
    }

    @Synchronized
    private fun save(next: Config) {
        _config.value = next
        try {
            val tmp = File(file.parentFile, file.name + ".tmp")
            tmp.writeText(next.toJson().toString(2))
            if (!tmp.renameTo(file)) { file.writeText(next.toJson().toString(2)); tmp.delete() }
        } catch (e: Exception) {
            LogBus.error("config", "Không ghi được ${file.name}: ${e.message}")
        }
    }

    /** Tra ve danh sach loi; rong = da luu. */
    fun upsertPrinter(printer: Printer, isNew: Boolean): List<String> {
        val errors = printer.validate().toMutableList()
        val exists = current.printer(printer.id) != null
        if (isNew && exists) errors += "id \"${printer.id}\" đã tồn tại"
        if (errors.isNotEmpty()) return errors
        // Nhan dien do bridge tu ghi, khong den tu man hinh sua. Nguoi dung doi host thi coi nhu may in khac: ghi nhan lai.
        val old = current.printer(printer.id)
        val printer = printer.copy(ident = if (old != null && old.host == printer.host) old.ident else "")
        val list = if (exists) current.printers.map { if (it.id == printer.id) printer else it } else current.printers + printer
        save(current.copy(printers = list))
        LogBus.info("config", "${if (exists) "Cập nhật" else "Thêm"} máy in ${printer.id} (${printer.host}:${printer.port}, ${printer.protocol})")
        return emptyList()
    }

    /** Luong in tu cap nhat mot may in (IP moi, nhan dien). Khong kiem tra lai va khong ghi log cau hinh. */
    @Synchronized
    fun patchPrinter(id: String, change: (Printer) -> Printer) {
        if (current.printer(id) == null) return
        save(current.copy(printers = current.printers.map { if (it.id == id) change(it) else it }))
    }

    fun removePrinter(id: String) {
        save(current.copy(printers = current.printers.filterNot { it.id == id }))
        LogBus.info("config", "Xóa máy in $id")
    }

    fun updateSettings(transform: (Settings) -> Settings) {
        val next = transform(current.settings)
        save(current.copy(settings = next))
        LogBus.info("config", "Cập nhật settings: print_mode=${next.printMode}, tự bật=${next.autoStart}")
    }
}
