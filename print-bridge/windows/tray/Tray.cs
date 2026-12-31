// Ứng dụng Windows Forms nằm ở khay hệ thống: xem trạng thái và cấu hình bridge.
// Chỉ là giao diện. Việc in do service làm; app này gọi service qua http://127.0.0.1:<cổng> nên tắt app không ảnh hưởng việc in.
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

class Unreachable : Exception { public Unreachable() : base("Service không phản hồi") { } }

/// Gọi API nội bộ của service. Header X-Print-Bridge là dấu mà trang web lạ không gửi được.
class Api {
  public readonly int Port;
  public Api(int port) { Port = port; }
  public string Root { get { return "http://127.0.0.1:" + Port; } }

  HttpWebRequest Req(string method, string path, int timeout) {
    var r = (HttpWebRequest)WebRequest.Create(Root + path);
    r.Method = method; r.Proxy = null; r.Timeout = timeout; r.ReadWriteTimeout = timeout; r.KeepAlive = false;
    r.ServicePoint.Expect100Continue = false; r.Headers["X-Print-Bridge"] = "1";
    return r;
  }
  static byte[] All(WebResponse res) { using (var s = res.GetResponseStream()) { var m = new MemoryStream(); s.CopyTo(m); return m.ToArray(); } }

  byte[] Send(string method, string path, object body, int timeout) {
    try {
      var r = Req(method, path, timeout);
      if (body != null) { var b = Encoding.UTF8.GetBytes(J.Write(body)); r.ContentType = "application/json"; r.ContentLength = b.Length; using (var s = r.GetRequestStream()) s.Write(b, 0, b.Length); }
      else if (method != "GET") r.ContentLength = 0;
      using (var res = r.GetResponse()) return All(res);
    } catch (WebException e) {
      var res = e.Response as HttpWebResponse; if (res == null) throw new Unreachable();
      string msg = null; int status = (int)res.StatusCode;
      using (res) { try { msg = J.Str(J.Obj(J.Parse(Encoding.UTF8.GetString(All(res)))), "error", null); } catch { } }
      throw new Exception(msg ?? ("HTTP " + status));
    }
  }
  public object Call(string method, string path, object body = null, int timeout = 30000) { return J.Parse(Encoding.UTF8.GetString(Send(method, path, body, timeout))); }
  public byte[] Bytes(string path) { return Send("GET", path, null, 10000); }
}

static class Ui {
  public static readonly Color Ok = Color.FromArgb(0x12, 0x80, 0x5c), Bad = Color.FromArgb(0xb4, 0x23, 0x18), Warn = Color.FromArgb(0x9a, 0x67, 0x00), Mute = Color.FromArgb(0x66, 0x70, 0x85);
  // Bảng màu và kiểu chữ theo gampos.com: chữ đen ấm, xanh thương hiệu, nền xanh rất nhạt, nút đen bo tròn, chữ đậm.
  public static readonly Color Ink = Color.FromArgb(0x1c, 0x1b, 0x1a), Blue = Color.FromArgb(0x1e, 0x55, 0xf5), Page = Color.FromArgb(0xf2, 0xf6, 0xfd), Line = Color.FromArgb(0xcf, 0xca, 0xc4), Soft = Color.FromArgb(0xf0, 0xee, 0xeb);
  public static readonly Font Base = new Font("Segoe UI", 10f), Bold = new Font("Segoe UI", 10f, FontStyle.Bold), Head = new Font("Segoe UI", 15f, FontStyle.Bold), Mono = new Font("Consolas", 9.5f);
  public static Color Tint(Color c) { return Color.FromArgb(255 - (255 - c.R) / 8, 255 - (255 - c.G) / 8, 255 - (255 - c.B) / 8); }
  public static GraphicsPath Round(RectangleF r, float d) {
    var p = new GraphicsPath(); d = Math.Min(d, Math.Min(r.Width, r.Height));
    p.AddArc(r.X, r.Y, d, d, 180, 90); p.AddArc(r.Right - d, r.Y, d, d, 270, 90); p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90); p.AddArc(r.X, r.Bottom - d, d, d, 90, 90); p.CloseFigure(); return p;
  }
  public static RoundButton Pri(string text, EventHandler click) { var b = Btn(text, click); b.Primary = true; return b; }
  public static RoundButton Red(string text, EventHandler click) { var b = Btn(text, click); b.Danger = true; return b; }

  /// Chạy việc gọi service ở luồng nền rồi trả kết quả về luồng giao diện, để cửa sổ không đứng hình.
  public static void Run(Control owner, Func<object> work, Action<object> done, Action<Exception> fail) {
    ThreadPool.QueueUserWorkItem(delegate {
      object r = null; Exception err = null;
      try { r = work(); } catch (Exception e) { err = e; }
      try {
        if (owner.IsDisposed || !owner.IsHandleCreated) return;
        owner.BeginInvoke((MethodInvoker)delegate { if (owner.IsDisposed) return; if (err != null) { if (fail != null) fail(err); } else if (done != null) done(r); });
      } catch { }
    });
  }
  public static void Say(Label l, string text, bool bad) { l.Text = text ?? ""; l.ForeColor = bad ? Bad : Ok; }
  public static RoundButton Btn(string text, EventHandler click) { var b = new RoundButton { Text = text, Font = Bold, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Padding = new Padding(12, 4, 12, 4), Margin = new Padding(0, 3, 8, 3) }; b.Click += click; return b; }
  public static Label Hint(string text, int width) { return new Label { Text = text, AutoSize = true, MaximumSize = new Size(width, 0), ForeColor = Mute, Margin = new Padding(3, 4, 3, 6) }; }
  public static string Time(long ms) { return ms <= 0 ? "" : new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMilliseconds(ms).ToLocalTime().ToString("HH:mm:ss"); }
  public static string Kind(string k) { return k == "tem" ? "Tem dán ly" : "Bill, phiếu bếp"; }
  public static string Proto(string p) { return p == "tspl" ? "TSPL" : p == "escpos" ? "ESC/POS" : p == "zpl" ? "ZPL" : p == "driver" ? "Driver Windows" : p; }

  [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr h);
  /// Biểu tượng khay: máy in nhỏ kèm chấm màu trạng thái. Vẽ lúc chạy nên không cần file .ico.
  public static Icon MakeIcon(Color dot, int size) {
    using (var bmp = new Bitmap(size, size, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(bmp)) {
        g.SmoothingMode = SmoothingMode.AntiAlias; g.Clear(Color.Transparent); float u = size / 16f;
        using (var body = new SolidBrush(Blue)) using (var paper = new SolidBrush(Color.White)) using (var edge = new Pen(Blue, u)) {
          g.FillRectangle(paper, 4 * u, 1 * u, 8 * u, 5 * u); g.DrawRectangle(edge, 4 * u, 1 * u, 8 * u, 5 * u);
          g.FillRectangle(body, 1 * u, 5 * u, 14 * u, 7 * u);
          g.FillRectangle(paper, 4 * u, 9 * u, 8 * u, 5.5f * u); g.DrawRectangle(edge, 4 * u, 9 * u, 8 * u, 5.5f * u);
        }
        using (var ring = new SolidBrush(Color.White)) g.FillEllipse(ring, 8.5f * u, 8.5f * u, 7.5f * u, 7.5f * u);
        using (var b = new SolidBrush(dot)) g.FillEllipse(b, 9.5f * u, 9.5f * u, 5.5f * u, 5.5f * u);
      }
      IntPtr h = bmp.GetHicon();
      try { using (var tmp = Icon.FromHandle(h)) return (Icon)tmp.Clone(); } finally { DestroyIcon(h); }
    }
  }
}

