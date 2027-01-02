// Job đã nhận, kết quả in và danh sách id chờ báo lên GAMPOS (ok / bad).
// Tất cả lưu xuống đĩa trong một lần ghi: tắt máy ngay sau khi in xong vẫn không in trùng
// và vẫn báo "ok" ở lần poll đầu tiên sau khi chạy lại.
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;

class JobRecord {
  public const string PRINTING = "printing", PRINTED = "printed", FAILED = "failed";
  /// Job không thể in (sai định dạng/khổ): đã báo người dùng và trả "ok" để máy chủ không đưa lại mãi.
  public const string UNPRINTABLE = "unprintable";

  public string Id, Kind = "", Status = FAILED, Error; public bool Drawer; public int Pages, Width, Attempts, Duplicates;
  public Dictionary<string, object> Detail; public long ReceivedAt, UpdatedAt;
  /// Đã xong: máy chủ đưa lại id này thì trả "ok", không in lại.
  public bool Done { get { return Status == PRINTED || Status == UNPRINTABLE; } }

  public Dictionary<string, object> ToDict() {
    var d = new Dictionary<string, object>();
    d["id"] = Id; d["kind"] = Kind; d["drawer"] = Drawer; d["pages"] = Pages; d["width"] = Width; d["status"] = Status;
    d["detail"] = Detail; d["error"] = Error; d["attempts"] = Attempts; d["duplicates"] = Duplicates; d["received_at"] = ReceivedAt; d["updated_at"] = UpdatedAt;
    return d;
  }
  public static JobRecord FromDict(Dictionary<string, object> o) {
    return new JobRecord {
      Id = J.Str(o, "id"), Kind = J.Str(o, "kind"), Drawer = J.Bool(o, "drawer", false), Pages = J.Int(o, "pages", 0), Width = J.Int(o, "width", 0),
      Status = J.Str(o, "status", FAILED), Detail = J.Obj(J.Get(o, "detail")), Error = J.Get(o, "error") as string,
      Attempts = J.Int(o, "attempts", 0), Duplicates = J.Int(o, "duplicates", 0), ReceivedAt = J.Long(o, "received_at"), UpdatedAt = J.Long(o, "updated_at") };
  }
}

class JobStore {
  public const int MAX_JOBS = 200;
  readonly string file; readonly Func<long> now; readonly object gate = new object();
  readonly Dictionary<string, JobRecord> jobs = new Dictionary<string, JobRecord>();
  readonly List<string> order = new List<string>(); // id theo thứ tự nhận
  readonly List<string> ok = new List<string>(), bad = new List<string>();
  /// Gọi khi một job cũ bị đẩy khỏi danh sách, để xoá thư mục của nó.
  public Action<string> Evicted;

  public JobStore(string file, Func<long> now = null) {
    this.file = file; this.now = now ?? Clock.Now;
    if (!File.Exists(file)) return;
    try {
      var o = J.Obj(J.Parse(File.ReadAllText(file, Encoding.UTF8)));
      foreach (var x in J.Arr(J.Get(o, "jobs")) ?? new object[0]) { var r = JobRecord.FromDict(J.Obj(x)); if (r.Id != "" && !jobs.ContainsKey(r.Id)) { jobs[r.Id] = r; order.Add(r.Id); } }
      foreach (var x in J.Arr(J.Get(o, "ok")) ?? new object[0]) if (x is string) ok.Add((string)x);
      foreach (var x in J.Arr(J.Get(o, "bad")) ?? new object[0]) if (x is string) bad.Add((string)x);
    } catch { jobs.Clear(); order.Clear(); ok.Clear(); bad.Clear(); } // file hỏng: bắt đầu lại
  }

  void Persist() {
    try {
      var list = new List<object>(); foreach (var id in order) list.Add(jobs[id].ToDict());
      var d = new Dictionary<string, object>(); d["jobs"] = list; d["ok"] = J.Strings(ok); d["bad"] = J.Strings(bad);
      ConfigStore.Atomic(file, Encoding.UTF8.GetBytes(J.Write(d)));
    } catch (Exception e) { Log.Error("store", "Không ghi được danh sách job: " + e.Message); }
  }

