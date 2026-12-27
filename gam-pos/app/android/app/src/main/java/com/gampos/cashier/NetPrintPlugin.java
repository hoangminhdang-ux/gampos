package com.gampos.cashier;

// Gửi byte ESC/POS tới máy in bill trong Wi‑Fi quán qua TCP (cổng 9100). Cashier gọi NetPrint.send({ host, port, data: base64 })
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;

@CapacitorPlugin(name = "NetPrint")
public class NetPrintPlugin extends Plugin {
    @PluginMethod
    public void send(PluginCall call) {
        String host = call.getString("host", "");
        int port = call.getInt("port", 9100);
        String data = call.getString("data", "");
        if (host.isEmpty() || data.isEmpty()) { call.reject("Thiếu host hoặc data"); return; }
        new Thread(() -> {
            try (Socket s = new Socket()) {
                s.connect(new InetSocketAddress(host, port), 8000);
                s.setSoTimeout(8000);
                OutputStream out = s.getOutputStream();
                out.write(Base64.decode(data, Base64.DEFAULT));
                out.flush();
                try { Thread.sleep(300); } catch (InterruptedException ignored) {}
                call.resolve(new JSObject());
            } catch (Exception e) {
                call.reject("Không kết nối được tới máy in: " + e.getMessage());
            }
        }).start();
    }
}