/// Nút bo tròn: nút chính nền đen chữ trắng, nút phụ nền trắng viền mảnh.
class RoundButton : Button {
  public bool Primary, Danger; bool hover, press;
  public RoundButton() { SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true); FlatStyle = FlatStyle.Flat; Cursor = Cursors.Hand; }
  protected override void OnMouseEnter(EventArgs e) { hover = true; Invalidate(); base.OnMouseEnter(e); }
  protected override void OnMouseLeave(EventArgs e) { hover = press = false; Invalidate(); base.OnMouseLeave(e); }
  protected override void OnMouseDown(MouseEventArgs e) { press = true; Invalidate(); base.OnMouseDown(e); }
  protected override void OnMouseUp(MouseEventArgs e) { press = false; Invalidate(); base.OnMouseUp(e); }
  protected override void OnEnabledChanged(EventArgs e) { Invalidate(); base.OnEnabledChanged(e); }
  protected override void OnPaint(PaintEventArgs e) {
    var g = e.Graphics; g.SmoothingMode = SmoothingMode.AntiAlias; g.Clear(Parent != null ? Parent.BackColor : Color.White);
    Color fill = Primary ? (press ? Color.Black : hover ? Color.FromArgb(0x3a, 0x38, 0x36) : Ui.Ink) : (press ? Ui.Soft : hover ? Ui.Page : Color.White);
    Color text = Primary ? Color.White : Danger ? Ui.Bad : Ui.Ink;
    if (!Enabled) { fill = Primary ? Ui.Line : Ui.Soft; text = Primary ? Color.White : Ui.Mute; }
    using (var path = Ui.Round(new RectangleF(0.5f, 0.5f, Width - 1, Height - 1), Height * 0.6f)) {
      using (var b = new SolidBrush(fill)) g.FillPath(b, path);
      if (!Primary) using (var p = new Pen(hover && Enabled ? Color.FromArgb(0xa9, 0xbd, 0xf0) : Ui.Line)) g.DrawPath(p, path);
      if (Focused && ShowFocusCues) using (var p = new Pen(Ui.Blue, 2f)) g.DrawPath(p, path);
    }
    TextRenderer.DrawText(g, Text, Font, ClientRectangle, text, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine);
  }
}

/// Khung trắng bo góc, viền mảnh, đặt trên nền xanh nhạt.
class Card : Panel {
  public Card() { SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true); BackColor = Color.White; }
  protected override void OnPaint(PaintEventArgs e) {
    var g = e.Graphics; g.SmoothingMode = SmoothingMode.AntiAlias; g.Clear(Parent != null ? Parent.BackColor : Ui.Page);
    using (var path = Ui.Round(new RectangleF(0.5f, 0.5f, Width - 1, Height - 1), 28f)) { g.FillPath(Brushes.White, path); using (var p = new Pen(Color.FromArgb(0xdd, 0xe3, 0xee))) g.DrawPath(p, path); }
  }
}

/// Nhãn trạng thái dạng viên thuốc.
class Pill : Label {
  public Color Fill = Ui.Soft;
  public Pill() { SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true); AutoSize = true; Padding = new Padding(12, 5, 12, 5); Font = Ui.Bold; }
  protected override void OnPaint(PaintEventArgs e) {
    var g = e.Graphics; g.SmoothingMode = SmoothingMode.AntiAlias; g.Clear(Parent != null ? Parent.BackColor : Color.White);
    using (var path = Ui.Round(new RectangleF(0.5f, 0.5f, Width - 1, Height - 1), Height - 1)) using (var b = new SolidBrush(Fill)) g.FillPath(b, path);
    TextRenderer.DrawText(g, Text, Font, ClientRectangle, ForeColor, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine);
  }
}

/// Mục điều hướng kiểu thanh menu của trang web: chữ đậm, mục đang chọn có gạch chân.
class NavLabel : Control {
  bool selected, hover;
  public bool Selected { get { return selected; } set { selected = value; Invalidate(); } }
  public NavLabel(string text) {
    SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
    Text = text; Font = Ui.Bold; Cursor = Cursors.Hand; Margin = new Padding(0, 0, 6, 0); Size = new Size(TextRenderer.MeasureText(text, Ui.Bold).Width + 22, 40);
  }
  protected override void OnMouseEnter(EventArgs e) { hover = true; Invalidate(); base.OnMouseEnter(e); }
  protected override void OnMouseLeave(EventArgs e) { hover = false; Invalidate(); base.OnMouseLeave(e); }
  protected override void OnPaint(PaintEventArgs e) {
    var g = e.Graphics; g.Clear(Parent != null ? Parent.BackColor : Color.White);
    TextRenderer.DrawText(g, Text, Font, ClientRectangle, selected || hover ? Ui.Ink : Ui.Mute, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine);
    if (selected) using (var b = new SolidBrush(Ui.Blue)) g.FillRectangle(b, 11, Height - 3, Width - 22, 3);
  }
}

class Opt { public string V, T; public Opt(string v, string t) { V = v; T = t; } public override string ToString() { return T; }
  public static void Select(ComboBox c, string v) { foreach (var o in c.Items) if (((Opt)o).V == v) { c.SelectedItem = o; return; } if (c.Items.Count > 0) c.SelectedIndex = 0; }
  public static string Value(ComboBox c) { var o = c.SelectedItem as Opt; return o == null ? "" : o.V; }
}

class MainForm : Form {
  readonly Api api; readonly string shot; bool allowShow, quitting, busy, toldTray, down; int ticks;
  Dictionary<string, object> state; string lastPrinters, lastJobs, lastLogs, lastLink; int lastFailed = -1;
  readonly NotifyIcon tray; readonly Icon icoOk, icoWarn, icoBad; readonly System.Windows.Forms.Timer timer;
  Label lblMeta, lblConn, lblConnMsg, lblCounters, lblPrinterMsg, lblJobMsg;
  Panel boxPaired, boxPair; TextBox txtCode, txtLogs; Button btnService; ComboBox cboMode; ListView lvPrinters, lvJobs; Panel[] pages; NavLabel[] navs; Pill lblStatus;

