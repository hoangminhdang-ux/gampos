// Tiện ích chung: JSON, nhật ký, mã kết nối. Chỉ dùng thư viện có sẵn của .NET Framework 4.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

static class J {
  static JavaScriptSerializer New() { return new JavaScriptSerializer { MaxJsonLength = 64000000, RecursionLimit = 64 }; }
  public static object Parse(string s) { return New().DeserializeObject(s); }
  public static string Write(object o) { return New().Serialize(o); }
  public static Dictionary<string, object> Obj(object o) { return o as Dictionary<string, object>; }
  public static object[] Arr(object o) {
    if (o is object[]) return (object[])o;
    if (o is string || !(o is IEnumerable)) return null;
    var l = new List<object>(); foreach (var x in (IEnumerable)o) l.Add(x); return l.ToArray();
  }
  public static object Get(Dictionary<string, object> d, string k) { object v; return d != null && d.TryGetValue(k, out v) ? v : null; }
  public static string Str(Dictionary<string, object> d, string k, string def = "") { var v = Get(d, k); return v is string ? (string)v : def; }
  public static double Dbl(object v, double def) {
    try {
      if (v is int || v is long || v is decimal || v is double || v is float) return Convert.ToDouble(v, CultureInfo.InvariantCulture);
      double r; if (v is string && double.TryParse((string)v, NumberStyles.Float, CultureInfo.InvariantCulture, out r)) return r;
    } catch { }
    return def;
  }
  public static double Dbl(Dictionary<string, object> d, string k, double def) { return Dbl(Get(d, k), def); }
  public static int Int(object v, int def) { var x = Dbl(v, double.NaN); return double.IsNaN(x) || x != Math.Floor(x) || Math.Abs(x) > 1e9 ? def : (int)x; }
  public static int Int(Dictionary<string, object> d, string k, int def) { return Int(Get(d, k), def); }
  public static long Long(Dictionary<string, object> d, string k) { var x = Dbl(Get(d, k), 0); return (long)x; }
  public static bool Bool(Dictionary<string, object> d, string k, bool def) { var v = Get(d, k); return v is bool ? (bool)v : def; }
  public static List<object> Strings(IEnumerable<string> src) { var l = new List<object>(); foreach (var s in src) l.Add(s); return l; }
}

static class Clock {
  public static readonly DateTime Epoch = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc);
  public static long Now() { return (long)(DateTime.UtcNow - Epoch).TotalMilliseconds; }
}

/// Nhật ký: giữ 300 dòng gần nhất cho giao diện, đồng thời ghi file theo ngày.
/// Giới hạn dung lượng: giữ 14 ngày, cả thư mục tối đa 50 MB, mỗi ngày tối đa 2 file x 5 MB (file đầy thì đổi tên thành .1 và ghi file mới).
static class Log {
  public const int KEEP_DAYS = 14; public const long MAX_TOTAL = 50L << 20, MAX_FILE = 5L << 20;
  static readonly object gate = new object();
  static readonly LinkedList<Dictionary<string, object>> ring = new LinkedList<Dictionary<string, object>>();
  static string dir, day; static bool console; static long size;

  public static void Init(string logDir, bool toConsole) {
    lock (gate) {
      dir = logDir; console = toConsole; day = null;
      if (dir == null) return;
      try { Directory.CreateDirectory(dir); } catch { }
    }
    Clean();
  }

  /// Xoá file nhật ký quá hạn hoặc vượt tổng dung lượng. Gọi lúc khởi động và mỗi khi sang ngày mới. Trả về số file đã xoá.
  public static int Clean() { var d = dir; return d == null ? 0 : Prune(d, DateTime.UtcNow, KEEP_DAYS, MAX_TOTAL); }

  /// Xoá file bridge-*.log cũ hơn keepDays, rồi xoá tiếp từ cũ nhất cho tới khi tổng dung lượng không quá maxBytes (luôn giữ file mới nhất).
  public static int Prune(string logDir, DateTime nowUtc, int keepDays, long maxBytes) {
    int gone = 0;
    try {
      var files = new List<FileInfo>(new DirectoryInfo(logDir).GetFiles("bridge-*.log*"));
      files.Sort((a, b) => a.LastWriteTimeUtc.CompareTo(b.LastWriteTimeUtc)); // cũ nhất trước
      long total = 0; foreach (var f in files) total += f.Length;
      for (int i = 0; i < files.Count - 1; i++) {
        if (files[i].LastWriteTimeUtc >= nowUtc.AddDays(-keepDays) && total <= maxBytes) continue;
        long n = files[i].Length;
        try { files[i].Delete(); total -= n; gone++; } catch { }
      }
    } catch { }
    return gone;
  }
  public static void Info(string tag, string msg) { Add("info", tag, msg); }
  public static void Warn(string tag, string msg) { Add("warn", tag, msg); }
  public static void Error(string tag, string msg) { Add("error", tag, msg); }

