// GAM Print Bridge (bản Windows Forms): một exe duy nhất, độc lập với PrintBridge.exe cũ.
// Bấm đúp: lần đầu thì cài (service riêng + tự mở ở khay khi đăng nhập + mục gỡ trong Apps), các lần sau thì mở cửa sổ.
// Windows gọi exe không tham số trong phiên service: chạy phần in ngầm.
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Security.Principal;
using System.ServiceProcess;
using System.Windows.Forms;
using Microsoft.Win32;

static class App {
  // Tên service, thư mục và cổng đều khác bản cũ (GamPrintBridge, cổng 4170) để hai bản không đụng nhau.
  public const string NAME = "GamPrintBridgeApp", TITLE = "GAM Print Bridge", EXE = "PrintBridgeApp.exe";
  public const int PORT = 4180;
  public static string DataDir { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), NAME); } }
  public static string InstallDir { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), NAME); } }
  public static string Installed { get { return Path.Combine(InstallDir, EXE); } }
  public static string Self { get { return Assembly.GetExecutingAssembly().Location; } }
}

class AppService : ServiceBase {
  Bridge bridge;
  public AppService() { ServiceName = App.NAME; CanShutdown = true; }
  protected override void OnStart(string[] args) { bridge = new Bridge(App.DataDir, false, App.PORT, true); bridge.Start(); }
  protected override void OnStop() { if (bridge != null) bridge.Stop(); }
  protected override void OnShutdown() { if (bridge != null) bridge.Stop(); }
}

