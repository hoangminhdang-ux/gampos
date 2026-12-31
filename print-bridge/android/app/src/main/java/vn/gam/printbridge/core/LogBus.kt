package vn.gam.printbridge.core

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update

data class LogEntry(val at: Long, val level: String, val scope: String, val message: String)

/** Log trong bo nho cho man hinh Log (giu 300 dong gan nhat). */
object LogBus {
    private const val MAX = 300
    private val _entries = MutableStateFlow<List<LogEntry>>(emptyList())
    val entries: StateFlow<List<LogEntry>> = _entries

    private fun write(level: String, scope: String, message: String) {
        val entry = LogEntry(System.currentTimeMillis(), level, scope, message)
        _entries.update { (it + entry).takeLast(MAX) }
        println("[$scope] ${level.uppercase()} $message")
    }

    fun info(scope: String, message: String) = write("info", scope, message)
    fun warn(scope: String, message: String) = write("warn", scope, message)
    fun error(scope: String, message: String) = write("error", scope, message)
    fun clear() { _entries.value = emptyList() }
}
