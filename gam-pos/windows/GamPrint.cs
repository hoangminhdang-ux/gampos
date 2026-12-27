// GAM Print: chạy trên máy tính Windows của quán. Hỏi <quán>.gampos.com có gì cần in, rồi in ra đúng máy in đã cài trong Windows. Không mở cổng, không phải máy chủ.
// Biên dịch: xem build.sh. Chỉ dùng thư viện có sẵn trong Windows 10 và 11 (.NET Framework 4).
using System;
using System.Collections;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Printing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("GAM Print")]
[assembly: AssemblyProduct("GAM Print")]
[assembly: AssemblyCompany("GAM Coffee")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

static class Program {
  public static string Dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GAM Print");
  [STAThread]
  static void Main(string[] args) {
    bool first; var one = new Mutex(true, "GAM Print", out first);
    if (!first) { MessageBox.Show("GAM Print đang chạy rồi, xem ở thanh dưới màn hình.", "GAM Print"); return; }
    ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; // TLS 1.2
    ServicePointManager.Expect100Continue = false;
    Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
    Application.Run(new Main(Array.IndexOf(args, "/min") >= 0));
    GC.KeepAlive(one);
  }
}

// Một máy in: loại phiếu nào ra máy in nào của Windows
class Slot { public string Kind, Title, Key; public ComboBox Box; }

class Main : Form {
  const string NONE = "Không in";
  readonly Slot[] slots = {
    new Slot { Kind = "", Title = "Máy in bill và phiếu bếp", Key = "bill" },
    new Slot { Kind = "tem", Title = "Máy in tem dán ly", Key = "tem" } };
  readonly Dictionary<string, string> cfg = new Dictionary<string, string>();
  readonly string file = Path.Combine(Program.Dir, "config.txt");
  readonly object gate = new object();
  TextBox code; Label state; CheckBox auto; Thread loop; volatile bool quit; bool ready;

  public Main(bool min) {
    Text = "GAM Print"; Font = new Font("Segoe UI", 10f); BackColor = Color.White; ClientSize = new Size(480, 340);
    FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false; StartPosition = FormStartPosition.CenterScreen;
    try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
    if (min) WindowState = FormWindowState.Minimized;
    Read();
    Put(new Label { Text = "Mã kết nối, chép từ Admin › Thiết lập › Cửa hàng" }, 20, 16, 440, 22);
    code = new TextBox { Text = Get("code") }; Put(code, 20, 40, 340, 28);
    var go = new Button { Text = "Kết nối" }; Put(go, 370, 39, 90, 28); go.Click += delegate { Save(); };
    state = new Label { ForeColor = Color.DimGray, Text = "Chưa kết nối" }; Put(state, 20, 74, 440, 42);
    int y = 122;
    foreach (var x in slots) {
      var s = x;
      Put(new Label { Text = s.Title, Font = new Font(Font, FontStyle.Bold) }, 20, y, 440, 22);
      s.Box = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList }; Put(s.Box, 20, y + 24, 340, 28);
      s.Box.Items.Add(NONE); foreach (string p in PrinterSettings.InstalledPrinters) s.Box.Items.Add(p);
      var was = Get(s.Key); if (was != "" && !s.Box.Items.Contains(was)) s.Box.Items.Add(was);
      s.Box.SelectedItem = was == "" ? NONE : was; s.Box.SelectedIndexChanged += delegate { Save(); };
      var t = new Button { Text = "In thử" }; Put(t, 370, y + 23, 90, 28);
      t.Click += delegate {
        if (Get(s.Key) == "") { MessageBox.Show(this, "Chọn máy in trước.", Text); return; }
        try { using (var b = Sample(s)) Out.Print(Get(s.Key), b, s.Kind == "tem"); } catch (Exception e) { MessageBox.Show(this, e.Message, Text); }
      };
      y += 70;
    }
    auto = new CheckBox { Text = "Tự mở cùng Windows", Checked = Get("auto") != "0" }; Put(auto, 20, y + 4, 300, 26); auto.CheckedChanged += delegate { Save(); };
    Put(new Label { Text = "Để cửa sổ này chạy, thu nhỏ xuống cũng được.", ForeColor = Color.DimGray }, 20, y + 34, 440, 22);
    ready = true;
    FormClosing += delegate(object o, FormClosingEventArgs e) {
      if (e.CloseReason == CloseReason.UserClosing && MessageBox.Show(this, "Tắt GAM Print thì bill sẽ không in. Vẫn tắt?", Text, MessageBoxButtons.YesNo) == DialogResult.No) { e.Cancel = true; return; }
      quit = true;
    };
    loop = new Thread(Loop) { IsBackground = true }; loop.Start();
  }
  void Put(Control c, int x, int y, int w, int h) { c.SetBounds(x, y, w, h); Controls.Add(c); }

  // ---- Cài đặt ----
  string Get(string k) { lock (gate) { string v; return cfg.TryGetValue(k, out v) ? v : ""; } }
  void Read() { try { foreach (var l in File.ReadAllLines(file)) { int i = l.IndexOf('='); if (i > 0) cfg[l.Substring(0, i)] = l.Substring(i + 1); } } catch { } }
  void Save() {
    if (!ready) return;
    lock (gate) {
      cfg["code"] = code.Text.Trim(); cfg["auto"] = auto.Checked ? "1" : "0";
      foreach (var s in slots) { var v = (string)s.Box.SelectedItem; cfg[s.Key] = v == NONE || v == null ? "" : v; }
      try { Directory.CreateDirectory(Program.Dir); var l = new List<string>(); foreach (var p in cfg) l.Add(p.Key + "=" + p.Value); File.WriteAllLines(file, l.ToArray()); }
      catch (Exception e) { MessageBox.Show(this, "Chưa lưu được cài đặt: " + e.Message, Text); }
    }
    Startup();
  }
  // Chép app vào thư mục riêng rồi ghi vào danh sách tự mở của Windows, chỉ cho người dùng này
  void Startup() {
    try {
      using (var r = Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run")) {
        if (!auto.Checked) { r.DeleteValue("GAM Print", false); return; }
        var to = Path.Combine(Program.Dir, "gam-print.exe");
        if (!string.Equals(to, Application.ExecutablePath, StringComparison.OrdinalIgnoreCase)) File.Copy(Application.ExecutablePath, to, true);
        r.SetValue("GAM Print", "\"" + to + "\" /min");
      }
    } catch { }
  }

  // ---- Nhận lệnh in ----
  void Say(string t, bool bad) { if (quit) return; try { BeginInvoke((MethodInvoker)delegate { state.Text = t; state.ForeColor = bad ? Color.Firebrick : Color.SeaGreen; }); } catch { } }
  void Loop() {
    var ok = new List<string>(); var bad = new List<string>(); var done = new Queue<string>(); string last = ""; int wait = 2000;
    while (!IsHandleCreated && !quit) Thread.Sleep(100);
    while (!quit) {
      var url = Get("code"); wait = 2000;
      try {
        Uri u; if (url == "") { Say("Dán mã kết nối rồi bấm Kết nối", true); Thread.Sleep(1000); continue; }
        if (!Uri.TryCreate(url, UriKind.Absolute, out u) || !(u.Scheme == "https" || u.IsLoopback)) { Say("Mã kết nối chưa đúng, chép lại từ Admin", true); Thread.Sleep(1000); continue; }
        var want = new List<string>(); foreach (var s in slots) if (Get(s.Key) != "") want.Add(s.Kind);
        var js = new JavaScriptSerializer { MaxJsonLength = 64000000 };
        var r = (Dictionary<string, object>)js.DeserializeObject(Ask(u, js.Serialize(new { want = want, ok = ok, bad = bad })));
        ok.Clear(); bad.Clear();
        string err = want.Count == 0 ? "Chọn máy in cho từng loại phiếu bên dưới" : "";
        foreach (Dictionary<string, object> j in (IEnumerable)r["jobs"]) {
          var id = (string)j["id"]; if (done.Contains(id)) { ok.Add(id); continue; } // đã in mà máy chủ chưa kịp biết thì không in lại
          var s = Array.Find(slots, x => x.Kind == (string)j["kind"]);
          try {
            var name = Get(s.Key);
            if ((bool)j["drawer"]) Out.Drawer(name);
            foreach (object[] p in (IEnumerable)j["pages"]) using (var b = Out.Picture((object[])p[1], (int)p[0])) Out.Print(name, b, s.Kind == "tem");
            ok.Add(id); done.Enqueue(id); if (done.Count > 200) done.Dequeue(); last = s.Title + " " + DateTime.Now.ToString("HH:mm:ss"); wait = 50;
          } catch (Exception e) { bad.Add(id); err = s.Title + ": " + e.Message; }
        }
        Say(err != "" ? err : "Đã kết nối " + r["store"] + (last == "" ? "" : "\nVừa in: " + last), err != "");
      } catch (WebException e) {
        var h = e.Response as HttpWebResponse; bool no = h != null && h.StatusCode == HttpStatusCode.NotFound; if (h != null) h.Close();
        Say(no ? "Mã kết nối không đúng, chép lại từ Admin" : "Mất kết nối, đang thử lại", true); wait = 4000;
      } catch (Exception e) { Say("Lỗi: " + e.Message, true); wait = 4000; }
      Thread.Sleep(wait);
    }
  }
  static string Ask(Uri u, string body) {
    var q = (HttpWebRequest)WebRequest.Create(u); q.Method = "POST"; q.ContentType = "application/json"; q.Timeout = q.ReadWriteTimeout = 15000; q.UserAgent = "GAM Print 1.0"; q.AllowAutoRedirect = false; q.AutomaticDecompression = DecompressionMethods.GZip;
    var b = Encoding.UTF8.GetBytes(body); using (var s = q.GetRequestStream()) s.Write(b, 0, b.Length);
    using (var a = q.GetResponse()) using (var s = new StreamReader(a.GetResponseStream(), Encoding.UTF8)) return s.ReadToEnd();
  }
  Bitmap Sample(Slot s) {
    var b = new Bitmap(s.Kind == "tem" ? 384 : 576, s.Kind == "tem" ? 200 : 260);
    using (var g = Graphics.FromImage(b)) using (var f = new Font("Segoe UI", 34, FontStyle.Bold, GraphicsUnit.Pixel)) using (var n = new Font("Segoe UI", 26, GraphicsUnit.Pixel)) {
      g.Clear(Color.White); g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.SingleBitPerPixelGridFit;
      g.DrawString(s.Title, f, Brushes.Black, 0, 8); g.FillRectangle(Brushes.Black, 0, 62, b.Width, 2);
      g.DrawString("Cà phê sữa đá, bạc xỉu\nIn thử " + DateTime.Now.ToString("HH:mm dd/MM"), n, Brushes.Black, 0, 78);
    }
    return b;
  }
}

