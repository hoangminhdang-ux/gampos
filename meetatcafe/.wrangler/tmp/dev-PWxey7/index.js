var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// wrangler-modules-watch:wrangler:modules-watch
var init_wrangler_modules_watch = __esm({
  "wrangler-modules-watch:wrangler:modules-watch"() {
    init_modules_watch_stub();
  }
});

// ../gam-pos/node_modules/wrangler/templates/modules-watch-stub.js
var init_modules_watch_stub = __esm({
  "../gam-pos/node_modules/wrangler/templates/modules-watch-stub.js"() {
    init_wrangler_modules_watch();
  }
});

// ../gam-pos/public/promo.js
var require_promo = __commonJS({
  "../gam-pos/public/promo.js"(exports, module) {
    init_modules_watch_stub();
    var soldIn2 = /* @__PURE__ */ __name((sold, store, ch) => !sold || !Object.keys(sold).length || !!sold[store]?.some((c) => c === "*" || c === ch), "soldIn");
    function promoTime(at) {
      const s = new Date(at + 7 * 36e5).toISOString();
      return [s.slice(0, 10), s.slice(11, 16)];
    }
    __name(promoTime, "promoTime");
    function promoRuns(p, o) {
      const [day, hm] = promoTime(o.at);
      if (!p.on || !o.ch || !p.sources.includes(o.ch) || p.from && day < p.from || p.to && day > p.to) return false;
      if (p.stores?.length && !p.stores.includes(o.store)) return false;
      return !(p.t1 && p.t2 && !(p.t1 <= p.t2 ? hm >= p.t1 && hm < p.t2 : hm >= p.t1 || hm < p.t2));
    }
    __name(promoRuns, "promoRuns");
    var promoHits = /* @__PURE__ */ __name((p, l) => !p.cats?.length && !p.items?.length || !!p.cats?.includes(l.cat) || !!p.items?.includes(l.item), "promoHits");
    var onItem = /* @__PURE__ */ __name((p) => ["price", "item", "itempct"].includes(p.kind), "onItem");
    var cutOff = /* @__PURE__ */ __name((l) => l.cut ? Math.min(l.sum, Math.round(l.cut.kind === "pct" ? l.sum * l.cut.v / 100 : l.cut.v * l.qty)) : 0, "cutOff");
    function bestPromo3(promos, o) {
      const able = (promos || []).filter((p) => promoRuns(p, o)), ids = o.pick ? String(o.pick).split(",") : null, run = able.filter((p) => ids ? ids.includes(p.id) : !p.hand);
      const all = o.lines.reduce((s, l) => s + l.sum, 0), used = /* @__PURE__ */ new Map();
      const left = o.lines.map((l) => {
        let cut = cutOff(l), by = cut ? { id: "tay", name: "Gi\u1EA3m m\xF3n" } : null;
        if (!by) {
          for (const p of run) if (onItem(p) && promoHits(p, l) && all >= (p.min || 0)) {
            const c = Math.round((p.kind === "item" ? Math.min(p.value, l.base) : p.kind === "itempct" ? l.base * p.value / 100 : l.base - p.value) * l.qty);
            if (c > cut) {
              cut = c;
              by = p;
            }
          }
        }
        if (by) used.set(by.id, { name: by.name, off: (used.get(by.id)?.off || 0) + cut });
        return { ...l, sum: l.sum - cut };
      });
      const flat = all - left.reduce((s, l) => s + l.sum, 0);
      const offOf = /* @__PURE__ */ __name((p) => {
        const base = left.reduce((s, l) => s + (promoHits(p, l) ? l.sum : 0), 0);
        if (!base || all < (p.min || 0)) return 0;
        let off = p.kind === "percent" ? Math.round(base * p.value / 100) : p.value;
        if (p.kind === "percent" && p.cap) off = Math.min(off, p.cap);
        return Math.min(off, base);
      }, "offOf");
      let best = null;
      for (const p of run.filter((x) => !onItem(x))) {
        const off = offOf(p);
        if (off > 0 && (!best || off > best.off)) best = { id: p.id, name: p.name, off };
      }
      const cuts = [...used.values(), ...best ? [best] : []];
      if (!cuts.length) return null;
      return { id: best?.id || [...used.keys()][0], order: best?.id || "", name: cuts.map((c) => c.name).join(" + "), off: flat + (best?.off || 0), cuts: cuts.map(({ name, off }) => ({ name, off })) };
    }
    __name(bestPromo3, "bestPromo");
    if (typeof module === "object") module.exports = { bestPromo: bestPromo3, soldIn: soldIn2, cutOff };
  }
});

// .wrangler/tmp/bundle-1fkKV4/middleware-loader.entry.ts
init_modules_watch_stub();

// .wrangler/tmp/bundle-1fkKV4/middleware-insertion-facade.js
init_modules_watch_stub();

// src/index.js
init_modules_watch_stub();

// ../gam-pos/src/shop.js
init_modules_watch_stub();
var import_promo = __toESM(require_promo());

// ../gam-pos/src/push.js
init_modules_watch_stub();
var enc = new TextEncoder();
var b64 = /* @__PURE__ */ __name((b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), "b64");
var EC = { name: "ECDSA", namedCurve: "P-256" };
var okPush = /* @__PURE__ */ __name((u) => {
  try {
    const x = new URL(u);
    return x.protocol === "https:" && !x.port && u.length < 1e3 && /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(x.hostname);
  } catch {
    return false;
  }
}, "okPush");
async function keys(env) {
  const read = /* @__PURE__ */ __name(async () => JSON.parse((await env.DB.prepare("SELECT v FROM settings WHERE k = 'vapid'").first())?.v || "null"), "read");
  const had = await read();
  if (had) return had;
  const p = await crypto.subtle.generateKey(EC, true, ["sign", "verify"]);
  await env.DB.prepare("INSERT INTO settings (k, v) VALUES ('vapid', ?) ON CONFLICT(k) DO NOTHING").bind(JSON.stringify({ pub: b64(await crypto.subtle.exportKey("raw", p.publicKey)), jwk: await crypto.subtle.exportKey("jwk", p.privateKey) })).run();
  return read();
}
__name(keys, "keys");
var pushKey = /* @__PURE__ */ __name(async (env) => (await keys(env)).pub, "pushKey");

