// Gui tin nhan + anh tem vao chat WhatsApp Web dang mo tren Chrome, qua Chrome DevTools Protocol.
// Module nay doc lap voi luong may in: khong import gi tu transport/.
import fs from 'node:fs';
import { logger } from '../log.js';
import { S } from './selectors.js';

const log = logger('whatsapp');
const WA_URL = 'https://web.whatsapp.com';

export class WhatsAppSender {
  constructor({ cdpUrl, minIntervalMs, timeoutMs }) {
    this.cdpUrl = cdpUrl;
    this.minIntervalMs = minIntervalMs;
    this.timeoutMs = timeoutMs;
    this.browser = null;
    this.lastSentAt = 0;
    this.lastError = null;
    this.sent = 0;
  }

  // Kiem tra nhanh (khong can playwright): Chrome co mo cong debug va co tab WhatsApp Web khong.
  async check() {
    try {
      const res = await fetch(`${this.cdpUrl}/json/list`, { signal: AbortSignal.timeout(2000) });
      const tabs = (await res.json()).filter((t) => t.type === 'page' && String(t.url).startsWith(WA_URL));
      return {
        cdp_reachable: true,
        whatsapp_tab: tabs.length > 0,
        tabs: tabs.map((t) => t.title),
        hint: tabs.length ? null : 'Chrome dang mo cong debug nhung chua co tab web.whatsapp.com',
      };
    } catch (err) {
      return {
        cdp_reachable: false, whatsapp_tab: false, tabs: [],
        hint: `Khong ket noi duoc ${this.cdpUrl}. Chay scripts/start-chrome-whatsapp.ps1 de mo Chrome co remote debugging.`,
      };
    }
  }

  async _page() {
    if (!this.browser?.isConnected()) {
      const { chromium } = await import('playwright-core');
      try {
        this.browser = await chromium.connectOverCDP(this.cdpUrl, { timeout: 5000 });
      } catch (err) {
        throw new Error(`Khong attach duoc Chrome tai ${this.cdpUrl} (chua mo voi --remote-debugging-port?)`);
      }
    }
    const pages = this.browser.contexts().flatMap((c) => c.pages());
    const page = pages.find((p) => p.url().startsWith(WA_URL));
    if (!page) throw new Error('Khong tim thay tab web.whatsapp.com dang mo tren Chrome');
    return page;
  }

  // Dong hop thoai / menu dang mo ma khong gui gi.
  async _dismiss(page) {
    try {
      if (await page.locator(S.previewOpen).count()) {
        // Man hinh xem truoc anh con treo: dong lai, bo anh chua gui.
        try {
          await page.locator(S.previewClose).first().click({ timeout: 2000 });
          const discard = page.locator(S.discardButton).first();
          if (await discard.isVisible().catch(() => false)) await discard.click({ timeout: 2000 });
          await page.locator(S.previewOpen).first().waitFor({ state: 'hidden', timeout: 3000 });
        } catch {
          // Man hinh xem truoc co luc bi do, khong nhan nut Close/Escape: tai lai trang de ve trang thai sach.
          log.warn('Man hinh xem truoc khong dong duoc, tai lai tab WhatsApp Web');
          await page.reload({ waitUntil: 'domcontentloaded' });
          await page.locator(S.ready).first().waitFor({ state: 'visible', timeout: 20000 });
        }
        return;
      }
      const close = page.locator(S.dialogClose).first();
      if (await close.count()) await close.click({ timeout: 2000 });
      else if (await page.locator('[role="dialog"], [role="menu"]').count()) await page.keyboard.press('Escape');
    } catch { /* khong dong duoc thi lan gui sau se bao loi ro hon */ }
  }