  public MainForm(Api api, bool hidden, string shot) {
    this.api = api; this.shot = shot; allowShow = !hidden;
    Text = App.TITLE; Font = Ui.Base; AutoScaleDimensions = new SizeF(96f, 96f); AutoScaleMode = AutoScaleMode.Dpi;
    ClientSize = new Size(980, 640); BackColor = Ui.Page; ForeColor = Ui.Ink; MinimumSize = new Size(700, 440); StartPosition = FormStartPosition.CenterScreen;
    int small = SystemInformation.SmallIconSize.Width;
    icoOk = Ui.MakeIcon(Ui.Ok, small); icoWarn = Ui.MakeIcon(Color.FromArgb(0xf0, 0xa0, 0x00), small); icoBad = Ui.MakeIcon(Color.FromArgb(0xe0, 0x30, 0x20), small);
    Icon = Ui.MakeIcon(Ui.Ok, 32);
    Build();

    var menu = new ContextMenuStrip();
    var open = new ToolStripMenuItem("Mở " + App.TITLE, null, delegate { ShowWindow(); }); open.Font = new Font(open.Font, FontStyle.Bold);
    menu.Items.Add(open);
    menu.Items.Add("Mở trang cấu hình trên trình duyệt", null, delegate { try { Process.Start(new ProcessStartInfo(api.Root + "/") { UseShellExecute = true }); } catch { } });
    menu.Items.Add(new ToolStripSeparator());
    menu.Items.Add("Thoát (service vẫn in bình thường)", null, delegate { quitting = true; Close(); });
    tray = new NotifyIcon { Icon = icoWarn, Text = App.TITLE, ContextMenuStrip = menu, Visible = true };
    tray.MouseClick += delegate(object o, MouseEventArgs e) { if (e.Button == MouseButtons.Left) ShowWindow(); };

    timer = new System.Windows.Forms.Timer { Interval = 2000 }; timer.Tick += delegate { if (Visible || ++ticks % 3 == 0) Poll(); };
    if (!IsHandleCreated) CreateHandle();
    timer.Start(); Poll();
  }

  // ---- Dựng giao diện ----
  void Build() {
    // Đầu trang trắng: biểu tượng xanh + tên đậm bên trái, trạng thái bên phải; dưới là thanh điều hướng; nội dung nằm trong khung trắng trên nền xanh nhạt.
    var head = new Panel { Dock = DockStyle.Top, Height = 60, BackColor = Color.White };
    head.Paint += delegate(object o, PaintEventArgs e) {
      var g = e.Graphics; g.SmoothingMode = SmoothingMode.AntiAlias;
      using (var path = Ui.Round(new RectangleF(20, 14, 32, 32), 16f)) using (var b = new SolidBrush(Ui.Blue)) g.FillPath(b, path);
      g.FillRectangle(Brushes.White, 30, 20, 12, 5); g.FillRectangle(Brushes.White, 26, 26, 20, 9);
      using (var b = new SolidBrush(Ui.Blue)) g.FillRectangle(b, 30, 31, 12, 4);
      g.FillRectangle(Brushes.White, 30, 33, 12, 8);
    };
    head.Controls.Add(new Label { Text = App.TITLE, Font = new Font("Segoe UI", 14f, FontStyle.Bold), ForeColor = Ui.Ink, AutoSize = true, Location = new Point(60, 16), BackColor = Color.White });
    var right = new FlowLayoutPanel { Dock = DockStyle.Right, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, FlowDirection = FlowDirection.RightToLeft, WrapContents = false, Padding = new Padding(0, 14, 16, 0), BackColor = Color.White };
    lblStatus = new Pill { Text = "Đang tải…", ForeColor = Ui.Warn, Fill = Ui.Tint(Ui.Warn), Margin = new Padding(8, 0, 0, 0) };
    lblMeta = new Label { ForeColor = Ui.Mute, AutoSize = true, Margin = new Padding(0, 7, 4, 0) };
    right.Controls.Add(lblStatus); right.Controls.Add(lblMeta); head.Controls.Add(right);

    var nav = new FlowLayoutPanel { Dock = DockStyle.Top, Height = 40, BackColor = Color.White, Padding = new Padding(10, 0, 0, 0), WrapContents = false };
    var rule = new Panel { Dock = DockStyle.Top, Height = 1, BackColor = Color.FromArgb(0xdd, 0xe3, 0xee) };
    var body = new Panel { Dock = DockStyle.Fill, Padding = new Padding(18), BackColor = Ui.Page };
    pages = new[] { TabConnection(), TabPrinters(), TabJobs(), TabLogs() };
    var names = new[] { "Kết nối GAMPOS", "Máy in", "Job gần đây", "Nhật ký" }; navs = new NavLabel[names.Length];
    for (int i = 0; i < names.Length; i++) { int at = i; navs[i] = new NavLabel(names[i]); navs[i].Click += delegate { SelectPage(at); }; nav.Controls.Add(navs[i]); pages[i].Visible = false; body.Controls.Add(pages[i]); }
    Controls.Add(body); Controls.Add(rule); Controls.Add(nav); Controls.Add(head);
    SelectPage(0);
  }
  void SelectPage(int index) { for (int i = 0; i < pages.Length; i++) { pages[i].Visible = i == index; navs[i].Selected = i == index; } }
  static Panel NewPage() { return new Card { Dock = DockStyle.Fill, Padding = new Padding(18, 16, 18, 14) }; }

