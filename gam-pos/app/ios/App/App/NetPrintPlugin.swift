// Gửi byte ESC/POS tới máy in bill trong Wi‑Fi quán qua TCP (cổng 9100). Cashier gọi NetPrint.send({ host, port, data: base64 })
import Foundation
import Capacitor
import Network

@objc(NetPrintPlugin)
public class NetPrintPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NetPrintPlugin"
    public let jsName = "NetPrint"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "send", returnType: CAPPluginReturnPromise)]

    @objc func send(_ call: CAPPluginCall) {
        guard let host = call.getString("host"), !host.isEmpty, let b64 = call.getString("data"), let bytes = Data(base64Encoded: b64) else { call.reject("Thiếu host hoặc data"); return }
        let port = NWEndpoint.Port(rawValue: UInt16(call.getInt("port") ?? 9100)) ?? 9100
        let conn = NWConnection(host: NWEndpoint.Host(host), port: port, using: .tcp)
        var done = false
        let finish: (String?) -> Void = { err in
            if done { return }; done = true; conn.cancel()
            if let e = err { call.reject(e) } else { call.resolve() }
        }
        DispatchQueue.global().asyncAfter(deadline: .now() + 8) { finish("Không kết nối được tới máy in (quá 8 giây)") }
        conn.stateUpdateHandler = { state in
            switch state {
            case .ready:
                conn.send(content: bytes, completion: .contentProcessed { e in
                    if let e = e { finish("Gửi tới máy in lỗi: \(e.localizedDescription)") } else { DispatchQueue.global().asyncAfter(deadline: .now() + 0.3) { finish(nil) } }
                })
            case .failed(let e): finish("Không kết nối được tới máy in: \(e.localizedDescription)")
            case .waiting(let e): finish("Máy in không trả lời: \(e.localizedDescription)")
            default: break
            }
        }
        conn.start(queue: .global())
    }
}
