# GAMPOS Cloud Print — Print Bridge Partner Guide

Version 1.0 · 25 Dec 2026 · Written against the live GAMPOS code (`src/index.js`, `src/netprint.js`, `public/gam.js`, `windows/GamPrint.cs`). Everything below is what the server does today. Anything the server does **not** do is marked `[TBD / NOT YET IMPLEMENTED]` — do not assume it exists.

Audience: the team building the multi-platform **Print Bridge** (iOS, Android, macOS, Windows). The existing Windows bridge, **GAM Print** (`windows/GamPrint.cs`, ~200 lines of C#), is the reference implementation and is shipped with this guide.

---

## 1. Architecture overview

### 1.1 Who does what

| Cloud Print (GAMPOS server, Cloudflare Worker + D1) | Print Bridge (your app) |
|---|---|
| Renders every receipt, kitchen slip and cup label **as a 1‑bit bitmap** (done in the browser by the Cashier app, uploaded to the server) | Pulls finished bitmaps from the cloud and pushes them to local hardware |
| Keeps a per-store job queue with a 90 s lease and 30 min expiry | Talks to printers: Windows spooler, LAN/TCP 9100, Bluetooth, USB, AirPrint… |
| Tracks print status per order (`wait / ok / fail`) and shows it to staff, with a **Reprint** button | Reports per-job success/failure back on the next poll |
| Can also drive an ESC/POS printer directly over the Internet (TCP 9100, DDNS) with no bridge at all | Keeps a short local memory of printed job ids so a lost ACK never prints twice |

The bridge never renders text and never needs fonts: Vietnamese, sizes, bold, QR codes are already baked into the bitmap at 203 dpi. The bridge's only job is **bitmap → printer**.

### 1.2 Operational model (as implemented)

```
tenant  = one GAMPOS subdomain, e.g. gc.gampos.com (GAM Coffee), cooky.gampos.com
  └─ store (branch), e.g. store-ngt "NGT" = GAM Coffee – Nguyễn Gia Trí
       ├─ receipt printer  (kind "")     prints customer bill + kitchen slip, opens cash drawer
       └─ label printer    (kind "tem")  prints one cup label per drink
            └─ one connection code (pkey) per store = one bridge device per store
```

Facts to design around:

- **One store = one bridge = at most two logical printers** (receipt, label). There is no `station/zone` layer and no second receipt printer. `[TBD / NOT YET IMPLEMENTED]`: multiple printers per role, priority/failover, `fallback_printer_id`. If the partner needs failover, do it locally inside the bridge (two physical printers mapped to one kind) — the cloud will not know.
- **Brands** exist on the server (a kitchen can sell several brands) but they do not change printing: the bitmap already carries the brand logo/name. The bridge never sees brand ids.
- **Queue order**: FIFO per store per kind (`ORDER BY created`). The bridge receives up to 5 jobs per poll (GAM Print path) or 1 job per poll (Epson path).
- **Local network drop**: the bridge just keeps polling. Unacked jobs are re-offered after the 90 s lease. Jobs older than 30 minutes are dropped by the server (`EXPIRE`) and their order shows `fail` → staff reprint.
- **Duplicate prevention**: the job `id` is the idempotency key. GAM Print keeps the last 200 printed ids and, if the server re-offers one of them (ACK lost), answers `ok` without printing. Do the same.
- **Reprint**: staff press *In lại bill / In lại tem* in Admin › Orders. That creates a **new job id** for the same order; the bridge treats it as a normal job.

---

## 2. Connection, authentication, pairing

### 2.1 Endpoints

| Purpose | Method / URL | Auth |
|---|---|---|
| Bridge poll + ACK (GAM Print protocol) — **use this** | `POST https://<tenant>.gampos.com/api/pc/<pkey>` | `pkey` in the path |
| Epson Server Direct Print (printer polls by itself) | `POST https://<tenant>.gampos.com/api/epson/<pkey\|tkey>` | key in the path |
| Create a print job (Cashier/Admin only) | `POST https://<tenant>.gampos.com/api/print` | staff Bearer token |
| Print status of an order (Admin) | `GET https://<tenant>.gampos.com/api/orders?id=<order id>` | staff Bearer token |

Everything is HTTPS behind Cloudflare; the Worker answers in well under a second. There is no WebSocket, no SSE, no push — `[TBD / NOT YET IMPLEMENTED]`. Polling is the transport.

### 2.2 Credentials — two kinds, never mix them

| | Staff token | Device key (`pkey`, `tkey`) |
|---|---|---|
| Who | a logged-in employee (Cashier/Admin) | one store's printers |
| Form | `Authorization: Bearer <uid>.<ver>.<exp>.<hmac>` | 24 random bytes → 32‑char base64url, e.g. `Qm9yZWRTdHVkaW8…` |
| Lifetime | 30 days, invalidated when the user's PIN/version changes | **no expiry** |
| Scope | whatever the role allows | exactly one store; `pkey` serves receipt **and** label jobs, `tkey` serves label jobs only (Epson path) |
| Where issued | login screen | generated when the store is created; shown in Admin › Thiết lập › Cửa hàng › *(store)* › Máy in as **Mã kết nối** (`https://<tenant>.gampos.com/api/pc/<pkey>`) |

The bridge needs **only the Mã kết nối URL**. It must never hold a staff token.

Pairing flow (what "pairing" means today):

1. An owner/manager opens Admin › Settings › Stores › the branch › *Máy in*, copies **Mã kết nối** (a full URL).
2. The user pastes the URL into the bridge once. GAM Print accepts only `https://` URLs (or loopback for dev). Store it in the OS secure store (see 2.4).
3. The bridge starts polling. The first successful poll returns `{"store":"NGT", …}` — show that name to the user as "connected to NGT".
4. HTTP **404** on the poll URL = wrong/unknown key → tell the user to copy the code again.

`[TBD / NOT YET IMPLEMENTED]`: key rotation, revoke, refresh, per-printer keys, pairing codes/QR, device registry. The key is written once at store creation and the only way to change it today is a database update by the GAMPOS operator. Treat the URL as a long‑lived secret.

### 2.3 Cloudflare / transport notes

- Request body limit on the Worker is far above what the bridge sends (a poll body is < 10 KB). Responses can be large: up to 5 jobs × up to ~1.9 MB base64 each in theory; in practice a receipt is 30–150 KB and a label 5–15 KB.
- Use HTTP/1.1 or HTTP/2, `Content-Type: application/json`, gzip accepted. GAM Print uses a 15 s request timeout.
- No heartbeat endpoint: the poll **is** the heartbeat. The server records `seen` on every poll (throttled to once per 30 s) and shows the printer as **online** if it polled within the last 90 s, else "Máy in mất kết nối".
- Poll cadence used by GAM Print: every **2 s** when idle, **50 ms** right after a successful print (drain the queue fast), **4 s** after a network error. Do not poll faster than 1 s when idle.

### 2.4 Client-side security requirements

- Store the connection URL in: Keychain (iOS/macOS), EncryptedSharedPreferences / Android Keystore (Android), DPAPI/Credential Manager (Windows). GAM Print currently keeps it in a plain settings file under `%LOCALAPPDATA%` — improve on that.
- Redact the key in logs and crash reports (log the host and the store name, never the path).
- Pin to `https://*.gampos.com`; refuse plain `http://` except `localhost` for development.
- The bridge only ever **downloads bitmaps and uploads job ids**. It never sends customer data, never accepts inbound connections, never opens URLs from job payloads (there are none) — so CORS/SSRF are not a concern on the bridge side. Do not add a web server to the bridge.
- Replay: a re-sent ACK is harmless (deleting an already deleted job is a no‑op). A replayed poll just returns the current queue. Nothing to protect beyond keeping the key secret.

---

## 3. Job retrieval, ACK contract, lifecycle

### 3.1 The poll (GAM Print protocol, `POST /api/pc/<pkey>`)

Request body — one JSON object, all fields optional:

```json
{ "want": ["", "tem"], "ok": ["gamm4k1z8xaBcDeFgHi"], "bad": ["gamm4k1z8yZzYyXx12"] }
```

| Field | Meaning |
|---|---|
| `want` | which kinds this bridge serves right now: `""` = receipt printer (bill + kitchen slip + drawer), `"tem"` = label printer. Send only the kinds that have a physical printer configured. Empty list = heartbeat only, no jobs returned. Max 5 entries. |
| `ok` | job ids printed successfully since the last poll (max 50) |
| `bad` | job ids that failed (max 50). The server does not take an error message here — it records `ERROR`. |

Job ids match `^[A-Za-z0-9]{1,40}$` (they look like `gam` + base36 time + 8 random chars).

Response (`200`):

```json
{
  "store": "NGT",
  "jobs": [
    {
      "id": "gamm4k1z8xaBcDeFgHi",
      "kind": "",
      "drawer": true,
      "pages": [
        [576, [[800, "<base64 1-bpp rows>"], [214, "<base64>"]]],
        [576, [[420, "<base64>"]]]
      ]
    },
    {
      "id": "gamm4k1z8yZzYyXx12",
      "kind": "tem",
      "drawer": false,
      "pages": [[384, [[300, "<base64>"]]], [384, [[300, "<base64>"]]]]
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `kind` | `""` → send to the receipt printer; `"tem"` → send to the label printer |
| `drawer` | `true` → pulse the cash drawer **before** printing (receipt printer, ESC `p` 0 25 250). Only ever true for kind `""`. |
| `pages` | array of **pages = cuts**. Each page is `[widthPx, bands]`. Each band is `[heightPx, base64]`. Concatenate the bands vertically to get the page bitmap, then cut. A receipt job usually has 2 pages (customer bill, then kitchen slip); a label job has one page per cup. |

Bitmap format (identical for every transport):

- 1 bit per pixel, **1 = black**, MSB first, rows top to bottom, `widthPx / 8` bytes per row, no padding. `widthPx` is always one of **280, 384, 576** (so bytes per row = 35, 48, 72).
- Designed for **203 dpi**: 576 px = 72 mm print width on 80 mm paper, 384 px = 48 mm on 58 mm paper, 280 px = 35 mm on 40 mm label stock. Print 1:1 (one bitmap pixel = one printer dot). GAM Print prints 1:1 when the Windows printable width allows it, otherwise scales down with bicubic filtering; for labels it centres the bitmap on the label.
- Bands are ≤ 800 px tall; a page can be several thousand px tall (long receipts). GAM Print splits pages longer than the Windows page height across up to 12 physical pages.

Error responses: `404` unknown key (`{"error":"Mã kết nối không đúng"}`), `400` malformed ids/lists. Anything else → network error, retry with back-off.

### 3.2 Lifecycle (server side, table `jobs`)

```
created ──(poll with matching want)──► leased (sent = now) ──(ok)──► deleted
   │                                        │
   │                                        ├─(bad)──────────────► sent = 0 (re-offered on next poll)
   │                                        └─(no ACK in 90 s)──► re-offered on next poll
   └─(30 min after created)───────────────────────────────────────► dropped
```

- **leased**: when a job is returned to a bridge, `sent` is set to now. It will not be returned again for 90 s (`LEASE`). The lease is per job, not per device: if two bridges share one key, each job goes to whichever polls first — do not run two bridges on one key.
- **ok** → job row deleted, order status `ok`.
- **bad** → `sent` reset to 0 so it is offered again immediately; order status `fail` with error `ERROR`. The server will keep offering a bad job until it succeeds, is reprinted, or expires. Therefore: if a job is **permanently unprintable** (e.g. unsupported width), still answer `ok` after showing the user an error, otherwise it loops every poll until expiry.
- **expired** → dropped 30 min after creation (`EXPIRE`). Order status stays `fail`; staff reprint.

Order-level status (table `prints`, shown in Admin › Orders › *(order)* as "In: Bill Đã in · Phiếu bếp Đã in · Tem Lỗi"):

| `what` | `st` | meaning |
|---|---|---|
| `bill`, `kit`, `tem` | `wait` | job created, not yet acked |
| | `ok` | bridge/printer acked |
| | `fail` | bridge sent `bad`, or Epson printer reported an error code (`REC_EMPTY`, `COVER_OPEN`, …) |

The bridge cannot set a custom error string on the GAM Print path (`[TBD]`). The Epson path can (`code="…"` in the SetResponse), and the server maps `REC_EMPTY` → "Máy in hết giấy", `COVER_OPEN` → "Nắp máy in đang mở".

### 3.3 Receipt vs label payloads

Both kinds use exactly the same bitmap container; what differs is what the Cashier app draws:

**Receipt job (`kind ""`)** — pages in order: (1) customer bill: brand name, store address/phone, order number, time, cashier, lines with size/toppings/qty/price, discounts, total, payment method, VAT split, QR code to the e-bill page (and the e-invoice lookup once issued), (2) kitchen slip: large order number, table, each line with modifiers, (3) `drawer:true` when paid in cash. Width 576 (80 mm) or 384 (58 mm) depending on the store's `paper` setting.

**Label job (`kind "tem"`)** — one page per cup. What is on it (from `cupLines` in `public/gam.js`), top to bottom:

```
#042                                    1/2      ← order number, cup i of n for that line
──────────────────────────────────────────
Cà phê Sữa (L)                                  ← item name + size
Ít đá, Ít ngọt, Thêm shot                        ← toppings / options, comma separated
"ít đường thôi"                                  ← customer note, bold
Tại quán · Bàn 5 · 09:41                         ← channel / tag or customer name / time
```

Width 384 (58 mm) by default, 280 for 40 mm labels (`tpaper` per store). Each label is its own page → cut (or gap/black‑mark feed on label printers). Ice/sugar levels are plain options ("Ít đá", "Ít ngọt") and appear on the toppings line. There is no structured JSON for labels on the bridge side — the bitmap is the contract.

Rendering guidance per printer language (the bridge converts the bitmap):

| Printer language | How to send the page |
|---|---|
| **ESC/POS** (most receipt printers, Xprinter, Epson TM, Sunmi…) | `ESC @` → (if drawer) `ESC p 0 25 250` → per page: `GS v 0 0 xL xH yL yH <rows>` with xL/xH = bytes per row, yL/yH = height; then `GS V 66 0` (feed + cut). This is exactly what the server itself does in `src/netprint.js`; copy it. Send bands one after another; the printer renders them contiguously. |
| **TSPL** (label printers: Xprinter XP‑365B/420B, TSC, Gprinter) | `SIZE 58 mm,40 mm` / `GAP 2 mm,0` / `CLS` / `BITMAP 0,0,<bytesPerRow>,<height>,0,<rows>` / `PRINT 1` — **TSPL bitmap bits are inverted (1 = white)**, so XOR every byte with 0xFF. Set `SIZE` from the configured label size, centre the 384‑px bitmap if the label is wider. |
| **ZPL** | `^XA^FO0,0^GFA,<bytes>,<bytes>,<bytesPerRow>,<hex rows>^FS^XZ` — ZPL also uses 1 = black, no inversion. |
| **OS driver / spooler** (Windows GDI, macOS/iOS `UIPrintInteractionController`/AirPrint, Android `PrintManager`) | Build a 1‑bpp image from the bands and print at 203 dpi, 1:1, no margins. GAM Print's `Out.Picture` / `Out.Print` shows the GDI version. |

Vietnamese text is already rasterised; do **not** try to extract text, and never run the bitmap through a lossy scaler (keep nearest‑neighbour at 1:1; only scale down if the printable width is narrower, never up).

### 3.4 Epson Server Direct Print path (for reference, already supported)

Epson TM‑series printers with Server Direct Print poll the server themselves — no bridge. Configure the printer with URL `https://<tenant>.gampos.com/api/epson/<pkey>` (receipt) or `…/api/epson/<tkey>` (labels), interval 5 s. The server speaks the standard protocol: `ConnectionType=GetRequest` → returns one `<ePOSPrint>` job with `<printjobid>`, `<image … mode="mono">` elements and `<cut type="feed"/>`; `ConnectionType=SetResponse` with `<response success="true|false" code="…">` acks it. Your bridge does **not** need this path, but it tells you the ePOS‑Print XML is the canonical job format (`jobs.body`); the JSON `pages` form is derived from it.

---

## 4. Printer configuration & device mapping

### 4.1 What the cloud knows (table `stores`)

| Column | Values | Shown in Admin as |
|---|---|---|
| `printer` | 0/1 | "Máy in bill" on/off |
| `paper` | `"80"` (576 px) · `"58"` (384 px) | receipt paper width |
| `ticket` | 0/1 | print the kitchen slip after the bill |
| `drawer` | 0/1 | cash drawer attached to the receipt printer |
| `tprinter` | 0/1 | "Máy in tem" on/off |
| `tpaper` | `"58"` (384 px) · `"40"` (280 px) | label width |
| `tlate` | 0/1 | print labels when the kitchen marks the drink done instead of at payment |
| `pkey` / `tkey` | base64url keys | Mã kết nối / Epson URLs |
| `net` | `host:port` or `""` | optional Internet ESC/POS printer (server prints directly, bypasses bridges) |
| `seen`, `perr`, `tseen`, `tperr` | timestamps / last error | online status per printer |

The cloud does **not** store: transport, host/MAC/UUID, protocol, dpi, local printer names, `fallback_printer_id`. `[TBD / NOT YET IMPLEMENTED]` — there is no config sync to the bridge. **All physical mapping lives in the bridge**, and the only thing the bridge receives from the cloud about a printer is the page width inside each job.

### 4.2 Recommended local config schema (bridge side)

Keep it on the device, keyed by store (one key per store). Suggested shape, matching the spec you were given:

```json
{
  "connection_url": "https://gc.gampos.com/api/pc/<pkey>",
  "printers": [
    { "printer_id": "receipt-1", "role": "receipt", "kind": "",    "transport": "tcp", "host": "192.168.1.50", "port": 9100, "protocol": "escpos", "paper_width_mm": 80, "dpi": 203, "enabled": true,  "fallback_printer_id": "receipt-2" },
    { "printer_id": "receipt-2", "role": "receipt", "kind": "",    "transport": "usb", "device_name": "XP-80C", "protocol": "escpos", "paper_width_mm": 80, "dpi": 203, "enabled": true },
    { "printer_id": "label-1",   "role": "label",   "kind": "tem", "transport": "bluetooth", "mac": "DC:0D:30:…", "protocol": "tspl", "label_size_mm": [58, 40], "dpi": 203, "enabled": true }
  ]
}
```

Rules: `want` in the poll = the set of `kind` values that have at least one `enabled` printer. Pick the first enabled printer for the kind; on failure, try `fallback_printer_id` once before answering `bad`. Never answer `ok` unless bytes were fully written to a printer (or the job is permanently unprintable and the user was told).

---

## 5. Cross-platform notes

| Platform | Constraints that matter | Minimal viable architecture |
|---|---|---|
| **Windows** | Already solved by GAM Print: WinForms tray app, `Run` registry key for autostart, GDI printing through the installed driver, raw `WritePrinter` for the drawer pulse. | Keep GAM Print as is, or port it; add TCP 9100 + ESC/POS raw output as a second transport so no driver is needed. |
| **macOS** | App Sandbox blocks raw USB; outgoing TCP is fine; Bluetooth SPP needs `com.apple.security.device.bluetooth`; `NSLocalNetworkUsageDescription` for Bonjour/LAN. Background: a login item or menu-bar app keeps polling. | Menu-bar app (SwiftUI), `Network.framework` for TCP 9100 ESC/POS/TSPL, CoreBluetooth for BLE printers, `NSPrintOperation` fallback for driver printers. |
| **iOS / iPadOS** | **No reliable background networking**: when the app is backgrounded, polling stops within ~30 s. Local Network permission prompt (`NSLocalNetworkUsageDescription`, Bonjour service types for discovery). No USB. Bluetooth: BLE only unless the printer is MFi (SPP is not available). | Run the bridge as a **foreground kiosk app on the counter iPad** (the same device running Cashier in Safari can't do it — Safari has no raw sockets — so it must be a native app kept in the foreground with `isIdleTimerDisabled`). TCP 9100 via `Network.framework`; BLE printers via CoreBluetooth; AirPrint only for A4 reports, not receipts. |
| **Android** | Background execution limits (Doze, OEM task killers): use a **foreground service** with a persistent notification. Permissions: `INTERNET`, `BLUETOOTH_CONNECT`/`BLUETOOTH_SCAN` (API 31+), `ACCESS_FINE_LOCATION` for BLE scan on older APIs, `USB_PERMISSION` per device. Sunmi/iMin POS terminals have built-in printers with vendor SDKs. | Foreground service that owns the poll loop; `java.net.Socket` for TCP 9100; `BluetoothSocket` (SPP, UUID `00001101-…`) for classic BT receipt printers, BLE GATT for BLE label printers; `UsbManager` bulk transfer for USB; vendor SDK adapters for Sunmi/iMin. |

Common to all: reconnect with exponential back-off capped at ~10 s; show "Connected to <store> · last print HH:MM" like GAM Print; keep the printed-ids ring buffer (200) in memory — it only needs to survive the lease window (90 s), not restarts.

---

## 6. Test credentials & fixtures — GAM COFFEE, Nguyễn Gia Trí

> **Sandbox / test fixtures.** Store ids are real; the connection code is handed over separately and must be replaced by the production code at go-live. Never commit it.

| Item | Value |
|---|---|
| Tenant / base_url | `https://gc.gampos.com` (GAM Coffee) |
| ws_url | n/a — polling only |
| Branch | **NGT** · full name "GAM Coffee - Nguyễn Gia Trí" · 36/12 Nguyễn Gia Trí, Bình Thạnh, HCMC · `store_id = store-ngt` · company `company-platformy` |
| Receipt printer | `kind ""`, 80 mm (576 px), kitchen slip on, cash drawer on |
| Label printer | `kind "tem"`, 58 mm (384 px) |
| Connection code | Admin › Thiết lập › Cửa hàng › NGT › Máy in › **Mã kết nối** — GAM Coffee will send it to you out of band. For development, ask GAM Coffee to create a store named **TEST** (same screen, "Thêm cửa hàng") so that your prints never land on the real NGT printers; it gets its own code. |
| Other branches | DBP (`store-c10`, C10 Điện Biên Phủ), TQD (`store-tqd`, Thích Quảng Đức) — same contract. |

### 6.1 Smoke test with curl (no printer needed)

```bash
CODE='https://gc.gampos.com/api/pc/<paste pkey here>'

# 1. heartbeat only (no kinds wanted) → {"store":"NGT","jobs":[]}
curl -s -X POST "$CODE" -H 'Content-Type: application/json' -d '{"want":[]}'

# 2. ask for receipt + label jobs
curl -s -X POST "$CODE" -H 'Content-Type: application/json' -d '{"want":["","tem"],"ok":[],"bad":[]}' | jq '.jobs[] | {id, kind, drawer, pages: (.pages | map([.[0], (.[1] | map(.[0]))]))}'

# 3. ack a job as printed
curl -s -X POST "$CODE" -H 'Content-Type: application/json' -d '{"want":["","tem"],"ok":["<job id>"],"bad":[]}'

# 4. report a failure (server re-offers it on the next poll)
curl -s -X POST "$CODE" -H 'Content-Type: application/json' -d '{"want":["","tem"],"ok":[],"bad":["<job id>"]}'
```

To **generate** jobs without touching the real counter, a GAM Coffee staff member opens the Cashier for the TEST store and sells an order, or opens Admin › Đơn hàng › any order › *In lại bill* / *In lại tem*. Each click creates a fresh job id.

A decoder for the fixtures (Python, writes each page as PNG so you can eyeball it):

```python
import base64, json, sys
from PIL import Image
r = json.load(sys.stdin)
for j in r["jobs"]:
    for p, (w, bands) in enumerate(j["pages"]):
        rows = b"".join(base64.b64decode(b) for _, b in bands); h = len(rows) * 8 // w
        img = Image.frombytes("1", (w, h), rows); img = img.point(lambda v: 255 - v)  # 1 = black in GAMPOS, PIL "1" expects 1 = white
        img.save(f"{j['id']}-{j['kind'] or 'bill'}-{p + 1}.png")
```

### 6.2 Mandatory partner test scenarios

1. **Pair** — paste the NGT (or TEST) connection URL; first poll returns `"store":"NGT"`; Admin › Cửa hàng › NGT shows the receipt and label printers **online** within 90 s. Paste a wrong URL → 404 handled with a clear message.
2. **Label job** — staff sell "Cà phê Sữa" size L ×2 with options "Ít đá, Ít ngọt" and a note. Bridge receives a `tem` job with **2 pages** (`1/2`, `2/2`), prints both, answers `ok`. Admin shows "Tem: Đã in".
3. **Idempotency** — print a job, then deliberately drop the ACK (kill the app after printing, before the next poll). After 90 s the server re-offers the same id; the bridge must answer `ok` **without printing again**. Repeat the ACK twice → no error.
4. **Printer offline** — unplug the receipt printer, sell an order with cash. Bridge answers `bad`; Admin shows "Bill: Lỗi" and the store status "Máy in báo lỗi". Reconnect, press *In lại bill* in Admin → a new job prints. Also verify that after 30 min an unprinted job is no longer offered.
5. **Receipt schema** — a cash order produces a `""` job with `drawer:true` and 2 pages (bill + kitchen slip); the drawer pulses **before** the bill prints; the QR on the bill opens `https://gamcoffee.com/?don=<order id>`.
6. **Width handling** — change the TEST store to 58 mm paper in Admin; the next receipt job comes as 384 px; the bridge prints it without scaling artifacts.

---

## Appendix A — Summary of limits and constants

| Constant | Value | Where |
|---|---|---|
| Lease before a job is re-offered | 90 s | `LEASE` |
| Job expiry | 30 min after creation | `EXPIRE` |
| Jobs per poll | ≤ 5 (GAM Print path), 1 (Epson path) | `pcPrint`, `epson` |
| `ok` / `bad` ids per poll | ≤ 50 each | `pcPrint` |
| Bitmap widths | 280 / 384 / 576 px | `POST /api/print` |
| Band height | ≤ 800 px | `POST /api/print` |
| Pages per receipt job / label job | ≤ 4 / ≤ 60 | `POST /api/print` |
| Max job body | ~1.9 MB | `POST /api/print` |
| Printer considered online | last poll < 90 s ago | `printerState` |
| Print status retention | 90 days | `prints` table |

## Appendix B — What is not there yet

`[TBD / NOT YET IMPLEMENTED]`: WebSocket/SSE push · key rotation/revoke · per-printer keys · pairing codes or QR · config sync cloud→bridge · multiple printers per role, priority, failover · station/zone model · custom error codes from the bridge · structured (non-bitmap) label payload · TSPL/ZPL generated server-side (the server only emits ePOS XML / ESC/POS raster).

If the partner needs any of these, GAMPOS can add them; the protocol above is stable and will stay backward compatible.
