// Bộ test tự chạy, không dùng framework: build.ps1 -Test. Mỗi test là một hàm; lỗi thì in ra và trả mã thoát 1.
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;

class FakeHttp : IPollHttp {
  public Func<Dictionary<string, object>, HttpResult> On; public List<Dictionary<string, object>> Requests = new List<Dictionary<string, object>>();
  public HttpResult Post(string url, string body) { var q = J.Obj(J.Parse(body)); Requests.Add(q); return On(q); }
  public Dictionary<string, object> Last { get { return Requests[Requests.Count - 1]; } }
}
/// Mạng giả: Where[nhận diện] = địa chỉ hiện tại của máy in đó.
class FakeLocator : ILocator {
  public Dictionary<string, string> Where = new Dictionary<string, string>(); public int Scans;
  public string Identify(string host) { foreach (var kv in Where) if (kv.Value == host) return kv.Key; return ""; }
  public bool Matches(string ident, string host) { string h; return Where.TryGetValue(ident, out h) && h == host; }
  public string Find(string ident, int port) { Scans++; string h; return Where.TryGetValue(ident, out h) ? h : null; }
}
class FakeOutput : IOutput {
  public List<byte[]> Sent = new List<byte[]>(); public int DriverPages; public string Fail, DeadHost; public List<string> Hosts = new List<string>();
  public void Raw(Printer p, byte[] data) { if (Fail != null) throw new Exception(Fail); if (p.Host == DeadHost) throw new Exception("không kết nối được " + p.Host); Sent.Add(data); Hosts.Add(p.Host); }
  public void Driver(Printer p, List<Mono> pages, bool drawer) { if (Fail != null) throw new Exception(Fail); DriverPages += pages.Count; }
}

static class Tests {
  const string URL = "https://quan.gampos.com/api/pc/SECRETkey0123456789abcdef";
  static int failed; static string dir;

  static void Eq(object want, object got, string what) { if (!object.Equals(want, got)) throw new Exception(what + ": muốn <" + want + "> nhưng được <" + got + ">"); }
  static void True(bool ok, string what) { if (!ok) throw new Exception(what); }
  static string Ascii(byte[] b, int n) { return Encoding.ASCII.GetString(b, 0, Math.Min(n, b.Length)); }
  static string List(object o) { var l = new List<string>(); foreach (var x in J.Arr(o)) l.Add("" + x); return string.Join(",", l.ToArray()); }

  static Mono Page(int w, int h) { var bits = new byte[w / 8 * h]; for (int i = 0; i < bits.Length; i++) bits[i] = (byte)(i % 7 == 0 ? 0xF0 : 0); return new Mono(w, h, bits); }
  static Dictionary<string, object> Job(string id, string kind, int w, int h, bool drawer = false) {
    var d = new Dictionary<string, object>(); d["id"] = id; d["kind"] = kind; d["drawer"] = drawer;
    d["pages"] = new object[] { new object[] { w, new object[] { new object[] { h, Convert.ToBase64String(Page(w, h).Bits) } } } };
    return d;
  }
  static HttpResult Reply(params Dictionary<string, object>[] jobs) {
    var d = new Dictionary<string, object>(); d["store"] = "Quán Test"; d["jobs"] = jobs;
    return new HttpResult { Status = 200, Body = J.Write(d) };
  }
  static Printer Apos() { return new Printer { Id = "tem-01", Name = "APOS", Role = Printer.LABEL, Host = "10.0.0.5", Protocol = "tspl", LabelW = 40, LabelH = 30, LeftMm = 10 }; }
  static Printer Bill() { return new Printer { Id = "bill-01", Name = "Bill", Role = Printer.RECEIPT, Host = "10.0.0.6", Protocol = "escpos" }; }

