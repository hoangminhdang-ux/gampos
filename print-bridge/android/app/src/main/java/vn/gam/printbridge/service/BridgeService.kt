package vn.gam.printbridge.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.net.wifi.WifiManager
import android.os.IBinder
import android.os.PowerManager
import vn.gam.printbridge.core.LogBus
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import vn.gam.printbridge.App
import vn.gam.printbridge.R
import vn.gam.printbridge.ui.MainActivity

/**
 * Foreground service giu bridge song khi app o nen: ket noi Cloud Print + hang doi in.
 * Khong co service nay Android se ngat ket noi khi man hinh tat.
 */
class BridgeService : Service() {
    companion object {
        private const val CHANNEL_ID = "bridge"
        private const val NOTIFICATION_ID = 1

        fun start(context: Context) {
            ContextCompat.startForegroundService(context, Intent(context, BridgeService::class.java))
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, BridgeService::class.java))
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE else 0
        ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(), type)
        holdAwake()
        (application as App).runtime.start()
        return START_STICKY
    }

    override fun onDestroy() {
        (application as App).runtime.stop()
        try { if (cpu?.isHeld == true) cpu?.release() } catch (_: Exception) {}
        try { if (wifi?.isHeld == true) wifi?.release() } catch (_: Exception) {}
        cpu = null; wifi = null
        super.onDestroy()
    }

    private var cpu: PowerManager.WakeLock? = null
    private var wifi: WifiManager.WifiLock? = null

    /**
     * Foreground service chi giu tien trinh song. Khi tat man hinh CPU van ngu va Wi-Fi ha cong suat,
     * nen vong poll 2 giay dung lai va bill khong in cho toi khi mo may. Hai khoa nay giu CPU va Wi-Fi thuc suot luc bridge chay.
     */
    private fun holdAwake() {
        try {
            if (cpu == null) cpu = getSystemService(PowerManager::class.java)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "printbridge:poll").apply { setReferenceCounted(false) }
            if (cpu?.isHeld != true) cpu?.acquire()
            @Suppress("DEPRECATION")
            if (wifi == null) wifi = applicationContext.getSystemService(WifiManager::class.java)
                .createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "printbridge:wifi").apply { setReferenceCounted(false) }
            if (wifi?.isHeld != true) wifi?.acquire()
        } catch (e: Exception) {
            LogBus.warn("bridge", "Không giữ được máy thức khi tắt màn hình: ${e.javaClass.simpleName}")
        }
    }

    private fun buildNotification(): Notification {
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel(CHANNEL_ID, "Print Bridge", NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_print)
            .setContentTitle("Print Bridge đang chạy")
            .setContentText("Đang chờ bill và tem từ GAMPOS")
            .setContentIntent(open)
            .setOngoing(true)
            .build()
    }
}
