package vn.gam.printbridge.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import vn.gam.printbridge.App
import vn.gam.printbridge.core.LogBus

/**
 * Tu bat bridge khi thiet bi khoi dong xong (neu bat "Tu bat").
 * Android chi gui BOOT_COMPLETED cho app da duoc mo it nhat mot lan sau khi cai.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
        val runtime = (context.applicationContext as App).runtime
        if (!runtime.configStore.current.settings.autoStart) return
        LogBus.info("bridge", "Thiết bị khởi động xong: tự bật bridge")
        try {
            BridgeService.start(context)
        } catch (e: Exception) {
            // Mot so ban Android/hang may chan khoi dong service luc boot.
            LogBus.error("bridge", "Không tự bật được bridge lúc khởi động máy: ${e.message}")
        }
    }
}
