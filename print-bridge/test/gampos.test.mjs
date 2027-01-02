// Test mock GAMPOS theo hop dong trong docs/PRINT_BRIDGE_PARTNER_GUIDE.md. Chay trong tien trinh, dong ho gia.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGampos } from '../mock-gampos/server.js';
import { decodePage, BAND } from '../mock-gampos/render.js';

const KEY = 'unitTESTkey000000000000000000000';
function setup() {
  const clock = { t: 1_800_000_000_000 };
  const g = createGampos({ pkey: KEY, storeName: 'TEST', now: () => clock.t });
  const poll = (body) => g.poll(KEY, body);
  return { g, clock, poll };
}
const BOTH = ['', 'tem'];

test('sai ma ket noi tra 404, dung ma tra ten cua hang', () => {
  const { g, poll } = setup();
  assert.equal(g.poll('saikey', { want: [] }).status, 404);
  assert.deepEqual(poll({ want: [] }), { status: 200, body: { store: 'TEST', jobs: [] } });
  assert.deepEqual(poll(undefined).body.jobs, []);
});

test('yeu cau sai dinh dang tra 400', () => {
  const { poll } = setup();
  assert.equal(poll({ want: ['x'] }).status, 400);
  assert.equal(poll({ want: [], ok: ['co dau cach'] }).status, 400);
  assert.equal(poll({ want: [], bad: Array(51).fill('a') }).status, 400);
  assert.equal(poll({ want: Array(6).fill('') }).status, 400);
});

test('don tien mat: bill 2 trang co mo ket, tem moi ly mot trang, bitmap dung kich thuoc', () => {
  const { g, poll } = setup();
  g.sell(0, { cash: true });
  const { jobs } = poll({ want: BOTH }).body;
  assert.equal(jobs.length, 2);
  const [bill, tem] = jobs;
  assert.deepEqual([bill.kind, bill.drawer, bill.pages.length], ['', true, 2]);
  assert.deepEqual([tem.kind, tem.drawer, tem.pages.length], ['tem', false, 2]);
  assert.match(bill.id, /^[A-Za-z0-9]{1,40}$/);
  for (const [job, width] of [[bill, 576], [tem, 384]]) {
    for (const page of job.pages) {
      const p = decodePage(page);
      assert.equal(p.width, width);
      assert.equal(p.bits.length, p.height * width / 8);
      assert.ok(page[1].every(([h]) => h <= BAND));
      assert.ok(p.bits.some((b) => b !== 0), 'trang khong duoc trang tron');
      assert.ok(p.bits.some((b) => b !== 0xff));
    }
  }
});

test('want loc theo loai; khong want thi chi la heartbeat', () => {
  const { g, poll } = setup();
  g.sell(1);
  assert.equal(poll({ want: [] }).body.jobs.length, 0);
  assert.deepEqual(poll({ want: ['tem'] }).body.jobs.map((j) => j.kind), ['tem']);
  assert.deepEqual(poll({ want: BOTH }).body.jobs.map((j) => j.kind), ['']);
  assert.equal(g.state().store.label, 'online');
});

test('lease 90 giay: khong ACK thi dua lai dung id cu; ok thi xoa; ACK lap lai khong loi', () => {
  const { g, clock, poll } = setup();
  g.sell(1, { receipt: false });
  const id = poll({ want: BOTH }).body.jobs[0].id;
  clock.t += 60_000;
  assert.equal(poll({ want: BOTH }).body.jobs.length, 0);
  clock.t += 31_000;
  assert.deepEqual(poll({ want: BOTH }).body.jobs.map((j) => j.id), [id]);
  assert.equal(poll({ want: BOTH, ok: [id] }).body.jobs.length, 0);
  assert.equal(poll({ want: BOTH, ok: [id] }).status, 200);
  assert.equal(g.state().orders[0].prints.tem.st, 'ok');
  clock.t += 200_000;
  assert.equal(poll({ want: BOTH }).body.jobs.length, 0);
});

test('bad: dua lai ngay, don bao fail; in lai tao id moi', () => {
  const { g, poll } = setup();
  const { order } = g.sell(1, { label: false });
  const id = poll({ want: BOTH }).body.jobs[0].id;
  assert.deepEqual(poll({ want: BOTH, bad: [id] }).body.jobs.map((j) => j.id), [id]);
  assert.deepEqual(g.state().orders[0].prints.bill, { st: 'fail', err: 'ERROR' });
  assert.equal(g.state().store.receipt, 'Máy in báo lỗi');
  const again = g.reprint(order.id, 'bill');
  assert.notEqual(again.id, id);
});

test('het han sau 30 phut: khong dua nua, don bao fail', () => {
  const { g, clock, poll } = setup();
  g.sell(1, { receipt: false });
  clock.t += 30 * 60_000 + 1;
  assert.equal(poll({ want: BOTH }).body.jobs.length, 0);
  assert.equal(g.state().orders[0].prints.tem.st, 'fail');
});

test('toi da 5 job moi lan poll, theo thu tu tao', () => {
  const { g, clock, poll } = setup();
  const ids = [];
  for (let i = 0; i < 7; i++) { clock.t += 10; ids.push(g.sell(1, { receipt: false }).jobs[0].id); }
  assert.deepEqual(poll({ want: BOTH }).body.jobs.map((j) => j.id), ids.slice(0, 5));
  assert.deepEqual(poll({ want: BOTH }).body.jobs.map((j) => j.id), ids.slice(5));
});

test('doi kho giay: bill 58mm ra 384px, tem 40mm ra 280px, khong mo ket khi khong tra tien mat', async () => {
  const { g, poll } = setup();
  g.store.paper = '58'; g.store.tpaper = '40';
  g.sell(2, { cash: false });
  const [bill, tem] = poll({ want: BOTH }).body.jobs;
  assert.deepEqual([bill.pages[0][0], bill.drawer, tem.pages[0][0], tem.pages.length], [384, false, 280, 3]);
});

test('HTTP: POST /api/pc/<pkey> qua express', async () => {
  const { g } = setup();
  const server = g.app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    assert.equal((await post('/api/pc/sai', '{}')).status, 404);
    assert.equal((await post(`/api/pc/${KEY}`, '{khong phai json')).status, 400);
    await post('/mock/sell', JSON.stringify({ fixture: 1 }));
    const r = await (await post(`/api/pc/${KEY}`, JSON.stringify({ want: BOTH }))).json();
    assert.equal(r.store, 'TEST');
    assert.equal(r.jobs.length, 2);
  } finally { server.close(); }
});
