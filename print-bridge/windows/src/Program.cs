// GAM Print Bridge cho Windows: một exe, chạy như Windows Service, tự bật cùng Windows.
// Hỏi <quán>.gampos.com có gì cần in rồi in ra máy in LAN hoặc máy in đã cài trong Windows. Không mở cổng ra mạng.
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Security.Principal;
using System.ServiceProcess;
using System.Text;
using System.Threading;

[assembly: AssemblyTitle("GAM Print Bridge")]
[assembly: AssemblyProduct("GAM Print Bridge")]
[assembly: AssemblyVersion("0.1.0.0")]
[assembly: AssemblyFileVersion("0.1.0.0")]

/// Ghép các phần lại: cấu hình, job, vòng poll và trang cấu hình.
class Bridge {
  public readonly string DataDir; public readonly bool Dev, Service;
  public readonly ConfigStore Cfg; public readonly JobStore Jobs; public readonly PollEngine Engine;
  readonly int portOverride; WebUi ui; Thread loop; volatile bool quit; readonly AutoResetEvent wake = new AutoResetEvent(false); Mutex single;

  public Bridge(string dataDir, bool dev, int port, bool service) {
    DataDir = dataDir; Dev = dev; Service = service; portOverride = port;
    Directory.CreateDirectory(dataDir);
    Log.Init(Path.Combine(dataDir, "logs"), !service);
    Cfg = new ConfigStore(dataDir);
    Jobs = new JobStore(Path.Combine(dataDir, "jobs.json"));
    Engine = new PollEngine(() => Cfg.Current, () => Cfg.Connection, Jobs, new RealOutput(), new GamposHttp(), Path.Combine(dataDir, "jobs"));
    Engine.Locator = new LanLocator();
    Engine.Patch = (id, change) => Cfg.Update(c => { var p = c.Find(id); if (p != null) change(p); });
  }

