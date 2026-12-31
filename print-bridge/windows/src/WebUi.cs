// Trang cấu hình: máy chủ HTTP tối giản trên 127.0.0.1, không mở ra mạng. Giao diện là một file HTML nhúng trong exe.
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

class WebUi {
  class Req { public string Method, Path, Body = ""; public Dictionary<string, string> Headers = new Dictionary<string, string>(); }
  class Res { public int Status = 200; public string Type = "application/json; charset=utf-8"; public byte[] Body = new byte[0]; }
  class HttpError : Exception { public int Status; public HttpError(int status, string m) : base(m) { Status = status; } }

  readonly Bridge bridge; readonly int port; TcpListener listener; volatile bool stop;
  public int Port { get { return port; } }
  public WebUi(Bridge bridge, int port) { this.bridge = bridge; this.port = port; }

  public bool Start() {
    try { listener = new TcpListener(IPAddress.Loopback, port); listener.Start(); }
    catch (SocketException e) { Log.Error("ui", "Không mở được trang cấu hình ở cổng " + port + " (" + e.SocketErrorCode + "); bridge vẫn in bình thường"); return false; }
    new Thread(Accept) { IsBackground = true, Name = "ui" }.Start();
    Log.Info("ui", "Trang cấu hình: http://127.0.0.1:" + port + "/");
    return true;
  }
  public void Stop() { stop = true; try { if (listener != null) listener.Stop(); } catch { } }

  void Accept() {
    while (!stop) {
      TcpClient c;
      try { c = listener.AcceptTcpClient(); } catch { if (stop) return; Thread.Sleep(100); continue; }
      ThreadPool.QueueUserWorkItem(delegate { try { Serve(c); } catch { } finally { try { c.Close(); } catch { } } });
    }
  }

  void Serve(TcpClient c) {
    c.ReceiveTimeout = 5000; c.SendTimeout = 10000;
    var s = c.GetStream();
    var req = Read(s); if (req == null) return;
    Res res;
    try { res = Route(req); }
    catch (HttpError e) { res = Json(e.Status, Err(e.Message)); }
    catch (Exception e) { res = Json(500, Err(ConnectionUrl.Scrub(e.Message, bridge.Cfg.Connection))); }
    var head = "HTTP/1.1 " + res.Status + " " + (res.Status == 200 ? "OK" : "Error") + "\r\nContent-Type: " + res.Type + "\r\nContent-Length: " + res.Body.Length +
      "\r\nConnection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\nReferrer-Policy: no-referrer\r\n" +
      "Content-Security-Policy: default-src 'none'; img-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'\r\n\r\n";
    var hb = Encoding.ASCII.GetBytes(head);
    s.Write(hb, 0, hb.Length); s.Write(res.Body, 0, res.Body.Length); s.Flush();
  }

  static Req Read(NetworkStream s) {
    var buf = new MemoryStream(); var tmp = new byte[8192]; int end = -1;
    while (end < 0) {
      if (buf.Length > 32768) return null;
      int n = s.Read(tmp, 0, tmp.Length); if (n <= 0) return null;
      buf.Write(tmp, 0, n);
      var b = buf.GetBuffer();
      for (int i = 3; i < buf.Length; i++) if (b[i] == 10 && b[i - 1] == 13 && b[i - 2] == 10 && b[i - 3] == 13) { end = i + 1; break; }
    }
    var all = buf.ToArray();
    var lines = Encoding.ASCII.GetString(all, 0, end).Split(new[] { "\r\n" }, StringSplitOptions.RemoveEmptyEntries);
    var first = lines[0].Split(' '); if (first.Length < 2) return null;
    var req = new Req { Method = first[0].ToUpperInvariant(), Path = first[1].Split('?')[0] };
    for (int i = 1; i < lines.Length; i++) { int at = lines[i].IndexOf(':'); if (at > 0) req.Headers[lines[i].Substring(0, at).Trim().ToLowerInvariant()] = lines[i].Substring(at + 1).Trim(); }
    int len = 0; string cl; if (req.Headers.TryGetValue("content-length", out cl)) int.TryParse(cl, out len);
    if (len < 0 || len > 1 << 20) return null;
    var body = new MemoryStream(); body.Write(all, end, all.Length - end);
    while (body.Length < len) { int n = s.Read(tmp, 0, tmp.Length); if (n <= 0) return null; body.Write(tmp, 0, n); }
    req.Body = Encoding.UTF8.GetString(body.ToArray(), 0, len);
    return req;
  }

