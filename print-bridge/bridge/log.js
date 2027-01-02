// Log co bo dem vong + phat su kien cho SSE (/events).
import { EventEmitter } from 'node:events';

const MAX = 500;
const buffer = [];
export const logBus = new EventEmitter();
logBus.setMaxListeners(50);

function write(level, scope, message, data) {
  const entry = { at: new Date().toISOString(), level, scope, message, ...(data !== undefined ? { data } : {}) };
  buffer.push(entry);
  if (buffer.length > MAX) buffer.shift();
  const line = `${entry.at} [${scope}] ${level.toUpperCase()} ${message}${data !== undefined ? ' ' + JSON.stringify(data) : ''}`;
  (level === 'error' ? console.error : console.log)(line);
  logBus.emit('entry', entry);
}

export function logger(scope) {
  return {
    info: (m, d) => write('info', scope, m, d),
    warn: (m, d) => write('warn', scope, m, d),
    error: (m, d) => write('error', scope, m, d),
  };
}

export const recentLogs = (n = 200) => buffer.slice(-n);