  public void Start() {
    // Hai bridge cùng thư mục dữ liệu sẽ tranh job và ghi đè file của nhau.
    string name; using (var sha = SHA1.Create()) name = "Global\\GamPrintBridge-" + BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(Path.GetFullPath(DataDir).ToLowerInvariant())), 0, 8).Replace("-", "");
    bool first = false;
    try { single = new Mutex(true, name, out first); } catch (UnauthorizedAccessException) { }
    if (!first) throw new Exception("GAM Print Bridge đang chạy rồi với thư mục dữ liệu này (" + DataDir + ")");

    Log.Info("bridge", "GAM Print Bridge " + GamposHttp.VERSION + " khởi động (" + (Service ? "service" : "console") + "), dữ liệu: " + DataDir);
    int n = Jobs.FailInterrupted();
    if (n > 0) Log.Warn("print", n + " job đang in dở khi bridge bị tắt lần trước; sẽ in lại nếu máy chủ gửi lại");
    loop = new Thread(Loop) { IsBackground = true, Name = "poll" }; loop.Start();
    ui = new WebUi(this, portOverride > 0 ? portOverride : Cfg.Current.UiPort); ui.Start();
  }

  public void Stop() {
    quit = true; wake.Set();
    if (ui != null) ui.Stop();
    if (loop != null) loop.Join(20000); // chờ job đang in xong
    Log.Info("bridge", "Đã dừng");
  }
  /// Poll ngay, không chờ hết khoảng nghỉ (sau khi đổi mã kết nối hoặc máy in).
  public void Wake() { wake.Set(); }
  public int UiPort { get { return ui != null ? ui.Port : 0; } }

  [System.Runtime.InteropServices.DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint flags);
  const uint ES_CONTINUOUS = 0x80000000, ES_SYSTEM_REQUIRED = 1;

  /// Dọn dữ liệu cũ để bridge chạy nhiều tháng không làm đầy đĩa: nhật ký quá hạn, thư mục job thừa, file tạm sót lại.
  void Housekeeping() {
    try {
      int logs = Log.Clean(), dirs = Engine.Sweep(), tmp = 0;
      foreach (var f in Directory.GetFiles(DataDir, "*.tmp")) if (File.GetLastWriteTimeUtc(f) < DateTime.UtcNow.AddHours(-1)) try { File.Delete(f); tmp++; } catch { }
      if (logs + dirs + tmp > 0) Log.Info("bridge", "Dọn dẹp: xoá " + logs + " file nhật ký cũ, " + dirs + " thư mục job cũ, " + tmp + " file tạm");
    } catch (Exception e) { Log.Warn("bridge", "Dọn dẹp thất bại: " + e.Message); }
  }

  void Loop() {
    bool awake = false; DateTime cleaned = DateTime.MinValue;
    while (!quit) {
      if ((DateTime.UtcNow - cleaned).TotalHours >= 24) { cleaned = DateTime.UtcNow; Housekeeping(); } // lúc khởi động và mỗi ngày một lần
      // Máy tính ngủ (Sleep) thì bridge dừng theo và bill không in. Khi đã có mã kết nối và máy in, yêu cầu Windows không tự ngủ.
      // Màn hình vẫn tắt như thường. Tắt bằng "keep_awake": false trong config.json.
      bool need = Cfg.Current.KeepAwake && Cfg.Connection != null && Cfg.Current.Kinds().Count > 0;
      if (need != awake) {
        try { SetThreadExecutionState(need ? ES_CONTINUOUS | ES_SYSTEM_REQUIRED : ES_CONTINUOUS); } catch { }
        awake = need;
        Log.Info("bridge", need ? "Giữ máy tính không tự ngủ khi bridge đang chờ phiếu" : "Thôi giữ máy tính thức");
      }
      int wait;
      try { wait = Engine.PollOnce(); }
      catch (Exception e) { Log.Error("bridge", "Lỗi vòng poll: " + ConnectionUrl.Scrub(e.Message, Cfg.Connection)); wait = PollEngine.ERROR_MS; }
      if (quit) break;
      var slept = DateTime.UtcNow;
      wake.WaitOne(wait);
      // Nghỉ quá hạn hơn 10 giây: máy tính vừa ngủ hoặc bị treo. Ghi lại để biết vì sao có phiếu in trễ.
      double late = (DateTime.UtcNow - slept).TotalMilliseconds - wait;
      if (late > 10000 && !quit) { Paused(late); }
    }
    try { SetThreadExecutionState(ES_CONTINUOUS); } catch { }
  }

  public volatile int Pauses; public long LastPauseAt, LastPauseMs;
  void Paused(double ms) {
    Pauses++; LastPauseAt = Clock.Now(); LastPauseMs = (long)ms;
    Log.Warn("bridge", "Bridge bị tạm dừng " + (long)(ms / 1000) + " giây (máy tính ngủ hoặc treo): trong lúc đó không nhận được phiếu");
  }

  public Dictionary<string, object> State() {
    var cfg = Cfg.Current; var c = Engine.Counters; var url = Cfg.Connection;
    var counters = new Dictionary<string, object>();
    counters["polls"] = c.Polls; counters["printed"] = c.Printed; counters["failed"] = c.Failed; counters["duplicates"] = c.Duplicates; counters["unprintable"] = c.Unprintable; counters["sends"] = c.Sends;
    var printers = new List<object>(); foreach (var p in cfg.Printers) printers.Add(p.ToDict());
    var d = new Dictionary<string, object>();
    d["version"] = GamposHttp.VERSION; d["mode"] = Service ? "service" : "console"; d["dev"] = Dev; d["data_dir"] = DataDir; d["now"] = Clock.Now();
    d["link"] = Engine.Link; d["store"] = Engine.StoreName; d["error"] = Engine.Error;
    d["has_code"] = url != null; d["connection"] = url == null ? null : ConnectionUrl.Redact(url); // không bao giờ trả mã đầy đủ ra giao diện
    d["last_print"] = Engine.LastPrint; d["last_print_at"] = Engine.LastPrintAt; d["want"] = J.Strings(cfg.Kinds());
    d["counters"] = counters; d["pending_acks"] = Jobs.PendingAcks; d["print_mode"] = cfg.PrintMode; d["printers"] = printers;
    d["pauses"] = Pauses; d["last_pause_at"] = LastPauseAt; d["last_pause_ms"] = LastPauseMs; d["keep_awake"] = cfg.KeepAwake;
    d["jobs"] = Jobs.Recent(50); d["logs"] = Log.Recent(100);
    return d;
  }
}

class BridgeService : ServiceBase {
  Bridge bridge;
  public BridgeService() { ServiceName = Program.NAME; CanShutdown = true; }
  protected override void OnStart(string[] args) { bridge = new Bridge(Program.DefaultData, false, 0, true); bridge.Start(); }
  protected override void OnStop() { if (bridge != null) bridge.Stop(); }
  protected override void OnShutdown() { if (bridge != null) bridge.Stop(); }
}

