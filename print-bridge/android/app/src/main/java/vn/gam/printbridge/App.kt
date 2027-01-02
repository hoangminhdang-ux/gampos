package vn.gam.printbridge

import android.app.Application

class App : Application() {
    lateinit var runtime: BridgeRuntime
        private set

    override fun onCreate() {
        super.onCreate()
        runtime = BridgeRuntime(this)
    }
}