  class Rig {
    public Config Cfg = new Config(); public string Conn = URL; public long Time = 1000000; public FakeHttp Http = new FakeHttp(); public FakeOutput Out = new FakeOutput();
    public JobStore Store; public PollEngine Engine; public string Dir;
    public Rig(string name) { Dir = Path.Combine(dir, name); Directory.CreateDirectory(Dir); Cfg.Printers.Add(Bill()); Cfg.Printers.Add(Apos()); Open(); }
    /// Mô phỏng bridge chạy lại: đọc lại job từ đĩa.
    public void Open() { Store = new JobStore(Path.Combine(Dir, "jobs.json"), () => Time); Engine = new PollEngine(() => Cfg, () => Conn, Store, Out, Http, Path.Combine(Dir, "jobs"), () => Time); }
  }

  static void Run(string name, Action test) {
    try { test(); Console.WriteLine("  ok    " + name); }
    catch (Exception e) { failed++; Console.WriteLine("  FAIL  " + name + "\n        " + e.Message); }
  }

  static int Main() {
    try { Console.OutputEncoding = Encoding.UTF8; } catch { }
    dir = Path.Combine(Path.GetTempPath(), "pb-tests-" + Guid.NewGuid().ToString("N")); Directory.CreateDirectory(dir);
    Log.Init(null, false);

    Run("TSPL: lề trái khai báo cả đầu in và dịch ảnh (APOS 420B, tem 40x30)", () => {
      var b = Encoder.Tspl(new List<Mono> { Page(280, 240) }, Apos());
      string head = "SIZE 104 mm,30 mm\r\nGAP 2 mm,0 mm\r\nDIRECTION 1\r\nCLS\r\nBITMAP 100,0,35,240,0,";
      Eq(head, Ascii(b, head.Length), "đầu lệnh");
      Eq(head.Length + 35 * 240 + "\r\nPRINT 1,1\r\n".Length, b.Length, "độ dài");
      Eq((byte)0x0F, b[head.Length], "bit bị đảo (0 = đen)");
    });
    Run("TSPL: không lề trái thì khai báo đúng khổ tem, ảnh canh giữa", () => {
      var p = Apos(); p.LeftMm = 0; p.GapMm = 2.5;
      string head = "SIZE 40 mm,30 mm\r\nGAP 2.5 mm,0 mm\r\nDIRECTION 1\r\nCLS\r\nBITMAP 20,0,35,240,0,";
      Eq(head, Ascii(Encoder.Tspl(new List<Mono> { Page(280, 240) }, p), head.Length), "đầu lệnh");
    });
    Run("TSPL: ảnh 384 px của GAMPOS được thu vừa tem 40 mm", () => {
      var m = Encoder.Fit(Page(384, 185), 320, 240);
      Eq(320, m.Width, "rộng"); Eq(154, m.Height, "cao");
      string head = "SIZE 104 mm,30 mm\r\nGAP 2 mm,0 mm\r\nDIRECTION 1\r\nCLS\r\nBITMAP 80,43,40,154,0,";
      Eq(head, Ascii(Encoder.Tspl(new List<Mono> { Page(384, 185) }, Apos()), head.Length), "đầu lệnh");
      True(object.ReferenceEquals(Encoder.Fit(m, 320, 240), m), "ảnh vừa sẵn phải giữ nguyên");
    });
    Run("ESC/POS: khởi tạo, chia dải 800 dòng, cắt giấy sau mỗi trang", () => {
      var b = Encoder.Escpos(new List<Mono> { Page(576, 1000), Page(384, 10) });
      Eq(2 + (8 + 72 * 800) + (8 + 72 * 200) + 4 + (8 + 48 * 10) + 4, b.Length, "độ dài");
      True(b[0] == 0x1B && b[1] == 0x40, "ESC @");
      True(b[2] == 0x1D && b[3] == 0x76 && b[4] == 0x30 && b[6] == 72 && b[8] == (800 & 255) && b[9] == (800 >> 8), "GS v 0 dải đầu");
      True(b[b.Length - 4] == 0x1D && b[b.Length - 3] == 0x56 && b[b.Length - 2] == 66, "GS V 66 0");
    });
    Run("ZPL: ^GFA đúng số byte", () => {
      var s = Encoding.ASCII.GetString(Encoder.Zpl(new List<Mono> { Page(280, 16) }, Apos()));
      True(s.StartsWith("^XA^PW320^LL240^LH0,0^FO20,112^GFA,560,560,35,F0"), s.Substring(0, 60));
    });
    Run("Ảnh xem trước BMP 1-bit hợp lệ", () => {
      var b = Encoder.Bmp(Page(280, 10));
      Eq((byte)'B', b[0], "chữ ký"); Eq(62 + 36 * 10, b.Length, "độ dài"); Eq((byte)0xF0, b[62 + 9 * 36], "dòng đầu nằm cuối file");
    });

    Run("Mã kết nối: chỉ nhận https của gampos.com", () => {
      string e;
      Eq(URL, ConnectionUrl.Parse("  " + URL + " ", false, out e), "mã đúng");
      True(ConnectionUrl.Parse("http://quan.gampos.com/api/pc/SECRETkey0123", false, out e) == null, "http");
      True(ConnectionUrl.Parse("https://gampos.com.evil.io/api/pc/SECRETkey0123", false, out e) == null, "tên miền giả");
      True(ConnectionUrl.Parse("https://quan.gampos.com/api/pc/SECRETkey0123?x=1", false, out e) == null, "có query");
      True(ConnectionUrl.Parse("https://u:p@quan.gampos.com/api/pc/SECRETkey0123", false, out e) == null, "có user");
      True(ConnectionUrl.Parse("http://127.0.0.1:4200/api/pc/devTESTpkey0000", false, out e) == null, "localhost khi không dev");
      Eq("http://127.0.0.1:4200/api/pc/devTESTpkey0000", ConnectionUrl.Parse("http://127.0.0.1:4200/api/pc/devTESTpkey0000", true, out e), "localhost khi dev");
    });
    Run("Mã kết nối: che khoá trong log và thông báo lỗi", () => {
      Eq("https://quan.gampos.com/api/pc/…", ConnectionUrl.Redact(URL), "redact");
      var s = ConnectionUrl.Scrub("Không gọi được " + URL + " (key SECRETkey0123456789abcdef)", URL);
      True(!s.Contains("SECRET"), s);
    });

    Run("Cấu hình: kiểm tra hợp lệ và đọc/ghi JSON", () => {
      Eq(0, Apos().Validate().Count, "APOS hợp lệ");
      var p = Apos(); p.LeftMm = 70; True(p.Validate().Count == 1, "lề trái quá lớn");
      p = Apos(); p.Protocol = "driver"; True(p.Validate().Count == 1, "driver cần máy in Windows");
      p.Transport = "windows"; True(p.Validate().Count == 1, "thiếu tên máy in Windows"); p.Queue = "XP-80C"; Eq(0, p.Validate().Count, "driver hợp lệ");
      var c = new Config(); c.Printers.Add(p); c.Printers.Add(Bill()); c.PrintMode = "dry_run";
      var back = Config.FromDict(J.Obj(J.Parse(J.Write(c.ToDict()))));
      Eq("dry_run", back.PrintMode, "print_mode"); Eq("XP-80C", back.Find("tem-01").Queue, "queue"); Eq(10.0, back.Find("tem-01").LeftMm, "left_mm");
      Eq(",tem", string.Join(",", back.Kinds().ToArray()), "want");
      back.Find("bill-01").Enabled = false; Eq("tem", string.Join(",", back.Kinds().ToArray()), "want khi tắt bill");
    });
    Run("Mã kết nối được mã hoá khi lưu xuống đĩa", () => {
      var d = Path.Combine(dir, "cfg"); var s = new ConfigStore(d); s.SetConnection(URL);
      True(!Encoding.UTF8.GetString(File.ReadAllBytes(Path.Combine(d, "connection.bin"))).Contains("SECRET"), "file chứa khoá dạng rõ");
      Eq(URL, new ConfigStore(d).Connection, "đọc lại");
      s.SetConnection(null); True(new ConfigStore(d).Connection == null, "xoá mã");
    });

    Run("Job: đọc trang nhiều dải; từ chối khổ lạ và dữ liệu lệch", () => {
      var j = Job("a", "tem", 280, 20);
      ((object[])((object[])j["pages"])[0])[1] = new object[] { new object[] { 8, Convert.ToBase64String(new byte[35 * 8]) }, new object[] { 12, Convert.ToBase64String(new byte[35 * 12]) } };
      Eq(20, PrintJob.Parse(J.Obj(J.Parse(J.Write(j)))).Pages[0].Height, "cao");
      foreach (var bad in new[] { Job("b", "tem", 304, 8), new Dictionary<string, object>() }) { try { PrintJob.Parse(J.Obj(J.Parse(J.Write(bad)))); True(false, "phải ném BadJob"); } catch (BadJob) { } }
      j = Job("c", "tem", 280, 20); ((object[])((object[])((object[])((object[])j["pages"])[0])[1])[0])[0] = 21;
      try { PrintJob.Parse(j); True(false, "phải ném BadJob"); } catch (BadJob) { }
    });

    Run("Poll: in job, lần poll sau báo ok rồi thôi", () => {
      var r = new Rig("happy"); int n = 0;
      r.Http.On = q => n++ == 0 ? Reply(Job("j1", "tem", 280, 100)) : Reply();
      Eq(PollEngine.AFTER_PRINT_MS, r.Engine.PollOnce(), "poll ngay sau khi in");
      Eq(",tem", List(r.Http.Last["want"]), "want"); Eq(1, r.Out.Sent.Count, "số lần gửi máy in");
      Eq("connected", r.Engine.Link, "link"); Eq("Quán Test", r.Engine.StoreName, "store");
      True(File.Exists(r.Engine.PreviewFile("j1")) && File.Exists(r.Engine.PayloadFile("j1")), "file của job");
      Eq(PollEngine.IDLE_MS, r.Engine.PollOnce(), "nghỉ 2 giây"); Eq("j1", List(r.Http.Last["ok"]), "ok");
      r.Engine.PollOnce(); Eq("", List(r.Http.Last["ok"]), "không báo lại");
    });
    Run("Poll: ACK bị mất, máy chủ gửi lại thì không in trùng (kể cả sau khi chạy lại)", () => {
      var r = new Rig("lostack");
      r.Http.On = q => Reply(Job("j1", "tem", 280, 100));
      r.Engine.PollOnce(); r.Open(); r.Engine.PollOnce(); r.Engine.PollOnce();
      Eq(1, r.Out.Sent.Count, "số lần in"); Eq(2, r.Store.Get("j1").Duplicates, "số lần trùng"); Eq("j1", List(r.Http.Last["ok"]), "vẫn báo ok");
    });
    Run("Poll: mất mạng thì giữ ACK, lùi dần, không lộ khoá", () => {
      var r = new Rig("offline"); int n = 0;
      r.Http.On = q => { if (n++ == 0) return Reply(Job("j1", "", 576, 50)); if (n < 4) throw new Exception("timeout " + URL); return Reply(); };
      r.Engine.PollOnce();
      Eq(4000, r.Engine.PollOnce(), "lùi lần 1"); Eq(6000, r.Engine.PollOnce(), "lùi lần 2");
      Eq("offline", r.Engine.Link, "link"); True(!r.Engine.Error.Contains("SECRET"), r.Engine.Error);
      Eq(1, r.Store.PendingAcks, "ACK còn chờ");
      r.Engine.PollOnce(); Eq("j1", List(r.Http.Last["ok"]), "gửi lại ok"); Eq(0, r.Store.PendingAcks, "ACK đã xong");
    });
    Run("Poll: máy in lỗi thì báo bad, tạm ngừng xin loại đó, rồi in lại", () => {
      var r = new Rig("printerdown"); r.Out.Fail = "không kết nối được máy in";
      r.Http.On = q => List(q["want"]).Contains("tem") ? Reply(Job("j1", "tem", 280, 100)) : Reply();
      Eq(PollEngine.IDLE_MS, r.Engine.PollOnce(), "chờ");
      Eq("failed", r.Store.Get("j1").Status, "trạng thái");
      r.Engine.PollOnce(); Eq("j1", List(r.Http.Last["bad"]), "bad"); Eq("", List(r.Http.Last["want"]), "tạm không xin tem");
      r.Out.Fail = null; r.Time += 2500; r.Engine.PollOnce();
      Eq("printed", r.Store.Get("j1").Status, "in lại được"); Eq(2, r.Store.Get("j1").Attempts, "lần thử");
      r.Engine.PollOnce(); Eq("j1", List(r.Http.Last["ok"]), "ok"); Eq("", List(r.Http.Last["bad"]), "bad đã xoá");
    });
    Run("Poll: mã sai (404) thì báo rõ và chờ 10 giây", () => {
      var r = new Rig("wrong"); r.Http.On = q => new HttpResult { Status = 404, Body = "" };
      Eq(10000, r.Engine.PollOnce(), "chờ"); Eq("wrong_code", r.Engine.Link, "link");
      r.Conn = null; Eq(1000, r.Engine.PollOnce(), "chưa có mã"); Eq("no_code", r.Engine.Link, "link");
    });
    Run("Poll: job không in được thì báo ok một lần, không gửi máy in", () => {
      var r = new Rig("unprintable"); r.Http.On = q => Reply(Job("j1", "tem", 304, 8));
      r.Engine.PollOnce(); r.Engine.PollOnce();
      Eq(0, r.Out.Sent.Count, "gửi máy in"); Eq("unprintable", r.Store.Get("j1").Status, "trạng thái"); Eq("j1", List(r.Http.Last["ok"]), "ok");
    });
    Run("Poll: bill tiền mặt mở két trước khi in; in lại thì không mở két", () => {
      var r = new Rig("drawer"); r.Http.On = q => Reply(Job("j1", "", 576, 40, true));
      r.Engine.PollOnce();
      var b = r.Out.Sent[0]; True(b[0] == 0x1B && b[1] == 0x40 && b[2] == 0x1B && b[3] == 0x70 && b[7] == 0x1B && b[8] == 0x40, "ESC @, ESC p, rồi bill");
      r.Engine.Reprint("j1"); Eq(b.Length - 7, r.Out.Sent[1].Length, "in lại bỏ lệnh mở két"); Eq((byte)0x40, r.Out.Sent[1][1], "bắt đầu bằng ESC @");
    });
    Run("Poll: chạy thử không gửi máy in; giao thức driver đưa ảnh cho Windows", () => {
      var r = new Rig("modes"); r.Cfg.PrintMode = "dry_run"; r.Http.On = q => Reply(Job("j1", "tem", 280, 100));
      r.Engine.PollOnce(); Eq(0, r.Out.Sent.Count, "dry_run"); Eq("printed", r.Store.Get("j1").Status, "trạng thái");
      r.Cfg.PrintMode = "real"; var p = r.Cfg.Find("tem-01"); p.Transport = "windows"; p.Queue = "Tem"; p.Protocol = "driver";
      r.Http.On = q => Reply(Job("j2", "tem", 280, 100)); r.Engine.PollOnce();
      Eq(1, r.Out.DriverPages, "trang qua driver"); Eq(0, r.Out.Sent.Count, "không gửi lệnh thô");
    });
    Run("Tắt giữa lúc in: không báo gì, máy chủ gửi lại thì in lại", () => {
      var r = new Rig("interrupted");
      r.Store.Begin("j1", "tem", false, 1, 280); r.Open();
      Eq(1, r.Store.FailInterrupted(), "job dở"); Eq(0, r.Store.PendingAcks, "không ACK");
      r.Http.On = q => Reply(Job("j1", "tem", 280, 100)); r.Engine.PollOnce();
      Eq(1, r.Out.Sent.Count, "in lại"); Eq("printed", r.Store.Get("j1").Status, "trạng thái");
    });
    Run("Danh sách job giữ 200 job gần nhất và xoá thư mục job cũ", () => {
      var r = new Rig("evict"); int n = 0;
      r.Http.On = q => Reply(Job("j" + n++, "tem", 280, 8));
      for (int i = 0; i < 203; i++) r.Engine.PollOnce();
      True(r.Store.Get("j0") == null && r.Store.Get("j202") != null, "job cũ nhất bị đẩy ra");
      True(!Directory.Exists(r.Engine.JobDir("j0")) && Directory.Exists(r.Engine.JobDir("j202")), "thư mục job");
    });

    Run("IP đổi: ghi nhận nhận diện sau lần in đầu, IP đổi thì tìm lại và in tới địa chỉ mới", () => {
      var r = new Rig("moved"); var loc = new FakeLocator(); loc.Where["mac:AA"] = "10.0.0.5";
      r.Engine.Locator = loc; r.Engine.Patch = (id, change) => r.Cfg = r.Cfg.With(c => change(c.Find(id)));
      r.Http.On = q => Reply(Job("m1", "tem", 280, 8)); r.Engine.PollOnce();
      Eq("mac:AA", r.Cfg.Find("tem-01").Ident, "nhận diện sau lần in đầu");
      loc.Where["mac:AA"] = "10.0.0.77"; r.Out.DeadHost = "10.0.0.5"; // máy in nhận IP mới từ DHCP
      r.Http.On = q => Reply(Job("m2", "tem", 280, 8), Job("m3", "tem", 280, 8)); r.Engine.PollOnce();
      Eq("10.0.0.77", r.Cfg.Find("tem-01").Host, "host đã cập nhật");
      Eq("10.0.0.5,10.0.0.77,10.0.0.77", string.Join(",", r.Out.Hosts.ToArray()), "nơi nhận lệnh");
      Eq(JobRecord.PRINTED, r.Store.Get("m2").Status, "job vẫn in xong"); Eq(1, loc.Scans, "chỉ quét một lần");
      Eq("10.0.0.6", r.Cfg.Find("bill-01").Host, "máy in khác không đổi");
    });
    Run("IP đổi: máy in còn ở địa chỉ cũ (đang bận) hoặc không thấy trong mạng thì không đổi cấu hình", () => {
      var r = new Rig("busy"); var loc = new FakeLocator(); loc.Where["mac:AA"] = "10.0.0.5";
      r.Cfg.Find("tem-01").Ident = "mac:AA"; r.Out.DeadHost = "10.0.0.5";
      r.Engine.Locator = loc; r.Engine.Patch = (id, change) => r.Cfg = r.Cfg.With(c => change(c.Find(id)));
      r.Http.On = q => Reply(Job("b1", "tem", 280, 8)); r.Engine.PollOnce();
      Eq(0, loc.Scans, "máy in còn đó thì không quét"); Eq(JobRecord.FAILED, r.Store.Get("b1").Status, "job lỗi, chờ thử lại");
      loc.Where.Remove("mac:AA"); r.Time += 120000; r.Engine.PollOnce(); // máy in tắt hẳn
      Eq(1, loc.Scans, "có quét"); Eq("10.0.0.5", r.Cfg.Find("tem-01").Host, "giữ nguyên host");
      r.Time += 30000; r.Engine.PollOnce(); Eq(1, loc.Scans, "không quét lại trong vòng một phút");
    });
    Run("IP đổi: đọc tên máy in từ trang cấu hình web của máy in", () => {
      Eq("4B-FF8068", LanLocator.ParseName("<TR><TD>Printer Name :</TD><TD><INPUT size=20 value='4B-FF8068' name=name></TD></TR><INPUT size=20 value='10.10.70.60' name=address>"), "tên");
      Eq("", LanLocator.ParseName("<html><input name=address value=1.2.3.4></html>"), "trang khác");
      var p = Printer.FromDict(new Printer { Id = "a", Name = "A", Host = "1.2.3.4", Ident = "mac:AA" }.ToDict()); Eq("mac:AA", p.Ident, "lưu và đọc lại nhận diện");
      var c = new Config(); True(c.KeepAwake, "mặc định giữ máy thức"); c.KeepAwake = false; True(!Config.FromDict(c.ToDict()).KeepAwake, "lưu và đọc lại keep_awake");
    });

    Run("Dọn dẹp: nhật ký quá hạn và vượt dung lượng bị xoá, file mới nhất luôn được giữ", () => {
      var d = Path.Combine(dir, "logs-prune"); Directory.CreateDirectory(d); var now = new DateTime(2026, 6, 30, 0, 0, 0, DateTimeKind.Utc);
      Action<string, int, int> make = (name, daysOld, kb) => { var f = Path.Combine(d, name); File.WriteAllBytes(f, new byte[kb * 1024]); File.SetLastWriteTimeUtc(f, now.AddDays(-daysOld)); };
      make("bridge-old.log", 20, 1); make("bridge-a.log", 5, 400); make("bridge-b.log", 3, 400); make("bridge-c.log.1", 1, 400); make("bridge-d.log", 0, 400); make("khac.txt", 99, 1);
      Eq(1, Log.Prune(d, now, 14, 10L << 20), "chỉ xoá file quá 14 ngày");
      True(!File.Exists(Path.Combine(d, "bridge-old.log")) && File.Exists(Path.Combine(d, "khac.txt")), "không đụng file không phải nhật ký");
      Eq(2, Log.Prune(d, now, 14, 900 * 1024), "vượt dung lượng thì xoá từ cũ nhất");
      True(!File.Exists(Path.Combine(d, "bridge-a.log")) && !File.Exists(Path.Combine(d, "bridge-b.log")) && File.Exists(Path.Combine(d, "bridge-d.log")), "giữ file mới");
      Eq(1, Log.Prune(d, now, 14, 1), "giới hạn quá nhỏ vẫn giữ file mới nhất"); True(File.Exists(Path.Combine(d, "bridge-d.log")), "file hôm nay còn");
    });
    Run("Dọn dẹp: xoá thư mục job mồ côi và file job quá 30 ngày, giữ job còn hạn", () => {
      var r = new Rig("sweep"); r.Time = Clock.Now();
      r.Http.On = q => Reply(Job("s1", "tem", 280, 8), Job("s2", "tem", 280, 8)); r.Engine.PollOnce();
      var orphan = Path.Combine(r.Dir, "jobs", "mo-coi"); Directory.CreateDirectory(orphan); File.WriteAllText(Path.Combine(orphan, "payload.bin"), "x");
      Directory.SetLastWriteTimeUtc(r.Engine.JobDir("s1"), DateTime.UtcNow.AddDays(-40));
      Eq(2, r.Engine.Sweep(), "số thư mục đã xoá");
      True(!Directory.Exists(orphan) && !Directory.Exists(r.Engine.JobDir("s1")) && Directory.Exists(r.Engine.JobDir("s2")), "đúng thư mục");
      True(r.Store.Get("s1") != null, "job cũ vẫn còn trong danh sách"); Eq(0, r.Engine.Sweep(), "chạy lại không xoá gì");
    });

    Run("Quét mạng: thấy cổng đang mở, bỏ qua cổng đóng", () => {
      var l = new System.Net.Sockets.TcpListener(System.Net.IPAddress.Loopback, 0); l.Start();
      int port = ((System.Net.IPEndPoint)l.LocalEndpoint).Port;
      try { Eq("127.0.0.1", string.Join(",", Scan.Probe(new List<string> { "127.0.0.1" }, port, 500).ToArray()), "cổng mở"); } finally { l.Stop(); }
      Eq(0, Scan.Probe(new List<string> { "127.0.0.1" }, port, 500).Count, "cổng đã đóng");
      foreach (var n in Scan.Subnets()) True(n.StartsWith("10.") || n.StartsWith("172.") || n.StartsWith("192.168."), "chỉ dải riêng tư: " + n);
    });

    try { Directory.Delete(dir, true); } catch { }
    Console.WriteLine(failed == 0 ? "Tất cả test đều qua." : failed + " test KHÔNG qua.");
    return failed == 0 ? 0 : 1;
  }
}
