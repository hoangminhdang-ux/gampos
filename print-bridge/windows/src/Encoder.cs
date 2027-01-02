// Chuyển bitmap 1-bit của GAMPOS thành lệnh máy in. Phần này không dùng System.Drawing.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;

/// Bitmap 1-bit: bit 1 = điểm đen, MSB trước, mỗi dòng width/8 byte, không padding (đúng định dạng GAMPOS).
class Mono {
  public readonly int Width, Height; public readonly byte[] Bits;
  public int BytesPerRow { get { return Width / 8; } }
  public Mono(int width, int height, byte[] bits) {
    if (width <= 0 || width % 8 != 0) throw new ArgumentException("width phải là bội của 8");
    if (bits.Length != width / 8 * height) throw new ArgumentException("số byte không khớp kích thước");
    Width = width; Height = height; Bits = bits;
  }
  public bool Black(int x, int y) { return (Bits[y * (Width / 8) + (x >> 3)] & (0x80 >> (x & 7))) != 0; }
}

class Encoded { public byte[] Data; public string Format; }

static class Encoder {
  /// Mở két tiền: ESC p 0 25 250. Gửi TRƯỚC khi in bill.
  public static readonly byte[] DRAWER = { 0x1B, 0x70, 0, 25, 250 };
  /// ESC @: đặt lại máy in.
  public static readonly byte[] INIT = { 0x1B, 0x40 };
  const int RASTER_ROWS = 800;

  static int Round(double d) { return (int)Math.Floor(d + 0.5); }
  static string Num(double d) { return d.ToString(CultureInfo.InvariantCulture); }
  static void Ascii(Stream s, string t) { var b = Encoding.ASCII.GetBytes(t); s.Write(b, 0, b.Length); }

  /// Kích thước tem theo dot của máy in. Chiều rộng làm tròn về bội của 8.
  public static void LabelDots(Printer p, out int w, out int h) {
    w = Math.Max(8, Round(p.LabelW / 25.4 * p.Dpi / 8) * 8);
    h = Math.Max(8, Round(p.LabelH / 25.4 * p.Dpi));
  }

