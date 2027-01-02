// May in gia: lang nghe TCP tren loopback, luu moi ket noi thanh 1 file .raw de soi.
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { logger } from '../log.js';

const log = logger('mock9100');

export class MockPrinter {
  constructor({ port, outDir }) {
    this.port = port;
    this.outDir = outDir;
    this.listening = false;
    this.received = 0;
    this.lastFile = null;
    this.error = null;
  }

  start() {
    fs.mkdirSync(this.outDir, { recursive: true });
    this.server = net.createServer((socket) => {
      const chunks = [];
      socket.on('data', (c) => chunks.push(c));
      socket.on('error', () => {});
      socket.on('close', () => {
        const data = Buffer.concat(chunks);
        if (!data.length) return; // ket noi probe, khong co du lieu
        this.received++;
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        this.lastFile = path.join(this.outDir, `mock9100-${stamp}-${this.received}.raw`);
        fs.writeFileSync(this.lastFile, data);
        log.info(`May in gia nhan ${data.length} byte -> ${this.lastFile}`);
      });
    });
    this.server.on('error', (err) => {
      this.error = err.code === 'EADDRINUSE' ? `Port ${this.port} dang bi chiem` : err.message;
      this.listening = false;
      log.error(`Khong mo duoc may in gia 127.0.0.1:${this.port}: ${this.error}`);
    });
    this.server.listen(this.port, '127.0.0.1', () => {
      this.listening = true;
      log.info(`May in gia (mock_tcp_9100) lang nghe 127.0.0.1:${this.port}`);
    });
  }

  status() {
    return { listening: this.listening, port: this.port, received: this.received, last_file: this.lastFile, error: this.error };
  }

  close() { this.server?.close(); }
}