  static TableLayoutPanel Stack() { var t = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, Padding = new Padding(12), AutoScroll = true }; t.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100)); return t; }
  static FlowLayoutPanel Flow() { return new FlowLayoutPanel { AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, WrapContents = false, Margin = new Padding(0, 0, 0, 4) }; }

  Panel TabConnection() {
    var page = NewPage(); var t = Stack();
    var paired = Flow(); lblConn = new Label { AutoSize = true, Font = Ui.Mono, Margin = new Padding(3, 12, 12, 3) };
    paired.Controls.Add(lblConn); paired.Controls.Add(Ui.Red("Xóa mã", delegate { Unpair(); })); boxPaired = paired; boxPaired.Visible = false;
    var pair = Flow(); txtCode = new TextBox { Width = 520, UseSystemPasswordChar = true, Margin = new Padding(3, 8, 8, 3) };
    var btnPair = Ui.Pri("Kết nối", delegate { Pair(); }); pair.Controls.Add(txtCode); pair.Controls.Add(btnPair); boxPair = pair; boxPair.Visible = false;
    txtCode.KeyDown += delegate(object o, KeyEventArgs e) { if (e.KeyCode == Keys.Enter) { e.SuppressKeyPress = true; Pair(); } };
    lblConnMsg = new Label { AutoSize = true, Margin = new Padding(3, 4, 3, 4) };
    lblCounters = new Label { AutoSize = true, Margin = new Padding(3, 12, 3, 4) };
    btnService = Ui.Btn("Khởi động service", delegate { StartService(); }); btnService.Visible = false; btnService.Margin = new Padding(3, 8, 3, 3);
    t.Controls.Add(new Label { Text = "Mã kết nối của cửa hàng", Font = Ui.Head, AutoSize = true, Margin = new Padding(3, 0, 3, 10) });
    t.Controls.Add(paired); t.Controls.Add(pair); t.Controls.Add(lblConnMsg);
    t.Controls.Add(Ui.Hint("Chép mã tại GAMPOS Admin › Thiết lập › Cửa hàng › Máy in, rồi dán vào ô trên (dạng https://…gampos.com/api/pc/…). Mỗi mã chỉ dùng cho một bridge: hai máy cùng mã sẽ tranh job của nhau. Mã được mã hoá trên máy này và không hiển thị lại.", 760));
    t.Controls.Add(lblCounters); t.Controls.Add(btnService);
    t.Controls.Add(Ui.Hint("Việc in do Windows Service làm và tự chạy khi bật máy. Đóng cửa sổ này thì ứng dụng thu về khay hệ thống; thoát hẳn ứng dụng cũng không làm ngừng in.", 760));
    page.Controls.Add(t); return page;
  }

  static ListView List(params string[] cols) {
    var lv = new ListView { Dock = DockStyle.Fill, View = View.Details, FullRowSelect = true, HideSelection = false, MultiSelect = false, GridLines = false, BorderStyle = BorderStyle.None, BackColor = Color.White, ForeColor = Ui.Ink };
    for (int i = 0; i + 1 < cols.Length; i += 2) lv.Columns.Add(cols[i], int.Parse(cols[i + 1]));
    return lv;
  }

  Panel TabPrinters() {
    var page = NewPage();
    lvPrinters = List("Tên", "170", "Loại", "120", "Kết nối", "210", "Ngôn ngữ", "170", "Trạng thái", "100");
    lvPrinters.DoubleClick += delegate { EditPrinter(); };
    var top = Flow(); top.Dock = DockStyle.Top; top.Padding = new Padding(0, 0, 0, 10);
    top.Controls.Add(Ui.Btn("Thêm máy in bill", delegate { OpenPrinter(Blank("receipt")); })); top.Controls.Add(Ui.Btn("Thêm máy in tem", delegate { OpenPrinter(Blank("label")); }));
    top.Controls.Add(Ui.Btn("Sửa", delegate { EditPrinter(); })); top.Controls.Add(Ui.Red("Xóa", delegate { RemovePrinter(); })); top.Controls.Add(Ui.Btn("In thử", delegate { TestPrinter(); }));
    var bottom = new TableLayoutPanel { Dock = DockStyle.Bottom, AutoSize = true, ColumnCount = 1 };
    var mode = Flow(); cboMode = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = 380, Margin = new Padding(3, 5, 3, 3) };
    cboMode.Items.Add(new Opt("real", "Máy in thật")); cboMode.Items.Add(new Opt("dry_run", "Chạy thử: nhận job nhưng không gửi tới máy in"));
    cboMode.SelectionChangeCommitted += delegate { SetMode(); };
    mode.Controls.Add(new Label { Text = "Chế độ in", AutoSize = true, Margin = new Padding(3, 9, 6, 3) }); mode.Controls.Add(cboMode); mode.Margin = new Padding(0, 6, 0, 0);
    lblPrinterMsg = new Label { AutoSize = true, Margin = new Padding(3, 4, 3, 2) };
    bottom.Controls.Add(lblPrinterMsg); bottom.Controls.Add(mode);
    bottom.Controls.Add(Ui.Hint("GAMPOS chỉ phân biệt hai loại: bill (kèm phiếu bếp, két tiền) và tem dán ly. Mỗi loại dùng máy in đang bật đầu tiên trong danh sách.", 820));
    page.Controls.Add(lvPrinters); page.Controls.Add(top); page.Controls.Add(bottom); return page;
  }

  Panel TabJobs() {
    var page = NewPage();
    lvJobs = List("Giờ", "70", "Loại", "110", "Job", "230", "Trạng thái", "100", "Chi tiết", "330");
    lvJobs.DoubleClick += delegate { ShowPreview(); };
    var top = Flow(); top.Dock = DockStyle.Top; top.Padding = new Padding(0, 0, 0, 10);
    top.Controls.Add(Ui.Btn("Xem ảnh", delegate { ShowPreview(); })); top.Controls.Add(Ui.Btn("In lại", delegate { Reprint(); }));
    lblJobMsg = new Label { AutoSize = true, Dock = DockStyle.Bottom, Padding = new Padding(0, 6, 0, 2) };
    page.Controls.Add(lvJobs); page.Controls.Add(top); page.Controls.Add(lblJobMsg); return page;
  }

  Panel TabLogs() {
    var page = NewPage();
    txtLogs = new TextBox { Dock = DockStyle.Fill, Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Both, WordWrap = false, Font = Ui.Mono, BackColor = Color.White, ForeColor = Ui.Ink, BorderStyle = BorderStyle.None };
    page.Controls.Add(txtLogs); return page;
  }

  // ---- Hiện, ẩn, thoát ----
  protected override void SetVisibleCore(bool value) { base.SetVisibleCore(value && allowShow); } // tự chạy lúc đăng nhập: chỉ hiện biểu tượng khay
  public void ShowWindow() { allowShow = true; Show(); if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal; Activate(); Poll(); }
  protected override void OnResize(EventArgs e) { base.OnResize(e); if (WindowState == FormWindowState.Minimized && tray != null) HideToTray(); }
  void HideToTray() {
    Hide();
    if (!toldTray) { toldTray = true; tray.ShowBalloonTip(4000, App.TITLE, "Vẫn đang chạy ở khay hệ thống. Bấm biểu tượng máy in để mở lại.", ToolTipIcon.Info); }
  }
  protected override void OnFormClosing(FormClosingEventArgs e) {
    if (!quitting && e.CloseReason == CloseReason.UserClosing) { e.Cancel = true; WindowState = FormWindowState.Normal; HideToTray(); return; }
    timer.Stop(); tray.Visible = false; tray.Dispose();
    base.OnFormClosing(e);
  }

  // ---- Trạng thái ----
  void Poll() {
    if (busy) return; busy = true;
    Ui.Run(this, () => api.Call("GET", "/api/state", null, 5000), r => { busy = false; Render(J.Obj(r)); }, e => { busy = false; Down(e.Message); });
  }

  void Status(string link, string text, Color color, Icon icon, string tip, bool alert) {
    lblStatus.Text = text; lblStatus.ForeColor = color; lblStatus.Fill = Ui.Tint(color); lblStatus.Invalidate(); tray.Icon = icon;
    tip = App.TITLE + ": " + tip; tray.Text = tip.Length > 63 ? tip.Substring(0, 63) : tip;
    if (lastLink != null && lastLink != link && alert) tray.ShowBalloonTip(6000, App.TITLE, text, ToolTipIcon.Warning);
    lastLink = link;
  }

  void Down(string message) {
    down = true; btnService.Visible = true;
    Status("down", "Service không phản hồi", Ui.Bad, icoBad, "service không phản hồi", true);
    lblMeta.Text = "Cổng " + api.Port;
    Ui.Say(lblConnMsg, "Không gọi được service tại " + api.Root + ". Service có thể đang dừng hoặc chưa được cài.", true);
  }

  void Render(Dictionary<string, object> s) {
    if (s == null) { Down(""); return; }
    if (down) { down = false; btnService.Visible = false; lblConnMsg.Text = ""; }
    state = s;
    string link = J.Str(s, "link"), store = J.Str(s, "store"), error = J.Str(s, "error");
    string tail = store != "" ? " · Cửa hàng: " + store : (error != "" ? " · " + error : "");
    if (link == "connected") Status(link, "Đã kết nối" + tail, Ui.Ok, icoOk, "đã kết nối" + (store != "" ? " " + store : ""), false);
    else if (link == "wrong_code") Status(link, "Mã kết nối không đúng" + tail, Ui.Bad, icoBad, "mã kết nối không đúng", true);
    else if (link == "offline") Status(link, "Mất kết nối, đang thử lại" + tail, Ui.Bad, icoBad, "mất kết nối, đang thử lại", true);
    else if (link == "connecting") Status(link, "Đang kết nối…", Ui.Warn, icoWarn, "đang kết nối", false);
    else Status(link, "Chưa có mã kết nối", Ui.Warn, icoWarn, "chưa có mã kết nối", false);
    lblMeta.Text = "v" + J.Str(s, "version") + " · " + (J.Str(s, "mode") == "service" ? "Windows Service" : "chạy thử trong console") + (J.Bool(s, "dev", false) ? " · dev" : "");

    bool has = J.Bool(s, "has_code", false);
    boxPaired.Visible = has; boxPair.Visible = !has; lblConn.Text = J.Str(s, "connection");
    var c = J.Obj(J.Get(s, "counters")); int failed = J.Int(c, "failed", 0);
    lblCounters.Text = "Đã in " + J.Int(c, "printed", 0) + " · lỗi " + failed + " · trùng " + J.Int(c, "duplicates", 0) + " · chờ báo máy chủ " + J.Int(s, "pending_acks", 0);
    if (lastFailed >= 0 && failed > lastFailed) tray.ShowBalloonTip(6000, App.TITLE, "Có job in lỗi. Mở ứng dụng để xem chi tiết.", ToolTipIcon.Warning);
    lastFailed = failed;
    if (!cboMode.DroppedDown) Opt.Select(cboMode, J.Str(s, "print_mode", "real"));

    string key = J.Write(J.Get(s, "printers")); if (key != lastPrinters) { lastPrinters = key; RenderPrinters(); }
    key = J.Write(J.Get(s, "jobs")); if (key != lastJobs) { lastJobs = key; RenderJobs(); }
    key = J.Write(J.Get(s, "logs")); if (key != lastLogs) { lastLogs = key; RenderLogs(); }
    if (shot != null) { var dir = shot; BeginInvoke((MethodInvoker)delegate { Shoot(dir); }); }
  }

  static string Selected(ListView lv) { return lv.SelectedItems.Count > 0 ? J.Str((Dictionary<string, object>)lv.SelectedItems[0].Tag, "id") : null; }
  static void Fill(ListView lv, List<ListViewItem> items) {
    string keep = Selected(lv);
    lv.BeginUpdate(); lv.Items.Clear(); lv.Items.AddRange(items.ToArray());
    foreach (ListViewItem i in lv.Items) if (keep != null && J.Str((Dictionary<string, object>)i.Tag, "id") == keep) i.Selected = true;
    lv.EndUpdate();
  }

  void RenderPrinters() {
    var items = new List<ListViewItem>(); var used = new HashSet<string>();
    foreach (var x in J.Arr(J.Get(state, "printers")) ?? new object[0]) {
      var p = J.Obj(x); if (p == null) continue;
      bool enabled = J.Bool(p, "enabled", true), active = enabled && used.Add(J.Str(p, "kind"));
      string proto = J.Str(p, "protocol"), where = J.Str(p, "transport") == "windows" ? "Windows: " + J.Str(p, "queue") : J.Str(p, "host") + ":" + J.Int(p, "port", 9100) + (J.Str(p, "ident") != "" ? " · tự tìm lại khi IP đổi" : "");
      var size = J.Obj(J.Get(p, "label_size_mm"));
      string lang = Ui.Proto(proto) + (J.Str(p, "role") == "label" && proto != "escpos" && proto != "driver" ? " · " + J.Dbl(size, "width", 40) + "×" + J.Dbl(size, "height", 30) + " mm" : "");
      var it = new ListViewItem(new[] { J.Str(p, "name"), Ui.Kind(J.Str(p, "kind")), where, lang, active ? "Đang dùng" : (enabled ? "Dự phòng" : "Tắt") }) { Tag = p };
      if (!enabled) it.ForeColor = Ui.Mute;
      items.Add(it);
    }
    Fill(lvPrinters, items);
  }

  void RenderJobs() {
    var items = new List<ListViewItem>();
    foreach (var x in J.Arr(J.Get(state, "jobs")) ?? new object[0]) {
      var j = J.Obj(x); if (j == null) continue;
      string st = J.Str(j, "status"), text = st == "printed" ? "Đã in" : st == "failed" ? "Lỗi" : st == "printing" ? "Đang in" : st == "unprintable" ? "Không in được" : st;
      var d = J.Obj(J.Get(j, "detail")); string info = J.Str(j, "error");
      if (info == "" && d != null && J.Str(d, "protocol") != "") {
        var parts = new List<string> { Ui.Proto(J.Str(d, "protocol")) };
        if (J.Int(d, "bytes", 0) > 0) parts.Add(J.Int(d, "bytes", 0) + " byte");
        if (J.Str(d, "target") != "") parts.Add(J.Str(d, "target"));
        if (J.Get(d, "duration_ms") != null) parts.Add(J.Int(d, "duration_ms", 0) + " ms");
        if (J.Bool(d, "drawer", false)) parts.Add("mở két");
        if (J.Str(d, "mode") == "dry_run") parts.Add("chạy thử");
        info = string.Join(" · ", parts.ToArray());
      }
      int attempts = J.Int(j, "attempts", 1), dup = J.Int(j, "duplicates", 0);
      string id = J.Str(j, "id") + " (" + J.Int(j, "pages", 0) + " trang" + (attempts > 1 ? ", lần " + attempts : "") + (dup > 0 ? ", gửi lại " + dup : "") + ")";
      var it = new ListViewItem(new[] { Ui.Time(J.Long(j, "updated_at")), Ui.Kind(J.Str(j, "kind")), id, text, info }) { Tag = j };
      if (st == "failed" || st == "unprintable") it.ForeColor = Ui.Bad;
      items.Add(it);
    }
    Fill(lvJobs, items);
  }

  void RenderLogs() {
    var sb = new StringBuilder();
    foreach (var x in J.Arr(J.Get(state, "logs")) ?? new object[0]) {
      var l = J.Obj(x); if (l == null) continue; string level = J.Str(l, "level");
      sb.Append(Ui.Time(J.Long(l, "t"))).Append(level == "error" ? "  LỖI  " : level == "warn" ? "  CHÚ Ý  " : "  ").Append('[').Append(J.Str(l, "tag")).Append("] ").Append(J.Str(l, "msg")).Append("\r\n");
    }
    txtLogs.Text = sb.ToString(); txtLogs.Select(0, 0);
  }

  // ---- Thao tác ----
  void Act(Label msg, string doing, Func<object> work, Func<object, string> ok, string failPrefix) {
    Ui.Say(msg, doing, false); msg.ForeColor = Ui.Mute;
    Ui.Run(this, work, r => { Ui.Say(msg, ok(r), false); Poll(); }, e => { Ui.Say(msg, failPrefix + e.Message, true); Poll(); });
  }
  static Dictionary<string, object> D(string k, object v) { var d = new Dictionary<string, object>(); d[k] = v; return d; }
  bool Confirm(string text) { return MessageBox.Show(this, text, App.TITLE, MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes; }

  void Pair() {
    var code = txtCode.Text.Trim(); if (code == "") { Ui.Say(lblConnMsg, "Dán mã kết nối vào ô trước.", true); return; }
    txtCode.Clear(); // không giữ mã trong ô nhập lâu hơn cần thiết
    Act(lblConnMsg, "Đang lưu mã…", () => api.Call("POST", "/api/connection", D("code", code)), r => "Đã lưu mã, đang kết nối…", "");
  }
  void Unpair() {
    if (!Confirm("Xóa mã kết nối? Bridge sẽ ngừng nhận job cho tới khi dán mã mới.")) return;
    Act(lblConnMsg, "Đang xóa mã…", () => api.Call("DELETE", "/api/connection"), r => "Đã xóa mã kết nối.", "");
  }
  void SetMode() {
    var mode = Opt.Value(cboMode);
    Act(lblPrinterMsg, "Đang đổi chế độ in…", () => api.Call("POST", "/api/settings", D("print_mode", mode)), r => mode == "real" ? "Chế độ in: máy in thật." : "Chế độ chạy thử: nhận job nhưng không gửi tới máy in.", "");
  }
  void StartService() {
    try { Process.Start(new ProcessStartInfo("sc.exe", "start " + App.NAME) { Verb = "runas", UseShellExecute = true, WindowStyle = ProcessWindowStyle.Hidden }); Ui.Say(lblConnMsg, "Đã yêu cầu khởi động service, chờ vài giây…", false); }
    catch (Win32Exception) { Ui.Say(lblConnMsg, "Đã huỷ: cần quyền quản trị để khởi động service.", true); }
  }

  Dictionary<string, object> Pick(ListView lv, Label msg, string what) {
    if (lv.SelectedItems.Count == 0) { Ui.Say(msg, "Chọn " + what + " trong danh sách trước.", true); return null; }
    return (Dictionary<string, object>)lv.SelectedItems[0].Tag;
  }
  static Dictionary<string, object> Blank(string role) {
    var size = new Dictionary<string, object>(); size["width"] = 40; size["height"] = 30;
    var p = new Dictionary<string, object>();
    p["id"] = ""; p["name"] = role == "label" ? "Máy in tem" : "Máy in bill"; p["role"] = role; p["transport"] = "tcp"; p["host"] = ""; p["port"] = 9100; p["queue"] = "";
    p["protocol"] = role == "label" ? "tspl" : "escpos"; p["label_size_mm"] = size; p["gap_mm"] = 2; p["dpi"] = 203; p["left_mm"] = 0; p["head_mm"] = 104; p["enabled"] = true;
    return p;
  }
  void OpenPrinter(Dictionary<string, object> p) {
    using (var f = new PrinterForm(api, p)) if (f.ShowDialog(this) == DialogResult.OK) { Ui.Say(lblPrinterMsg, "Đã lưu " + f.SavedName + ". Bấm \"In thử\" để kiểm tra.", false); Poll(); }
  }
  void EditPrinter() { var p = Pick(lvPrinters, lblPrinterMsg, "máy in"); if (p != null) OpenPrinter(p); }
  void RemovePrinter() {
    var p = Pick(lvPrinters, lblPrinterMsg, "máy in"); if (p == null) return; string name = J.Str(p, "name");
    if (!Confirm("Xóa máy in \"" + name + "\"?")) return;
    Act(lblPrinterMsg, "Đang xóa…", () => api.Call("DELETE", "/api/printers/" + J.Str(p, "id")), r => "Đã xóa " + name + ".", "");
  }
  void TestPrinter() {
    var p = Pick(lvPrinters, lblPrinterMsg, "máy in"); if (p == null) return; string name = J.Str(p, "name");
    Act(lblPrinterMsg, "Đang in thử " + name + "…", () => api.Call("POST", "/api/printers/" + J.Str(p, "id") + "/test"),
      r => { var d = J.Obj(r); return J.Str(d, "mode") == "dry_run" ? "Đang ở chế độ chạy thử: đã tạo lệnh nhưng không gửi tới máy in." : "Đã gửi trang in thử tới " + name + " (" + J.Int(d, "duration_ms", 0) + " ms). Kiểm tra giấy ra từ máy in."; },
      "In thử " + name + " thất bại: ");
  }
  void Reprint() {
    var j = Pick(lvJobs, lblJobMsg, "job"); if (j == null) return; string id = J.Str(j, "id"); var d = J.Obj(J.Get(j, "detail"));
    if (J.Str(j, "status") != "printed" || d == null || J.Str(d, "protocol") == "" || J.Str(d, "protocol") == "driver") { Ui.Say(lblJobMsg, "Chỉ in lại được job đã in bằng lệnh trực tiếp (không phải qua driver).", true); return; }
    if (!Confirm("In lại job " + id + " ra máy in?")) return;
    Act(lblJobMsg, "Đang in lại…", () => api.Call("POST", "/api/jobs/" + Uri.EscapeDataString(id) + "/reprint"), r => "Đã gửi lại job " + id + " tới máy in.", "In lại thất bại: ");
  }
  void ShowPreview() {
    var j = Pick(lvJobs, lblJobMsg, "job"); if (j == null) return; string id = J.Str(j, "id");
    Ui.Run(this, () => api.Bytes("/api/jobs/" + Uri.EscapeDataString(id) + "/preview"),
      r => { using (var f = new PreviewForm(id, (byte[])r)) f.ShowDialog(this); }, e => Ui.Say(lblJobMsg, "Không có ảnh xem trước cho job " + id + ".", true));
  }

  // ---- Chụp cửa sổ để kiểm tra giao diện khi phát triển (tray --shot <thư mục>) ----
  void Shoot(string dir) {
    if (quitting) return; quitting = true; timer.Stop();
    Directory.CreateDirectory(dir);
    for (int i = 0; i < pages.Length; i++) { SelectPage(i); Save(this, Path.Combine(dir, "tab" + (i + 1) + ".png")); }
    foreach (var role in new[] { "label", "receipt" }) using (var f = new PrinterForm(api, Blank(role))) { f.Show(this); Save(f, Path.Combine(dir, "printer-" + role + ".png")); f.Close(); }
    Close();
  }
  static void Save(Form f, string file) {
    f.Refresh(); Application.DoEvents();
    using (var b = new Bitmap(f.Width, f.Height)) { f.DrawToBitmap(b, new Rectangle(0, 0, f.Width, f.Height)); b.Save(file, ImageFormat.Png); }
  }
}

