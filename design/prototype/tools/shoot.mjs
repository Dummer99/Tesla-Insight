import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9333;
const PROFILE = path.join(ROOT, '.chrome-profile');
const jobsFile = process.argv[2] || path.join(ROOT, 'tools', 'jobs.json');
const jobs = JSON.parse(fs.readFileSync(jobsFile, 'utf8'));

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitForDebugger() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) return await r.json();
    } catch (e) { /* retry */ }
    await sleep(250);
  }
  throw new Error('Chrome debugger not ready');
}

class CDP {
  constructor(wsUrl) {
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.ws = new WebSocket(wsUrl);
    this.ready = new Promise((res, rej) => {
      this.ws.addEventListener('open', res);
      this.ws.addEventListener('error', rej);
    });
    this.ws.addEventListener('message', ev => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { res, rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { try { this.ws.close(); } catch (e) {} }
}

fs.mkdirSync(PROFILE, { recursive: true });
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROFILE}`,
  '--hide-scrollbars', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-background-networking', '--force-color-profile=srgb',
  'about:blank'
], { stdio: 'ignore' });

let failed = 0;
try {
  await waitForDebugger();
  for (const job of jobs) {
    const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
    const cdp = new CDP(target.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: job.width, height: job.height, deviceScaleFactor: 1, mobile: !!job.mobile
    });
    if (job.mobile) {
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    }
    const url = job.url.startsWith('file:') ? job.url : `file:///${ROOT.replace(/\\/g, '/')}/${job.url}`;
    await cdp.send('Page.navigate', { url });
    await sleep(job.loadWait || 900);
    if (job.eval) {
      const r = await cdp.send('Runtime.evaluate', { expression: job.eval, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) console.log(`  eval error [${job.name}]:`, JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      await sleep(job.wait || 700);
    }
    if (job.log) {
      const r = await cdp.send('Runtime.evaluate', { expression: job.log, returnByValue: true });
      console.log(`  log [${job.name}]:`, JSON.stringify(r.result.value, null, 1));
    }
    let clip;
    if (job.selector) {
      const r = await cdp.send('Runtime.evaluate', {
        expression: `(()=>{const e=document.querySelector(${JSON.stringify(job.selector)});if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height};})()`,
        returnByValue: true
      });
      const b = r.result.value;
      if (!b) { console.log(`  selector not found [${job.name}]: ${job.selector}`); failed++; }
      else clip = { x: b.x, y: b.y, width: b.width, height: b.height, scale: job.scale || 1 };
    }
    const shot = await cdp.send('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: !!clip, ...(clip ? { clip } : {})
    });
    const out = path.join(ROOT, job.out);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
    const errs = cdp.events.filter(e =>
      e.method === 'Runtime.exceptionThrown' ||
      (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') ||
      (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')
    ).map(e => e.method === 'Runtime.exceptionThrown' ? (e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text) : (e.params.entry?.text || JSON.stringify(e.params.args || '')));
    console.log(`ok ${job.name} -> ${job.out}${errs.length ? ' | errors: ' + errs.slice(0, 3).join(' || ') : ''}`);
    if (errs.length) failed++;
    cdp.close();
    await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`);
  }
} catch (e) {
  console.error('FAILED', e);
  failed++;
} finally {
  chrome.kill();
}
process.exit(failed ? 1 : 0);
