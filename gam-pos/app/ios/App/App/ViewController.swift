import UIKit
import Capacitor

// Màn hình chính: WebView của Capacitor, đăng ký thêm plugin NetPrint (in bill qua Wi‑Fi)
class ViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(NetPrintPlugin())
    }
}