  static void Add(string level, string tag, string msg) {
    lock (gate) {
      var e = new Dictionary<string, object>(); e["t"] = Clock.Now(); e["level"] = level; e["tag"] = tag; e["msg"] = msg;
      ring.AddLast(e); while (ring.Count > 300) ring.RemoveFirst();
      var line = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + level.ToUpperInvariant().PadRight(5) + " [" + tag + "] " + msg;
      if (console) try { Console.WriteLine(line); } catch { }
      if (dir != null) try {
        string today = DateTime.Now.ToString("yyyyMMdd"), file = Path.Combine(dir, "bridge-" + today + ".log");
        bool newDay = day != today;
        if (newDay) { day = today; size = File.Exists(file) ? new FileInfo(file).Length : 0; }
        if (size > MAX_FILE) { // một ngày ghi quá nhiều (lỗi lặp): giữ lại nửa cũ trong .1, ghi tiếp file mới
          var old = file + ".1"; try { File.Delete(old); } catch { }
          File.Move(file, old); size = 0;
        }
        var bytes = Encoding.UTF8.GetBytes(line + "\r\n");
        using (var s = new FileStream(file, FileMode.Append, FileAccess.Write, FileShare.Read)) s.Write(bytes, 0, bytes.Length);
        size += bytes.Length;
        if (newDay) System.Threading.ThreadPool.QueueUserWorkItem(delegate { Clean(); }); // bridge chạy nhiều tháng không khởi động lại vẫn được dọn
      } catch { }
    }
  }
  /// Mới nhất trước.
  public static List<object> Recent(int max) {
    lock (gate) {
      var l = new List<object>();
      for (var n = ring.Last; n != null && l.Count < max; n = n.Previous) l.Add(n.Value);
      return l;
    }
  }
}

/// Mã kết nối GAMPOS: https://<quán>.gampos.com/api/pc/<khóa>. Bí mật dài hạn: không bao giờ ghi cả đường dẫn ra log.
static class ConnectionUrl {
  static readonly Regex PATH = new Regex("^/api/pc/[A-Za-z0-9_-]{8,128}$");
  const string WRONG = "Mã kết nối chưa đúng, chép lại từ Admin";

  /// Trả về mã đã chuẩn hoá, hoặc null kèm lý do. allowDev: cho phép http tới localhost (mock GAMPOS khi phát triển).
  public static string Parse(string input, bool allowDev, out string error) {
    error = null;
    var text = (input ?? "").Trim();
    if (text == "") { error = "Dán mã kết nối chép từ Admin › Thiết lập › Cửa hàng › Máy in"; return null; }
    Uri u;
    if (!Uri.TryCreate(text, UriKind.Absolute, out u) || (u.Scheme != "http" && u.Scheme != "https")) { error = WRONG; return null; }
    if (u.UserInfo != "" || u.Query != "" || u.Fragment != "" || !PATH.IsMatch(u.AbsolutePath)) { error = WRONG; return null; }
    var host = u.Host.ToLowerInvariant();
    bool gampos = host == "gampos.com" || host.EndsWith(".gampos.com");
    bool dev = allowDev && (host == "localhost" || host == "127.0.0.1");
    if (gampos && u.Scheme == "https" && u.Port == 443) return "https://" + host + u.AbsolutePath;
    if (gampos) { error = "Mã kết nối phải bắt đầu bằng https://"; return null; }
    if (dev) return u.Scheme + "://" + host + (u.IsDefaultPort ? "" : ":" + u.Port) + u.AbsolutePath;
    error = "Chỉ nhận mã kết nối của gampos.com"; return null;
  }

  /// Chỉ giữ máy chủ; khoá trong đường dẫn bị che.
  public static string Redact(string url) {
    if (string.IsNullOrEmpty(url)) return "(chưa có)";
    Uri u; if (!Uri.TryCreate(url, UriKind.Absolute, out u)) return "?/api/pc/…";
    return u.Scheme + "://" + u.Host + (u.IsDefaultPort ? "" : ":" + u.Port) + "/api/pc/…";
  }

  /// Xoá khoá khỏi một thông báo lỗi bất kỳ trước khi ghi log.
  public static string Scrub(string message, string url) {
    var m = message ?? "";
    if (string.IsNullOrEmpty(url)) return m;
    m = m.Replace(url, Redact(url));
    Uri u;
    if (Uri.TryCreate(url, UriKind.Absolute, out u)) {
      var path = u.AbsolutePath; var key = path.Substring(path.LastIndexOf('/') + 1);
      if (path.Length > 1) m = m.Replace(path, "/api/pc/…");
      if (key.Length >= 8) m = m.Replace(key, "…");
    }
    return m;
  }
}
