// Giao thức GAM Print: POST <mã kết nối> với {want, ok, bad}; nhận {store, jobs}.
// Mỗi lần poll: báo kết quả lần trước, nhận tối đa 5 job, in lần lượt, rồi hẹn lần poll kế.
// Id job là khoá chống trùng: job đã in xong mà máy chủ đưa lại (ACK bị mất) thì trả "ok", không in.
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

class HttpResult { public int Status; public string Body; }
/// POST JSON, trả về mã HTTP + thân. Ném exception khi lỗi mạng.
interface IPollHttp { HttpResult Post(string url, string body); }

class GamposHttp : IPollHttp {
  public const string VERSION = "0.1.0";
  public GamposHttp() {
    ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; // TLS 1.2
    ServicePointManager.Expect100Continue = false;
  }
  public HttpResult Post(string url, string body) {
    var q = (HttpWebRequest)WebRequest.Create(url);
    q.Method = "POST"; q.ContentType = "application/json"; q.Timeout = q.ReadWriteTimeout = 15000; q.UserAgent = "GAM Print Bridge Windows/" + VERSION;
    q.AllowAutoRedirect = false; q.AutomaticDecompression = DecompressionMethods.GZip;
    var b = Encoding.UTF8.GetBytes(body);
    using (var s = q.GetRequestStream()) s.Write(b, 0, b.Length);
    try {
      using (var a = (HttpWebResponse)q.GetResponse()) using (var s = new StreamReader(a.GetResponseStream(), Encoding.UTF8))
        return new HttpResult { Status = (int)a.StatusCode, Body = s.ReadToEnd() };
    } catch (WebException e) {
      var h = e.Response as HttpWebResponse; if (h == null) throw;
      using (h) return new HttpResult { Status = (int)h.StatusCode, Body = "" };
    }
  }
}

class BadJob : Exception { public BadJob(string m) : base(m) { } }

/// Một job GAMPOS: mỗi trang là một lần cắt giấy (bill, phiếu bếp) hoặc một con tem.
class PrintJob {
  public string Id, Kind; public bool Drawer; public List<Mono> Pages = new List<Mono>();

  /// pages = [[widthPx, [[heightPx, base64], ...]], ...]; các dải ghép dọc thành một trang.
  public static PrintJob Parse(Dictionary<string, object> o) {
    var arr = J.Arr(J.Get(o, "pages"));
    if (arr == null || arr.Length == 0) throw new BadJob("job không có trang nào");
    var job = new PrintJob { Id = J.Str(o, "id"), Kind = J.Str(o, "kind"), Drawer = J.Bool(o, "drawer", false) };
    for (int i = 0; i < arr.Length; i++) {
      string bad = "trang " + (i + 1) + " sai định dạng";
      var p = J.Arr(arr[i]); if (p == null || p.Length < 2) throw new BadJob(bad);
      int width = J.Int(p[0], 0);
      if (width != 280 && width != 384 && width != 576) throw new BadJob("khổ " + width + "px không được hỗ trợ (chỉ 280, 384, 576)");
      var bands = J.Arr(p[1]); if (bands == null) throw new BadJob(bad);
      var parts = new List<byte[]>(); int height = 0;
      foreach (var x in bands) {
        var band = J.Arr(x); if (band == null || band.Length < 2 || !(band[1] is string)) throw new BadJob(bad);
        int h = J.Int(band[0], 0); byte[] data;
        try { data = Convert.FromBase64String((string)band[1]); } catch (FormatException) { throw new BadJob("trang " + (i + 1) + ": base64 hỏng"); }
        if (h <= 0 || data.Length != h * width / 8) throw new BadJob("trang " + (i + 1) + ": dữ liệu ảnh không khớp kích thước");
        parts.Add(data); height += h;
      }
      if (height == 0) throw new BadJob("trang " + (i + 1) + " rỗng");
      var bits = new byte[height * width / 8]; int at = 0;
      foreach (var part in parts) { Buffer.BlockCopy(part, 0, bits, at, part.Length); at += part.Length; }
      job.Pages.Add(new Mono(width, height, bits));
    }
    return job;
  }
}

