// Cấu hình máy in và mã kết nối. Chỉ lưu trên máy này: GAMPOS không biết host, giao thức hay khổ tem.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

class Printer {
  public const string RECEIPT = "receipt", LABEL = "label";
  public static readonly string[] PROTOCOLS = { "escpos", "tspl", "zpl", "driver" };

  public string Id = "", Name = "", Role = LABEL;
  /// "tcp": gửi thẳng tới host:port (máy in LAN). "windows": gửi qua máy in đã cài trong Windows (USB, LPT, chia sẻ).
  public string Transport = "tcp";
  public string Host = ""; public int Port = 9100;
  /// Tên máy in trong Windows, khi Transport = "windows".
  public string Queue = "";
  /// escpos/tspl/zpl: bridge tự tạo lệnh máy in. driver: để driver Windows vẽ ảnh (chỉ với Transport = "windows").
  public string Protocol = "tspl";
  public double LabelW = 40, LabelH = 30, GapMm = 2; public int Dpi = 203;
  /// Chỉ TSPL: khoảng cách từ mép trái đầu in tới mép trái con tem. Khác 0 thì khai báo SIZE rộng bằng cả đầu in (HeadMm) rồi dịch ảnh.
  public double LeftMm = 0, HeadMm = 104;
  public bool Enabled = true;
  /// Nhận diện của máy in LAN ("mac:…" hoặc "name:…"), bridge tự ghi sau lần gửi thành công đầu tiên. Dùng để tìm lại máy in khi IP đổi.
  public string Ident = "";

  /// GAMPOS: kind "" = máy in bill (bill + phiếu bếp + két tiền), "tem" = máy in tem dán ly.
  public string Kind { get { return Role == LABEL ? "tem" : ""; } }
  public static string KindTitle(string kind) { return kind == "tem" ? "Tem dán ly" : "Bill và phiếu bếp"; }
  public string Target { get { return Transport == "windows" ? "Windows: " + Queue : Host + ":" + Port; } }

  public List<string> Validate() {
    var e = new List<string>();
    if (!Regex.IsMatch(Id, "^[a-zA-Z0-9_-]{1,64}$")) e.Add("id chỉ gồm chữ, số, \"-\", \"_\"");
    if (Name.Trim() == "") e.Add("thiếu tên");
    if (Role != RECEIPT && Role != LABEL) e.Add("vai trò phải là bill hoặc tem");
    if (Transport != "tcp" && Transport != "windows") e.Add("kiểu kết nối phải là tcp hoặc windows");
    if (Transport == "tcp") {
      if (Host.Trim() == "" || !Regex.IsMatch(Host, "^[A-Za-z0-9.:_-]{1,253}$")) e.Add("host không hợp lệ");
      if (Port < 1 || Port > 65535) e.Add("port không hợp lệ");
    }
    if (Transport == "windows" && Queue.Trim() == "") e.Add("chưa chọn máy in Windows");
    if (Array.IndexOf(PROTOCOLS, Protocol) < 0) e.Add("giao thức phải là escpos, tspl, zpl hoặc driver");
    if (Protocol == "driver" && Transport != "windows") e.Add("giao thức driver chỉ dùng với máy in Windows");
    if (LabelW < 10 || LabelW > 200 || LabelH < 10 || LabelH > 300) e.Add("khổ tem không hợp lệ");
    if (Dpi < 100 || Dpi > 600) e.Add("dpi không hợp lệ");
    if (GapMm < 0 || GapMm > 20) e.Add("gap không hợp lệ");
    if (HeadMm < 20 || HeadMm > 220) e.Add("bề rộng đầu in không hợp lệ");
    if (LeftMm < 0 || (LeftMm > 0 && LeftMm + LabelW > HeadMm)) e.Add("lề trái phải từ 0 tới " + (HeadMm - LabelW).ToString(CultureInfo.InvariantCulture) + " mm");
    return e;
  }

  public Dictionary<string, object> ToDict() {
    var size = new Dictionary<string, object>(); size["width"] = LabelW; size["height"] = LabelH;
    var d = new Dictionary<string, object>();
    d["id"] = Id; d["name"] = Name; d["role"] = Role; d["kind"] = Kind; d["transport"] = Transport;
    d["host"] = Host; d["port"] = Port; d["queue"] = Queue; d["protocol"] = Protocol;
    d["label_size_mm"] = size; d["gap_mm"] = GapMm; d["dpi"] = Dpi; d["left_mm"] = LeftMm; d["head_mm"] = HeadMm; d["enabled"] = Enabled; d["ident"] = Ident;
    return d;
  }