static class Setup {
  const string RUN = @"Software\Microsoft\Windows\CurrentVersion\Run", UNINSTALL = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\" + App.NAME;
  static string Lnk { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonStartMenu), "Programs", App.TITLE + ".lnk"); } }

  [STAThread] static int Main(string[] args) {
    if (args.Length == 0 && !Environment.UserInteractive) { ServiceBase.Run(new AppService()); return 0; }
    Application.EnableVisualStyles();
    string cmd = args.Length > 0 && !args[0].StartsWith("--") ? args[0].ToLowerInvariant() : "";
    int.TryParse(Arg(args, "--parent") ?? "0", out keep);
    try {
      if (cmd == "install-elevated") { Install(); return 0; }
      if (cmd == "uninstall-elevated") { Uninstall(Has(args, "--purge")); return 0; }
      if (cmd == "uninstall") return AskUninstall();
      if (cmd != "") { Tell("Tham số không hợp lệ: " + cmd + "\n\nDùng: " + App.EXE + " [uninstall] [--hidden]", MessageBoxIcon.Warning); return 2; }
    } catch (Exception e) { Tell("Lỗi: " + e.Message, MessageBoxIcon.Error); return 1; }

    int port = App.PORT; string p = Arg(args, "--port"), shot = Arg(args, "--shot"); bool dev = p != null && int.TryParse(p, out port); // --port, --shot: chỉ để thử giao diện khi phát triển
    if (!dev) {
      bool same = string.Equals(App.Self, App.Installed, StringComparison.OrdinalIgnoreCase);
      if (!IsInstalled()) {
        if (!Ask(App.TITLE + " chưa được cài trên máy này.\n\nCài đặt ngay? Windows sẽ hỏi quyền quản trị. Sau khi cài, việc in chạy ngầm và tự bật cùng Windows.")) return 0;
        if (!Elevate("install-elevated")) return 1;
        Process.Start(App.Installed); return 0;
      }
      if (!same) { // chạy một bản tải về trong khi máy đã cài: hỏi cập nhật
        if (!Has(args, "--hidden") && Ask("Máy này đã cài " + App.TITLE + " " + InstalledVersion() + ".\n\nCài đè bằng bản này (" + GamposHttp.VERSION + ")? Cấu hình và mã kết nối được giữ nguyên.")) { if (!Elevate("install-elevated")) return 1; }
        if (File.Exists(App.Installed)) { Process.Start(App.Installed); return 0; }
      }
    }
    return Tray.Run(port, Has(args, "--hidden"), shot);
  }

  static bool Has(string[] args, string name) { return Array.IndexOf(args, name) >= 0; }
  static string Arg(string[] args, string name) { int i = Array.IndexOf(args, name); return i >= 0 && i + 1 < args.Length ? args[i + 1] : null; }
  static void Tell(string text, MessageBoxIcon icon) { MessageBox.Show(text, App.TITLE, MessageBoxButtons.OK, icon); }
  static bool Ask(string text) { return MessageBox.Show(text, App.TITLE, MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes; }
  static bool IsAdmin() { using (var id = WindowsIdentity.GetCurrent()) return new WindowsPrincipal(id).IsInRole(WindowsBuiltInRole.Administrator); }
  static ServiceController Find() { foreach (var s in ServiceController.GetServices()) if (string.Equals(s.ServiceName, App.NAME, StringComparison.OrdinalIgnoreCase)) return s; return null; }
  static bool IsInstalled() { return Find() != null; }
  static string InstalledVersion() { try { return FileVersionInfo.GetVersionInfo(App.Installed).ProductVersion ?? ""; } catch { return ""; } }

  /// Chạy lại chính exe này với quyền quản trị (hộp thoại UAC) và chờ xong. Lỗi do bản có quyền tự báo.
  static bool Elevate(string arguments) {
    try { var p = Process.Start(new ProcessStartInfo(App.Self, arguments + " --parent " + Process.GetCurrentProcess().Id) { Verb = "runas", UseShellExecute = true }); p.WaitForExit(); return p.ExitCode == 0; }
    catch (Win32Exception) { Tell("Đã huỷ: chưa thay đổi gì trên máy.", MessageBoxIcon.Information); return false; }
  }

  static void Exec(string file, string arguments) {
    var p = Process.Start(new ProcessStartInfo(file, arguments) { UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true });
    var text = p.StandardOutput.ReadToEnd() + p.StandardError.ReadToEnd(); p.WaitForExit();
    if (p.ExitCode != 0) throw new Exception(file + " " + arguments + " → mã " + p.ExitCode + "\n" + text.Trim());
  }

  static void StopService() {
    var s = Find(); if (s == null || s.Status == ServiceControllerStatus.Stopped) return;
    try { s.Stop(); } catch { } s.WaitForStatus(ServiceControllerStatus.Stopped, TimeSpan.FromSeconds(40));
  }
  /// Đóng các cửa sổ khay đang chạy từ thư mục cài đặt để chép đè hoặc xoá được file exe.
  static int keep; // tiến trình đang chờ kết quả cài/gỡ: không đóng nó
  static void StopWindows() {
    int me = Process.GetCurrentProcess().Id;
    foreach (var p in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(App.EXE))) {
      try { if (p.Id != me && p.Id != keep && p.SessionId != 0 && string.Equals(p.MainModule.FileName, App.Installed, StringComparison.OrdinalIgnoreCase)) { p.Kill(); p.WaitForExit(5000); } } catch { }
    }
  }

  static void Install() {
    if (!IsAdmin()) throw new Exception("cần quyền quản trị");
    StopService();
    if (!string.Equals(App.Self, App.Installed, StringComparison.OrdinalIgnoreCase)) { StopWindows(); Directory.CreateDirectory(App.InstallDir); File.Copy(App.Self, App.Installed, true); }

    // Thư mục dữ liệu có mã kết nối và job của quán: chỉ quản trị viên, SYSTEM và tài khoản chạy service (LOCAL SERVICE) vào được.
    Directory.CreateDirectory(App.DataDir);
    Exec("icacls.exe", "\"" + App.DataDir + "\" /inheritance:r /grant:r *S-1-5-32-544:(OI)(CI)F *S-1-5-18:(OI)(CI)F *S-1-5-19:(OI)(CI)M");

    // Service quyền thấp, tự chạy sau khi Windows khởi động, tự chạy lại khi lỗi.
    string bin = "binPath= \"\\\"" + App.Installed + "\\\"\" start= delayed-auto DisplayName= \"" + App.TITLE + " (app)\"";
    if (IsInstalled()) Exec("sc.exe", "config " + App.NAME + " " + bin);
    else Exec("sc.exe", "create " + App.NAME + " " + bin + " obj= \"NT AUTHORITY\\LocalService\"");
    Exec("sc.exe", "description " + App.NAME + " \"Nhận lệnh in từ GAMPOS và in bill, tem ra máy in của quán.\"");
    Exec("sc.exe", "failure " + App.NAME + " reset= 86400 actions= restart/5000/restart/5000/restart/60000");
    Exec("sc.exe", "start " + App.NAME);

    // Biểu tượng khay tự mở khi bất kỳ ai đăng nhập; lối tắt Start Menu; mục gỡ trong Settings › Apps.
    using (var k = Registry.LocalMachine.CreateSubKey(RUN)) k.SetValue(App.NAME, "\"" + App.Installed + "\" --hidden");
    try { Shortcut(Lnk, App.Installed); } catch { }
    using (var k = Registry.LocalMachine.CreateSubKey(UNINSTALL)) {
      k.SetValue("DisplayName", App.TITLE); k.SetValue("DisplayVersion", GamposHttp.VERSION); k.SetValue("Publisher", "GAM");
      k.SetValue("InstallLocation", App.InstallDir); k.SetValue("DisplayIcon", App.Installed); k.SetValue("UninstallString", "\"" + App.Installed + "\" uninstall");
      k.SetValue("NoModify", 1, RegistryValueKind.DWord); k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
      k.SetValue("EstimatedSize", (int)(new FileInfo(App.Installed).Length / 1024), RegistryValueKind.DWord);
    }
  }

  static void Shortcut(string lnk, string target) {
    var t = Type.GetTypeFromProgID("WScript.Shell"); object shell = Activator.CreateInstance(t);
    object s = t.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { lnk });
    s.GetType().InvokeMember("TargetPath", BindingFlags.SetProperty, null, s, new object[] { target });
    s.GetType().InvokeMember("Description", BindingFlags.SetProperty, null, s, new object[] { App.TITLE });
    s.GetType().InvokeMember("Save", BindingFlags.InvokeMethod, null, s, null);
  }

  static int AskUninstall() {
    if (!Ask("Gỡ " + App.TITLE + " khỏi máy này? Máy sẽ ngừng in bill và tem từ GAMPOS.")) return 0;
    bool purge = Ask("Xoá luôn cấu hình máy in, mã kết nối và nhật ký?\n\nChọn No để giữ lại cho lần cài sau.");
    if (!Elevate("uninstall-elevated" + (purge ? " --purge" : ""))) return 1;
    Tell("Đã gỡ " + App.TITLE + ".", MessageBoxIcon.Information); return 0;
  }

  static void Uninstall(bool purge) {
    if (!IsAdmin()) throw new Exception("cần quyền quản trị");
    if (IsInstalled()) { StopService(); Exec("sc.exe", "delete " + App.NAME); }
    StopWindows();
    using (var k = Registry.LocalMachine.OpenSubKey(RUN, true)) if (k != null) k.DeleteValue(App.NAME, false);
    Registry.LocalMachine.DeleteSubKeyTree(UNINSTALL, false);
    try { File.Delete(Lnk); } catch { }
    if (purge) { try { Directory.Delete(App.DataDir, true); } catch { } }
    // Exe đang chạy không tự xoá được: nhờ cmd xoá thư mục cài đặt sau khi các tiến trình này thoát.
    if (Directory.Exists(App.InstallDir)) Process.Start(new ProcessStartInfo("cmd.exe", "/c ping -n 4 127.0.0.1 >nul & rmdir /s /q \"" + App.InstallDir + "\"") { UseShellExecute = false, CreateNoWindow = true });
  }
}