class Counters { public int Polls, Printed, Failed, Duplicates, Unprintable, Sends; }

class PollEngine {
  public const int IDLE_MS = 2000, AFTER_PRINT_MS = 50, ERROR_MS = 4000, MAX_ERROR_MS = 10000, MAX_PRINTER_RETRY_MS = 30000;
  /// Mỗi máy in: quét tìm lại IP nhiều nhất một lần mỗi phút; hỏi nhận diện thất bại thì 10 phút sau mới hỏi lại.
  public const int RELOCATE_EVERY_MS = 60000, LEARN_EVERY_MS = 600000;
  public const string NO_CODE = "no_code", CONNECTING = "connecting", CONNECTED = "connected", WRONG_CODE = "wrong_code", OFFLINE = "offline";

  readonly Func<Config> config; readonly Func<string> connection; readonly JobStore store; readonly IOutput output; readonly IPollHttp http;
  readonly string jobsDir; readonly Func<long> now;
  public readonly Counters Counters = new Counters();
  /// Một máy in không nhận hai lệnh cùng lúc: in job, in thử và in lại đều qua khoá này.
  public readonly object PrintGate = new object();

  public volatile string Link = NO_CODE, StoreName, Error, LastPrint;
  public long LastPrintAt;
  /// Tìm lại máy in LAN khi IP đổi. null = tắt (test). Patch(id, sửa): cập nhật một máy in trong cấu hình đã lưu.
  public ILocator Locator; public Action<string, Action<Printer>> Patch;
  readonly Dictionary<string, long> relocateAt = new Dictionary<string, long>(), learnAt = new Dictionary<string, long>();
  int netFailures; readonly Dictionary<string, int> printerFailures = new Dictionary<string, int>(); readonly Dictionary<string, long> retryAt = new Dictionary<string, long>();

  public PollEngine(Func<Config> config, Func<string> connection, JobStore store, IOutput output, IPollHttp http, string jobsDir, Func<long> now = null) {
    this.config = config; this.connection = connection; this.store = store; this.output = output; this.http = http; this.jobsDir = jobsDir; this.now = now ?? Clock.Now;
    store.Evicted = id => { try { Directory.Delete(JobDir(id), true); } catch { } };
    Reset();
  }

  public string JobDir(string id) { return Path.Combine(jobsDir, Regex.Replace(id, "[^a-zA-Z0-9_-]", "_")); }
  public string PreviewFile(string id) { return Path.Combine(JobDir(id), "preview.bmp"); }
  public string PayloadFile(string id) { return Path.Combine(JobDir(id), "payload.bin"); }

  /// Lệnh in và ảnh xem trước của một job giữ tối đa chừng này ngày (job vẫn còn trong danh sách, chỉ không in lại tại chỗ được nữa).
  public const int JOB_FILES_DAYS = 30;

  /// Dọn thư mục jobs: xoá thư mục không thuộc job nào trong danh sách (sót lại sau khi bridge bị tắt đột ngột) và file của job quá JOB_FILES_DAYS ngày.
  /// Gọi lúc khởi động và mỗi ngày một lần. Trả về số thư mục đã xoá.
  public int Sweep() {
    int gone = 0;
    try {
      if (!Directory.Exists(jobsDir)) return 0;
      var keep = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
      foreach (var id in store.Ids()) keep.Add(Path.GetFileName(JobDir(id)));
      var limit = Clock.Epoch.AddMilliseconds(now()).AddDays(-JOB_FILES_DAYS);
      foreach (var d in new DirectoryInfo(jobsDir).GetDirectories()) {
        if (keep.Contains(d.Name) && d.LastWriteTimeUtc >= limit) continue;
        try { d.Delete(true); gone++; } catch { }
      }
    } catch { }
    return gone;
  }

  /// Gọi khi đổi mã kết nối.
  public void Reset() {
    lock (PrintGate) {
      Link = connection() == null ? NO_CODE : CONNECTING; StoreName = null; Error = null; netFailures = 0;
      printerFailures.Clear(); retryAt.Clear();
    }
  }