  public int PendingAcks { get { lock (gate) return ok.Count + bad.Count; } }
  public List<string> Ids() { lock (gate) return new List<string>(order); }
  public JobRecord Get(string id) { lock (gate) { JobRecord r; return jobs.TryGetValue(id, out r) ? r : null; } }
  /// Mới nhất trước.
  public List<object> Recent(int max) {
    lock (gate) { var l = new List<object>(); for (int i = order.Count - 1; i >= 0 && l.Count < max; i--) l.Add(jobs[order[i]].ToDict()); return l; }
  }

  /// Bắt đầu in (lần đầu, hoặc máy chủ đưa lại sau khi lỗi).
  public void Begin(string id, string kind, bool drawer, int pages, int width) {
    var gone = new List<string>();
    lock (gate) {
      long t = now(); JobRecord r;
      if (jobs.TryGetValue(id, out r)) { r.Status = JobRecord.PRINTING; r.Error = null; r.Attempts++; r.UpdatedAt = t; if (pages > 0) { r.Pages = pages; r.Width = width; } }
      else { jobs[id] = new JobRecord { Id = id, Kind = kind, Drawer = drawer, Pages = pages, Width = width, Status = JobRecord.PRINTING, Attempts = 1, ReceivedAt = t, UpdatedAt = t }; order.Add(id); }
      while (order.Count > MAX_JOBS) { gone.Add(order[0]); jobs.Remove(order[0]); order.RemoveAt(0); }
      Persist();
    }
    if (Evicted != null) foreach (var g in gone) try { Evicted(g); } catch { }
  }

  /// Ghi kết quả và xếp id vào danh sách báo lên máy chủ, trong cùng một lần ghi.
  public void Complete(string id, string status, bool ackOk, Dictionary<string, object> detail = null, string error = null) {
    lock (gate) {
      JobRecord r;
      if (jobs.TryGetValue(id, out r)) { r.Status = status; if (detail != null) r.Detail = detail; r.Error = error; r.UpdatedAt = now(); }
      Queue(id, ackOk); Persist();
    }
  }

  /// Máy chủ đưa lại job đã in xong (ACK trước bị mất): đếm trùng và báo "ok" lại, không in.
  public void Duplicate(string id) {
    lock (gate) { JobRecord r; if (jobs.TryGetValue(id, out r)) { r.Duplicates++; r.UpdatedAt = now(); } Queue(id, true); Persist(); }
  }

  void Queue(string id, bool isOk) {
    ok.Remove(id); bad.Remove(id);
    (isOk ? ok : bad).Add(id);
  }

  /// Tối đa max id mỗi loại cho lần poll kế tiếp.
  public void Acks(out List<string> sendOk, out List<string> sendBad, int max = 50) {
    lock (gate) { sendOk = ok.GetRange(0, Math.Min(max, ok.Count)); sendBad = bad.GetRange(0, Math.Min(max, bad.Count)); }
  }

  /// Gọi sau khi máy chủ nhận lần poll đã mang các id này.
  public void ClearAcks(List<string> sentOk, List<string> sentBad) {
    if (sentOk.Count == 0 && sentBad.Count == 0) return;
    lock (gate) { foreach (var id in sentOk) ok.Remove(id); foreach (var id in sentBad) bad.Remove(id); Persist(); }
  }

  /// Job đang in dở khi bridge bị tắt: không biết đã ra giấy chưa. Đánh dấu failed và KHÔNG báo gì lên máy chủ;
  /// nếu máy chủ đưa lại thì in lại (thà in trùng một tem còn hơn mất tem).
  public int FailInterrupted() {
    lock (gate) {
      int n = 0;
      foreach (var r in jobs.Values) if (r.Status == JobRecord.PRINTING) { r.Status = JobRecord.FAILED; r.Error = "Bridge bị tắt giữa lúc in; sẽ in lại nếu máy chủ gửi lại"; r.UpdatedAt = now(); n++; }
      if (n > 0) Persist();
      return n;
    }
  }
}
