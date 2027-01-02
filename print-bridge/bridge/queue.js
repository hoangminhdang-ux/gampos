// Hang doi FIFO theo khoa (moi may in mot khoa, WhatsApp mot khoa rieng).
// Cac khoa chay doc lap: mot khoa bi treo/loi khong chan khoa khac.
export class KeyedQueue {
  constructor() {
    this.tails = new Map();   // key -> promise cuoi hang
    this.pending = new Map(); // key -> so task dang cho + dang chay
  }

  enqueue(key, task) {
    this.pending.set(key, (this.pending.get(key) || 0) + 1);
    const prev = this.tails.get(key) || Promise.resolve();
    const run = prev.then(task, task).finally(() => {
      const left = this.pending.get(key) - 1;
      if (left <= 0) { this.pending.delete(key); if (this.tails.get(key) === guarded) this.tails.delete(key); }
      else this.pending.set(key, left);
    });
    // Nuot loi tren chuoi de task sau van chay; nguoi goi nhan loi qua `run`.
    const guarded = run.catch(() => {});
    this.tails.set(key, guarded);
    return run;
  }

  stats() { return Object.fromEntries(this.pending); }
}