  void SetLink(string next, string message) {
    if (next != Link || message != Error) {
      if (next == CONNECTED) Log.Info("cloud", "Đã kết nối " + StoreName + " (" + ConnectionUrl.Redact(connection()) + ")");
      else if (next == WRONG_CODE) Log.Error("cloud", "Mã kết nối không đúng (HTTP 404)");
      else if (next == OFFLINE) Log.Warn("cloud", "Mất kết nối: " + message);
    }
    Link = next; Error = message;
  }
  int NetError(string message) { SetLink(OFFLINE, message); return Math.Min(MAX_ERROR_MS, ERROR_MS + 2000 * netFailures++); }

  /// Một vòng poll. Trả về số mili giây chờ tới lần poll kế tiếp.
  public int PollOnce() {
    var url = connection();
    if (url == null) { SetLink(NO_CODE, null); return 1000; }
    var cfg = config(); long t = now();
    // Máy in vừa lỗi: tạm không xin loại phiếu đó, tránh in-lỗi-in-lỗi mỗi 2 giây.
    var want = new List<object>();
    lock (PrintGate) foreach (var k in cfg.Kinds()) { long at; if (!retryAt.TryGetValue(k, out at) || at <= t) want.Add(k); }
    List<string> ok, bad; store.Acks(out ok, out bad);
    var req = new Dictionary<string, object>(); req["want"] = want; req["ok"] = J.Strings(ok); req["bad"] = J.Strings(bad);
    Interlocked.Increment(ref Counters.Polls);

    HttpResult res;
    try { res = http.Post(url, J.Write(req)); } catch (Exception e) { return NetError(ConnectionUrl.Scrub(e.Message, url)); }
    if (res.Status == 404) { SetLink(WRONG_CODE, "Mã kết nối không đúng, chép lại từ Admin"); return MAX_ERROR_MS; }
    if (res.Status == 400) { store.ClearAcks(ok, bad); return NetError("Máy chủ từ chối yêu cầu (HTTP 400)"); } // bỏ danh sách id bị từ chối để không kẹt mãi
    if (res.Status < 200 || res.Status > 299) return NetError("HTTP " + res.Status);
    Dictionary<string, object> json = null;
    try { json = J.Obj(J.Parse(res.Body)); } catch { }
    if (json == null) return NetError("Phản hồi của máy chủ không hợp lệ");

    store.ClearAcks(ok, bad);
    netFailures = 0;
    var name = J.Str(json, "store"); StoreName = name.Trim() == "" ? null : name;
    SetLink(CONNECTED, null);

    bool printed = false;
    foreach (var x in J.Arr(J.Get(json, "jobs")) ?? new object[0]) { var j = J.Obj(x); if (j != null && Handle(j, cfg)) printed = true; }
    return printed || store.PendingAcks > 50 ? AFTER_PRINT_MS : IDLE_MS;
  }

