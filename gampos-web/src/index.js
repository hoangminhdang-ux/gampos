// gampos.com: trang giới thiệu. Đăng ký và tìm quán đều hỏi máy chủ POS qua service binding (src/hub.js bên gam-pos).
const SIGNUP = false, INVITE = 'inv-oj1MDE6353I6U0Q7'; // INVITE: mã trong link mời, đổi khi muốn thu hồi // đăng ký dùng thử trên gampos.com: false là tạm đóng (nút ẩn ở index.html, API trả 503)
const no = (status) => Response.json({ error: 'server' }, { status, headers: { 'Cache-Control': 'no-store' } });
export default {
  async fetch(req, env) {
    const u = new URL(req.url), base = env.BASE || 'gampos.com', site = (slug) => `${u.protocol}//${slug}.${base}${u.port ? ':' + u.port : ''}/`;
    if (u.hostname.startsWith('www.')) { u.hostname = u.hostname.slice(4); return Response.redirect(u, 301); }
    if (u.pathname === '/api/quan' || u.pathname === '/api/signup') {
      const up = u.pathname === '/api/signup';
      let raw = up ? await req.text() : '';
      if (up && !SIGNUP) { let j = {}; try { j = JSON.parse(raw); } catch {} if (j.invite !== INVITE) return Response.json({ error: 'Đăng ký dùng thử tạm đóng' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); } // tạm đóng: chỉ link mời (gampos.com/?invite=...) mới đăng ký được // tạm tắt đăng ký dùng thử (23/12), bật lại: SIGNUP = true
      if (up && (req.method !== 'POST' || new URL(req.headers.get('Origin') || 'http://x').host !== u.host || +(req.headers.get('Content-Length') || 0) > 4000)) return no(400);
      try {
        const h = { 'CF-Connecting-IP': req.headers.get('CF-Connecting-IP') || '' }, r = await env.POS.fetch(up ? 'https://hub.internal/signup' : 'https://hub.internal/find?q=' + encodeURIComponent((u.searchParams.get('q') || '').slice(0, 80)), up ? { method: 'POST', headers: h, body: raw } : { headers: h });
        const d = await r.json(); return Response.json(d.slug ? { url: site(d.slug) } : d, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
      } catch (e) { console.error(e); return no(502); }
    }
    if (u.pathname === '/api/paddle' || u.pathname === '/api/pay' || u.pathname.startsWith('/api/pay/')) { // trả tiền. Paddle gọi thẳng /api/paddle nên không kiểm tra nguồn, máy chủ POS kiểm chữ ký
      if (req.method !== 'GET' && ((u.pathname !== '/api/paddle' && new URL(req.headers.get('Origin') || 'http://x').host !== u.host) || +(req.headers.get('Content-Length') || 0) > 200000)) return no(403);
      const h = { 'CF-Connecting-IP': req.headers.get('CF-Connecting-IP') || '', 'Paddle-Signature': req.headers.get('Paddle-Signature') || '' };
      try { return await env.POS.fetch('https://hub.internal' + u.pathname.slice(4) + u.search, { method: req.method, headers: h, ...(req.method === 'GET' ? {} : { body: await req.text() }) }); } catch (e) { console.error(e); return no(502); }
    }
    if (u.pathname.startsWith('/api/admin/')) { // trang quản trị: chuyển nguyên yêu cầu và cookie sang máy chủ POS
      if (req.method !== 'GET' && new URL(req.headers.get('Origin') || 'http://x').host !== u.host) return no(403);
      const h = { 'CF-Connecting-IP': req.headers.get('CF-Connecting-IP') || '', Cookie: req.headers.get('Cookie') || '' };
      try { return await env.POS.fetch('https://hub.internal' + u.pathname.slice(4), { method: req.method, headers: h, ...(req.method === 'GET' ? {} : { body: await req.text() }) }); } catch (e) { console.error(e); return no(502); }
    }
    return env.ASSETS.fetch(req);
  },
};
