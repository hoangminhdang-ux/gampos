// Kiem tra selector WhatsApp Web tren tab dang mo, KHONG gui gi va KHONG doc noi dung chat.
// Chi in ra so phan tu khop tung selector.
//   node scripts/check-whatsapp-selectors.mjs
import path from 'node:path';
import { chromium } from 'playwright-core';
import { S } from '../bridge/whatsapp/selectors.js';

try { process.loadEnvFile(path.resolve(import.meta.dirname, '..', '.env')); } catch { /* khong co .env */ }
const cdp = process.env.CHROME_CDP_URL || 'http://127.0.0.1:9222';

const browser = await chromium.connectOverCDP(cdp, { timeout: 5000 });
const page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().startsWith('https://web.whatsapp.com'));
if (!page) { console.log('Khong thay tab web.whatsapp.com'); process.exit(1); }

const checks = {
  'ready (da dang nhap, co danh sach chat)': S.ready,
  'searchBox (o tim kiem)': S.searchBox,
  'chatHeader (dang mo 1 chat)': S.chatHeader,
  'composer (o nhap tin)': S.composer,
  'attachButton (nut dinh kem)': S.attachButton,
  'photoMenuItem (chi co sau khi bam dinh kem)': S.photoMenuItem,
  'previewOpen (man hinh xem truoc anh dang mo)': S.previewOpen,
  'sendButton (chi co trong man hinh xem truoc)': S.sendButton,
};
for (const [name, sel] of Object.entries(checks)) {
  console.log(String(await page.locator(sel).count()).padStart(3), name);
}
// Goi y khi selector hong: liet ke aria-label cua cac nut trong footer khung chat (khong co noi dung chat).
const labels = await page.locator('#main footer [aria-label]').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('aria-label')))].filter((l) => l.length < 40));
console.log('aria-label trong #main footer:', labels.join(' | ') || '(khong co / chua mo chat)');
await browser.close();
