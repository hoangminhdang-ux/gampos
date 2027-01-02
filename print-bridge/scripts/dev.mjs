// Chay ca mock Cloud Print va Print Bridge trong mot cua so (npm start). Ctrl+C de tat ca hai.
import { spawn } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const children = ['mock-cloud-print/server.js', 'bridge/server.js'].map((script, i) => {
  const child = spawn(process.execPath, [path.join(root, script)], { cwd: root, stdio: 'inherit' });
  child.on('exit', (code) => {
    if (stopping) return;
    console.error(`${script} da thoat (code ${code}), tat tien trinh con lai.`);
    stop(code || 1);
  });
  return child;
});

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const c of children) c.kill();
  setTimeout(() => process.exit(code), 300);
}
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