  /// Trả về true nếu vừa in xong một job.
  bool Handle(Dictionary<string, object> j, Config cfg) {
    cfg = config(); // job trước trong cùng lần poll có thể vừa cập nhật IP máy in
    var id = J.Str(j, "id"); if (id.Trim() == "") return false;
    var kind = J.Str(j, "kind"); var title = Printer.KindTitle(kind).ToLower();
    var known = store.Get(id);
    if (known != null && known.Done) {
      store.Duplicate(id); Interlocked.Increment(ref Counters.Duplicates);
      Log.Warn("print", "Máy chủ gửi lại job " + id + " đã in xong: báo ok, không in lại");
      return false;
    }
    PrintJob job;
    try { job = PrintJob.Parse(j); } catch (BadJob e) {
      store.Begin(id, kind, J.Bool(j, "drawer", false), 0, 0);
      // Không thể in được: trả "ok" để máy chủ không đưa lại mỗi lần poll cho tới khi hết hạn.
      store.Complete(id, JobRecord.UNPRINTABLE, true, null, "Không in được: " + e.Message);
      Interlocked.Increment(ref Counters.Unprintable);
      Log.Error("print", "Job " + id + " không in được (" + e.Message + "); đã báo ok để máy chủ không gửi lại");
      return false;
    }
    store.Begin(id, kind, job.Drawer, job.Pages.Count, job.Pages[0].Width);
    try {
      var printer = cfg.PrinterFor(kind);
      if (printer == null) throw new Exception("Chưa bật máy in cho " + title);
      Directory.CreateDirectory(JobDir(id));
      try { File.WriteAllBytes(PreviewFile(id), Encoder.Bmp(job.Pages[0])); } catch { } // ảnh xem trước không quan trọng
      var detail = Deliver(cfg, printer, job.Pages, job.Drawer, PayloadFile(id));
      store.Complete(id, JobRecord.PRINTED, true, detail);
      Interlocked.Increment(ref Counters.Printed);
      lock (PrintGate) { printerFailures.Remove(kind); retryAt.Remove(kind); }
      LastPrint = Printer.KindTitle(kind); LastPrintAt = now();
      Log.Info("print", "Đã in " + title + " " + id + ": " + job.Pages.Count + " trang, " + detail["bytes"] + " byte " + ((string)detail["protocol"]).ToUpper() + " → " + printer.Target + ((bool)detail["drawer"] ? ", mở két" : ""));
      return true;
    } catch (Exception e) {
      store.Complete(id, JobRecord.FAILED, false, null, e.Message);
      Interlocked.Increment(ref Counters.Failed);
      int n, wait;
      lock (PrintGate) {
        printerFailures.TryGetValue(kind, out n); printerFailures[kind] = ++n;
        wait = Math.Min(MAX_PRINTER_RETRY_MS, 2000 << Math.Min(n - 1, 4));
        retryAt[kind] = now() + wait;
      }
      Log.Error("print", "In thất bại " + title + " " + id + ": " + e.Message + "; thử lại sau " + (wait / 1000) + " giây");
      return false;
    }
  }

  /// Tạo lệnh và gửi tới máy in theo print_mode hiện tại. Ném exception nếu lỗi. payloadFile: nơi lưu lệnh thô để in lại (có thể null).
  public Dictionary<string, object> Deliver(Config cfg, Printer printer, List<Mono> pages, bool drawer, string payloadFile) {
    var d = new Dictionary<string, object>();
    d["mode"] = cfg.PrintMode; d["printer"] = printer.Id; d["target"] = printer.Target; d["pages"] = pages.Count;
    var watch = System.Diagnostics.Stopwatch.StartNew();
    if (printer.Protocol == "driver") {
      d["protocol"] = "driver"; d["bytes"] = 0; d["drawer"] = drawer;
      if (cfg.PrintMode != "dry_run") lock (PrintGate) { output.Driver(printer, pages, drawer); Interlocked.Increment(ref Counters.Sends); }
    } else {
      var enc = Encoder.Encode(pages, printer);
      bool open = drawer && printer.Protocol == "escpos";
      var data = enc.Data;
      if (open) { data = new byte[2 + 5 + enc.Data.Length]; Buffer.BlockCopy(Encoder.INIT, 0, data, 0, 2); Buffer.BlockCopy(Encoder.DRAWER, 0, data, 2, 5); Buffer.BlockCopy(enc.Data, 0, data, 7, enc.Data.Length); }
      d["protocol"] = enc.Format; d["bytes"] = data.Length; d["drawer"] = open;
      if (payloadFile != null) File.WriteAllBytes(payloadFile, data);
      if (cfg.PrintMode != "dry_run") lock (PrintGate) { var used = SendRaw(printer, data); d["target"] = used.Target; Interlocked.Increment(ref Counters.Sends); }
    }
    d["duration_ms"] = watch.ElapsedMilliseconds;
    return d;
  }