/// Hộp thoại thêm hoặc sửa một máy in.
class PrinterForm : Form {
  readonly Api api; readonly Dictionary<string, object> src; readonly bool label;
  public string SavedName = "";
  TableLayoutPanel grid; TextBox txtName, txtHost; ComboBox cboTransport, cboQueue, cboProto; NumericUpDown numPort, numW, numH, numGap, numDpi, numLeft;
  CheckBox chkEnabled; Label lblScan, lblProto, lblErr, lblLeft; ListBox lstScan; Button btnScan, btnSave;
  Control[] rowHost, rowPort, rowScan, rowFound, rowQueue, rowQueueHint, rowW, rowH, rowGap, rowDpi, rowLeft, rowLeftHint;

  public PrinterForm(Api api, Dictionary<string, object> p) {
    this.api = api; src = p; label = J.Str(p, "role") == "label";
    Text = (J.Str(p, "id") != "" ? "Sửa " : "Thêm ") + (label ? "máy in tem" : "máy in bill");
    Font = Ui.Base; AutoScaleDimensions = new SizeF(96f, 96f); AutoScaleMode = AutoScaleMode.Dpi;
    BackColor = Color.White; ForeColor = Ui.Ink; FormBorderStyle = FormBorderStyle.FixedDialog; MaximizeBox = false; MinimizeBox = false; ShowInTaskbar = false; StartPosition = FormStartPosition.CenterParent;
    AutoSize = true; AutoSizeMode = AutoSizeMode.GrowAndShrink; Padding = new Padding(12);
    grid = new TableLayoutPanel { ColumnCount = 2, RowCount = 0,AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, Location = new Point(12, 12) };
    grid.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize)); grid.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));

    txtName = new TextBox { Width = 330, MaxLength = 80, Text = J.Str(p, "name") }; Row("Tên", txtName);
    cboTransport = Combo(330); cboTransport.Items.Add(new Opt("tcp", "Mạng LAN (địa chỉ IP, cổng 9100)")); cboTransport.Items.Add(new Opt("windows", "Máy in đã cài trong Windows (USB, LPT, chia sẻ)"));
    Row("Kết nối", cboTransport);

    txtHost = new TextBox { Width = 200, Text = J.Str(p, "host") }; rowHost = Row("Địa chỉ IP hoặc tên máy", txtHost);
    numPort = Num(1, 65535, 0, J.Dbl(p, "port", 9100)); rowPort = Row("Cổng", numPort);
    var scan = new FlowLayoutPanel { AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, WrapContents = false, Margin = new Padding(0) };
    btnScan = Ui.Btn("Tìm máy in trong mạng", delegate { Scan(); }); btnScan.Margin = new Padding(3);
    scan.Controls.Add(btnScan); rowScan = Row("", scan);
    lblScan = Ui.Hint("", 330); lstScan = new ListBox { Width = 330, Height = 70, Font = Ui.Mono, IntegralHeight = false };
    lstScan.SelectedIndexChanged += delegate { var o = lstScan.SelectedItem as Opt; if (o != null) txtHost.Text = o.V; };
    var found = new FlowLayoutPanel { AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, FlowDirection = FlowDirection.TopDown, WrapContents = false, Margin = new Padding(0) };
    found.Controls.Add(lblScan); found.Controls.Add(lstScan); rowFound = Row("", found); lstScan.Visible = false;

    var queue = new FlowLayoutPanel { AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, WrapContents = false, Margin = new Padding(0) };
    cboQueue = Combo(250); queue.Controls.Add(cboQueue); var reload = Ui.Btn("Tải lại", delegate { LoadQueues(Opt.Value(cboQueue)); }); reload.Margin = new Padding(3, 2, 0, 2); queue.Controls.Add(reload);
    rowQueue = Row("Máy in Windows", queue);
    rowQueueHint = Row("", Ui.Hint("Service chỉ thấy máy in cài cho cả máy. Máy in mạng thêm riêng cho một tài khoản Windows sẽ không có ở đây.", 330));

    cboProto = Combo(330); Row("Ngôn ngữ máy in", cboProto);
    lblProto = Ui.Hint("", 330); Row("", lblProto);

    var size = J.Obj(J.Get(p, "label_size_mm"));
    numW = Num(10, 200, 1, J.Dbl(size, "width", 40)); rowW = Row("Tem rộng (mm)", numW);
    numH = Num(10, 300, 1, J.Dbl(size, "height", 30)); rowH = Row("Tem cao (mm)", numH);
    numGap = Num(0, 20, 1, J.Dbl(p, "gap_mm", 2)); rowGap = Row("Khe hở (mm)", numGap);
    numDpi = Num(100, 600, 0, J.Dbl(p, "dpi", 203)); rowDpi = Row("DPI", numDpi);
    numLeft = Num(0, 200, 1, J.Dbl(p, "left_mm", 0)); rowLeft = Row("Lề trái (mm)", numLeft);
    lblLeft = Ui.Hint("Lề trái: để 0 nếu tem in đúng chỗ. Nếu ảnh bị lệch ngang (ví dụ APOS 420B với cuộn 40 mm), nhập khoảng cách từ mép trái đầu in tới mép trái con tem.", 330);
    rowLeftHint = Row("", lblLeft);

    chkEnabled = new CheckBox { Text = "Đang dùng máy in này", AutoSize = true, Checked = J.Bool(p, "enabled", true), Margin = new Padding(3, 6, 3, 3) }; Row("", chkEnabled);
    lblErr = new Label { AutoSize = true, MaximumSize = new Size(330, 0), ForeColor = Ui.Bad }; Row("", lblErr);
    var end = new FlowLayoutPanel { AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, FlowDirection = FlowDirection.RightToLeft, Anchor = AnchorStyles.Right, Margin = new Padding(0, 8, 0, 0) };
    var cancel = Ui.Btn("Hủy", delegate { DialogResult = DialogResult.Cancel; }); btnSave = Ui.Pri("Lưu", delegate { SavePrinter(); });
    end.Controls.Add(cancel); end.Controls.Add(btnSave); Row("", end);
    Controls.Add(grid); AcceptButton = btnSave; CancelButton = cancel;

    Opt.Select(cboTransport, J.Str(p, "transport", "tcp"));
    cboTransport.SelectedIndexChanged += delegate { Sync(); }; cboProto.SelectedIndexChanged += delegate { if (!syncing) Sync(); };
    Sync(); LoadQueues(J.Str(p, "queue"));
  }

  Control[] Row(string text, Control c) {
    var l = new Label { Text = text, AutoSize = true, Anchor = AnchorStyles.Left, Margin = new Padding(3, 6, 10, 6) };
    int row = grid.RowCount++; grid.Controls.Add(l, 0, row); grid.Controls.Add(c, 1, row); // đặt ô cố định: hàng bị ẩn thì co lại, không làm lệch các hàng khác
    return new Control[] { l, c };
  }
  static ComboBox Combo(int width) { return new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Width = width }; }
  static NumericUpDown Num(double min, double max, int places, double value) {
    var n = new NumericUpDown { Minimum = (decimal)min, Maximum = (decimal)max, DecimalPlaces = places, Increment = places > 0 ? 0.5m : 1m, Width = 90 };
    n.Value = (decimal)Math.Max(min, Math.Min(max, value)); return n;
  }
  static void Vis(Control[] row, bool v) { foreach (var c in row) c.Visible = v; }

  bool syncing;
  /// Hiện đúng các ô cần cho kiểu kết nối và ngôn ngữ đang chọn.
  void Sync() {
    syncing = true;
    bool win = Opt.Value(cboTransport) == "windows";
    string cur = Opt.Value(cboProto); if (cur == "") cur = J.Str(src, "protocol");
    cboProto.Items.Clear();
    if (label) { cboProto.Items.Add(new Opt("tspl", "TSPL (APOS, Xprinter, TSC, Gprinter…)")); cboProto.Items.Add(new Opt("zpl", "ZPL (Zebra)")); cboProto.Items.Add(new Opt("escpos", "ESC/POS (máy in bill dùng in tem)")); }
    else cboProto.Items.Add(new Opt("escpos", "ESC/POS (hầu hết máy in bill nhiệt)"));
    if (win) cboProto.Items.Add(new Opt("driver", "Driver Windows (để driver vẽ, như GAM Print)"));
    Opt.Select(cboProto, cur);
    string proto = Opt.Value(cboProto); bool sized = proto == "tspl" || proto == "zpl";
    lblProto.Text = proto == "driver" ? "Bridge đưa ảnh cho driver Windows in. Dùng khi máy in không nhận lệnh trực tiếp; khổ giấy đặt trong driver của máy in." : (win ? "Bridge gửi thẳng lệnh " + Ui.Proto(proto) + " qua hàng đợi in của Windows, không qua driver." : "");
    lblProto.Visible = lblProto.Text != "";
    Vis(rowHost, !win); Vis(rowPort, !win); Vis(rowScan, !win); Vis(rowFound, !win && lblScan.Text != ""); Vis(rowQueue, win); Vis(rowQueueHint, win);
    Vis(rowW, sized); Vis(rowH, sized); Vis(rowGap, sized); Vis(rowDpi, sized); Vis(rowLeft, proto == "tspl"); Vis(rowLeftHint, proto == "tspl");
    syncing = false;
  }

  void LoadQueues(string selected) {
    cboQueue.Items.Clear(); cboQueue.Items.Add(new Opt("", "Đang tải…")); cboQueue.SelectedIndex = 0;
    Action<object[]> fill = names => {
      cboQueue.Items.Clear(); bool seen = false;
      foreach (var n in names) { var s = n as string; if (s == null) continue; cboQueue.Items.Add(new Opt(s, s)); if (s == selected) seen = true; }
      if (!string.IsNullOrEmpty(selected) && !seen) cboQueue.Items.Insert(0, new Opt(selected, selected));
      if (cboQueue.Items.Count == 0) cboQueue.Items.Add(new Opt("", "Không thấy máy in nào trong Windows"));
      Opt.Select(cboQueue, selected ?? "");
    };
    Ui.Run(this, () => api.Call("GET", "/api/windows-printers"), r => fill(J.Arr(J.Get(J.Obj(r), "printers")) ?? new object[0]), e => fill(new object[0]));
  }

  void Scan() {
    int port = (int)numPort.Value; btnScan.Enabled = false; lstScan.Items.Clear(); lstScan.Visible = false;
    lblScan.Text = "Đang quét cổng " + port + ", mất vài giây…"; Vis(rowFound, true); lstScan.Visible = false;
    var body = new Dictionary<string, object>(); body["port"] = port;
    Ui.Run(this, () => api.Call("POST", "/api/scan", body, 90000), r => {
      btnScan.Enabled = true; var d = J.Obj(r); var nets = new List<string>();
      foreach (var n in J.Arr(J.Get(d, "subnets")) ?? new object[0]) nets.Add(n + ".x");
      var hits = J.Arr(J.Get(d, "found")) ?? new object[0]; string where = string.Join(", ", nets.ToArray());
      foreach (var x in hits) { var f = J.Obj(x); string ip = J.Str(f, "ip"), mac = J.Str(f, "mac"), used = J.Str(f, "used_by"); lstScan.Items.Add(new Opt(ip, ip + (mac != "" ? "  " + mac : "") + (used != "" ? "  đang dùng: " + used : ""))); }
      lstScan.Visible = hits.Length > 0;
      lblScan.Text = nets.Count == 0 ? "Máy này không nối mạng nội bộ nào." : hits.Length > 0 ? "Thấy " + hits.Length + " thiết bị mở cổng " + port + " trong " + where + ". Bấm để chọn, rồi In thử để biết đúng máy."
        : "Không thấy thiết bị nào mở cổng " + port + " trong " + where + ". Kiểm tra máy in đã bật và cắm cùng mạng.";
    }, e => { btnScan.Enabled = true; lblScan.Text = "Không quét được: " + e.Message; });
  }

  void SavePrinter() {
    var p = new Dictionary<string, object>(src); var size = new Dictionary<string, object>();
    size["width"] = (double)numW.Value; size["height"] = (double)numH.Value;
    p["name"] = txtName.Text.Trim(); p["transport"] = Opt.Value(cboTransport); p["host"] = txtHost.Text.Trim(); p["port"] = (int)numPort.Value; p["queue"] = Opt.Value(cboQueue);
    p["protocol"] = Opt.Value(cboProto); p["label_size_mm"] = size; p["gap_mm"] = (double)numGap.Value; p["dpi"] = (int)numDpi.Value; p["left_mm"] = (double)numLeft.Value; p["enabled"] = chkEnabled.Checked;
    btnSave.Enabled = false; lblErr.Text = "";
    Ui.Run(this, () => api.Call("POST", "/api/printers", p), r => { SavedName = J.Str(p, "name"); DialogResult = DialogResult.OK; }, e => { btnSave.Enabled = true; lblErr.Text = e.Message; });
  }
}

