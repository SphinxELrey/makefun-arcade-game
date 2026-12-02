// Starfall Harvest — screenshots and console probing over Chrome DevTools.
// Pure Node 22 (global WebSocket), no libraries.
//   node _tools/shoot.mjs --url "http://localhost:8080/?shot=play&seed=7" --out screenshots/2-play.jpg
//   node _tools/shoot.mjs --probe --url "http://localhost:8080/?debug" [--eval-file _tools/probe-checks.js]
// The game is served by serve.ts (node serve.ts, port 8080) from game/.

import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const CHROME = join(dirname(fileURLToPath(import.meta.url)), 'chrome.sh');

function parseArgs() {
  const args = process.argv.slice(2);
  const out = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) out[args[i].slice(2)] = args[i + 1] ?? true;
  }
  return out;
}

async function launchChrome(port) {
  const proc = spawn(CHROME, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    '--window-size=1280,720',
    '--user-data-dir=/tmp/starfall-chrome-profile',
    'about:blank',
  ], { stdio: 'ignore' });
  return proc;
}

async function getWsUrl(port) {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      const data = await res.json();
      return data.webSocketDebuggerUrl;
    } catch {
      await sleep(200);
    }
  }
  throw new Error('chrome devtools did not answer');
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.listeners = [];
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id !== undefined && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const fn of this.listeners) fn(msg);
      }
    };
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  onEvent(fn) {
    this.listeners.push(fn);
  }
}

async function main() {
  const args = parseArgs();
  const url = args.url;
  if (!url) {
    console.error('usage: shoot.mjs --url <page> [--out <file.jpg>] [--probe] [--wait-ready <ms>] [--eval <js>] [--eval-file <path>]');
    process.exit(2);
  }
  const port = 9333 + Math.floor(Math.random() * 100);
  const chrome = await launchChrome(port);
  try {
    const wsUrl = await getWsUrl(port);
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });
    const cdp = new Cdp(ws);
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params = {}) => cdp.send(method, params, sessionId);

    const consoleMessages = [];
    const errors = [];
    cdp.onEvent((msg) => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
        consoleMessages.push(`${msg.params.type}: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || 'exception');
      }
      if (msg.method === 'Network.loadingFailed') {
        errors.push(`network failed: ${msg.params.errorText}`);
      }
    });
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Network.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url });
    await sleep(1500);

    // Wait for the shot flag (or a plain settle for probes).
    const waitReady = Number(args['wait-ready'] ?? 12000);
    const deadline = Date.now() + waitReady;
    let ready = false;
    while (Date.now() < deadline) {
      const r = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
      if (r.result?.value === true) { ready = true; break; }
      await sleep(250);
    }
    if (args.probe) {
      console.log('shotReady:', ready);
      console.log('console errors/warnings:', consoleMessages.length ? consoleMessages : 'none');
      console.log('page exceptions:', errors.length ? errors : 'none');
      const evalJs = args['eval-file'] ? readFileSync(args['eval-file'], 'utf8') : args.eval;
      if (evalJs) {
        const r = await send('Runtime.evaluate', { expression: evalJs, returnByValue: true, awaitPromise: true });
        if (r.exceptionDetails) {
          console.log('eval exception:', JSON.stringify(r.exceptionDetails, null, 1).slice(0, 2000));
          process.exitCode = 1;
        } else {
          console.log('eval:', JSON.stringify(r.result?.value ?? r.result ?? r, null, 1).slice(0, 6000));
        }
      }
      console.log('console errors/warnings (after eval):', consoleMessages.length ? consoleMessages : 'none');
      console.log('page exceptions (after eval):', errors.length ? errors : 'none');
      if (errors.length > 0) process.exitCode = 1;
      return;
    }
    if (!ready) {
      console.log('WARNING: __shotReady never became true; screenshotting anyway');
    }
    await sleep(400);
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
    writeFileSync(args.out, Buffer.from(shot.data, 'base64'));
    console.log('saved', args.out);
  } finally {
    chrome.kill('SIGKILL');
  }
}

main().catch((e) => {
  console.error('shoot failed:', e.message);
  process.exit(1);
});