  /// Thu nhỏ cho vừa maxW x maxH, giữ tỷ lệ; không bao giờ phóng to. Vừa sẵn thì trả nguyên bản (in 1:1).
  /// Điểm đích đen khi ít nhất 35% vùng nguồn tương ứng là đen, để nét chữ mảnh không mất.
  public static Mono Fit(Mono src, int maxW, int maxH) {
    if (src.Width <= maxW && src.Height <= maxH) return src;
    double k = Math.Min((double)maxW / src.Width, (double)maxH / src.Height);
    int w = Math.Max(8, (int)(src.Width * k) / 8 * 8);
    int h = Math.Min(maxH, Math.Max(1, Round((double)src.Height * w / src.Width)));
    var bits = new byte[w / 8 * h];
    for (int dy = 0; dy < h; dy++) {
      int y0 = dy * src.Height / h, y1 = Math.Max(y0 + 1, (dy + 1) * src.Height / h);
      for (int dx = 0; dx < w; dx++) {
        int x0 = dx * src.Width / w, x1 = Math.Max(x0 + 1, (dx + 1) * src.Width / w), on = 0;
        for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) if (src.Black(x, y)) on++;
        if (on * 100 >= (y1 - y0) * (x1 - x0) * 35) bits[dy * (w / 8) + (dx >> 3)] |= (byte)(0x80 >> (dx & 7));
      }
    }
    return new Mono(w, h, bits);
  }

  /// ESC/POS: ESC @, mỗi trang là các lệnh raster GS v 0 (tối đa 800 dòng mỗi lệnh) rồi GS V 66 0 (đẩy giấy + cắt).
  public static byte[] Escpos(List<Mono> pages) {
    var o = new MemoryStream();
    o.Write(INIT, 0, 2);
    foreach (var page in pages) {
      int bpr = page.BytesPerRow;
      for (int y = 0; y < page.Height; ) {
        int rows = Math.Min(RASTER_ROWS, page.Height - y);
        o.Write(new byte[] { 0x1D, 0x76, 0x30, 0, (byte)(bpr & 0xFF), (byte)(bpr >> 8), (byte)(rows & 0xFF), (byte)(rows >> 8) }, 0, 8);
        o.Write(page.Bits, y * bpr, rows * bpr);
        y += rows;
      }
      o.Write(new byte[] { 0x1D, 0x56, 66, 0 }, 0, 4);
    }
    return o.ToArray();
  }

  /// TSPL: mỗi trang một con tem. Trong BITMAP bit 0 = đen nên đảo bit. Ảnh được thu vừa tem và canh giữa.
  public static byte[] Tspl(List<Mono> pages, Printer p) {
    int w, h; LabelDots(p, out w, out h);
    // Lề trái > 0: khai báo rộng bằng cả đầu in để gốc toạ độ là mép đầu in, rồi dịch ảnh tới mép tem.
    bool shifted = p.LeftMm > 0;
    double sizeW = shifted ? p.HeadMm : p.LabelW;
    int left = shifted ? Round(p.LeftMm / 25.4 * p.Dpi) : 0;
    var o = new MemoryStream();
    foreach (var page in pages) {
      var m = Fit(page, w, h);
      Ascii(o, "SIZE " + Num(sizeW) + " mm," + Num(p.LabelH) + " mm\r\nGAP " + Num(p.GapMm) + " mm,0 mm\r\nDIRECTION 1\r\nCLS\r\n" +
        "BITMAP " + (left + (w - m.Width) / 2) + "," + ((h - m.Height) / 2) + "," + m.BytesPerRow + "," + m.Height + ",0,");
      var inv = new byte[m.Bits.Length]; for (int i = 0; i < inv.Length; i++) inv[i] = (byte)~m.Bits[i];
      o.Write(inv, 0, inv.Length);
      Ascii(o, "\r\nPRINT 1,1\r\n");
    }
    return o.ToArray();
  }

  /// ZPL: ^GFA,tổng_byte,tổng_byte,byte_mỗi_dòng,hex — bit 1 = đen, không đảo.
  public static byte[] Zpl(List<Mono> pages, Printer p) {
    int w, h; LabelDots(p, out w, out h);
    const string digits = "0123456789ABCDEF";
    var o = new StringBuilder();
    foreach (var page in pages) {
      var m = Fit(page, w, h); int total = m.Bits.Length;
      o.Append("^XA^PW").Append(w).Append("^LL").Append(h).Append("^LH0,0^FO").Append((w - m.Width) / 2).Append(',').Append((h - m.Height) / 2)
        .Append("^GFA,").Append(total).Append(',').Append(total).Append(',').Append(m.BytesPerRow).Append(',');
      foreach (var b in m.Bits) o.Append(digits[b >> 4]).Append(digits[b & 15]);
      o.Append("^FS^PQ1^XZ\r\n");
    }
    return Encoding.ASCII.GetBytes(o.ToString());
  }

  public static Encoded Encode(List<Mono> pages, Printer p) {
    if (p.Protocol == "zpl") return new Encoded { Data = Zpl(pages, p), Format = "zpl" };
    if (p.Protocol == "tspl") return new Encoded { Data = Tspl(pages, p), Format = "tspl" };
    return new Encoded { Data = Escpos(pages), Format = "escpos" };
  }

  /// Ảnh xem trước dạng BMP 1-bit (trình duyệt đọc được), tối đa maxRows dòng đầu.
  public static byte[] Bmp(Mono m, int maxRows = 1200) {
    int h = Math.Min(m.Height, maxRows), bpr = m.BytesPerRow, stride = (bpr + 3) / 4 * 4, off = 14 + 40 + 8, size = off + stride * h;
    var b = new byte[size];
    b[0] = (byte)'B'; b[1] = (byte)'M'; Le(b, 2, size); Le(b, 10, off);
    Le(b, 14, 40); Le(b, 18, m.Width); Le(b, 22, h); b[26] = 1; b[28] = 1; Le(b, 34, stride * h); Le(b, 38, 8000); Le(b, 42, 8000); Le(b, 46, 2);
    b[54] = b[55] = b[56] = 255; // màu 0 = trắng, màu 1 = đen (đã là 0)
    for (int y = 0; y < h; y++) Buffer.BlockCopy(m.Bits, y * bpr, b, off + (h - 1 - y) * stride, bpr); // BMP lưu từ dòng dưới lên
    return b;
  }
  static void Le(byte[] b, int at, int v) { b[at] = (byte)v; b[at + 1] = (byte)(v >> 8); b[at + 2] = (byte)(v >> 16); b[at + 3] = (byte)(v >> 24); }
}
