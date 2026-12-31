/**
 * 前端 E2E 冒烟（ADR-0015）：真实构建产物 apps/web/dist + 本地 Mock API + 无头 Chrome（CDP，无额外依赖）。
 * 覆盖 7 个页面与关键交互：登录无关本地模式、行程回放/对比、充电分析卡、电池习惯评分、统计年报/趋势粒度/温度/油费、
 * 车辆停留点命名、设置三档电价/通道联调/物化快照刷新、移动端底部导航。
 * 用法：先用 pnpm build 生成 apps/web/dist，再 pnpm e2e（CI 设置 CHROME_PATH）。
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startMockServer } from './mock-api.mjs';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  process.env.CHROME_BIN,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

const chromePath = CHROME_CANDIDATES.find((candidate) => existsSync(candidate));
if (!chromePath) {
  console.error('[e2e] 未找到 Chrome，请设置 CHROME_PATH（或安装 google-chrome / chromium）');
  process.exit(1);
}

const PRELUDE = `const waitFor = async (fn, timeout = 12000) => {
  const start = Date.now();
  let lastError = null;
  while (Date.now() - start < timeout) {
    try { const value = fn(); if (value) return value; } catch (error) { lastError = error; }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('waitFor timeout' + (lastError ? ': ' + lastError.message : ''));
};
const clickByText = (selector, text) => {
  const el = [...document.querySelectorAll(selector)].find((node) => (node.textContent || '').includes(text));
  if (!el) throw new Error('element not found: ' + selector + ' / ' + text);
  el.click();
  return el;
};
const textOf = (selector) => document.querySelector(selector)?.innerText || '';
`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class Cdp {
  constructor(url) {
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.ws = new WebSocket(url);
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(JSON.stringify(message.error)));
        else resolve(message.result);
      } else if (message.method) {
        this.events.push(message);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    try {
      this.ws.close();
    } catch {
      /* ignore */
    }
  }
}

async function evaluate(cdp, code) {
  const result = await cdp.send('Runtime.evaluate', {
    expression: `(async () => { ${PRELUDE}\n${code} })()`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    throw new Error(
      result.exceptionDetails.exception?.description ||
        result.exceptionDetails.text ||
        'eval error',
    );
  }
  return result.result?.value;
}

const { server, port } = await startMockServer(0);
const baseUrl = `http://127.0.0.1:${port}`;
const debugPort = 9300 + Math.floor(Math.random() * 500);
const profileDir = mkdtempSync(join(tmpdir(), 'ti-e2e-'));
const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profileDir}`,
    '--hide-scrollbars',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--force-color-profile=srgb',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function waitForDebugger() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${debugPort}/json/version`);
      if (response.ok) return;
    } catch {
      /* retry */
    }
    await sleep(150);
  }
  throw new Error('Chrome DevTools 未就绪');
}

let cdp = null;
let failed = 0;

async function goto(path, { width = 1440, height = 1000, mobile = false } = {}) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile,
  });
  if (mobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await cdp.send('Page.navigate', { url: `${baseUrl}${path}` });
  await sleep(250);
  await evaluate(
    cdp,
    `await waitFor(() => document.querySelector('.app, .login-card'));
     localStorage.setItem('tesla-insight:prefs', JSON.stringify({ theme: 'dark', distanceUnit: 'km', temperatureUnit: 'C', carId: 1, mapProvider: 'schematic' }));
     return true;`,
  );
}