static class Program {
  public const string NAME = "GamPrintBridge", TITLE = "GAM Print Bridge";
  public static string DefaultData { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), NAME); } }
  static string InstallDir { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), NAME); } }
  static string Shortcut { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonStartMenu), "Programs", TITLE + ".url"); } }
  static string Self { get { return Assembly.GetExecutingAssembly().Location; } }

  static int Main(string[] args) {
    if (args.Length == 0 && !Environment.UserInteractive) { ServiceBase.Run(new BridgeService()); return 0; } // Windows gọi: chạy như service
    try { Console.OutputEncoding = Encoding.UTF8; } catch { }
    var cmd = args.Length > 0 ? args[0].ToLowerInvariant() : "";
    bool pause = Array.IndexOf(args, "--pause") >= 0; int code;
    try {
      if (cmd == "run") code = Run(args);
      else if (cmd == "install") code = Elevated(args) ? Install() : 0;
      else if (cmd == "uninstall") code = Elevated(args) ? Uninstall(Array.IndexOf(args, "--purge") >= 0) : 0;
      else if (cmd == "open") code = Open();
      else if (cmd == "") code = Installed() ? Open() : (Elevated(new[] { "install" }) ? Install() : 0); // bấm đúp: cài, hoặc mở trang cấu hình nếu đã cài
      else code = Usage();
    } catch (Exception e) { Console.Error.WriteLine("Lỗi: " + e.Message); code = 1; }
    if (pause) { Console.WriteLine(); Console.Write("Nhấn Enter để đóng..."); Console.ReadLine(); }
    return code;
  }

  static int Usage() {
    Console.WriteLine(TITLE + " " + GamposHttp.VERSION);
    Console.WriteLine("  PrintBridge.exe install             cài thành Windows Service, tự chạy khi bật máy");
    Console.WriteLine("  PrintBridge.exe uninstall [--purge] gỡ service (--purge: xoá cả cấu hình và nhật ký)");
    Console.WriteLine("  PrintBridge.exe open                mở trang cấu hình trong trình duyệt");
    Console.WriteLine("  PrintBridge.exe run [--data <thư mục>] [--port <cổng>] [--dev]");
    Console.WriteLine("                                      chạy trong cửa sổ này để thử; --dev cho phép mã kết nối http://localhost");
    return 2;
  }

  static string Arg(string[] args, string name) { int i = Array.IndexOf(args, name); return i >= 0 && i + 1 < args.Length ? args[i + 1] : null; }

  static int Run(string[] args) {
    int port = 0; int.TryParse(Arg(args, "--port") ?? "0", out port);
    var bridge = new Bridge(Arg(args, "--data") ?? DefaultData, Array.IndexOf(args, "--dev") >= 0, port, false);
    var done = new ManualResetEvent(false);
    Console.CancelKeyPress += delegate(object o, ConsoleCancelEventArgs e) { e.Cancel = true; done.Set(); };
    bridge.Start();
    Console.WriteLine("Nhấn Ctrl+C để dừng.");
    // Không có bàn phím (chạy nền khi thử nghiệm): dừng khi có file "stop" trong thư mục dữ liệu.
    var flag = Path.Combine(bridge.DataDir, "stop");
    try { File.Delete(flag); } catch { }
    while (!done.WaitOne(500)) if (File.Exists(flag)) break;
    bridge.Stop();
    return 0;
  }

  // ---- Cài đặt ----
  static bool IsAdmin() { using (var id = WindowsIdentity.GetCurrent()) return new WindowsPrincipal(id).IsInRole(WindowsBuiltInRole.Administrator); }

  /// Trả về true nếu tiến trình này đã có quyền quản trị. Nếu chưa: mở lại chính nó qua hộp thoại UAC, chờ xong rồi trả về false.
  static bool Elevated(string[] args) {
    if (IsAdmin()) return true;
    Console.WriteLine("Cần quyền quản trị: Windows sẽ hỏi xác nhận...");
    try {
      var p = Process.Start(new ProcessStartInfo(Self, string.Join(" ", args) + " --pause") { Verb = "runas", UseShellExecute = true });
      p.WaitForExit();
      if (p.ExitCode == 0 && args[0] == "install") Open();
    } catch (Win32Exception) { Console.WriteLine("Đã huỷ: chưa thay đổi gì."); }
    return false;
  }

  static ServiceController Find() { foreach (var s in ServiceController.GetServices()) if (string.Equals(s.ServiceName, NAME, StringComparison.OrdinalIgnoreCase)) return s; return null; }
  static bool Installed() { return Find() != null; }

  static int Exec(string file, string arguments, bool must = true) {
    var p = Process.Start(new ProcessStartInfo(file, arguments) { UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true });
    var text = p.StandardOutput.ReadToEnd() + p.StandardError.ReadToEnd(); p.WaitForExit();
    if (p.ExitCode != 0 && must) throw new Exception(file + " " + arguments + " → mã " + p.ExitCode + "\n" + text.Trim());
    return p.ExitCode;
  }

  static void StopService() {
    var s = Find(); if (s == null) return;
    if (s.Status != ServiceControllerStatus.Stopped) { try { s.Stop(); } catch { } s.WaitForStatus(ServiceControllerStatus.Stopped, TimeSpan.FromSeconds(40)); }
  }

  static int Install() {
    var exe = Path.Combine(InstallDir, "PrintBridge.exe");
    Console.WriteLine("Cài " + TITLE + " " + GamposHttp.VERSION);
    StopService();
    Directory.CreateDirectory(InstallDir);
    if (!string.Equals(Self, exe, StringComparison.OrdinalIgnoreCase)) File.Copy(Self, exe, true);
    Console.WriteLine("  Chương trình: " + exe);

    // Thư mục dữ liệu: chỉ quản trị viên, SYSTEM và tài khoản chạy service (LOCAL SERVICE) vào được, vì có mã kết nối và job của quán.
    Directory.CreateDirectory(DefaultData);
    Exec("icacls.exe", "\"" + DefaultData + "\" /inheritance:r /grant:r *S-1-5-32-544:(OI)(CI)F *S-1-5-18:(OI)(CI)F *S-1-5-19:(OI)(CI)M");
    Console.WriteLine("  Dữ liệu:      " + DefaultData);

    // Service quyền thấp (LocalService), tự chạy sau khi Windows khởi động, tự chạy lại khi lỗi.
    string bin = "binPath= \"\\\"" + exe + "\\\"\" start= delayed-auto DisplayName= \"" + TITLE + "\"";
    if (Installed()) Exec("sc.exe", "config " + NAME + " " + bin);
    else Exec("sc.exe", "create " + NAME + " " + bin + " obj= \"NT AUTHORITY\\LocalService\"");
    Exec("sc.exe", "description " + NAME + " \"Nhận lệnh in từ GAMPOS và in bill, tem ra máy in của quán.\"");
    Exec("sc.exe", "failure " + NAME + " reset= 86400 actions= restart/5000/restart/5000/restart/60000");
    Exec("sc.exe", "start " + NAME);
    Console.WriteLine("  Service:      " + NAME + " (tự chạy khi bật máy)");

    int port = new ConfigStore(DefaultData).Current.UiPort;
    try { File.WriteAllText(Shortcut, "[InternetShortcut]\r\nURL=http://127.0.0.1:" + port + "/\r\n", Encoding.ASCII); } catch { }
    Console.WriteLine();
    Console.WriteLine("Xong. Trang cấu hình: http://127.0.0.1:" + port + "/  (cũng có trong Start Menu: " + TITLE + ")");
    return 0;
  }

  static int Uninstall(bool purge) {
    if (Installed()) { StopService(); Exec("sc.exe", "delete " + NAME); Console.WriteLine("Đã gỡ service " + NAME); }
    else Console.WriteLine("Service chưa được cài.");
    try { File.Delete(Shortcut); } catch { }
    if (purge) { try { Directory.Delete(DefaultData, true); Console.WriteLine("Đã xoá dữ liệu: " + DefaultData); } catch (Exception e) { Console.WriteLine("Chưa xoá được dữ liệu: " + e.Message); } }
    else Console.WriteLine("Giữ lại cấu hình và nhật ký tại " + DefaultData + " (thêm --purge để xoá).");
    // Exe đang chạy không tự xoá được: nhờ cmd xoá thư mục cài đặt sau khi tiến trình này thoát.
    if (Directory.Exists(InstallDir)) Process.Start(new ProcessStartInfo("cmd.exe", "/c ping -n 3 127.0.0.1 >nul & rmdir /s /q \"" + InstallDir + "\"") { UseShellExecute = false, CreateNoWindow = true });
    return 0;
  }

  static int Open() {
    int port = 4170;
    try { var f = Path.Combine(DefaultData, "config.json"); if (File.Exists(f)) port = Config.FromDict(J.Obj(J.Parse(File.ReadAllText(f, Encoding.UTF8)))).UiPort; } catch { } // người dùng thường không đọc được thư mục dữ liệu: dùng cổng mặc định
    var url = "http://127.0.0.1:" + port + "/";
    Console.WriteLine("Mở " + url);
    try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch { }
    return 0;
  }
}
