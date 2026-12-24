import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const URL = 'http://127.0.0.1:4173/';
const checks = [];
const ok = (cond, label) => { checks.push({ label, pass: !!cond }); console.log(`${cond ? '  ✓' : '  ✗ FAIL'} ${label}`); if (!cond) process.exitCode = 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'scout27-cache-'));

async function openContext() {
  return chromium.launchPersistentContext(profile, {
    executablePath: CHROME,
    headless: true,
    viewport: { width: 1440, height: 950 },
  });
}

async function readIdb(page) {
  return page.evaluate(async () => new Promise((resolve, reject) => {
    const req = indexedDB.open('scout27-local-cache', 1);
    req.onerror = () => reject(req.error);
    req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains('datasets')) db.createObjectStore('datasets', { keyPath: 'key' }); };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('datasets', 'readonly');
      const g = tx.objectStore('datasets').get('nba2k27');
      g.onsuccess = () => resolve(g.result ? { count: g.result.count, players: g.result.data.players.length, snapshot: g.result.snapshot, savedAt: g.result.savedAt, hasMeta: !!g.result.data.meta?.attrOrder?.length } : null);
      g.onerror = () => reject(g.error);
    };
  }));
}

console.log('1. 首次访问：加载界面 → 下载数据 → 写入 IndexedDB → 显示首页');
let ctx = await openContext();
let page = ctx.pages()[0] || await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('ERR_FAILED')) errors.push(`console: ${m.text()}`); });
// Delay the dataset response so every boot stage is observable.
await page.route('**/data/nba2k27.json', async (route) => { await sleep(780); await route.continue(); });
const t0 = Date.now();
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#boot-splash');
ok(await page.locator('#boot-splash').isVisible(), '首屏出现独立加载界面 #boot-splash');
await sleep(420);
const mid = await page.evaluate(() => ({
  label: document.querySelector('#boot-label')?.textContent || '',
  pct: document.querySelector('#boot-percent')?.textContent || '',
  detail: document.querySelector('#boot-detail')?.textContent || '',
  fill: document.querySelector('#boot-fill')?.style.width || '',
  rows: document.querySelectorAll('.players-table tbody tr').length,
}));
ok(mid.label.includes('下载球员数据') && mid.pct.endsWith('%'), `加载中显示阶段与百分比：${mid.label} ${mid.pct}`);
ok(mid.rows === 0, '加载未完成时不显示首页列表');
ok(mid.detail.includes('正在获取') || mid.detail.includes('已接收'), '加载中显示当前进度详情');
ok(mid.fill !== '0%' && mid.fill !== '', '进度条宽度随进度更新');
await page.screenshot({ path: '/tmp/scout-boot-loading.png' });
await page.waitForSelector('.players-table tbody tr', { timeout: 30000 });
const firstLoadMs = Date.now() - t0;
ok(firstLoadMs >= 780, `加载界面有实际展示时间（首次 ${firstLoadMs}ms）`);
ok((await page.locator('.players-table tbody tr').count()) === 528, '全部资源与数据就绪后显示首页 528 位现役球员');
ok((await page.locator('#boot-splash').count()) === 0, '首页挂载后加载界面移除');
const rec1 = await readIdb(page);
ok(rec1 && rec1.players === 2294 && rec1.count === 2294, 'IndexedDB 缓存完整球员数组（2,294 个版本）');
ok(rec1 && rec1.hasMeta && rec1.snapshot === '2026-12-24', 'IndexedDB 同时缓存筛选/徽章等元数据与快照版本');
ok(!!rec1?.savedAt, '缓存写入时间 savedAt 已记录');
ok(await page.locator('.header-chip').innerText().then((t) => t.includes('本地缓存')), '页头显示「纯前端 · 本地缓存」');
await page.screenshot({ path: '/tmp/scout-cache-loaded.png' });
await page.unroute('**/data/nba2k27.json');
await ctx.close();

console.log('2. 关闭浏览器后再次进入（断网数据接口）：应直接读取本地缓存');
ctx = await openContext();
page = ctx.pages()[0] || await ctx.newPage();
const offlineErrors = [];
page.on('pageerror', (e) => offlineErrors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('ERR_FAILED')) offlineErrors.push(m.text()); });
await page.route('**/data/nba2k27.json', (route) => route.abort());
const t1 = Date.now();
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#boot-splash');
await sleep(480);
const cacheBoot = await page.evaluate(() => ({ label: document.querySelector('#boot-label')?.textContent || '', pct: document.querySelector('#boot-percent')?.textContent || '', tag: document.querySelector('#boot-timing')?.textContent || '' }));
ok(cacheBoot.label.includes('读取本地缓存') || cacheBoot.label.includes('加载界面资源') || cacheBoot.label.includes('整理球探数据'), `再次进入加载界面显示本地缓存阶段：${cacheBoot.label} ${cacheBoot.pct}`);
ok(cacheBoot.tag !== 'NETWORK', '缓存路径不等待网络下载');
await page.waitForSelector('.players-table tbody tr', { timeout: 20000 });
const secondLoadMs = Date.now() - t1;
ok((await page.locator('.players-table tbody tr').count()) === 528, '关闭浏览器重开后离线仍有完整 528 位现役球员');
ok((await page.locator('.players-table tbody tr').first().innerText()).includes('维克托·文班亚马'), '缓存数据可正常渲染首页（中文名 + 数据完整）');
ok(secondLoadMs < firstLoadMs, `本地缓存路径比首次下载更快（${secondLoadMs}ms < ${firstLoadMs}ms）`);
const rec2 = await readIdb(page);
ok(rec2 && rec2.savedAt === rec1.savedAt && rec2.players === 2294, '再次进入直接复用同一份 IndexedDB 缓存，无需重新下载');
ok(offlineErrors.length === 0, `缓存页面无脚本错误：${JSON.stringify(offlineErrors)}`);
await page.screenshot({ path: '/tmp/scout-cache-offline-home.png' });
await ctx.close();
fs.rmSync(profile, { recursive: true, force: true });

ok(errors.length === 0, `首次加载无控制台/脚本错误：${JSON.stringify(errors)}`);
const report = { assertions: checks.length, passed: checks.filter((c) => c.pass).length, firstLoadMs, secondLoadMs, checks, errors };
fs.writeFileSync('/tmp/scout-cache-e2e-result.json', JSON.stringify(report, null, 2));
fs.copyFileSync('/tmp/scout-cache-e2e-result.json', path.join(process.cwd(), 'docs', 'cache-e2e-result.json'));
console.log(`\nCACHE TESTS ${checks.every((c) => c.pass) ? 'PASSED' : 'FAILED'} (${report.passed}/${report.assertions} assertions)`);
if (checks.some((c) => !c.pass)) process.exit(1);