const scenarios = [
  {
    name: '总览：应用壳与数据卡片',
    async run() {
      await goto('/overview');
      const result = await evaluate(
        cdp,
        `await waitFor(() => document.querySelector('.topbar-title h1')?.textContent === '总览');
         await waitFor(() => document.querySelectorAll('.grid .card').length > 2);
         return {
           title: document.querySelector('.topbar-title h1')?.textContent,
           navCount: document.querySelectorAll('.sidebar .nav-item').length,
           cards: document.querySelectorAll('.grid .card').length,
         };`,
      );
      if (result.navCount !== 7 || result.cards < 3) throw new Error(JSON.stringify(result));
      return result;
    },
  },
  {
    name: '行程：轨迹回放 + 多行程对比',
    async run() {
      await goto('/drives/1');
      const playback = await evaluate(
        cdp,
        `const btn = await waitFor(() => document.querySelector('.playback-btn'));
         const before = textOf('.playback-stat');
         btn.click();
         await new Promise((r) => setTimeout(r, 700));
         const during = textOf('.playback-stat');
         btn.click();
         await waitFor(() => document.querySelector('.similar-row'));
         return { before, during };`,
      );
      if (playback.before === playback.during) throw new Error('回放进度未变化');

      await goto('/drives');
      const compare = await evaluate(
        cdp,
        `await waitFor(() => document.querySelectorAll('.trip').length >= 2);
         clickByText('button', '对比行程');
         await waitFor(() => document.querySelectorAll('.trip-check').length >= 2);
         const trips = [...document.querySelectorAll('.trip')].slice(0, 3);
         trips.forEach((trip) => trip.click());
         await new Promise((r) => setTimeout(r, 250));
         clickByText('button', '对比已选');
         await waitFor(() => document.querySelector('.compare-card .compare-grid'));
         return { text: document.querySelector('.compare-card').innerText };`,
      );
      if (!compare.text.includes('行程对比') || !compare.text.includes('距离')) {
        throw new Error('compare card missing');
      }
      return { playback: playback.during, compareColumns: 3 };
    },
  },
  {
    name: '充电：类型占比 / 时段分布 / 充电站统计',
    async run() {
      await goto('/charging/4', { height: 1300 });
      const result = await evaluate(
        cdp,
        `await waitFor(() => document.querySelector('.type-card .donut'));
         await waitFor(() => document.querySelectorAll('.station-row').length >= 1);
         return {
           type: textOf('.type-card'),
           hourly: textOf('.hourly-card'),
           stations: textOf('.station-card'),
         };`,
      );
      if (
        !/直流快充/.test(result.type) ||
        !/高峰 8:00/.test(result.hourly) ||
        !/示例东街/.test(result.stations)
      ) {
        throw new Error('charging analysis cards incomplete');
      }
      return { type: 'ok', hourly: 'ok', stations: 'ok' };
    },
  },
  {
    name: '电池：充电习惯评分',
    async run() {
      await goto('/battery');
      const result = await evaluate(
        cdp,
        `const card = await waitFor(() => [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('习惯评分')));
         return { meta: card.querySelector('.card-meta')?.textContent || '', text: card.innerText };`,
      );
      if (!result.text.includes('85 分') || !result.meta.includes('评分 85')) {
        throw new Error('habit score missing');
      }
      return { meta: result.meta };
    },
  },
  {
    name: '统计：年报 / 趋势粒度 / 温度区间 / 油费等效',
    async run() {
      await goto('/stats', { height: 1300 });
      const result = await evaluate(
        cdp,
        `await waitFor(() => document.querySelector('.report-controls'));
         clickByText('.report-controls .seg button', '年报');
         await waitFor(() => textOf('.report-period').includes('2026 年'));
         const temp = await waitFor(() => document.querySelector('.temp-list'));
         const cost = [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('等效油费'))?.innerText || '';
         const granularitySeg = [...document.querySelectorAll('.report-controls .seg')].pop();
         [...granularitySeg.querySelectorAll('button')].find((b) => b.textContent.trim() === '周').click();
         const trendCard = () => [...document.querySelectorAll('.card')].find((c) => c.textContent.includes('里程趋势'));
         await waitFor(() => trendCard()?.querySelector('.legend')?.textContent.includes('周里程'));
         return { period: textOf('.report-period'), temp: temp.innerText, cost, trendMeta: trendCard()?.querySelector('.card-meta')?.textContent || '' };`,
      );
      if (
        !/°C/.test(result.temp) ||
        !result.cost.includes('等效油费') ||
        !result.cost.includes('预计节省')
      ) {
        throw new Error('stats cards incomplete');
      }
      return { period: result.period, trendMeta: result.trendMeta };
    },
  },
  {
    name: '车辆：停留点聚类与命名弹层',
    async run() {
      await goto('/vehicle', { height: 1200 });
      const result = await evaluate(
        cdp,
        `const row = await waitFor(() => document.querySelector('.stay-row'));
         row.querySelector('button').click();
         const sheet = await waitFor(() => document.querySelector('.sheet-wrap.on .sheet'));
         const title = sheet.querySelector('h4')?.textContent || '';
         const input = sheet.querySelector('input');
         input.value = '家';
         input.dispatchEvent(new Event('input', { bubbles: true }));
         [...sheet.querySelectorAll('button')].find((b) => b.textContent.trim() === '保存').click();
         await waitFor(() => !document.querySelector('.sheet-wrap.on'));
         await waitFor(() => [...document.querySelectorAll('.stay-row')].some((item) => item.textContent.includes('围栏命名')));
         return { title, updated: true };`,
      );
      if (!result.title.includes('命名停留点')) throw new Error('stay naming sheet missing');
      return result;
    },
  },
  {
    name: '设置：三档电价 / 通道联调 / 物化快照刷新',
    async run() {
      await goto('/settings', { height: 1300 });
      const result = await evaluate(
        cdp,
        `await waitFor(() => [...document.querySelectorAll('.card')].some((c) => c.textContent.includes('电价与围栏')));
         clickByText('button', '三档电价');
         const sheet = await waitFor(() => document.querySelector('.sheet-wrap.on .sheet'));
         const values = [...sheet.querySelectorAll('input')].map((input) => input.value);
         [...sheet.querySelectorAll('button')].find((b) => b.textContent.trim() === '取消').click();
         await waitFor(() => !document.querySelector('.sheet-wrap.on'));
         const channelCard = [...document.querySelectorAll('.card')].find((c) => c.querySelector('h3')?.textContent === '通道联调');
         await waitFor(() => channelCard?.querySelectorAll('.channel-row').length >= 3);
         channelCard.querySelector('.channel-row button').click();
         const channelResult = await waitFor(() => channelCard.querySelector('.channel-result')?.textContent || '');
         const syncCard = [...document.querySelectorAll('.card')].find((c) => c.querySelector('h3')?.textContent === '同步与物化快照');
         await waitFor(() => syncCard?.querySelectorAll('.sync-row').length >= 1);
         clickByText('button', '立即刷新物化快照');
         await waitFor(() => document.body.innerText.includes('已刷新物化快照'));
         return { values, channelResult, syncMeta: syncCard.querySelector('.card-meta')?.textContent || '' };`,
      );
      if (result.values.join(',') !== '0.32,0.58,0.92' || !result.channelResult.includes('✓')) {
        throw new Error('settings interactions failed: ' + JSON.stringify(result));
      }
      return result;
    },
  },
  {
    name: '移动端：底部导航切换',
    async run() {
      await goto('/overview', { width: 390, height: 844, mobile: true });
      const result = await evaluate(
        cdp,
        `const tabs = await waitFor(() => { const list = document.querySelectorAll('.tabbar .tab'); return list.length === 5 ? list : null; });
         const labels = [...tabs].map((tab) => tab.textContent.trim());
         clickByText('.tabbar .tab', '充电');
         await waitFor(() => location.pathname === '/charging');
         return { labels, path: location.pathname };`,
      );
      if (result.labels.join(',') !== '总览,行程,充电,电池,统计') {
        throw new Error('mobile tabs mismatch');
      }
      return result;
    },
  },
];

try {
  await waitForDebugger();
  const target = await (
    await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' })
  ).json();
  cdp = new Cdp(target.webSocketDebuggerUrl);
  await cdp.ready;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  for (const scenario of scenarios) {
    const startedAt = Date.now();
    try {
      const detail = await scenario.run();
      console.log(
        `  ✓ ${scenario.name}（${Date.now() - startedAt} ms）${detail ? ' ' + JSON.stringify(detail) : ''}`,
      );
    } catch (error) {
      failed += 1;
      console.error(
        `  ✗ ${scenario.name}：${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
} catch (error) {
  failed += 1;
  console.error('[e2e] 运行失败：', error);
} finally {
  if (cdp) cdp.close();
  chrome.kill();
  server.close();
  try {
    rmSync(profileDir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

console.log(
  failed === 0
    ? `[e2e] 通过（${scenarios.length} 个场景）`
    : `[e2e] 失败（${failed}/${scenarios.length} 个场景）`,
);
process.exit(failed === 0 ? 0 : 1);
