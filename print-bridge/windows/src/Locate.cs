// Tìm lại máy in LAN khi địa chỉ IP của nó đổi (máy in để DHCP).
// Bridge ghi nhớ "nhận diện" của máy in sau lần gửi thành công đầu tiên; khi không kết nối được thì quét mạng tìm đúng máy đó.
using System;
using System.Collections.Generic;
using System.IO;
using System.Net.Sockets;
using System.Text;
using System.Text.RegularExpressions;

/// Tách ra để test PollEngine mà không cần mạng.
interface ILocator {
  /// Nhận diện của thiết bị ở địa chỉ này ("mac:…" hoặc "name:…"), hoặc "" nếu không hỏi được.
  string Identify(string host);
  /// Thiết bị ở địa chỉ này có đúng là máy in mang nhận diện đó không.
  bool Matches(string ident, string host);
  /// Quét mạng nội bộ, trả về địa chỉ của máy in mang nhận diện đó, hoặc null.
  string Find(string ident, int port);
}

class LanLocator : ILocator {
  /// Ưu tiên địa chỉ MAC (mọi máy in cùng mạng đều có). Khác mạng con thì dùng tên máy in trên trang cấu hình web của nó.
  public string Identify(string host) {
    var mac = Scan.Mac(host); if (mac != "") return "mac:" + mac;
    var name = HttpName(host); return name == "" ? "" : "name:" + name;
  }

  public bool Matches(string ident, string host) {
    if (ident.StartsWith("mac:")) return Scan.Mac(host) == ident.Substring(4);
    if (ident.StartsWith("name:")) return HttpName(host) == ident.Substring(5);
    return false;
  }

  public string Find(string ident, int port) {
    var hosts = new List<string>();
    foreach (var n in Scan.Subnets()) for (int i = 1; i <= 254; i++) hosts.Add(n + "." + i);
    foreach (var ip in Scan.Probe(hosts, port, 600)) if (Matches(ident, ip)) return ip;
    return null;
  }

  /// Tên máy in trong trang "Network Setup" của máy in dùng firmware họ TSC (TSC, 4BARCODE, APOS…), ví dụ "4B-FF8068". "" nếu không có.
  public static string HttpName(string host) {
    try {
      using (var c = new TcpClient()) {
        var a = c.BeginConnect(host, 80, null, null);
        if (!a.AsyncWaitHandle.WaitOne(1500)) return "";
        c.EndConnect(a); c.SendTimeout = c.ReceiveTimeout = 1500;
        var s = c.GetStream();
        var q = Encoding.ASCII.GetBytes("GET /cgi-bin/network.cgi HTTP/1.0\r\nHost: " + host + "\r\n\r\n");
        s.Write(q, 0, q.Length);
        var all = new MemoryStream(); var buf = new byte[4096]; int n;
        try { while (all.Length < 32768 && (n = s.Read(buf, 0, buf.Length)) > 0) all.Write(buf, 0, n); } catch (IOException) { }
        return ParseName(Encoding.ASCII.GetString(all.ToArray()));
      }
    } catch { return ""; }
  }

  /// Lấy giá trị ô nhập có name=name: &lt;INPUT size=20 value='4B-FF8068' name=name&gt;.
  public static string ParseName(string html) {
    foreach (Match tag in Regex.Matches(html ?? "", "<input\\b[^>]{0,300}>", RegexOptions.IgnoreCase)) {
      if (!Regex.IsMatch(tag.Value, "\\sname=['\"]?name['\"]?[\\s>]", RegexOptions.IgnoreCase)) continue;
      var v = Regex.Match(tag.Value, "\\svalue=['\"]?([A-Za-z0-9_.-]{3,40})['\"]?[\\s>]", RegexOptions.IgnoreCase);
      if (v.Success) return v.Groups[1].Value;
    }
    return "";
  }
}