// ---- In ra máy in của Windows ----
static class Out {
  // Ảnh 1-bit do web vẽ sẵn, gồm nhiều dải [chiều cao, base64]
  public static Bitmap Picture(object[] bands, int w) {
    int h = 0, y = 0; foreach (object[] x in bands) h += (int)x[0];
    var b = new Bitmap(w, h, PixelFormat.Format1bppIndexed); var pal = b.Palette; pal.Entries[0] = Color.White; pal.Entries[1] = Color.Black; b.Palette = pal;
    var d = b.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format1bppIndexed);
    foreach (object[] x in bands) { var t = Convert.FromBase64String((string)x[1]); for (int i = 0; i < (int)x[0]; i++, y++) Marshal.Copy(t, i * w / 8, new IntPtr(d.Scan0.ToInt64() + (long)y * d.Stride), w / 8); }
    b.UnlockBits(d); return b;
  }
  public static void Print(string printer, Bitmap bmp, bool label) {
    using (var doc = new PrintDocument()) {
      doc.DocumentName = "GAM"; doc.PrinterSettings.PrinterName = printer; doc.PrintController = new StandardPrintController(); // không hiện hộp thoại
      if (!doc.PrinterSettings.IsValid) throw new Exception("không tìm thấy máy in trong Windows");
      int from = 0, page = 0;
      doc.PrintPage += delegate(object o, PrintPageEventArgs e) {
        // Đơn vị là 1/100 inch, mặc định của Windows khi in. DOT là một chấm của máy in nhiệt 203 chấm mỗi inch
        const float DOT = 100f / 203; var g = e.Graphics; var a = e.PageSettings.PrintableArea;
        if (a.Width < 100 || a.Height < 50) a = e.PageBounds; // driver không báo vùng in (hoặc báo quá nhỏ) thì lấy cả khổ giấy
        float W = a.Width, H = a.Height;
        if (label) { // tem: vừa khít một tem, nằm giữa
          float k = Math.Min(DOT * 1.3f, Math.Min(W * 0.96f / bmp.Width, H * 0.94f / bmp.Height));
          Draw(g, bmp, new RectangleF((W - bmp.Width * k) / 2, (H - bmp.Height * k) / 2, bmp.Width * k, bmp.Height * k), 0, bmp.Height, false); return;
        }
        float z = W / bmp.Width; bool exact = z > DOT * 0.997f; if (exact) z = DOT; // đủ rộng thì in đúng từng chấm, chữ nét nhất
        int rows = Math.Min(bmp.Height - from, Math.Max(160, (int)(H / z)));
        Draw(g, bmp, new RectangleF(Math.Max(0, (W - bmp.Width * z) / 2), 0, bmp.Width * z, rows * z), from, rows, exact);
        from += rows; e.HasMorePages = from < bmp.Height && ++page < 12; // bill dài hơn khổ giấy thì in tiếp
      };
      doc.Print();
    }
  }
  static void Draw(Graphics g, Bitmap b, RectangleF to, int y, int rows, bool exact) {
    g.InterpolationMode = exact ? InterpolationMode.NearestNeighbor : InterpolationMode.HighQualityBicubic; g.PixelOffsetMode = PixelOffsetMode.Half;
    g.DrawImage(b, to, new RectangleF(0, y, b.Width, rows), GraphicsUnit.Pixel);
  }
  // Mở két: gửi thẳng lệnh tới máy in bill
  public static void Drawer(string printer) {
    IntPtr h; if (!OpenPrinter(printer, out h, IntPtr.Zero)) return;
    try {
      var d = new DOCINFO { pDocName = "GAM", pDataType = "RAW" }; var b = new byte[] { 27, 112, 0, 25, 250 }; int n;
      if (StartDocPrinter(h, 1, d)) { StartPagePrinter(h); WritePrinter(h, b, b.Length, out n); EndPagePrinter(h); EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
  }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] class DOCINFO { public string pDocName, pOutputFile, pDataType; }
  [DllImport("winspool.drv", EntryPoint = "OpenPrinterW", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool OpenPrinter(string n, out IntPtr h, IntPtr d);
  [DllImport("winspool.drv", EntryPoint = "StartDocPrinterW", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool StartDocPrinter(IntPtr h, int l, [In] DOCINFO d);
  [DllImport("winspool.drv")] static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv")] static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv")] static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv")] static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv")] static extern bool WritePrinter(IntPtr h, byte[] b, int n, out int w);
}
