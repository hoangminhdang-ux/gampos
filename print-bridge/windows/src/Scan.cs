// Tìm máy in trong mạng nội bộ: thử mở cổng 9100 trên các địa chỉ cùng dải /24 với máy này.
// Chỉ kết nối rồi đóng ngay, không gửi byte nào nên máy in không in gì.
using System;
using System.Collections.Generic;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Threading;

static class Scan {
  [DllImport("iphlpapi.dll", ExactSpelling = true)] static extern int SendARP(int dest, int src, byte[] mac, ref int len);

  /// Các dải /24 riêng tư (10.x, 172.16-31.x, 192.168.x) mà máy này đang nối, dạng "10.10.70". Tối đa 4 dải.
  public static List<string> Subnets() {
    var l = new List<string>();
    foreach (var nic in NetworkInterface.GetAllNetworkInterfaces()) {
      if (nic.OperationalStatus != OperationalStatus.Up || nic.NetworkInterfaceType == NetworkInterfaceType.Loopback || nic.NetworkInterfaceType == NetworkInterfaceType.Tunnel) continue;
      var about = (nic.Name + " " + nic.Description).ToLowerInvariant();
      if (about.Contains("vethernet") || about.Contains("hyper-v") || about.Contains("virtual") || about.Contains("vmware") || about.Contains("vpn")) continue; // mạng ảo: không có máy in
      foreach (var a in nic.GetIPProperties().UnicastAddresses) {
        if (a.Address.AddressFamily != AddressFamily.InterNetwork) continue;
        var b = a.Address.GetAddressBytes();
        bool priv = b[0] == 10 || (b[0] == 172 && b[1] >= 16 && b[1] <= 31) || (b[0] == 192 && b[1] == 168);
        var net = b[0] + "." + b[1] + "." + b[2];
        if (priv && !l.Contains(net) && l.Count < 4) l.Add(net);
      }
    }
    return l;
  }

  /// Thử kết nối TCP tới từng địa chỉ, 48 luồng song song. Trả về các địa chỉ mở cổng, theo thứ tự đã cho.
  public static List<string> Probe(List<string> hosts, int port, int timeoutMs) {
    var open = new bool[hosts.Count]; int next = -1;
    var threads = new List<Thread>();
    for (int t = 0; t < Math.Min(48, hosts.Count); t++) {
      var th = new Thread(delegate() {
        for (int i; (i = Interlocked.Increment(ref next)) < hosts.Count; ) {
          try {
            using (var c = new TcpClient()) {
              var a = c.BeginConnect(hosts[i], port, null, null);
              if (a.AsyncWaitHandle.WaitOne(timeoutMs) && c.Connected) { c.EndConnect(a); open[i] = true; }
            }
          } catch { }
        }
      }) { IsBackground = true };
      threads.Add(th); th.Start();
    }
    foreach (var th in threads) th.Join();
    var found = new List<string>(); for (int i = 0; i < hosts.Count; i++) if (open[i]) found.Add(hosts[i]);
    return found;
  }

  /// Địa chỉ MAC của một máy cùng mạng (để đối chiếu với tem dán trên máy in), hoặc "" nếu không hỏi được.
  public static string Mac(string ip) {
    try {
      var mac = new byte[6]; int len = 6;
      if (SendARP(BitConverter.ToInt32(IPAddress.Parse(ip).GetAddressBytes(), 0), 0, mac, ref len) != 0 || len != 6) return "";
      return BitConverter.ToString(mac).Replace('-', ':');
    } catch { return ""; }
  }

  static readonly object gate = new object();

  /// Quét mọi dải của máy này. Mỗi lúc chỉ một lần quét.
  public static Dictionary<string, object> Run(Config cfg, int port) {
    if (!Monitor.TryEnter(gate)) throw new Exception("đang quét, chờ lần quét trước xong");
    try {
      var watch = System.Diagnostics.Stopwatch.StartNew();
      var nets = Subnets(); var hosts = new List<string>();
      foreach (var n in nets) for (int i = 1; i <= 254; i++) hosts.Add(n + "." + i);
      var found = new List<object>();
      foreach (var ip in Probe(hosts, port, 600)) {
        var d = new Dictionary<string, object>(); d["ip"] = ip; d["mac"] = Mac(ip);
        var used = cfg.Printers.Find(p => p.Transport == "tcp" && p.Host == ip); d["used_by"] = used == null ? null : used.Name;
        found.Add(d);
      }
      var r = new Dictionary<string, object>();
      r["subnets"] = J.Strings(nets); r["port"] = port; r["found"] = found; r["ms"] = watch.ElapsedMilliseconds;
      Log.Info("scan", "Quét cổng " + port + " trên " + (nets.Count == 0 ? "(không có mạng nội bộ)" : string.Join(", ", nets.ConvertAll(n => n + ".0/24").ToArray())) + ": thấy " + found.Count + " thiết bị trong " + watch.ElapsedMilliseconds + " ms");
      return r;
    } finally { Monitor.Exit(gate); }
  }
}