  static Dictionary<string, object> Err(string m) { var d = new Dictionary<string, object>(); d["error"] = m; return d; }
  static Dictionary<string, object> Ok() { var d = new Dictionary<string, object>(); d["ok"] = true; return d; }
  static Res Json(int status, object o) { return new Res { Status = status, Body = Encoding.UTF8.GetBytes(J.Write(o)) }; }

  Res Route(Req q) {
    // Chỉ nhận yêu cầu gửi tới đúng địa chỉ nội bộ: chặn trang web khác trỏ tên miền về 127.0.0.1 (DNS rebinding).
    string host; q.Headers.TryGetValue("host", out host);
    if (host != "127.0.0.1:" + port && host != "localhost:" + port) throw new HttpError(403, "Chỉ mở trang này tại http://127.0.0.1:" + port + "/");
    if (q.Method != "GET") {
      // Chặn trang web khác gọi lén (CSRF): phải cùng nguồn và có header riêng mà form/thẻ ảnh của trang lạ không gửi được.
      string origin, mark; q.Headers.TryGetValue("origin", out origin); q.Headers.TryGetValue("x-print-bridge", out mark);
      if ((origin != null && origin != "http://" + host) || mark != "1") throw new HttpError(403, "Yêu cầu không hợp lệ");
    }
    var cfg = bridge.Cfg.Current; Match m;

    if (q.Method == "GET" && q.Path == "/") return new Res { Type = "text/html; charset=utf-8", Body = Resource("ui.html") };
    if (q.Method == "GET" && q.Path == "/api/state") return Json(200, bridge.State());
    if (q.Method == "GET" && q.Path == "/api/windows-printers") { var d = new Dictionary<string, object>(); d["printers"] = J.Strings(Spool.List()); return Json(200, d); }
    if (q.Method == "GET" && (m = Regex.Match(q.Path, "^/api/jobs/([A-Za-z0-9_-]{1,128})/preview$")).Success) {
      var f = bridge.Engine.PreviewFile(m.Groups[1].Value);
      if (!File.Exists(f)) throw new HttpError(404, "không có ảnh xem trước");
      return new Res { Type = "image/bmp", Body = File.ReadAllBytes(f) };
    }

    var body = q.Method == "POST" && q.Body.Trim() != "" ? J.Obj(J.Parse(q.Body)) : null;
    if (q.Method == "POST" && q.Path == "/api/connection") {
      string error; var url = ConnectionUrl.Parse(J.Str(body, "code"), bridge.Dev, out error);
      if (url == null) throw new HttpError(400, error);
      bridge.Cfg.SetConnection(url); bridge.Engine.Reset(); bridge.Wake();
      Log.Info("cloud", "Đã lưu mã kết nối mới (" + ConnectionUrl.Redact(url) + ")");
      return Json(200, Ok());
    }
    if (q.Method == "DELETE" && q.Path == "/api/connection") {
      bridge.Cfg.SetConnection(null); bridge.Engine.Reset(); bridge.Wake();
      Log.Info("cloud", "Đã xoá mã kết nối"); return Json(200, Ok());
    }
    if (q.Method == "POST" && q.Path == "/api/scan") {
      int scanPort = J.Int(body, "port", 9100); if (scanPort < 1 || scanPort > 65535) throw new HttpError(400, "port không hợp lệ");
      try { return Json(200, Scan.Run(cfg, scanPort)); } catch (Exception e) { throw new HttpError(409, e.Message); }
    }
    if (q.Method == "POST" && q.Path == "/api/settings") {
      var mode = J.Str(body, "print_mode"); if (mode != "real" && mode != "dry_run") throw new HttpError(400, "chế độ in không hợp lệ");
      bridge.Cfg.Save(cfg.With(c => c.PrintMode = mode));
      Log.Info("config", "Chế độ in: " + (mode == "real" ? "máy in thật" : "chạy thử, không gửi tới máy in")); return Json(200, Ok());
    }
    if (q.Method == "POST" && q.Path == "/api/printers") {
      if (body == null) throw new HttpError(400, "thiếu dữ liệu");
      var p = Printer.FromDict(body);
      if (p.Id == "") { string stem = p.Role == Printer.LABEL ? "tem-" : "bill-"; int n = 1; while (cfg.Find(stem + n.ToString("00")) != null) n++; p.Id = stem + n.ToString("00"); }
      var errors = p.Validate(); if (errors.Count > 0) throw new HttpError(400, string.Join("; ", errors.ToArray()));
      // Nhận diện do bridge tự ghi, không nhận từ trang cấu hình. Người dùng đổi host thì coi như máy in khác: ghi nhận lại.
      var old = cfg.Find(p.Id); p.Ident = old != null && p.Transport == "tcp" && old.Transport == "tcp" && old.Host == p.Host ? old.Ident : "";
      bridge.Cfg.Save(cfg.With(c => { int i = c.Printers.FindIndex(x => x.Id == p.Id); if (i >= 0) c.Printers[i] = p; else c.Printers.Add(p); }));
      Log.Info("config", "Đã lưu máy in " + p.Name + " (" + p.Protocol + " → " + p.Target + ")"); bridge.Wake();
      return Json(200, p.ToDict());
    }
    if ((m = Regex.Match(q.Path, "^/api/printers/([A-Za-z0-9_-]{1,64})(/test)?$")).Success) {
      var p = cfg.Find(m.Groups[1].Value); if (p == null) throw new HttpError(404, "không tìm thấy máy in");
      if (q.Method == "DELETE" && !m.Groups[2].Success) {
        bridge.Cfg.Save(cfg.With(c => c.Printers.RemoveAll(x => x.Id == p.Id)));
        Log.Info("config", "Đã xoá máy in " + p.Name); return Json(200, Ok());
      }
      if (q.Method == "POST" && m.Groups[2].Success) {
        int w = 384, h; if (p.Role == Printer.LABEL) { Encoder.LabelDots(p, out w, out h); w = Math.Min(w, 576); }
        try {
          var detail = bridge.Engine.Deliver(cfg, p, new List<Mono> { Gdi.Sample(w, Printer.KindTitle(p.Kind)) }, false, null);
          Log.Info("print", "In thử " + p.Name + " → " + p.Target + (cfg.PrintMode == "dry_run" ? " (chạy thử, không gửi)" : "") + ": " + detail["bytes"] + " byte");
          return Json(200, detail);
        } catch (Exception e) { Log.Error("print", "In thử " + p.Name + " thất bại: " + e.Message); throw new HttpError(502, e.Message); }
      }
    }
    if (q.Method == "POST" && (m = Regex.Match(q.Path, "^/api/jobs/([A-Za-z0-9_-]{1,128})/reprint$")).Success) {
      try { bridge.Engine.Reprint(m.Groups[1].Value); } catch (Exception e) { throw new HttpError(502, e.Message); }
      return Json(200, Ok());
    }
    throw new HttpError(404, "không có trang này");
  }

  static byte[] Resource(string name) {
    using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name)) { var m = new MemoryStream(); s.CopyTo(m); return m.ToArray(); }
  }
}
