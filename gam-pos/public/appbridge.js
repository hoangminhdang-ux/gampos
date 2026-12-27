// Chạy khi Cashier mở trong app GAMPOS (iPad / Android, vỏ Capacitor). Làm đúng việc của GAM Print trên máy tính:
// hỏi cloud lệnh in của quán (mã kết nối pkey), đổi ảnh bill sang ESC/POS, gửi thẳng tới máy in trong Wi‑Fi quán qua TCP (cổng 9100), rồi báo lại in được hay lỗi.
// Cài đặt (mã quán, pkey, IP máy in) nằm ở trang mở đầu của app, lưu bằng Preferences của máy.
(() => {
  const C = window.Capacitor; if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  const P = C.registerPlugin('Preferences'), NP = C.registerPlugin('NetPrint'), get = async (k) => (await P.get({ key: k })).value || '';
  const target = (v) => { const [host, port] = String(v).split(':'); return { host, port: +(port || 9100) }; };
  // Lệnh in từ cloud: [rộng, [[cao, ảnh 1-bit base64], ...]] cho từng tờ → byte ESC/POS: ảnh raster GS v 0, cắt giấy GS V 66, mở két ESC p
  const escpos = (job) => {
    const out = [Uint8Array.of(0x1b, 0x40)]; if (job.drawer) out.push(Uint8Array.of(0x1b, 0x70, 0, 25, 250));
    for (const [w, imgs] of job.pages) { for (const [h, b64] of imgs) { const bpr = w / 8, raw = atob(b64), data = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) data[i] = raw.charCodeAt(i); out.push(Uint8Array.of(0x1d, 0x76, 0x30, 0, bpr & 255, bpr >> 8, h & 255, h >> 8), data); } out.push(Uint8Array.of(0x1d, 0x56, 66, 0)); }
    const n = out.reduce((s, x) => s + x.length, 0), all = new Uint8Array(n); let o = 0; for (const x of out) { all.set(x, o); o += x.length; }
    let s = ''; for (let i = 0; i < all.length; i += 8192) s += String.fromCharCode(...all.subarray(i, i + 8192)); return btoa(s);
  };
  let ok = [], bad = [], busy = false;
  const tick = async () => {
    if (busy) return; busy = true;
    try {
      const pkey = await get('pkey'), p1 = await get('p1'), p2 = await get('p2'); if (!pkey || !p1) return;
      const want = [''].concat(p2 ? ['tem'] : []), r = await fetch('/api/pc/' + encodeURIComponent(pkey), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ want, ok, bad }) });
      if (!r.ok) return; ok = []; bad = [];
      for (const j of (await r.json()).jobs || []) {
        try { await NP.send({ ...target(j.kind === 'tem' ? p2 : p1), data: escpos(j) }); ok.push(j.id); } catch (e) { bad.push(j.id); console.warn('in lỗi', e?.message); }
      }
      if (ok.length || bad.length) { await fetch('/api/pc/' + encodeURIComponent(pkey), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ want: [], ok, bad }) }); ok = []; bad = []; }
    } catch (e) { console.warn('bridge', e?.message); } finally { busy = false; }
  };
  setInterval(tick, 3000); tick();
  window.GAM_APP = { settings: () => location.replace(C.getPlatform() === 'ios' ? 'capacitor://localhost/#cfg' : 'https://localhost/#cfg') }; // mở lại trang cài đặt của app
})();
