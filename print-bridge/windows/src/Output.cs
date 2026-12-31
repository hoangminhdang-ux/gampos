// Đưa lệnh tới máy in: TCP 9100 (LAN), hàng đợi máy in của Windows (USB, LPT, chia sẻ), hoặc để driver Windows vẽ.
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Printing;
using System.Net.Sockets;
using System.Runtime.InteropServices;

/// Tách ra để test PollEngine mà không cần máy in.
interface IOutput {
  /// Gửi lệnh thô tới máy in. Ném exception nếu lỗi.
  void Raw(Printer p, byte[] data);
  /// In ảnh qua driver Windows của máy in. Ném exception nếu lỗi.
  void Driver(Printer p, List<Mono> pages, bool drawer);
}

class RealOutput : IOutput {
  public void Raw(Printer p, byte[] data) {
    if (p.Transport == "windows") Spool.SendRaw(p.Queue, data); else Tcp.Send(p.Host, p.Port, data);
  }
  public void Driver(Printer p, List<Mono> pages, bool drawer) {
    if (drawer) Spool.SendRaw(p.Queue, Encoder.DRAWER);
    foreach (var page in pages) Gdi.Print(p.Queue, page, p.Role == Printer.LABEL);
  }
}

static class Tcp {
  public static void Send(string host, int port, byte[] data) {
    using (var c = Connect(host, port)) {
      c.SendTimeout = 15000; c.NoDelay = true;
      var s = c.GetStream();
      s.Write(data, 0, data.Length); s.Flush();
      // Báo hết dữ liệu rồi chờ máy in đóng phía nó: dữ liệu không bị cắt, và máy in không giữ lại kết nối treo
      // (nhiều máy in chỉ nhận vài kết nối cùng lúc; hết chỗ là từ chối mọi lệnh in cho tới khi khởi động lại).
      c.Client.Shutdown(SocketShutdown.Send);
      string key = host + ":" + port; bool known, closes; lock (closing) known = closing.TryGetValue(key, out closes);
      c.ReceiveTimeout = known && !closes ? 300 : 2000; // máy in đã biết là không tự đóng thì không chờ lâu
      bool closed = false;
      try { var junk = new byte[256]; while (s.Read(junk, 0, junk.Length) > 0) { } closed = true; } catch { }
      if (closed || !known) lock (closing) closing[key] = closed;
      else if (closes) Log.Warn("print", "Máy in " + key + " không xác nhận đóng kết nối sau khi nhận lệnh; nếu lặp lại, máy in có thể hết chỗ nhận kết nối");
    }
  }

  /// Máy in ở host:port có tự đóng kết nối khi bridge báo hết dữ liệu không (ghi nhận từ lần gửi trước).
  static readonly Dictionary<string, bool> closing = new Dictionary<string, bool>();

  /// Mở kết nối. Bị từ chối (máy in đang hết chỗ nhận kết nối) thì thử lại 2 lần, cách nhau 0,7 giây.
  static TcpClient Connect(string host, int port) {
    for (int attempt = 1; ; attempt++) {
      var c = new TcpClient();
      try {
        var a = c.BeginConnect(host, port, null, null);
        if (!a.AsyncWaitHandle.WaitOne(5000)) throw new Exception("không kết nối được " + host + ":" + port + " sau 5 giây");
        try { c.EndConnect(a); return c; }
        catch (SocketException e) {
          if (e.SocketErrorCode == SocketError.ConnectionRefused && attempt < 3) { c.Close(); System.Threading.Thread.Sleep(700); continue; }
          throw new Exception("không kết nối được " + host + ":" + port + " (" + (e.SocketErrorCode == SocketError.ConnectionRefused ? "máy in từ chối kết nối: đang bận hoặc hết chỗ nhận kết nối" : e.SocketErrorCode.ToString()) + ")");
        }
      } catch { c.Close(); throw; }
    }
  }
}

