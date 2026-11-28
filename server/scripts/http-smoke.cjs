/* eslint-disable no-console */
// Boots dist/main.js, probes 127.0.0.1:3000, hits /garages (with lat/lng) and /auth/me.
const { spawn } = require('child_process');
const net = require('net');
const path = require('path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const proc = spawn(process.execPath, ['dist/main.js'], {
    cwd: path.resolve(__dirname, '..'),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  proc.stdout.on('data', (d) => (out += d.toString()));
  proc.stderr.on('data', (d) => (out += d.toString()));

  const portOpen = () =>
    new Promise((resolve) => {
      const sock = net.connect({ host: '127.0.0.1', port: 3000 });
      sock.once('connect', () => { sock.destroy(); resolve(true); });
      sock.once('error', () => resolve(false));
      setTimeout(() => { sock.destroy(); resolve(false); }, 800);
    });

  let open = false;
  for (let i = 0; i < 30 && !open; i++) {
    open = await portOpen();
    if (!open) await sleep(1000);
  }
  console.log('port 3000 open (127.0.0.1):', open);

  const hit = async (url) => {
    try {
      const res = await globalThis.fetch(url, { method: 'GET' });
      const text = await res.text();
      return { status: res.status, text };
    } catch (err) {
      return { status: null, text: String((err && err.message) || err) };
    }
  };

  const garages = await hit('http://127.0.0.1:3000/garages?latitude=40.748&longitude=-73.987&radius=5000');
  console.log('GET /garages ->', garages.status, (garages.text || '').slice(0, 300));

  const me = await hit('http://127.0.0.1:3000/auth/me');
  console.log('GET /auth/me ->', me.status, (me.text || '').slice(0, 200));

  proc.kill('SIGTERM');
  setTimeout(() => proc.kill('SIGKILL'), 2000);
  const lines = out.split('\n').filter(Boolean);
  console.log('=== [server] lines ===');
  console.log(lines.filter((l) => /\[server\]|garages/i.test(l)).slice(-8).join('\n'));
  process.exit(0);
})();