/// Ảnh job đã nhận (ảnh 1 bit do máy chủ vẽ sẵn).
class PreviewForm : Form {
  public PreviewForm(string id, byte[] bmp) {
    Text = "Job " + id; Font = Ui.Base; StartPosition = FormStartPosition.CenterParent; MinimizeBox = false; ShowInTaskbar = false; BackColor = Color.FromArgb(0xe3, 0xe7, 0xee);
    Bitmap img; using (var m = new MemoryStream(bmp)) using (var raw = Image.FromStream(m)) img = new Bitmap(raw);
    var area = Screen.PrimaryScreen.WorkingArea;
    ClientSize = new Size(Math.Min(Math.Max(img.Width + 40, 320), area.Width - 80), Math.Min(Math.Max(img.Height + 40, 200), area.Height - 80));
    var scroll = new Panel { Dock = DockStyle.Fill, AutoScroll = true, Padding = new Padding(20) };
    scroll.Controls.Add(new PictureBox { Image = img, SizeMode = PictureBoxSizeMode.AutoSize, Location = new Point(20, 20), BackColor = Color.White });
    Controls.Add(scroll);
    KeyPreview = true; KeyDown += delegate(object o, KeyEventArgs e) { if (e.KeyCode == Keys.Escape) Close(); };
    Disposed += delegate { img.Dispose(); };
  }
}

static class Tray {
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

  /// Mỗi phiên đăng nhập chỉ một biểu tượng khay. Mở lần nữa thì báo cho bản đang chạy hiện cửa sổ lên.
  public static int Run(int port, bool hidden, string shot) {
    string name = "Local\\GamPrintBridgeTray-" + port + (shot != null ? "-shot" : "");
    bool first; var single = new Mutex(true, name, out first);
    var show = new EventWaitHandle(false, EventResetMode.AutoReset, name + "-show");
    if (!first) { if (!hidden) show.Set(); return 0; }
    try { SetProcessDPIAware(); } catch { }
    Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
    Application.ThreadException += delegate(object o, ThreadExceptionEventArgs e) { MessageBox.Show(e.Exception.Message, App.TITLE, MessageBoxButtons.OK, MessageBoxIcon.Warning); };
    using (var form = new MainForm(new Api(port), hidden, shot)) {
      var waiter = new Thread(delegate() { while (true) { show.WaitOne(); try { form.BeginInvoke((MethodInvoker)form.ShowWindow); } catch { return; } } }) { IsBackground = true };
      waiter.Start();
      Application.Run(form);
    }
    GC.KeepAlive(single);
    return 0;
  }
}