/// Hàng đợi in của Windows qua winspool.drv, không cần System.Drawing.
static class Spool {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] class DOCINFO { public string pDocName, pOutputFile, pDataType; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct PRINTER_INFO_4 { public string pPrinterName, pServerName; public int Attributes; }
  [DllImport("winspool.drv", EntryPoint = "OpenPrinterW", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool OpenPrinter(string n, out IntPtr h, IntPtr d);
  [DllImport("winspool.drv", EntryPoint = "StartDocPrinterW", CharSet = CharSet.Unicode, SetLastError = true)] static extern int StartDocPrinter(IntPtr h, int l, [In] DOCINFO d);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool WritePrinter(IntPtr h, byte[] b, int n, out int w);
  [DllImport("winspool.drv", EntryPoint = "EnumPrintersW", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool EnumPrinters(int flags, string name, int level, IntPtr buf, int size, out int needed, out int count);

  static Exception Fail(string what) { return new Exception(what + ": " + new Win32Exception(Marshal.GetLastWin32Error()).Message); }

  /// Gửi nguyên byte (RAW) tới máy in, bỏ qua driver: máy in nhận đúng lệnh TSPL / ESC/POS bridge tạo ra.
  public static void SendRaw(string queue, byte[] data) {
    IntPtr h;
    if (!OpenPrinter(queue, out h, IntPtr.Zero)) throw Fail("không mở được máy in Windows \"" + queue + "\"");
    try {
      if (StartDocPrinter(h, 1, new DOCINFO { pDocName = "GAM Print Bridge", pDataType = "RAW" }) == 0) throw Fail("máy in không nhận dữ liệu RAW");
      try {
        if (!StartPagePrinter(h)) throw Fail("không bắt đầu được trang in");
        int at = 0;
        while (at < data.Length) {
          int n = Math.Min(65536, data.Length - at), wrote; var part = new byte[n]; Buffer.BlockCopy(data, at, part, 0, n);
          if (!WritePrinter(h, part, n, out wrote) || wrote <= 0) throw Fail("ghi tới máy in thất bại");
          at += wrote;
        }
        EndPagePrinter(h);
      } finally { EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
  }

  /// Tên các máy in mà tài khoản đang chạy bridge nhìn thấy (máy in cài cho cả máy + kết nối của tài khoản này).
  public static List<string> List() {
    var names = new List<string>(); int needed, count;
    const int LOCAL = 2, CONNECTIONS = 4;
    EnumPrinters(LOCAL | CONNECTIONS, null, 4, IntPtr.Zero, 0, out needed, out count);
    if (needed <= 0) return names;
    var buf = Marshal.AllocHGlobal(needed);
    try {
      if (!EnumPrinters(LOCAL | CONNECTIONS, null, 4, buf, needed, out needed, out count)) return names;
      int size = Marshal.SizeOf(typeof(PRINTER_INFO_4));
      for (int i = 0; i < count; i++) {
        var info = (PRINTER_INFO_4)Marshal.PtrToStructure(new IntPtr(buf.ToInt64() + (long)i * size), typeof(PRINTER_INFO_4));
        if (!string.IsNullOrEmpty(info.pPrinterName)) names.Add(info.pPrinterName);
      }
    } finally { Marshal.FreeHGlobal(buf); }
    names.Sort(StringComparer.CurrentCultureIgnoreCase);
    return names;
  }
}

/// In ảnh qua driver Windows (như GAM Print của GAMPOS). Dùng khi máy in không nhận lệnh RAW, hoặc không rõ ngôn ngữ máy in.
static class Gdi {
  public static Bitmap ToBitmap(Mono m) {
    var b = new Bitmap(m.Width, m.Height, PixelFormat.Format1bppIndexed);
    var pal = b.Palette; pal.Entries[0] = Color.White; pal.Entries[1] = Color.Black; b.Palette = pal;
    var d = b.LockBits(new Rectangle(0, 0, m.Width, m.Height), ImageLockMode.WriteOnly, PixelFormat.Format1bppIndexed);
    for (int y = 0; y < m.Height; y++) Marshal.Copy(m.Bits, y * m.BytesPerRow, new IntPtr(d.Scan0.ToInt64() + (long)y * d.Stride), m.BytesPerRow);
    b.UnlockBits(d); return b;
  }

  public static void Print(string queue, Mono page, bool label) {
    using (var bmp = ToBitmap(page)) using (var doc = new PrintDocument()) {
      doc.DocumentName = "GAM Print Bridge"; doc.PrinterSettings.PrinterName = queue; doc.PrintController = new StandardPrintController(); // không hiện hộp thoại
      if (!doc.PrinterSettings.IsValid) throw new Exception("không tìm thấy máy in Windows \"" + queue + "\"");
      int from = 0, sheet = 0;
      doc.PrintPage += delegate(object o, PrintPageEventArgs e) {
        // Đơn vị là 1/100 inch. DOT là một chấm của máy in nhiệt 203 chấm mỗi inch.
        const float DOT = 100f / 203; var g = e.Graphics; var a = e.PageSettings.PrintableArea;
        if (a.Width < 100 || a.Height < 50) a = e.PageBounds; // driver không báo vùng in thì lấy cả khổ giấy
        float W = a.Width, H = a.Height;
        if (label) { // tem: vừa khít một tem, nằm giữa
          float k = Math.Min(DOT * 1.3f, Math.Min(W * 0.96f / bmp.Width, H * 0.94f / bmp.Height));
          Draw(g, bmp, new RectangleF((W - bmp.Width * k) / 2, (H - bmp.Height * k) / 2, bmp.Width * k, bmp.Height * k), 0, bmp.Height, false); return;
        }
        float z = W / bmp.Width; bool exact = z > DOT * 0.997f; if (exact) z = DOT; // đủ rộng thì in đúng từng chấm, chữ nét nhất
        int rows = Math.Min(bmp.Height - from, Math.Max(160, (int)(H / z)));
        Draw(g, bmp, new RectangleF(Math.Max(0, (W - bmp.Width * z) / 2), 0, bmp.Width * z, rows * z), from, rows, exact);
        from += rows; e.HasMorePages = from < bmp.Height && ++sheet < 12; // bill dài hơn khổ giấy thì in tiếp
      };
      doc.Print();
    }
  }
  static void Draw(Graphics g, Bitmap b, RectangleF to, int y, int rows, bool exact) {
    g.InterpolationMode = exact ? InterpolationMode.NearestNeighbor : InterpolationMode.HighQualityBicubic; g.PixelOffsetMode = PixelOffsetMode.Half;
    g.DrawImage(b, to, new RectangleF(0, y, b.Width, rows), GraphicsUnit.Pixel);
  }

  /// Trang "In thử" vẽ tại chỗ (không qua GAMPOS), để kiểm máy in và khổ giấy. Có viền hai bên để thấy ảnh có bị cắt không.
  public static Mono Sample(int width, string title) {
    const int h = 200; float k = width / 384f;
    using (var b = new Bitmap(width, h, PixelFormat.Format32bppArgb)) {
      using (var g = Graphics.FromImage(b)) using (var bold = new Font("Segoe UI", 32 * k, FontStyle.Bold, GraphicsUnit.Pixel)) using (var normal = new Font("Segoe UI", 26 * k, GraphicsUnit.Pixel)) {
        g.Clear(Color.White); g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.SingleBitPerPixelGridFit;
        g.DrawString(title, bold, Brushes.Black, 6, 6);
        g.FillRectangle(Brushes.Black, 0, 60, width, 3);
        g.DrawString("Cà phê sữa đá, bạc xỉu", normal, Brushes.Black, 6, 76);
        g.DrawString("In thử " + DateTime.Now.ToString("HH:mm dd/MM"), normal, Brushes.Black, 6, 122);
        g.FillRectangle(Brushes.Black, 0, 0, 3, h); g.FillRectangle(Brushes.Black, width - 3, 0, 3, h);
      }
      var px = new int[width * h];
      var d = b.LockBits(new Rectangle(0, 0, width, h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      for (int y = 0; y < h; y++) Marshal.Copy(new IntPtr(d.Scan0.ToInt64() + (long)y * d.Stride), px, y * width, width);
      b.UnlockBits(d);
      var bits = new byte[width / 8 * h];
      for (int i = 0; i < px.Length; i++) {
        int c = px[i]; double lum = 0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255);
        if (lum < 140) bits[i / width * (width / 8) + ((i % width) >> 3)] |= (byte)(0x80 >> ((i % width) & 7));
      }
      return new Mono(width, h, bits);
    }
  }
}