  async _openChat(page, channel) {
    const header = page.locator(S.chatHeader).getByText(channel, { exact: true });
    if (await header.count()) return; // dang o dung chat
    const search = page.locator(S.searchBox).first();
    await search.click({ timeout: 5000 });
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Backspace');
    await page.keyboard.type(channel, { delay: 15 });
    const hit = page.locator(S.chatListTitle(channel)).first();
    try {
      await hit.waitFor({ state: 'visible', timeout: 8000 });
    } catch {
      await page.keyboard.press('Escape').catch(() => {});
      throw new Error(`Khong tim thay chat/kenh ten chinh xac "${channel}"`);
    }
    await hit.click({ timeout: 5000 });
    await page.locator(S.composer).first().waitFor({ state: 'visible', timeout: 8000 });
    // Xac nhan lai tieu de truoc khi gui, tranh gui nham chat.
    await header.first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {
      throw new Error(`Da bam vao ket qua nhung tieu de chat khong khop "${channel}", dung lai de tranh gui nham`);
    });
  }

  async _attachAndSend(page, imagePath, caption, ctx) {
    await page.locator(S.attachButton).first().click({ timeout: 5000 });
    const item = page.locator(S.photoMenuItem).first();
    await item.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {
      throw new Error('Khong thay muc "Photos & videos" trong menu dinh kem (WhatsApp Web co the da doi DOM)');
    });
    // Chan hop chon file cua he dieu hanh va nap thang file anh tem.
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), item.click()]);
    await chooser.setFiles(imagePath);
    const send = page.locator(S.sendButton).first();
    await send.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {
      throw new Error('Da nap anh nhung khong thay nut gui trong man hinh xem truoc (WhatsApp Web co the da doi DOM)');
    });
    if (caption) {
      // Bam vao o chu thich roi go. Xuong dong bang Shift+Enter (Enter = gui).
      const box = page.locator(S.captionBox).first();
      if (await box.count()) await box.click();
      const lines = caption.split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (i) await page.keyboard.press('Shift+Enter');
        await page.keyboard.insertText(lines[i]);
      }
    }
    // Job da bi bao timeout thi tuyet doi khong gui nua (tranh "failed" ma van gui).
    if (ctx.cancelled) throw new Error('Da huy vi qua thoi gian');
    await send.click({ timeout: 5000 });
    ctx.step = 'cho WhatsApp nhan anh';
    // Man hinh xem truoc dong lai = da dua vao hang gui cua WhatsApp.
    await send.waitFor({ state: 'hidden', timeout: 15000 });
  }

  async send({ channel, imagePath, caption }) {
    if (!channel) throw new Error('Chua cau hinh whatsapp_channel');
    if (!fs.existsSync(imagePath)) throw new Error(`Khong thay file anh ${imagePath}`);
    const wait = this.lastSentAt + this.minIntervalMs - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait)); // gian cach de tranh rate limit

    const ctx = { cancelled: false, step: 'ket noi Chrome' };
    const work = (async () => {
      const page = await this._page();
      if (!(await page.locator(S.ready).count())) throw new Error('WhatsApp Web chua dang nhap xong (chua thay danh sach chat)');
      ctx.step = 'don man hinh';
      await this._dismiss(page); // don hop thoai/menu con sot tu lan loi truoc
      ctx.step = 'mo chat';
      await this._openChat(page, channel);
      ctx.step = 'dinh kem anh';
      try {
        await this._attachAndSend(page, imagePath, caption, ctx);
      } catch (err) {
        await this._dismiss(page); // khong de man hinh xem truoc treo lai, tranh gui nham o lan sau
        throw err;
      }
    })();
    let timer;
    const timeout = new Promise((_, rej) => {
      timer = setTimeout(() => { ctx.cancelled = true; rej(new Error(`WhatsApp qua ${this.timeoutMs}ms khong xong (dang o buoc: ${ctx.step})`)); }, this.timeoutMs);
    });
    try {
      await Promise.race([work, timeout]);
      this.sent++;
      this.lastError = null;
      log.info(`Da gui anh tem vao "${channel}"`);
    } catch (err) {
      work.catch(() => {});
      this.lastError = err.message;
      throw err;
    } finally {
      clearTimeout(timer);
      this.lastSentAt = Date.now();
    }
  }

  status() { return { cdp_url: this.cdpUrl, sent: this.sent, last_error: this.lastError }; }

  async close() { await this.browser?.close().catch(() => {}); }
}