// ../gam-pos/src/shop.js
var atStore = /* @__PURE__ */ __name((sold, store) => !sold || !Object.keys(sold).length || !!sold[store]?.length, "atStore");
var WAIT = 60 * 6e4;
var LIVE = 30 * 6e4;
var WAYS = ["dine_in", "takeaway"];
var HIDE = /\((?:[^)]*\b(?:grab|spf)\b[^)]*)\)/i;
var ID = /^[A-Za-z0-9-]{8,40}$/;
var enc2 = new TextEncoder();
var TOKEN_DAYS = 180;
var LOCK = 15 * 6e4;
var hex = /* @__PURE__ */ __name((b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""), "hex");
var derive = /* @__PURE__ */ __name(async (pass, salt) => hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc2.encode(salt), iterations: 1e5 }, await crypto.subtle.importKey("raw", enc2.encode(pass), "PBKDF2", false, ["deriveBits"]), 256)), "derive");
var signTok = /* @__PURE__ */ __name(async (env, t) => hex(await crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", enc2.encode(env.GAM_SECRET + ":client"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc2.encode(t))), "signTok");
var plain = /* @__PURE__ */ __name((t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d"), "plain");
async function tokenFor(env, c, now2) {
  const t = `${c.id}.${now2 + TOKEN_DAYS * 864e5}`;
  return t + "." + await signTok(env, t + "." + c.pass);
}
__name(tokenFor, "tokenFor");
async function whoAmI(env, req, now2) {
  const [id, exp, sig] = String(req.headers.get("X-Shop-Token") || "").split(".");
  if (!id || !(+exp > now2)) return null;
  const c = await env.DB.prepare("SELECT * FROM clients WHERE id = ?").bind(id).first();
  return c && sig === await signTok(env, `${id}.${exp}.${c.pass}`) ? c : null;
}
__name(whoAmI, "whoAmI");
var meOf = /* @__PURE__ */ __name((c) => ({ name: c.name, phone: c.phone, email: c.email || "", hasPass: !!c.pass, verified: !!c.verified }), "meOf");
async function history(env, c) {
  const [a, b] = (await env.DB.batch([
    env.DB.prepare("SELECT o.id, o.no, o.at, o.total, o.lines, o.refund_at, s.name store, s.full FROM orders o LEFT JOIN stores s ON s.id = o.store WHERE o.client = ?1 ORDER BY o.at DESC LIMIT 40").bind(c.id),
    env.DB.prepare("SELECT w.id, w.no, w.at, w.total, w.lines, w.st, s.name store, s.full FROM web_orders w LEFT JOIN stores s ON s.id = w.store WHERE w.phone = ?1 ORDER BY w.at DESC LIMIT 40").bind(c.phone)
  ])).map((x) => x.results);
  const seen = new Set(a.map((o) => o.id)), sum = /* @__PURE__ */ __name((l) => JSON.parse(l).map((x) => ({ q: x.qty, n: x.name + (x.size?.name ? ` (${x.size.name})` : "") })), "sum");
  return [
    ...a.map((o) => ({ id: o.id, no: o.no, at: o.at, total: o.total, items: sum(o.lines), store: o.full || o.store, st: o.refund_at ? "no" : "done", web: false })),
    ...b.filter((w) => !seen.has(w.id)).map((w) => ({ id: w.id, no: "W" + String(w.no).padStart(2, "0"), at: w.at, total: w.total, items: sum(w.lines), store: w.full || w.store, st: w.st === "no" ? "no" : "wait", web: true }))
  ].sort((x, y) => y.at - x.at).slice(0, 40);
}
__name(history, "history");
async function account(env, req, act, b, now2) {
  const phone = phoneOf(b.phone), pass = typeof b.pass === "string" ? b.pass : "";
  if (act === "login") {
    if (!phone || !pass) throw new No(400, "Nh\u1EADp s\u1ED1 \u0111i\u1EC7n tho\u1EA1i v\xE0 m\u1EADt kh\u1EA9u");
    const c2 = await env.DB.prepare("SELECT * FROM clients WHERE phone = ?").bind(phone).first();
    if (c2 && c2.lock_until > now2) throw new No(429, "Sai nhi\u1EC1u l\u1EA7n, th\u1EED l\u1EA1i sau 15 ph\xFAt");
    if (!c2 || !c2.pass || await derive(pass, c2.salt) !== c2.pass) {
      if (c2) await env.DB.prepare("UPDATE clients SET fails = fails + 1, lock_until = CASE WHEN fails + 1 >= 5 THEN ?2 ELSE lock_until END WHERE id = ?1").bind(c2.id, now2 + LOCK).run();
      throw new No(400, c2 && !c2.pass ? "S\u1ED1 n\xE0y ch\u01B0a \u0111\u1EB7t m\u1EADt kh\u1EA9u, b\u1EA5m T\u1EA1o t\xE0i kho\u1EA3n" : "Sai s\u1ED1 \u0111i\u1EC7n tho\u1EA1i ho\u1EB7c m\u1EADt kh\u1EA9u");
    }
    await env.DB.prepare("UPDATE clients SET fails = 0, lock_until = 0 WHERE id = ?").bind(c2.id).run();
    return { token: await tokenFor(env, c2, now2), me: meOf(c2) };
  }
  if (act === "signup") {
    const name = txt(b.name, 40);
    if (!name) throw new No(400, "Nh\u1EADp t\xEAn c\u1EE7a b\u1EA1n");
    if (!phone) throw new No(400, "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i kh\xF4ng h\u1EE3p l\u1EC7");
    if (pass.length < 6) throw new No(400, "M\u1EADt kh\u1EA9u \xEDt nh\u1EA5t 6 k\xFD t\u1EF1");
    const old = await env.DB.prepare("SELECT * FROM clients WHERE phone = ?").bind(phone).first();
    if (old?.pass) throw new No(409, "S\u1ED1 n\xE0y \u0111\xE3 c\xF3 t\xE0i kho\u1EA3n, b\u1EA5m \u0110\u0103ng nh\u1EADp");
    const salt = hex(crypto.getRandomValues(new Uint8Array(16))), h = await derive(pass, salt), id = old?.id || crypto.randomUUID();
    await env.DB.prepare("INSERT INTO clients (id, phone, name, find, created, pass, salt) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT(phone) DO UPDATE SET name = ?3, find = ?4, pass = ?6, salt = ?7, fails = 0, lock_until = 0").bind(id, phone, name, plain(name) + " " + phone, now2, h, salt).run();
    const c2 = await env.DB.prepare("SELECT * FROM clients WHERE id = ?").bind(id).first();
    return { token: await tokenFor(env, c2, now2), me: meOf(c2) };
  }
  const c = await whoAmI(env, req, now2);
  if (!c) throw new No(401, "M\u1EDDi b\u1EA1n \u0111\u0103ng nh\u1EADp l\u1EA1i");
  if (act === "me") return { me: meOf(c), orders: await history(env, c) };
  if (act === "pass") {
    if (c.pass && await derive(String(b.old || ""), c.salt) !== c.pass) throw new No(400, "M\u1EADt kh\u1EA9u c\u0169 ch\u01B0a \u0111\xFAng");
    if (pass.length < 6) throw new No(400, "M\u1EADt kh\u1EA9u \xEDt nh\u1EA5t 6 k\xFD t\u1EF1");
    const salt = hex(crypto.getRandomValues(new Uint8Array(16))), h = await derive(pass, salt);
    await env.DB.prepare("UPDATE clients SET pass = ?2, salt = ?3 WHERE id = ?1").bind(c.id, h, salt).run();
    return { token: await tokenFor(env, { ...c, pass: h }, now2), me: { ...meOf(c), hasPass: true } };
  }
  if (act === "profile") {
    const name = txt(b.name, 40), email = txt(b.email, 120).toLowerCase();
    if (!name) throw new No(400, "Nh\u1EADp t\xEAn c\u1EE7a b\u1EA1n");
    if (!phone) throw new No(400, "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i kh\xF4ng h\u1EE3p l\u1EC7");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new No(400, "Email kh\xF4ng h\u1EE3p l\u1EC7");
    if (phone !== c.phone && await env.DB.prepare("SELECT 1 FROM clients WHERE phone = ?").bind(phone).first()) throw new No(409, "S\u1ED1 n\xE0y \u0111\xE3 c\xF3 t\xE0i kho\u1EA3n kh\xE1c d\xF9ng");
    await env.DB.prepare("UPDATE clients SET name = ?2, phone = ?3, email = ?4, find = ?5, verified = CASE WHEN phone = ?3 THEN verified ELSE 0 END WHERE id = ?1").bind(c.id, name, phone, email, plain(name) + " " + phone).run();
    const n = await env.DB.prepare("SELECT * FROM clients WHERE id = ?").bind(c.id).first();
    return { token: await tokenFor(env, n, now2), me: meOf(n) };
  }
  throw new No(404, "Kh\xF4ng t\xECm th\u1EA5y");
}
__name(account, "account");
var No = class extends Error {
  static {
    __name(this, "No");
  }
  constructor(status, msg) {
    super(msg);
    this.status = status;
  }
};
var json = /* @__PURE__ */ __name((d, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } }), "json");
var txt = /* @__PURE__ */ __name((v, max) => typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "", "txt");
var vn = /* @__PURE__ */ __name((ms) => new Date(ms + 7 * 36e5).toISOString(), "vn");
var dayOf = /* @__PURE__ */ __name((ms) => vn(ms).slice(0, 10), "dayOf");
var phoneOf = /* @__PURE__ */ __name((v) => {
  const t = String(v || "").replace(/[\s.()-]/g, "").replace(/^\+?84(?=\d{9,10}$)/, "0");
  return /^(0\d{8,10}|\+\d{8,15})$/.test(t) ? t : "";
}, "phoneOf");
function shut(s, now2) {
  if (!s.web) return "Ch\u01B0a nh\u1EADn \u0111\u01A1n online";
  const hm = vn(now2).slice(11, 16);
  if (s.open && !(s.open <= s.close ? hm >= s.open && hm < s.close : hm >= s.open || hm < s.close)) return "Ch\u01B0a m\u1EDF c\u1EEDa";
  return now2 - s.wseen > LIVE ? s.open ? "Ch\u01B0a nh\u1EADn \u0111\u01A1n online" : "Ch\u01B0a m\u1EDF c\u1EEDa" : "";
}
__name(shut, "shut");
var bankOf = /* @__PURE__ */ __name((s) => s.bank_bin && s.bank_acc ? { bank_bin: s.bank_bin, bank_acc: s.bank_acc, bank_name: s.bank_name } : null, "bankOf");
var STORES = "SELECT s.*, c.bank_bin, c.bank_acc, c.bank_name FROM stores s LEFT JOIN companies c ON c.id = s.company WHERE s.active = 1";
var svcOk = /* @__PURE__ */ __name((i) => i.sale && !i.gone && i.price > 0, "svcOk");
var shown = /* @__PURE__ */ __name((i) => i.sale && !i.gone && i.unit !== "hour" && i.price > 0 && !HIDE.test(i.name), "shown");
async function soldCounts(env, now2) {
  const c = await env.DB.prepare("SELECT v FROM settings WHERE k = 'shop_sold'").first(), o = c && JSON.parse(c.v);
  if (o && now2 - o.at < 36e5) return o.n;
  const rows = (await env.DB.prepare("SELECT i.id, COALESCE((SELECT SUM(qty) FROM old_items x WHERE x.kind = 'item' AND x.name = i.name), 0) + COALESCE(s.n, 0) n FROM items i LEFT JOIN (SELECT l.value ->> 'item' id, SUM(l.value ->> 'qty') n FROM orders o, json_each(o.lines) l WHERE o.refund_at IS NULL GROUP BY 1) s ON s.id = i.id WHERE i.gone = 0").all()).results;
  const n = Object.fromEntries(rows.filter((r) => r.n > 0).map((r) => [r.id, Math.round(r.n)]));
  await env.DB.prepare("INSERT INTO settings (k, v) VALUES ('shop_sold', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify({ at: now2, n })).run();
  return n;
}
__name(soldCounts, "soldCounts");
async function menu(env, sid, now2) {
  const stores = (await env.DB.prepare(STORES + " ORDER BY s.pos, s.name").all()).results, s = stores.find((x) => x.id === sid);
  const brand = (await env.DB.prepare("SELECT v FROM settings WHERE k = 'shop'").first())?.v || "GAM Coffee";
  const out = { shop: brand, stores: stores.map((x) => ({ id: x.id, name: x.name, full: x.full || "", pics: JSON.parse(x.pics || "{}"), address: x.address, hours: x.open ? `${x.open}\u2013${x.close}` : "", shut: shut(x, now2), pays: bankOf(x) ? ["cash", "transfer"] : ["cash"] })) };
  if (!s) return out;
  const [cats, items, tops, promos, channels] = (await env.DB.batch(["SELECT id, name, service FROM cats WHERE gone = 0 ORDER BY pos, name", "SELECT id, cat, name, price, sizes, tops, sale, sold, unit, gone, pic, descr, people, stock FROM items WHERE gone = 0 ORDER BY pos, name", "SELECT id, name, one, list FROM tops WHERE gone = 0 ORDER BY rowid", "SELECT data FROM promos WHERE gone = 0 ORDER BY name", "SELECT id, name FROM channels WHERE gone = 0"].map((q) => env.DB.prepare(q)))).map((r) => r.results);
  const sold = await soldCounts(env, now2).catch(() => ({}));
  const bk = (await env.DB.prepare("SELECT k.item, k.t1, k.t2 FROM bookings k JOIN web_orders w ON w.id = k.oid WHERE k.store = ?1 AND k.day = ?2 AND w.st <> 'no' ORDER BY k.t1").bind(s.id, dayOf(now2)).all().catch(() => ({ results: [] }))).results;
  const ways = JSON.parse(s.channels).filter((c) => WAYS.includes(c) && channels.some((x) => x.id === c)), svcCat = new Set(cats.filter((c) => c.service).map((c) => c.id)), list = items.filter((i) => svcCat.has(i.cat) ? svcOk(i) && atStore(JSON.parse(i.sold), s.id) : shown(i) && ways.some((c) => (0, import_promo.soldIn)(JSON.parse(i.sold), s.id, c)));
  return {
    ...out,
    store: s.id,
    ways: ways.map((c) => ({ id: c, name: channels.find((x) => x.id === c).name })),
    cats: cats.filter((c) => list.some((i) => i.cat === c.id) || c.service && items.some((i) => i.cat === c.id && atStore(JSON.parse(i.sold), s.id))),
    // nhóm dịch vụ giữ lại cả khi chưa cho đặt online, để trang Dịch vụ vẫn hiện và khách gọi quán
    items: list.map((i) => ({ id: i.id, cat: i.cat, name: i.name, pic: i.pic, price: i.price, unit: i.unit, n: sold[i.id] || 0, sizes: JSON.parse(i.sizes), tops: JSON.parse(i.tops), ways: ways.filter((c) => (0, import_promo.soldIn)(JSON.parse(i.sold), s.id, c)) })),
    // Dịch vụ (thuê phòng họp, thuê TV...): hiện ở menu trái nếu quán này có (Bán ở trong Admin). Đặt online được thì ok, chưa thì khách gọi quán
    svc: items.filter((i) => svcCat.has(i.cat) && atStore(JSON.parse(i.sold), s.id)).map((i) => ({ id: i.id, cat: i.cat, name: i.name, descr: i.descr, pic: i.pic, unit: i.unit, people: i.people || 0, stock: i.stock || 0, price: JSON.parse(i.sizes)[0]?.price ?? i.price, ok: list.some((x) => x.id === i.id), busy: bk.filter((k) => k.item === i.id).map((k) => [vn(k.t1).slice(11, 16), vn(k.t2).slice(11, 16)]) })),
    tops: tops.map((t) => ({ id: t.id, name: t.name, one: !!t.one, list: JSON.parse(t.list) })),
    promos: promos.map((p) => JSON.parse(p.data)).filter((p) => p.on && !p.hand && p.sources.some((c) => ways.includes(c)) && (!p.stores?.length || p.stores.includes(s.id)))
  };
}
__name(menu, "menu");
async function place(env, b, ip, now2, req) {
  const oid = ID.test(b.id) ? b.id : "";
  if (!oid) throw new No(400, "\u0110\u01A1n kh\xF4ng h\u1EE3p l\u1EC7");
  if (await env.DB.prepare("SELECT 1 FROM web_orders WHERE id = ?").bind(oid).first()) return look(env, oid);
  const s = await env.DB.prepare(STORES + " AND s.web = 1 AND s.id = ?").bind(String(b.store)).first();
  if (!s) throw new No(409, "Qu\xE1n n\xE0y ch\u01B0a nh\u1EADn \u0111\u01A1n online");
  const why = shut(s, now2);
  const ch = String(b.ch), name = txt(b.name, 40), phone = phoneOf(b.phone);
  if (!WAYS.includes(ch) || !JSON.parse(s.channels).includes(ch)) throw new No(400, "Ch\u1ECDn t\u1EA1i qu\xE1n ho\u1EB7c mang \u0111i");
  if (!name) throw new No(400, "Nh\u1EADp t\xEAn \u0111\u1EC3 qu\xE1n g\u1ECDi b\u1EA1n");
  if (!phone) throw new No(400, b.phone ? "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i kh\xF4ng h\u1EE3p l\u1EC7" : "Nh\u1EADp s\u1ED1 \u0111i\u1EC7n tho\u1EA1i \u0111\u1EC3 qu\xE1n g\u1ECDi l\u1EA1i khi c\u1EA7n");
  if (!Array.isArray(b.lines) || !b.lines.length || b.lines.length > 30) throw new No(400, "\u0110\u01A1n ch\u01B0a c\xF3 m\xF3n");
  const ids = JSON.stringify([...new Set(b.lines.map((l) => String(l?.item)))]);
  const [items, tops, promos, sc] = (await env.DB.batch([env.DB.prepare("SELECT * FROM items WHERE id IN (SELECT value FROM json_each(?))").bind(ids), env.DB.prepare("SELECT * FROM tops WHERE gone = 0"), env.DB.prepare("SELECT data FROM promos WHERE gone = 0"), env.DB.prepare("SELECT id FROM cats WHERE service = 1 AND gone = 0")])).map((r) => r.results);
  const svc = new Set(sc.map((c2) => c2.id)), bks = [];
  const lines = b.lines.map((l) => {
    const it = items.find((x) => x.id === l.item), isSvc = it && svc.has(it.cat);
    if (!it || (isSvc ? !svcOk(it) || !atStore(JSON.parse(it.sold), s.id) : !shown(it) || !(0, import_promo.soldIn)(JSON.parse(it.sold), s.id, ch))) throw new No(409, `${it ? it.name : "M\u1ED9t m\xF3n"} v\u1EEBa h\u1EBFt ho\u1EB7c kh\xF4ng b\xE1n \u1EDF \u0111\xE2y, b\u1ECF ra kh\u1ECFi gi\u1ECF gi\xFAp qu\xE1n nh\xE9`);
    if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > 30) throw new No(400, "S\u1ED1 l\u01B0\u1EE3ng kh\xF4ng h\u1EE3p l\u1EC7");
    let book = null;
    if (isSvc) {
      const d = String(l.book?.day || ""), t2 = String(l.book?.t || ""), hrs = it.unit === "hour" ? l.qty : Number(l.book?.h);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t2) || !Number.isInteger(hrs) || hrs < 1 || hrs > 12 || it.unit !== "hour" && l.qty !== 1) throw new No(400, `${it.name}: ch\u1ECDn ng\xE0y, gi\u1EDD b\u1EAFt \u0111\u1EA7u v\xE0 s\u1ED1 gi\u1EDD`);
      const t1 = Date.parse(`${d}T${t2}:00+07:00`), t22 = t1 + hrs * 36e5;
      if (!(t1 > now2 - 15 * 6e4) || t1 > now2 + 60 * 864e5) throw new No(400, `${it.name}: gi\u1EDD \u0111\u1EB7t \u0111\xE3 qua ho\u1EB7c xa qu\xE1`);
      book = { day: d, t: t2, end: vn(t22).slice(11, 16), ...it.unit === "hour" ? {} : { h: hrs } };
      bks.push({ item: it.id, name: it.name, day: d, t1, t2: t22, stock: it.stock || 1 });
    }
    const sizes = JSON.parse(it.sizes), sz = sizes.length ? sizes.find((z) => z.id === l.size) : null;
    if (sizes.length && !sz) throw new No(409, `${it.name}: ch\u1ECDn l\u1EA1i size`);
    const own = JSON.parse(it.tops), want = [...new Set(Array.isArray(l.tops) ? l.tops : [])].slice(0, 20), got = [];
    for (const g of tops) {
      const on = JSON.parse(g.list).filter((t2) => want.includes(t2.id) && (own.includes(g.id) || own.includes(t2.id)));
      if (g.one && on.length > 1) throw new No(400, `${it.name}: ${g.name} ch\u1EC9 ch\u1ECDn m\u1ED9t`);
      got.push(...on);
    }
    if (got.length !== want.length) throw new No(409, `${it.name}: l\u1EF1a ch\u1ECDn th\xEAm \u0111\xE3 \u0111\u1ED5i, ch\u1ECDn l\u1EA1i gi\xFAp qu\xE1n nh\xE9`);
    return { item: it.id, cat: it.cat, name: it.name, size: sz ? { id: sz.id, name: sz.name } : null, tops: got.map((t2) => ({ id: t2.id, name: t2.name, price: t2.price })), note: book ? `${book.day.slice(8)}/${book.day.slice(5, 7)} ${book.t}\u2013${book.end}` : txt(l.note, 80), qty: l.qty, ...book ? { book } : {}, unit: (sz ? sz.price : it.price) + got.reduce((n, t2) => n + t2.price, 0) };
  });
  if (why && !(bks.length && lines.every((l) => l.book))) throw new No(409, why);
  if (lines.reduce((n, l) => n + l.qty, 0) > 50) throw new No(400, "\u0110\u01A1n l\u1EDBn qu\xE1, m\u1EDDi b\u1EA1n \u0111\u1EB7t \u1EDF qu\u1EA7y");
  const gross = lines.reduce((n, l) => n + l.unit * l.qty, 0), pr = (0, import_promo.bestPromo)(promos.map((p) => JSON.parse(p.data)), { store: s.id, ch, app: false, at: now2, pick: "", lines: lines.map((l) => ({ item: l.item, cat: l.cat, qty: l.qty, base: l.unit - l.tops.reduce((n, t2) => n + t2.price, 0), sum: l.unit * l.qty })) }), total2 = gross - (pr?.off || 0);
  if (b.total !== total2) throw new No(409, "Gi\xE1 v\u1EEBa thay \u0111\u1ED5i, xem l\u1EA1i gi\u1ECF h\xE0ng gi\xFAp qu\xE1n nh\xE9");
  for (const [i, x] of bks.entries()) {
    const same = bks.filter((y, j) => j < i && y.item === x.item && y.t1 < x.t2 && y.t2 > x.t1).length;
    if (same >= x.stock) throw new No(409, `${x.name}: hai l\u1EA7n \u0111\u1EB7t trong gi\u1ECF b\u1ECB tr\xF9ng gi\u1EDD`);
    const used = (await env.DB.prepare("SELECT COUNT(*) n FROM bookings k JOIN web_orders w ON w.id = k.oid WHERE k.item = ?1 AND k.store = ?4 AND k.t1 < ?3 AND k.t2 > ?2 AND w.st <> 'no'").bind(x.item, x.t1, x.t2, s.id).first()).n;
    if (used + same >= x.stock) throw new No(409, x.stock > 1 ? `${x.name}: gi\u1EDD n\xE0y \u0111\xE3 h\u1EBFt, ch\u1ECDn gi\u1EDD kh\xE1c gi\xFAp qu\xE1n nh\xE9` : `${x.name}: gi\u1EDD n\xE0y v\u1EEBa c\xF3 ng\u01B0\u1EDDi \u0111\u1EB7t, ch\u1ECDn gi\u1EDD kh\xE1c gi\xFAp qu\xE1n nh\xE9`);
  }
  const pay = b.pay === "transfer" && bankOf(s) ? "transfer" : "cash";
  const k = "web:" + ip, day = dayOf(now2), [mine2, all, t] = (await env.DB.batch([env.DB.prepare("SELECT COUNT(*) n FROM web_orders WHERE store = ?1 AND st = 'wait' AND at > ?2 AND phone = ?3 AND phone <> ''").bind(s.id, now2 - WAIT, phone), env.DB.prepare("SELECT COUNT(*) n FROM web_orders WHERE store = ?1 AND st = 'wait' AND at > ?2").bind(s.id, now2 - WAIT), env.DB.prepare("SELECT n, until FROM tries WHERE k = ?").bind(k)])).map((r) => r.results[0]);
  if (mine2.n >= 2) throw new No(429, "B\u1EA1n \u0111ang c\xF3 2 \u0111\u01A1n ch\u1EDD qu\xE1n nh\u1EADn, m\u1EDDi b\u1EA1n t\u1EDBi qu\u1EA7y");
  if (all.n >= 60 || t && t.until > now2 && t.n >= 30) throw new No(429, "\u0110ang c\xF3 nhi\u1EC1u \u0111\u01A1n qu\xE1, m\u1EDDi b\u1EA1n g\u1ECDi m\xF3n \u1EDF qu\u1EA7y");
  await env.DB.batch([
    env.DB.prepare("INSERT INTO tries (k, n, until) VALUES (?1, 1, ?2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN until > ?3 THEN n + 1 ELSE 1 END, until = CASE WHEN until > ?3 THEN until ELSE ?2 END").bind(k, now2 + 6e5, now2),
    env.DB.prepare("INSERT INTO web_orders (id, store, day, no, at, ch, name, phone, lines, discount, cuts, total, memo, pay) VALUES (?1, ?2, ?3, (SELECT COALESCE(MAX(no), 0) + 1 FROM web_orders WHERE store = ?2 AND day = ?3), ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13) ON CONFLICT(id) DO NOTHING").bind(oid, s.id, day, now2, ch, name, phone, JSON.stringify(lines.map(({ cat, ...l }) => l)), pr?.off || 0, JSON.stringify(pr?.cuts || []), total2, "GAM" + String(now2).slice(-6), pay),
    env.DB.prepare("DELETE FROM web_orders WHERE at < ?1 AND st <> 'ok' AND NOT EXISTS (SELECT 1 FROM bookings k WHERE k.oid = web_orders.id AND k.t2 > ?2)").bind(now2 - 7 * 864e5, now2),
    ...bks.map((x) => env.DB.prepare("INSERT INTO bookings (id, oid, store, item, name, day, t1, t2, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), oid, s.id, x.item, x.name, x.day, x.t1, x.t2, now2))
  ]);
  await env.DB.prepare("INSERT INTO clients (id, phone, name, find, created) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(phone) DO UPDATE SET name = ?3, find = ?4 WHERE clients.name = ''").bind(crypto.randomUUID(), phone, name, plain(name) + " " + phone, now2).run();
  const c = await env.DB.prepare("SELECT * FROM clients WHERE phone = ?").bind(phone).first(), who = await whoAmI(env, req, now2);
  const out = await look(env, oid);
  if (c && (!c.pass || who?.id === c.id)) {
    out.auth = { token: who?.id === c.id ? req.headers.get("X-Shop-Token") : await tokenFor(env, c, now2), me: meOf(c) };
  }
  return out;
}
__name(place, "place");
async function counter(env, oid) {
  const o = await env.DB.prepare("SELECT o.id, o.no, o.store, o.at, o.ch, o.lines, o.total, o.mode, o.discount, o.promo, o.refund_at, s.name sname, s.address, k.done, k.ticks, t.push FROM orders o LEFT JOIN stores s ON s.id = o.store LEFT JOIN kitchen k ON k.id = o.id LEFT JOIN track_push t ON t.id = o.id WHERE o.id = ?").bind(oid).first();
  if (!o || Date.now() - o.at > 30 * 864e5) throw new No(404, "Kh\xF4ng t\xECm th\u1EA5y \u0111\u01A1n");
  const st = o.refund_at ? "no" : o.done ? "done" : "ok";
  return {
    id: o.id,
    st,
    why: o.refund_at ? "\u0110\u01A1n \u0111\xE3 hu\u1EF7" : null,
    no: o.no,
    ono: o.no,
    at: o.at,
    store: { id: o.store, name: o.sname, address: o.address },
    ch: o.ch,
    name: "",
    counter: true,
    lines: JSON.parse(o.lines).filter((l) => !l.hour).map((l) => ({ name: l.name, size: typeof l.size === "string" ? { name: l.size } : l.size || null, tops: (l.tops || []).map((t) => ({ name: t.name })), qty: l.qty, unit: l.unit ?? (l.sum && l.qty ? Math.round(l.sum / l.qty) : 0), note: l.note || "", sum: l.sum })),
    discount: o.discount || 0,
    cuts: o.discount ? [{ name: o.promo || "Gi\u1EA3m gi\xE1", off: o.discount }] : [],
    total: o.total,
    memo: "",
    said: true,
    pay: o.mode,
    paid: true,
    bank: null,
    bell: !!o.push,
    ready: st === "ok" ? JSON.parse(o.ticks || "[]") : []
  };
}
__name(counter, "counter");
async function look(env, oid) {
  const w = await env.DB.prepare("SELECT w.*, s.name sname, s.address, c.bank_bin, c.bank_acc, c.bank_name, o.no ono, o.refund_at, k.done, k.ticks FROM web_orders w LEFT JOIN stores s ON s.id = w.store LEFT JOIN companies c ON c.id = s.company LEFT JOIN orders o ON o.id = w.id LEFT JOIN kitchen k ON k.id = w.id WHERE w.id = ?").bind(oid).first();
  if (!w) return counter(env, oid);
  const st = w.st === "no" ? "no" : w.ono ? w.refund_at ? "no" : w.done ? "done" : "ok" : w.st === "ok" || Date.now() - w.at > WAIT ? "gone" : "wait";
  return { id: w.id, st, why: w.why, no: w.no, ono: w.ono, at: w.at, store: { id: w.store, name: w.sname, address: w.address }, ch: w.ch, name: w.name, lines: JSON.parse(w.lines), discount: w.discount, cuts: JSON.parse(w.cuts), total: w.total, memo: w.memo, said: !!w.said, pay: w.pay, bank: st === "wait" && w.pay === "transfer" ? bankOf(w) : null, bell: !!w.push, ready: st === "ok" ? JSON.parse(w.ticks || "[]") : [] };
}
__name(look, "look");
async function shopApi(req, env, path) {
  try {
    const now2 = Date.now(), url = new URL(req.url), [, a, oid, act] = path.split("/");
    if (req.method === "POST") {
      const o = req.headers.get("Origin");
      if (o && new URL(o).host !== url.host) throw new No(403, "Sai ngu\u1ED3n truy c\u1EADp");
    }
    if (a === "menu" && req.method === "GET") return json(await menu(env, url.searchParams.get("store") || "", now2));
    if (a === "busy" && req.method === "GET") {
      const d = url.searchParams.get("day") || "", it = url.searchParams.get("item") || "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new No(400, "Ng\xE0y kh\xF4ng h\u1EE3p l\u1EC7");
      const t0 = Date.parse(d + "T00:00:00+07:00"), { results } = await env.DB.prepare("SELECT k.t1, k.t2 FROM bookings k JOIN web_orders w ON w.id = k.oid WHERE k.item = ?1 AND k.t1 < ?3 AND k.t2 > ?2 AND (?4 = '' OR k.store = ?4) AND w.st <> 'no' ORDER BY k.t1").bind(it, t0, t0 + 864e5, url.searchParams.get("store") || "").all();
      return json({ busy: results.map((r) => [vn(r.t1).slice(11, 16), vn(r.t2).slice(11, 16)]) });
    }
    if (a === "orders" && req.method === "POST" && !oid) {
      const b = await req.json().catch(() => null);
      if (!b || typeof b !== "object") throw new No(400, "\u0110\u01A1n kh\xF4ng h\u1EE3p l\u1EC7");
      return json(await place(env, b, req.headers.get("CF-Connecting-IP") || "-", now2, req));
    }
    if (a === "account" && (req.method === "POST" || req.method === "GET" && oid === "me")) {
      const b = req.method === "POST" ? await req.json().catch(() => ({})) : {};
      return json(await account(env, req, oid, b && typeof b === "object" ? b : {}, now2));
    }
    if (a === "photo" && req.method === "GET") {
      const p = ID.test(oid || "") && await env.DB.prepare("SELECT data FROM photos WHERE item = ?").bind(oid).first();
      if (!p) throw new No(404, "Kh\xF4ng t\xECm th\u1EA5y");
      return new Response(Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0)), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
    }
    if (a === "sphoto" && req.method === "GET") {
      const p = /^s[cg]:[A-Za-z0-9-]{8,40}(:[a-f0-9]{8})?$/.test(oid || "") && await env.DB.prepare("SELECT data FROM photos WHERE item = ?").bind(oid).first();
      if (!p) throw new No(404, "Kh\xF4ng t\xECm th\u1EA5y");
      return new Response(Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0)), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
    }
    if (a === "logo" && req.method === "GET") {
      const p = /^[A-Za-z0-9_-]{2,40}$/.test(oid || "") && await env.DB.prepare("SELECT data FROM photos WHERE item = ?").bind("ch:" + oid).first();
      if (!p) throw new No(404, "Kh\xF4ng t\xECm th\u1EA5y");
      return new Response(Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0)), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
    }
    if (a === "key" && req.method === "GET") return json({ key: await pushKey(env) });
    if (a === "orders" && ID.test(oid || "")) {
      if (req.method === "GET" && !act) return json(await look(env, oid));
      if (req.method === "POST" && act === "mail") return json(await mailBill(env, oid, (await req.json().catch(() => ({}))).email));
      if (req.method === "POST" && act === "said") {
        await env.DB.prepare("UPDATE web_orders SET said = ? WHERE id = ? AND st = 'wait' AND said IS NULL").bind(now2, oid).run();
        return json(await look(env, oid));
      }
      if (req.method === "POST" && act === "push") {
        const b = await req.json().catch(() => ({}));
        if (!okPush(b.endpoint)) throw new No(400, "Tr\xECnh duy\u1EC7t n\xE0y ch\u01B0a nh\u1EADn \u0111\u01B0\u1EE3c th\xF4ng b\xE1o");
        const r = await env.DB.prepare("UPDATE web_orders SET push = ? WHERE id = ?").bind(b.endpoint, oid).run();
        if (!r.meta.changes) await env.DB.prepare("INSERT INTO track_push (id, push, at) SELECT id, ?2, ?3 FROM orders WHERE id = ?1 AND at > ?3 - 864e5 ON CONFLICT(id) DO UPDATE SET push = ?2, at = ?3").bind(oid, b.endpoint, now2).run();
        await env.DB.prepare("DELETE FROM track_push WHERE at < ?").bind(now2 - 2 * 864e5).run();
        return json(await look(env, oid));
      }
      if (req.method === "POST" && act === "cancel") {
        const w = await env.DB.prepare("SELECT at, st, lines FROM web_orders WHERE id = ?").bind(oid).first(), onlyBk = !!w && JSON.parse(w.lines || "[]").every((l) => l.book);
        if (w?.st === "wait" && !onlyBk && now2 - w.at > 35e3) throw new No(409, "\u0110\xE3 qu\xE1 30 gi\xE2y, mu\u1ED1n hu\u1EF7 \u0111\u01A1n m\u1EDDi b\u1EA1n b\xE1o qu\u1EA7y");
        await env.DB.prepare("UPDATE web_orders SET st = 'no', why = 'B\u1EA1n \u0111\xE3 hu\u1EF7 \u0111\u01A1n' WHERE id = ?1 AND st = 'wait' AND NOT EXISTS (SELECT 1 FROM orders WHERE id = ?1)").bind(oid).run();
        return json(await look(env, oid));
      }
    }
    throw new No(404, "Kh\xF4ng t\xECm th\u1EA5y");
  } catch (e) {
    if (e instanceof No) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "C\xF3 l\u1ED7i x\u1EA3y ra, th\u1EED l\u1EA1i gi\xFAp qu\xE1n nh\xE9" }, 500);
  }
}
__name(shopApi, "shopApi");
var MAIL_OK = /^[^\s@]{1,64}@[^\s@]{1,190}\.[A-Za-z]{2,}$/;
async function mailBill(env, oid, email) {
  email = String(email || "").trim().toLowerCase();
  if (!MAIL_OK.test(email)) throw new No(400, "Email ch\u01B0a \u0111\xFAng");
  if (!env.EMAIL) throw new No(503, "Qu\xE1n ch\u01B0a b\u1EADt g\u1EEDi email");
  const o = await look(env, oid), code = o.ono ? "#" + String(o.ono).padStart(3, "0") : "#W" + String(o.no).padStart(2, "0"), vnd = /* @__PURE__ */ __name((n) => Math.round(n).toLocaleString("vi-VN") + "\u0111", "vnd"), esc = /* @__PURE__ */ __name((t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), "esc");
  const biz = await env.DB.prepare("SELECT v FROM settings WHERE k = 'shop'").first(), shop = biz?.v || "GAMPOS", from = env.MAIL_FROM || "bill@gampos.com";
  const when = new Date(o.at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short" });
  const rows = o.lines.map((l) => [`${l.qty} x ${l.name}${l.size?.name ? ` (${l.size.name})` : ""}${l.tops?.length ? " + " + l.tops.map((t) => t.name).join(", ") : ""}`, vnd(l.sum ?? (l.unit || 0) * l.qty)]);
  const sums = [...o.cuts.length ? [["T\u1EA1m t\xEDnh", vnd(o.total + o.discount)], ...o.cuts.map((c) => [c.name, "\u2212" + vnd(c.off)])] : [], ["T\u1ED5ng", vnd(o.total)]];
  const text = [`${shop} \xB7 ${o.store.name}`, o.store.address, `\u0110\u01A1n ${code} \xB7 ${when}`, "", ...rows.map((r) => r.join("  ")), "", ...sums.map((r) => r.join(": ")), o.paid ? `\u0110\xE3 thanh to\xE1n \xB7 ${o.pay === "transfer" ? "Chuy\u1EC3n kho\u1EA3n" : "Ti\u1EC1n m\u1EB7t"}` : "", "", "C\u1EA3m \u01A1n b\u1EA1n!"].filter((x) => x !== void 0).join("\n");
  const tr = /* @__PURE__ */ __name((a, b, bold) => `<tr><td style="padding:6px 0;${bold ? "font-weight:700" : ""}">${esc(a)}</td><td style="padding:6px 0;text-align:right;white-space:nowrap;${bold ? "font-weight:700" : ""}">${esc(b)}</td></tr>`, "tr");
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:480px;margin:0 auto;color:#1c1b1a"><h2 style="margin:0 0 4px">${esc(shop)} \xB7 ${esc(o.store.name)}</h2><p style="margin:0 0 16px;color:#666">${esc(o.store.address || "")}<br>\u0110\u01A1n ${esc(code)} \xB7 ${esc(when)}</p><table style="width:100%;border-collapse:collapse;border-top:1px solid #eee;border-bottom:1px solid #eee">${rows.map((r) => tr(r[0], r[1])).join("")}</table><table style="width:100%;border-collapse:collapse">${sums.map((r, i) => tr(r[0], r[1], i === sums.length - 1)).join("")}</table>${o.paid ? `<p style="color:#666">\u0110\xE3 thanh to\xE1n \xB7 ${o.pay === "transfer" ? "Chuy\u1EC3n kho\u1EA3n" : "Ti\u1EC1n m\u1EB7t"}</p>` : ""}<p>C\u1EA3m \u01A1n b\u1EA1n!</p></div>`;
  try {
    await env.EMAIL.send({ to: email, from: { email: from, name: shop }, subject: `Bill ${code} \xB7 ${shop} ${o.store.name}`, text, html });
  } catch (e) {
    throw new No(502, e.code === "E_RATE_LIMIT_EXCEEDED" || e.code === "E_DAILY_LIMIT_EXCEEDED" ? "Qu\xE1n g\u1EEDi email h\u01A1i nhi\u1EC1u, th\u1EED l\u1EA1i sau \xEDt ph\xFAt" : "Ch\u01B0a g\u1EEDi \u0111\u01B0\u1EE3c email");
  }
  return { ok: true };
}
__name(mailBill, "mailBill");

// src/index.js
var import_promo2 = __toESM(require_promo());
var No2 = class extends Error {
  static {
    __name(this, "No");
  }
  constructor(status, msg) {
    super(msg);
    this.status = status;
  }
};
var json2 = /* @__PURE__ */ __name((d, status = 200, headers = {}) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } }), "json");
var ID2 = /^[A-Za-z0-9_-]{4,60}$/;
var PHONE = /^0\d{9}$/;
var DAY = /^\d{4}-\d{2}-\d{2}$/;
var KINDS = ["private", "zone", "whole"];
var LAYS = ["", "meeting", "class", "group", "theater", "stand"];
var STS = ["wait", "ok", "no", "off"];
var uid = /* @__PURE__ */ __name(() => crypto.randomUUID(), "uid");
var now = /* @__PURE__ */ __name(() => Date.now(), "now");
var str = /* @__PURE__ */ __name((v, max, what) => {
  const s = String(v ?? "").trim();
  if (!s) throw new No2(400, "Nh\u1EADp " + what);
  if (s.length > max) throw new No2(400, what + " d\xE0i qu\xE1");
  return s;
}, "str");
var opt = /* @__PURE__ */ __name((v, max) => String(v ?? "").trim().slice(0, max), "opt");
var int = /* @__PURE__ */ __name((v, lo, hi, what) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < lo || n > hi) throw new No2(400, what + " kh\xF4ng h\u1EE3p l\u1EC7");
  return n;
}, "int");
var vnDay = /* @__PURE__ */ __name((t) => new Date(t + 7 * 36e5).toISOString().slice(0, 10), "vnDay");
var todayVN = /* @__PURE__ */ __name(() => vnDay(now()), "todayVN");
var hourVN = /* @__PURE__ */ __name(() => new Date(now() + 7 * 36e5).getUTCHours(), "hourVN");
var past = /* @__PURE__ */ __name((day, h) => day < todayVN() || day === todayVN() && h <= hourVN(), "past");
var GAM = "gam:";
var hex2 = /* @__PURE__ */ __name((b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""), "hex");
async function hashPass(pass, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveBits"]);
  return hex2(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 1e5 }, key, 256));
}
__name(hashPass, "hashPass");
var cookieOf = /* @__PURE__ */ __name((req) => Object.fromEntries((req.headers.get("Cookie") || "").split(";").map((c) => c.trim().split("=")).filter((x) => x[0])), "cookieOf");
async function whoAmI2(env, req) {
  const t = cookieOf(req).mac;
  if (!t || !/^[a-f0-9-]{36}$/.test(t)) return null;
  const s = await env.MAC.prepare("SELECT m.id, m.phone, m.name FROM sessions s JOIN merchants m ON m.id = s.merchant WHERE s.token = ? AND s.at > ?").bind(t, now() - 90 * 864e5).first();
  return s || null;
}
__name(whoAmI2, "whoAmI");
var setCookie = /* @__PURE__ */ __name((t, u) => ({ "Set-Cookie": `mac=${t}; Path=/; HttpOnly;${u.protocol === "https:" ? " Secure;" : ""} SameSite=Lax; Max-Age=${90 * 86400}` }), "setCookie");
async function pos(env, path, init) {
  const req = new Request("https://gamcoffee.com/api/shop/" + path, { ...init, headers: { "Content-Type": "application/json", Origin: "https://gamcoffee.com", ...init?.headers || {} } });
  const r = await shopApi(req, env, "/" + path.split("?")[0]);
  if (r.headers.get("Content-Type")?.includes("json")) {
    const d = await r.json();
    if (!r.ok) throw new No2(r.status, d.error || d.message || "L\u1ED7i POS");
    return d;
  }
  return r;
}
__name(pos, "pos");
var fullName = /* @__PURE__ */ __name((shop, s) => s.full && s.full.toLowerCase().includes(shop.toLowerCase()) ? s.full : `${shop} - ${s.full || s.name}`, "fullName");
var hourOf = /* @__PURE__ */ __name((t) => Number(String(t || "").slice(0, 2)) || 0, "hourOf");
async function gamCafes(env) {
  const base = await pos(env, "menu?store=");
  const out = [];
  for (const s of base.stores) {
    if (s.shut === "\u0110\xE3 \u0111\xF3ng v\u0129nh vi\u1EC5n") continue;
    const m = await pos(env, "menu?store=" + s.id), svc = (m.svc || []).filter((i) => i.ok), rooms = svc.filter((i) => i.people > 0), extras = svc.filter((i) => i.stock > 0);
    if (!rooms.length) continue;
    const [open, close] = (s.hours || "07:00\u201321:00").split("\u2013").map(hourOf);
    out.push({
      id: GAM + s.id,
      pos: true,
      name: fullName(base.shop, s),
      addr: s.address || "",
      area: areaOf(s.address || ""),
      phone: "",
      open: open || 7,
      close: close || 21,
      auto: true,
      pic: s.pics?.c ? `/api/gam/sphoto/sc:${s.id}?v=${s.pics.c}` : "",
      cats: m.cats,
      items: m.items,
      promos: m.promos,
      rooms: rooms.map((i) => room(s.id, i, extras))
    });
  }
  return out;
}
__name(gamCafes, "gamCafes");
var room = /* @__PURE__ */ __name((sid, i, extras = []) => ({ id: i.id, cafe: GAM + sid, name: i.name, kind: "private", lay: "", lo: 0, hi: i.people || 0, price: i.unit === "hour" ? i.price : 0, per: i.unit === "hour" ? "hour" : "once", once: i.unit === "hour" ? 0 : i.price, min: 0, has: [], ex: extras.map((x) => ({ n: x.name, p: x.price, id: x.id })), text: i.descr || "", pic: i.pic ? `/api/gam/photo/${i.id}?v=${i.pic}` : "", on: true }), "room");
var areaOf = /* @__PURE__ */ __name((addr) => {
  const p = addr.split(",").map((x) => x.trim()).filter(Boolean);
  const q = p.find((x) => /^(Q\.|Quận|Bình Thạnh|Phú Nhuận|Thủ Đức|Tân Bình|Gò Vấp|Thảo Điền)/i.test(x));
  return q || p[p.length - 2] || p[p.length - 1] || "";
}, "areaOf");
async function gamBusy(env, sid, item, day) {
  const r = await pos(env, `busy?day=${day}&item=${encodeURIComponent(item)}&store=${encodeURIComponent(sid)}`);
  return r.busy.map(([a, b]) => [hourOf(a), b === "00:00" ? 24 : hourOf(b)]);
}
__name(gamBusy, "gamBusy");
async function gamMenu(c) {
  return c.items.filter((i) => !c.cats.find((k) => k.id === i.cat)?.service).map((i) => ({ g: c.cats.find((k) => k.id === i.cat)?.name || "Kh\xE1c", n: i.name, p: i.price }));
}
__name(gamMenu, "gamMenu");
var parseRoom = /* @__PURE__ */ __name((r) => ({ ...r, has: JSON.parse(r.has || "[]"), ex: JSON.parse(r.ex || "[]"), on: !!r.on, pic: r.pic ? `/api/pic/${r.pic}` : "" }), "parseRoom");
async function macCafes(env, id) {
  const cs = (await env.MAC.prepare("SELECT * FROM cafes" + (id ? " WHERE id = ?" : "") + " ORDER BY created").bind(...id ? [id] : []).all()).results;
  if (!cs.length) return [];
  const rs = (await env.MAC.prepare("SELECT * FROM rooms WHERE on_ = 1" + (id ? " AND cafe = ?" : "") + " ORDER BY pos, name").bind(...id ? [id] : []).all()).results.map((r) => parseRoom({ ...r, on: r.on_ }));
  return cs.map((c) => ({ id: c.id, pos: false, name: c.name, addr: c.addr, area: c.area, phone: c.phone, open: c.open, close: c.close, auto: !!c.auto, pic: c.pic ? `/api/pic/${c.pic}` : "", rooms: rs.filter((r) => r.cafe === c.id) }));
}
__name(macCafes, "macCafes");
async function macBusy(env, roomIds, day) {
  if (!roomIds.length) return [];
  return (await env.MAC.prepare(`SELECT room, a, b FROM books WHERE day = ?1 AND st IN ('wait', 'ok') AND room IN (SELECT value FROM json_each(?2))`).bind(day, JSON.stringify(roomIds)).all()).results;
}
__name(macBusy, "macBusy");
var free = /* @__PURE__ */ __name((c, busy, day, a, b) => a >= c.open && b <= c.close && !past(day, a) && !busy.some((x) => x[0] < b && a < x[1]), "free");
async function cafesFor(env, q) {
  const day = DAY.test(q.day) ? q.day : todayVN(), at = q.at === "" || q.at === void 0 ? null : int(q.at, 0, 23, "Gi\u1EDD"), len = int(q.len || 2, 1, 12, "S\u1ED1 gi\u1EDD"), n = q.n ? int(q.n, 1, 1e3, "S\u1ED1 ng\u01B0\u1EDDi") : 0;
  const all = [...await gamCafes(env), ...await macCafes(env)];
  const busyMac = await macBusy(env, all.filter((c) => !c.pos).flatMap((c) => c.rooms.map((r) => r.id)), day);
  const out = [];
  for (const c of all) {
    if (q.area && c.area !== q.area) continue;
    const rooms = [];
    for (const r of c.rooms) {
      if (q.kind && r.kind !== q.kind) continue;
      if (n && r.hi && r.hi < n) continue;
      const busy = c.pos ? await gamBusy(env, c.id.slice(GAM.length), r.id, day) : busyMac.filter((x) => x.room === r.id).map((x) => [x.a, x.b]);
      let ok = false;
      if (at !== null) ok = free(c, busy, day, at, at + len);
      else for (let h = c.open; h + len <= c.close && !ok; h++) ok = free(c, busy, day, h, h + len);
      if (ok) rooms.push({ ...r, busy });
    }
    if (rooms.length) out.push({ id: c.id, pos: c.pos, name: c.name, addr: c.addr, area: c.area, open: c.open, close: c.close, auto: c.auto, pic: c.pic, rooms: rooms.map(({ busy, ...r }) => r) });
  }
  return { day, cafes: out, areas: [...new Set(all.map((c) => c.area).filter(Boolean))] };
}
__name(cafesFor, "cafesFor");
async function cafeOne(env, id, day) {
  day = DAY.test(day) ? day : todayVN();
  const c = id.startsWith(GAM) ? (await gamCafes(env)).find((x) => x.id === id) : (await macCafes(env, id))[0];
  if (!c) throw new No2(404, "Kh\xF4ng c\xF3 qu\xE1n n\xE0y");
  const busyMac = c.pos ? [] : await macBusy(env, c.rooms.map((r) => r.id), day);
  const rooms = [];
  for (const r of c.rooms) rooms.push({ ...r, busy: c.pos ? await gamBusy(env, c.id.slice(GAM.length), r.id, day) : busyMac.filter((x) => x.room === r.id).map((x) => [x.a, x.b]) });
  const menu2 = c.pos ? await gamMenu(c) : (await env.MAC.prepare("SELECT g, n, p FROM dishes WHERE cafe = ? ORDER BY pos, rowid").bind(id).all()).results;
  return { id: c.id, pos: c.pos, name: c.name, addr: c.addr, area: c.area, phone: c.phone, open: c.open, close: c.close, auto: c.auto, pic: c.pic, day, rooms, menu: menu2 };
}
__name(cafeOne, "cafeOne");
var total = /* @__PURE__ */ __name((r, a, b, ex = []) => r.per === "once" ? r.once : (r.price + ex.reduce((s, n) => s + (r.ex.find((e) => e.n === n)?.p || 0), 0)) * (b - a), "total");
async function bookRoom(env, b, ip) {
  const day = DAY.test(b.day) ? b.day : null, a = int(b.a, 0, 23, "Gi\u1EDD"), e = int(b.b, 1, 24, "Gi\u1EDD");
  if (!day || e <= a || e - a > 12) throw new No2(400, "Ch\u1ECDn gi\u1EDD b\u1EAFt \u0111\u1EA7u v\xE0 k\u1EBFt th\xFAc");
  const name = str(b.name, 60, "t\xEAn \u0111\u1EC3 qu\xE1n bi\u1EBFt ai \u0111\u1EB7t"), phone = String(b.phone || "").replace(/[\s.]/g, "");
  if (!PHONE.test(phone)) throw new No2(400, "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i c\u1EA7n \u0111\u1EE7 10 s\u1ED1, b\u1EAFt \u0111\u1EA7u b\u1EB1ng 0");
  const n = int(b.n, 1, 1e3, "S\u1ED1 ng\u01B0\u1EDDi"), what = opt(b.what, 40), note = opt(b.note, 300), me = /^[a-f0-9-]{36}$/.test(b.me || "") ? b.me : uid();
  const c = await cafeOne(env, String(b.cafe || ""), day), r = c.rooms.find((x) => x.id === b.room);
  if (!r) throw new No2(404, "Kh\xF4ng c\xF3 ph\xF2ng n\xE0y");
  if (r.hi && n > r.hi) throw new No2(400, `Ph\xF2ng n\xE0y ch\u1EE9a t\u1ED1i \u0111a ${r.hi} ng\u01B0\u1EDDi`);
  if (!free(c, r.busy, day, a, e)) throw new No2(409, "Gi\u1EDD n\xE0y v\u1EEBa c\xF3 ng\u01B0\u1EDDi \u0111\u1EB7t. Ch\u1ECDn gi\u1EDD kh\xE1c gi\xFAp qu\xE1n nh\xE9");
  if (c.pos) {
    const sid = c.id.slice(GAM.length), m = await pos(env, "menu?store=" + sid), it = m.svc.find((i) => i.id === r.id), hrs = e - a;
    const t = String(a).padStart(2, "0") + ":00", ex2 = (Array.isArray(b.ex) ? b.ex : []).map((x) => r.ex.find((y) => y.n === x)).filter(Boolean), picks = [it, ...ex2.map((x) => m.svc.find((i) => i.id === x.id)).filter(Boolean)];
    const lines = picks.map((p) => ({ item: p.id, qty: p.unit === "hour" ? hrs : 1, book: { day, t, h: hrs }, note: "" })), sum = picks.reduce((s, p) => s + p.price * (p.unit === "hour" ? hrs : 1), 0);
    const pr = (0, import_promo2.bestPromo)(m.promos || [], { store: sid, ch: "dine_in", app: false, at: now(), pick: "", lines: picks.map((p, i) => ({ item: p.id, cat: p.cat, qty: lines[i].qty, base: p.price, sum: p.price * lines[i].qty })) });
    const o = await pos(env, "orders", { method: "POST", headers: { "CF-Connecting-IP": ip }, body: JSON.stringify({ id: uid(), store: sid, ch: "dine_in", name, phone, lines, total: sum - (pr?.off || 0), pay: "cash", note: [what, n + " ng\u01B0\u1EDDi", note].filter(Boolean).join(" \xB7 ") }) });
    return { id: o.id, pos: true, cafe: c.id, room: r.id, day, a, b: e, st: "wait", total: o.total, me, track: "https://gamcoffee.com/?don=" + o.id };
  }
  const ex = Array.isArray(b.ex) ? b.ex.filter((x) => r.ex.some((y) => y.n === x)).slice(0, 10) : [], st = c.auto ? "ok" : "wait", id = "M" + String(1e3 + Math.floor(Math.random() * 9e3)) + Math.random().toString(36).slice(2, 5);
  await env.MAC.prepare("INSERT INTO books (id, cafe, room, day, a, b, name, phone, n, what, note, ex, st, src, at, me) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, c.id, r.id, day, a, e, name, phone, n, what, note, JSON.stringify(ex), st, "web", now(), me).run();
  return { id, pos: false, cafe: c.id, room: r.id, day, a, b: e, st, total: total(r, a, e, ex), me };
}
__name(bookRoom, "bookRoom");
async function mine(env, me, ids) {
  const out = [];
  if (/^[a-f0-9-]{36}$/.test(me)) {
    const rows = (await env.MAC.prepare("SELECT b.*, c.name cname, r.name rname, r.price, r.ex rex FROM books b JOIN cafes c ON c.id = b.cafe JOIN rooms r ON r.id = b.room WHERE b.me = ? ORDER BY b.day DESC, b.a DESC LIMIT 50").bind(me).all()).results;
    for (const x of rows) out.push({ id: x.id, pos: false, cafe: x.cafe, cname: x.cname, room: x.rname, day: x.day, a: x.a, b: x.b, st: x.st, total: total({ price: x.price, ex: JSON.parse(x.rex || "[]") }, x.a, x.b, JSON.parse(x.ex || "[]")) });
  }
  const base = ids.length ? await pos(env, "menu?store=").catch(() => null) : null, nameOf = /* @__PURE__ */ __name((sid, name) => {
    const st = base?.stores.find((x) => x.id === sid);
    return base && st ? fullName(base.shop, st) : name;
  }, "nameOf");
  for (const id of ids.slice(0, 30)) {
    try {
      const o = await pos(env, "orders/" + encodeURIComponent(id));
      const l = o.lines.find((x) => x.book);
      if (!l) continue;
      const [t1, t2] = [l.book.t, l.book.end].map(hourOf);
      out.push({ id, pos: true, cafe: GAM + o.store.id, cname: nameOf(o.store.id, o.store.name), room: l.name, day: l.book.day, a: t1, b: t2 || 24, st: o.st === "no" ? "no" : o.st === "wait" ? "wait" : "ok", total: o.total, track: "https://gamcoffee.com/?don=" + id });
    } catch {
    }
  }
  return out.sort((x, y) => (y.day + String(y.a).padStart(2, "0")).localeCompare(x.day + String(x.a).padStart(2, "0")));
}
__name(mine, "mine");
async function register(env, b) {
  const phone = String(b.phone || "").replace(/[\s.]/g, "");
  if (!PHONE.test(phone)) throw new No2(400, "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i c\u1EA7n \u0111\u1EE7 10 s\u1ED1, b\u1EAFt \u0111\u1EA7u b\u1EB1ng 0");
  const pass = String(b.pass || "");
  if (pass.length < 6) throw new No2(400, "M\u1EADt kh\u1EA9u \xEDt nh\u1EA5t 6 k\xFD t\u1EF1");
  if (await env.MAC.prepare("SELECT 1 FROM merchants WHERE phone = ?").bind(phone).first()) throw new No2(409, "S\u1ED1 n\xE0y \u0111\xE3 \u0111\u0103ng k\xFD, m\u1EDDi \u0111\u0103ng nh\u1EADp");
  const c = cafeOf({ ...b, cphone: b.cphone ?? "" }), id = uid(), salt = uid(), hash = await hashPass(pass, salt), cid = "c" + Math.random().toString(36).slice(2, 10), t = now();
  await env.MAC.batch([
    env.MAC.prepare("INSERT INTO merchants (id, phone, name, pass, salt, created) VALUES (?, ?, ?, ?, ?, ?)").bind(id, phone, c.name, hash, salt, t),
    env.MAC.prepare("INSERT INTO cafes (id, owner, name, addr, area, phone, open, close, auto, pic, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(cid, id, c.name, c.addr, c.area, c.phone, c.open, c.close, c.auto, "", t)
  ]);
  return { token: await session(env, id), cafe: cid };
}
__name(register, "register");
async function session(env, mid) {
  const t = uid();
  await env.MAC.prepare("INSERT INTO sessions (token, merchant, at) VALUES (?, ?, ?)").bind(t, mid, now()).run();
  return t;
}
__name(session, "session");
async function login(env, b) {
  const phone = String(b.phone || "").replace(/[\s.]/g, ""), m = await env.MAC.prepare("SELECT * FROM merchants WHERE phone = ?").bind(phone).first();
  if (!m || await hashPass(String(b.pass || ""), m.salt) !== m.pass) throw new No2(401, "Sai s\u1ED1 \u0111i\u1EC7n tho\u1EA1i ho\u1EB7c m\u1EADt kh\u1EA9u");
  return { token: await session(env, m.id) };
}
__name(login, "login");
var cafeOf = /* @__PURE__ */ __name((b) => ({ name: str(b.name, 60, "t\xEAn qu\xE1n"), addr: str(b.addr, 120, "\u0111\u1ECBa ch\u1EC9 qu\xE1n"), area: opt(b.area, 40) || areaOf(String(b.addr || "")), phone: (() => {
  const p = String(b.cphone ?? b.phone ?? "").replace(/[\s.]/g, "");
  if (p && !PHONE.test(p)) throw new No2(400, "S\u1ED1 \u0111i\u1EC7n tho\u1EA1i qu\xE1n c\u1EA7n \u0111\u1EE7 10 s\u1ED1");
  return p;
})(), open: int(b.open ?? 8, 0, 23, "Gi\u1EDD m\u1EDF c\u1EEDa"), close: int(b.close ?? 22, 1, 24, "Gi\u1EDD \u0111\xF3ng c\u1EEDa"), auto: b.auto ? 1 : 0 }), "cafeOf");
var PIC = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{100,400000}$/;
async function savePic(env, data, old) {
  if (data === void 0) return old || "";
  if (!data) {
    if (old) await env.MAC.prepare("DELETE FROM photos WHERE k = ?").bind(old).run();
    return "";
  }
  if (!PIC.test(data)) throw new No2(400, "\u1EA2nh kh\xF4ng h\u1EE3p l\u1EC7");
  const k = uid();
  await env.MAC.batch([...old ? [env.MAC.prepare("DELETE FROM photos WHERE k = ?").bind(old)] : [], env.MAC.prepare("INSERT INTO photos (k, data) VALUES (?, ?)").bind(k, data.slice(23))]);
  return k;
}
__name(savePic, "savePic");
async function myCafe(env, who, cid) {
  const c = await env.MAC.prepare("SELECT * FROM cafes WHERE id = ? AND owner = ?").bind(cid, who.id).first();
  if (!c) throw new No2(403, "Kh\xF4ng ph\u1EA3i qu\xE1n c\u1EE7a b\u1EA1n");
  return c;
}
__name(myCafe, "myCafe");
async function merchantApi(env, req, who, parts, body) {
  const [a, b, oid] = parts, cid = a, M = req.method;
  if (a === "me" && M === "GET") {
    const cs = (await env.MAC.prepare("SELECT * FROM cafes WHERE owner = ? ORDER BY created").bind(who.id).all()).results;
    return { name: who.name, phone: who.phone, cafes: cs.map((c) => ({ id: c.id, name: c.name, addr: c.addr, area: c.area, phone: c.phone, open: c.open, close: c.close, auto: !!c.auto, pic: c.pic ? `/api/pic/${c.pic}` : "" })) };
  }
  if (a === "cafes" && M === "POST") {
    const c = cafeOf(body), id = "c" + Math.random().toString(36).slice(2, 10);
    await env.MAC.prepare("INSERT INTO cafes (id, owner, name, addr, area, phone, open, close, auto, pic, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, who.id, c.name, c.addr, c.area, c.phone, c.open, c.close, c.auto, await savePic(env, body.pic, ""), now()).run();
    return { id };
  }
  if (!cid) throw new No2(404, "Kh\xF4ng c\xF3");
  const cafe = await myCafe(env, who, cid);
  if (!b && M === "PUT") {
    const c = cafeOf(body);
    await env.MAC.prepare("UPDATE cafes SET name = ?, addr = ?, area = ?, phone = ?, open = ?, close = ?, auto = ?, pic = ? WHERE id = ?").bind(c.name, c.addr, c.area, c.phone, c.open, c.close, c.auto, await savePic(env, body.pic, cafe.pic), cid).run();
    return { ok: true };
  }
  if (b === "rooms" && M === "GET") return { rooms: (await env.MAC.prepare("SELECT * FROM rooms WHERE cafe = ? ORDER BY pos, name").bind(cid).all()).results.map((r) => parseRoom({ ...r, on: r.on_ })) };
  if (b === "rooms" && (M === "PUT" || M === "POST")) {
    const id = M === "PUT" ? oid : "r" + Math.random().toString(36).slice(2, 10), old = M === "PUT" ? await env.MAC.prepare("SELECT pic FROM rooms WHERE id = ? AND cafe = ?").bind(id, cid).first() : null;
    if (M === "PUT" && !old) throw new No2(404, "Kh\xF4ng c\xF3 ph\xF2ng n\xE0y");
    const r = { name: str(body.name, 60, "t\xEAn ph\xF2ng"), kind: KINDS.includes(body.kind) ? body.kind : "private", lay: LAYS.includes(body.lay) ? body.lay : "", lo: int(body.lo || 0, 0, 1e3, "S\u1ED1 ng\u01B0\u1EDDi"), hi: int(body.hi || 0, 0, 1e3, "S\u1ED1 ng\u01B0\u1EDDi"), price: int(body.price || 0, 0, 1e9, "Gi\xE1"), min: int(body.min || 0, 0, 1e9, "M\u1EE9c g\u1ECDi n\u01B0\u1EDBc"), has: (Array.isArray(body.has) ? body.has : []).map((x) => opt(x, 40)).filter(Boolean).slice(0, 12), text: opt(body.text, 400), on: body.on === false ? 0 : 1 };
    if (!r.hi && M === "POST") throw new No2(400, "Nh\u1EADp s\u1ED1 ng\u01B0\u1EDDi t\u1ED1i \u0111a");
    if (r.lo > r.hi && r.hi) throw new No2(400, "S\u1ED1 ng\u01B0\u1EDDi t\u1ED1i thi\u1EC3u \u0111ang l\u1EDBn h\u01A1n t\u1ED1i \u0111a");
    const pic = await savePic(env, body.pic, old?.pic || "");
    await env.MAC.prepare("INSERT INTO rooms (id, cafe, name, kind, lay, lo, hi, price, min, has, ex, text, pic, on_, pos) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, (SELECT COUNT(*) FROM rooms WHERE cafe = ?2)) ON CONFLICT(id) DO UPDATE SET name = ?3, kind = ?4, lay = ?5, lo = ?6, hi = ?7, price = ?8, min = ?9, has = ?10, text = ?12, pic = ?13, on_ = ?14").bind(id, cid, r.name, r.kind, r.lay, r.lo, r.hi, r.price, r.min, JSON.stringify(r.has), "[]", r.text, pic, r.on).run();
    return { id };
  }
  if (b === "rooms" && M === "DELETE") {
    await env.MAC.batch([env.MAC.prepare("DELETE FROM rooms WHERE id = ? AND cafe = ?").bind(oid, cid), env.MAC.prepare("UPDATE books SET st = 'off' WHERE room = ? AND st IN ('wait', 'ok') AND day >= ?").bind(oid, todayVN())]);
    return { ok: true };
  }
  if (b === "menu" && M === "GET") return { menu: (await env.MAC.prepare("SELECT rowid id, g, n, p FROM dishes WHERE cafe = ? ORDER BY pos, rowid").bind(cid).all()).results };
  if (b === "menu" && M === "POST") {
    const d = { g: opt(body.g, 40) || "Kh\xE1c", n: str(body.n, 60, "t\xEAn m\xF3n"), p: int(body.p, 0, 1e9, "Gi\xE1") };
    if (oid) await env.MAC.prepare("UPDATE dishes SET g = ?, n = ?, p = ? WHERE rowid = ? AND cafe = ?").bind(d.g, d.n, d.p, Number(oid), cid).run();
    else await env.MAC.prepare("INSERT INTO dishes (cafe, g, n, p, pos) VALUES (?1, ?2, ?3, ?4, (SELECT COUNT(*) FROM dishes WHERE cafe = ?1))").bind(cid, d.g, d.n, d.p).run();
    return { ok: true };
  }
  if (b === "menu" && M === "DELETE") {
    await env.MAC.prepare("DELETE FROM dishes WHERE rowid = ? AND cafe = ?").bind(Number(oid), cid).run();
    return { ok: true };
  }
  if (b === "books" && M === "GET") {
    const url = new URL(req.url), day = DAY.test(url.searchParams.get("day") || "") ? url.searchParams.get("day") : todayVN();
    const rows = (await env.MAC.prepare("SELECT b.*, r.name rname FROM books b JOIN rooms r ON r.id = b.room WHERE b.cafe = ?1 AND ((b.day = ?2 AND b.st IN ('wait', 'ok')) OR (b.st = 'wait' AND b.day >= ?3)) ORDER BY b.day, b.a").bind(cid, day, todayVN()).all()).results;
    return { day, books: rows.map((x) => ({ id: x.id, room: x.room, rname: x.rname, day: x.day, a: x.a, b: x.b, name: x.name, phone: x.phone, n: x.n, what: x.what, note: x.note, ex: JSON.parse(x.ex || "[]"), st: x.st, src: x.src })) };
  }
  if (b === "books" && M === "POST" && !oid) {
    const r = await env.MAC.prepare("SELECT id FROM rooms WHERE id = ? AND cafe = ?").bind(body.room, cid).first();
    if (!r) throw new No2(404, "Kh\xF4ng c\xF3 ph\xF2ng n\xE0y");
    const day = DAY.test(body.day) ? body.day : todayVN(), a2 = int(body.a, 0, 23, "Gi\u1EDD"), e = int(body.b, 1, 24, "Gi\u1EDD");
    if (e <= a2) throw new No2(400, "Gi\u1EDD k\u1EBFt th\xFAc ph\u1EA3i sau gi\u1EDD b\u1EAFt \u0111\u1EA7u");
    if ((await macBusy(env, [r.id], day)).some((x) => x.a < e && a2 < x.b)) throw new No2(409, "Khung gi\u1EDD n\xE0y \u0111\xE3 c\xF3 ng\u01B0\u1EDDi \u0111\u1EB7t");
    const id = "M" + String(1e3 + Math.floor(Math.random() * 9e3)) + Math.random().toString(36).slice(2, 5);
    await env.MAC.prepare("INSERT INTO books (id, cafe, room, day, a, b, name, phone, n, what, note, ex, st, src, at, me) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, cid, r.id, day, a2, e, str(body.name, 60, "t\xEAn kh\xE1ch"), opt(body.phone, 15), int(body.n || 0, 0, 1e3, "S\u1ED1 ng\u01B0\u1EDDi"), "", opt(body.note, 300), "[]", "ok", "qu\xE1n", now(), "").run();
    return { id };
  }
  if (b === "books" && M === "POST" && oid) {
    const st = String(body.st);
    if (!STS.includes(st)) throw new No2(400, "Tr\u1EA1ng th\xE1i kh\xF4ng h\u1EE3p l\u1EC7");
    await env.MAC.prepare("UPDATE books SET st = ? WHERE id = ? AND cafe = ?").bind(st, oid, cid).run();
    return { ok: true };
  }
  throw new No2(404, "Kh\xF4ng c\xF3");
}
__name(merchantApi, "merchantApi");
var src_default = {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.hostname.startsWith("www.")) return Response.redirect("https://" + u.hostname.slice(4) + u.pathname + u.search, 301);
    if (!u.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    try {
      const parts = u.pathname.slice(5).split("/").map(decodeURIComponent), a = parts[0], M = req.method, ip = req.headers.get("CF-Connecting-IP") || "";
      if (a === "gam") return shopApi(new Request("https://gamcoffee.com/api/shop/" + parts.slice(1).join("/") + u.search, req), env, "/" + parts.slice(1).join("/"));
      if (a === "pic" && M === "GET") {
        const p = /^[a-f0-9-]{36}$/.test(parts[1] || "") && await env.MAC.prepare("SELECT data FROM photos WHERE k = ?").bind(parts[1]).first();
        if (!p) throw new No2(404, "Kh\xF4ng c\xF3 \u1EA3nh");
        return new Response(Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0)), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" } });
      }
      if (M !== "GET") {
        const o = req.headers.get("Origin");
        if (!o || new URL(o).host !== u.host) throw new No2(403, "Sai ngu\u1ED3n truy c\u1EADp");
      }
      const body = M === "GET" ? {} : await req.json().catch(() => ({}));
      if (a === "cafes" && M === "GET") return json2(await cafesFor(env, Object.fromEntries(u.searchParams)));
      if (a === "cafe" && M === "GET") return json2(await cafeOne(env, parts[1] || "", u.searchParams.get("day") || ""));
      if (a === "book" && M === "POST") return json2(await bookRoom(env, body, ip));
      if (a === "mine" && M === "GET") return json2({ books: await mine(env, u.searchParams.get("me") || "", (u.searchParams.get("ids") || "").split(",").filter((x) => ID2.test(x))) });
      if (a === "cancel" && M === "POST") {
        const r = await env.MAC.prepare("UPDATE books SET st = 'off' WHERE id = ? AND me = ? AND st IN ('wait', 'ok')").bind(String(body.id || ""), String(body.me || "")).run();
        if (!r.meta.changes) throw new No2(404, "Kh\xF4ng hu\u1EF7 \u0111\u01B0\u1EE3c l\u01B0\u1EE3t n\xE0y");
        return json2({ ok: true });
      }
      if (a === "register" && M === "POST") {
        const r = await register(env, body);
        return json2({ ok: true, cafe: r.cafe }, 200, setCookie(r.token, u));
      }
      if (a === "login" && M === "POST") {
        const r = await login(env, body);
        return json2({ ok: true }, 200, setCookie(r.token, u));
      }
      if (a === "logout" && M === "POST") {
        const t = cookieOf(req).mac;
        if (t) await env.MAC.prepare("DELETE FROM sessions WHERE token = ?").bind(t).run();
        return json2({ ok: true }, 200, { "Set-Cookie": "mac=; Path=/; Max-Age=0" });
      }
      if (a === "m") {
        const who = await whoAmI2(env, req);
        if (!who) throw new No2(401, "M\u1EDDi \u0111\u0103ng nh\u1EADp");
        return json2(await merchantApi(env, req, who, parts.slice(1), body));
      }
      throw new No2(404, "Kh\xF4ng c\xF3");
    } catch (e) {
      return json2({ error: e.status ? e.message : "L\u1ED7i m\xE1y ch\u1EE7", ...e.status ? {} : { detail: String(e.message).slice(0, 200) } }, e.status || 500);
    }
  }
};

// ../gam-pos/node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
init_modules_watch_stub();
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// ../gam-pos/node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
init_modules_watch_stub();
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-1fkKV4/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = src_default;

// ../gam-pos/node_modules/wrangler/templates/middleware/common.ts
init_modules_watch_stub();
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-1fkKV4/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  scheduledTime;
  cron;
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
