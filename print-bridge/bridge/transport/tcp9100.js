// Gui raw payload toi may in qua TCP (JetDirect/RAW port 9100).
import net from 'node:net';

export function sendRaw({ host, port, data, timeoutMs = 5000 }) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const socket = net.connect({ host, port });
    let done = false;
    const finish = (err) => {
      if (done) return;
      done = true;
      socket.destroy();
      if (err) reject(err); else resolve({ bytes: data.length, duration_ms: Date.now() - started });
    };
    socket.setTimeout(timeoutMs, () => finish(new Error(`Timeout ${timeoutMs}ms khi gui toi ${host}:${port}`)));
    socket.once('error', (err) => finish(new Error(`TCP ${host}:${port}: ${err.code || err.message}`)));
    socket.once('connect', () => {
      // end() chi goi callback sau khi du lieu da day het xuong socket.
      socket.end(data, () => finish());
    });
  });
}

// Chi thu mo ket noi (nut "Test" may in), khong gui du lieu.
export function probe({ host, port, timeoutMs = 3000 }) {
  return new Promise((resolve) => {
    const started = Date.now();
    const socket = net.connect({ host, port });
    const finish = (ok, error) => { socket.destroy(); resolve({ ok, host, port, latency_ms: Date.now() - started, ...(error ? { error } : {}) }); };
    socket.setTimeout(timeoutMs, () => finish(false, `Timeout ${timeoutMs}ms`));
    socket.once('error', (err) => finish(false, err.code || err.message));
    socket.once('connect', () => finish(true));
  });
}