  /// In lại tại chỗ lệnh đã lưu của một job (không hỏi GAMPOS). Chỉ có với job in bằng lệnh thô.
  public void Reprint(string id) {
    var rec = store.Get(id); if (rec == null) throw new Exception("không tìm thấy job");
    var cfg = config(); var printer = cfg.PrinterFor(rec.Kind);
    if (printer == null) throw new Exception("Chưa bật máy in cho " + Printer.KindTitle(rec.Kind).ToLower());
    if (printer.Protocol == "driver" || !File.Exists(PayloadFile(id))) throw new Exception("job này không lưu lệnh in nên không in lại tại chỗ được; hãy in lại từ GAMPOS");
    if (cfg.PrintMode == "dry_run") throw new Exception("đang ở chế độ chạy thử, không gửi tới máy in");
    var data = File.ReadAllBytes(PayloadFile(id));
    if (rec.Detail != null && J.Bool(rec.Detail, "drawer", false) && data.Length > 7) { // in lại thì không mở két lần nữa
      var rest = new byte[data.Length - 7]; Buffer.BlockCopy(data, 7, rest, 0, rest.Length); data = rest;
    }
    lock (PrintGate) { printer = SendRaw(printer, data); Interlocked.Increment(ref Counters.Sends); }
    Log.Info("print", "In lại tại chỗ job " + id + " → " + printer.Target);
  }

  /// Gửi lệnh thô. Máy in LAN không kết nối được mà đã có nhận diện thì tìm lại nó trong mạng và gửi tới địa chỉ mới.
  /// Trả về máy in đã thực sự nhận lệnh (có thể mang địa chỉ mới). Gọi trong PrintGate.
  Printer SendRaw(Printer printer, byte[] data) {
    try { output.Raw(printer, data); }
    catch (Exception) {
      var moved = Relocate(printer); if (moved == null) throw;
      output.Raw(moved, data);
      return moved;
    }
    Learn(printer);
    return printer;
  }

  /// Máy in còn ở địa chỉ cũ (chỉ đang bận) hoặc không tìm thấy trong mạng: trả về null.
  Printer Relocate(Printer printer) {
    if (Locator == null || Patch == null || printer.Transport != "tcp" || printer.Ident == "") return null;
    long at, t = now(); if (relocateAt.TryGetValue(printer.Id, out at) && at > t) return null;
    relocateAt[printer.Id] = t + RELOCATE_EVERY_MS;
    try {
      if (Locator.Matches(printer.Ident, printer.Host)) return null;
      Log.Warn("print", "Không thấy máy in " + printer.Name + " ở " + printer.Host + "; quét mạng tìm lại (" + printer.Ident + ")");
      var host = Locator.Find(printer.Ident, printer.Port);
      if (host == null || host == printer.Host) { Log.Warn("print", "Không tìm thấy máy in " + printer.Name + " trong mạng: máy in tắt, rút dây mạng, hoặc ở mạng khác"); return null; }
      Patch(printer.Id, p => { if (p.Ident == printer.Ident) p.Host = host; });
      Log.Warn("print", "Máy in " + printer.Name + " đã đổi địa chỉ " + printer.Host + " → " + host + "; đã cập nhật cấu hình");
      var moved = Printer.FromDict(printer.ToDict()); moved.Host = host; return moved;
    } catch (Exception e) { Log.Warn("print", "Tìm lại máy in " + printer.Name + " thất bại: " + e.Message); return null; }
  }

  /// Sau lần gửi thành công: ghi nhớ nhận diện của máy in để sau này tìm lại được khi IP đổi.
  void Learn(Printer printer) {
    if (Locator == null || Patch == null || printer.Transport != "tcp" || printer.Ident != "") return;
    long at, t = now(); if (learnAt.TryGetValue(printer.Id, out at) && at > t) return;
    learnAt[printer.Id] = t + LEARN_EVERY_MS;
    try {
      var ident = Locator.Identify(printer.Host); if (ident == "") return;
      Patch(printer.Id, p => { if (p.Transport == "tcp" && p.Host == printer.Host) p.Ident = ident; });
      Log.Info("print", "Đã ghi nhận nhận diện máy in " + printer.Name + " (" + ident + "): bridge sẽ tự tìm lại khi IP đổi");
    } catch { }
  }
}