  public static Printer FromDict(Dictionary<string, object> o) {
    var p = new Printer();
    var size = J.Obj(J.Get(o, "label_size_mm"));
    p.Id = J.Str(o, "id").Trim(); p.Name = J.Str(o, "name").Trim();
    p.Role = J.Str(o, "role", LABEL) == RECEIPT ? RECEIPT : LABEL;
    p.Transport = J.Str(o, "transport", "tcp") == "windows" ? "windows" : "tcp";
    p.Host = J.Str(o, "host").Trim(); p.Port = J.Int(o, "port", 9100); p.Queue = J.Str(o, "queue").Trim();
    var proto = J.Str(o, "protocol").ToLowerInvariant();
    p.Protocol = Array.IndexOf(PROTOCOLS, proto) >= 0 ? proto : (p.Role == LABEL ? "tspl" : "escpos");
    p.LabelW = J.Dbl(size, "width", 40); p.LabelH = J.Dbl(size, "height", 30);
    p.GapMm = J.Dbl(o, "gap_mm", 2); p.Dpi = J.Int(o, "dpi", 203);
    p.LeftMm = J.Dbl(o, "left_mm", 0); p.HeadMm = J.Dbl(o, "head_mm", 104);
    p.Enabled = J.Bool(o, "enabled", true);
    p.Ident = p.Transport == "tcp" ? J.Str(o, "ident").Trim() : "";
    return p;
  }
}

/// Không sửa tại chỗ: mỗi lần đổi cấu hình là tạo Config mới, luồng in đọc bản đang có mà không cần khoá.
class Config {
  /// "real": gửi tới máy in. "dry_run": chỉ tạo lệnh và lưu file, không gửi.
  public string PrintMode = "real";
  public int UiPort = 4170;
  /// Khi đã có mã kết nối và máy in: yêu cầu Windows không tự ngủ, vì máy ngủ thì bridge dừng in. Màn hình vẫn tắt bình thường.
  public bool KeepAwake = true;
  public List<Printer> Printers = new List<Printer>();

  public Printer Find(string id) { return Printers.Find(p => p.Id == id); }
  /// Máy in đang bật đầu tiên cho loại phiếu này.
  public Printer PrinterFor(string kind) { return Printers.Find(p => p.Enabled && p.Kind == kind); }
  /// Giá trị "want" gửi lên GAMPOS: các loại phiếu đang có máy in bật.
  public List<string> Kinds() { var l = new List<string>(); foreach (var k in new[] { "", "tem" }) if (PrinterFor(k) != null) l.Add(k); return l; }

  public Dictionary<string, object> ToDict() {
    var ps = new List<object>(); foreach (var p in Printers) ps.Add(p.ToDict());
    var d = new Dictionary<string, object>(); d["print_mode"] = PrintMode; d["ui_port"] = UiPort; d["keep_awake"] = KeepAwake; d["printers"] = ps; return d;
  }
  public static Config FromDict(Dictionary<string, object> o) {
    var c = new Config();
    c.PrintMode = J.Str(o, "print_mode", "real") == "dry_run" ? "dry_run" : "real";
    c.KeepAwake = J.Bool(o, "keep_awake", true);
    var port = J.Int(o, "ui_port", 4170); c.UiPort = port >= 1024 && port <= 65535 ? port : 4170;
    foreach (var x in J.Arr(J.Get(o, "printers")) ?? new object[0]) { var d = J.Obj(x); if (d != null) c.Printers.Add(Printer.FromDict(d)); }
    return c;
  }
  public Config With(Action<Config> change) { var c = FromDict(ToDict()); change(c); return c; }
}

class ConfigStore {
  static readonly byte[] ENTROPY = Encoding.ASCII.GetBytes("GamPrintBridge.connection.v1");
  readonly string file, secret; readonly object gate = new object();
  volatile Config current; volatile string connection;

  public ConfigStore(string dir) {
    Directory.CreateDirectory(dir);
    file = Path.Combine(dir, "config.json"); secret = Path.Combine(dir, "connection.bin");
    current = new Config();
    if (File.Exists(file)) {
      try { var o = J.Obj(J.Parse(File.ReadAllText(file, Encoding.UTF8))); if (o != null) current = Config.FromDict(o); }
      catch (Exception e) { Log.Error("config", "Không đọc được config.json (" + e.Message + "); dùng cấu hình trống"); }
    }
    if (File.Exists(secret)) {
      try { connection = Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(secret), ENTROPY, DataProtectionScope.LocalMachine)); }
      catch (Exception e) { Log.Error("config", "Không giải mã được mã kết nối (" + e.Message + "); cần dán lại"); }
    }
  }

  public Config Current { get { return current; } }
  /// Mã kết nối đã chuẩn hoá, hoặc null.
  public string Connection { get { return connection; } }

  public void Save(Config c) {
    lock (gate) {
      Atomic(file, Encoding.UTF8.GetBytes(J.Write(c.ToDict())));
      current = c;
    }
  }
  /// Đọc-sửa-ghi trong một khoá: dùng khi luồng in tự cập nhật cấu hình (IP mới của máy in) lúc người dùng cũng có thể đang lưu.
  public void Update(Action<Config> change) { lock (gate) Save(current.With(change)); }
  /// Mã hoá bằng DPAPI của Windows (phạm vi máy) rồi mới ghi xuống đĩa. null = xoá mã.
  public void SetConnection(string url) {
    lock (gate) {
      if (url == null) { try { File.Delete(secret); } catch { } }
      else Atomic(secret, ProtectedData.Protect(Encoding.UTF8.GetBytes(url), ENTROPY, DataProtectionScope.LocalMachine));
      connection = url;
    }
  }
  public static void Atomic(string path, byte[] data) {
    var tmp = path + ".tmp";
    File.WriteAllBytes(tmp, data);
    if (File.Exists(path)) File.Replace(tmp, path, null); else File.Move(tmp, path);
  }
}
