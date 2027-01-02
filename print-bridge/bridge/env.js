// Doc .env (neu co) va gom cau hinh tinh cua bridge. Cau hinh dong nam trong printers.json.
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* khong co .env */ }

const abs = (p) => (path.isAbsolute(p) ? p : path.join(ROOT, p));

export const env = {
  host: '127.0.0.1', // chi bind loopback, khong cho doi qua env
  port: Number(process.env.BRIDGE_PORT || 4100),
  bridgeId: process.env.BRIDGE_ID || 'bridge-dev-01',
  cloudUrl: (process.env.CLOUD_URL || 'http://127.0.0.1:4000').replace(/\/$/, ''),
  printersFile: abs(process.env.PRINTERS_FILE || 'printers.json'),
  printersExample: path.join(ROOT, 'printers.example.json'),
  dataDir: abs(process.env.DATA_DIR || 'data'),
  mockTcpPort: Number(process.env.MOCK_TCP_PORT || 9100),
  tcpTimeoutMs: Number(process.env.TCP_TIMEOUT_MS || 5000),
  chromeCdpUrl: (process.env.CHROME_CDP_URL || 'http://127.0.0.1:9222').replace(/\/$/, ''),
  whatsappMinIntervalMs: Number(process.env.WHATSAPP_MIN_INTERVAL_MS || 3000),
  whatsappTimeoutMs: Number(process.env.WHATSAPP_TIMEOUT_MS || 30000),
};
