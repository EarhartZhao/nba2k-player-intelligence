import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execSync } from 'node:child_process';

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const webRoot = process.cwd();
const versionFile = path.join(webRoot, 'app-version.json');
const originalVersion = fs.readFileSync(versionFile, 'utf8');
const currentVersion = JSON.parse(originalVersion).version;
const nextVersion = (() => {
  const parts = currentVersion.split('.').map((n) => Number.parseInt(n, 10) || 0);
  return `${parts[0] || 0}.${parts[1] || 0}.${(parts[2] || 0) + 1}`;
})();
const checks = [];
const ok = (cond, label) => { checks.push({ label, pass: !!cond }); console.log(`${cond ? '  ✓' : '  ✗ FAIL'} ${label}`); if (!cond) process.exitCode = 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const build = () => execSync('pnpm run build', { cwd: webRoot, stdio: 'pipe' });
const readManifest = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'version.json'), 'utf8'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scout27-update-'));
const dir101 = path.join(tmp, 'v101');
const dir102 = path.join(tmp, 'v102');
let server;
let browser;

function readIdb(page) {
  return page.evaluate(async () => new Promise((resolve, reject) => {
    const req = indexedDB.open('scout27-local-cache', 1);
    req.onerror = () => reject(req.error);
    req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains('datasets')) db.createObjectStore('datasets', { keyPath: 'key' }); };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction('datasets', 'readonly');
      const g = tx.objectStore('datasets').get('nba2k27');
      g.onsuccess = () => resolve(g.result ? { count: g.result.count, savedAt: g.result.savedAt, players: g.result.data.players.length } : null);
      g.onerror = () => reject(g.error);
    };
  }));
}

try {
  console.log(`1. 准备两个真实构建：v${currentVersion}（当前）与 v${nextVersion}（更新）`);
  // Ensure the working dist is the current build before snapshotting it.
  let currentManifest;
  try { currentManifest = readManifest(path.join(webRoot, 'dist')); } catch { currentManifest = null; }
  if (!currentManifest || currentManifest.version !== currentVersion) build();
  const m101 = readManifest(path.join(webRoot, 'dist'));
  ok(m101.version === currentVersion, `当前构建版本为 ${currentVersion}`);
  fs.cpSync(path.join(webRoot, 'dist'), dir101, { recursive: true });

  const v102Source = { ...JSON.parse(originalVersion), version: nextVersion, frontendVersion: nextVersion, dataVersion: nextVersion, updatedAt: '2026-12-24', notes: `更新流程测试版本 ${nextVersion}` };
  fs.writeFileSync(versionFile, JSON.stringify(v102Source, null, 2) + '\n');
  build();
  const m102 = readManifest(path.join(webRoot, 'dist'));
  ok(m102.version === nextVersion && m102.buildId !== m101.buildId && m102.frontendHash !== m101.frontendHash, `v${nextVersion} 构建生成新的版本、前端哈希与 buildId`);
  fs.cpSync(path.join(webRoot, 'dist'), dir102, { recursive: true });
} finally {
  // Always restore the requested current version and rebuild the deliverable dist.
  fs.writeFileSync(versionFile, originalVersion);
  build();
}
try {
const restored = readManifest(path.join(webRoot, 'dist'));
ok(restored.version === currentVersion && restored.buildId === readManifest(dir101).buildId, `测试结束后最终 dist 已恢复为 ${currentVersion} 当前版本`);

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml' };
let activeDir = dir101;
server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  let pathname = decodeURIComponent(u.pathname);
  if (pathname === '/' || pathname === '') pathname = '/index.html';
  let file = path.join(activeDir, pathname);
  if (!file.startsWith(activeDir)) { res.writeHead(403); res.end(); return; }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(activeDir, 'index.html');
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/`;

console.log(`2. 打开 v${currentVersion} 页面，确认版本显示与无更新状态`);
browser = await chromium.launch({ executablePath: CHROME, headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
const page = await context.newPage();
const requests = [];
const errors = [];
page.on('request', (r) => requests.push(r.url()));
page.on('pageerror', (e) => errors.push(`pageerror: ${e}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
await page.goto(base, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.players-table tbody tr', { timeout: 20000 });
await page.waitForTimeout(1700);
ok((await page.locator('.app-version').innerText()).trim() === `v${currentVersion}`, `页头显示当前版本 v${currentVersion}`);
ok((await page.locator('.update-float').count()) === 0, '版本一致时不显示更新按钮');
const savedBefore = await readIdb(page);
await page.locator('.players-table tbody tr .star-btn').first().click();
const favBefore = await page.evaluate(() => localStorage.getItem('scout27.favorites.v1'));
ok(!!favBefore && favBefore.includes('victor-wembanyama'), '更新前收藏已写入 localStorage');
await page.screenshot({ path: '/tmp/scout-update-current.png' });

console.log(`3. 模拟部署 v${nextVersion}：应显示更新按钮`);
activeDir = dir102;
requests.length = 0;
await page.evaluate(() => window.dispatchEvent(new Event('focus')));
await page.waitForSelector('.update-float.is-available', { timeout: 6000 });
await page.waitForTimeout(320);
const updateText = await page.locator('.update-float').innerText();
ok(updateText.includes(`发现新版本 v${nextVersion}`), `检测到新版本并显示「发现新版本 v${nextVersion}」按钮`);
ok(updateText.includes(`当前 v${currentVersion}`) && updateText.includes('前端更新') && updateText.includes('数据更新'), '更新按钮同时显示当前版本、目标版本与更新原因（前端 + 数据）');
ok((await page.locator('.app-version').innerText()).trim() === `v${currentVersion}`, `点击更新前仍显示当前版本 v${currentVersion}`);
await page.screenshot({ path: '/tmp/scout-update-available.png' });

console.log(`4. 点击更新：获取最新前端与数据，切换并显示 v${nextVersion}`);
await page.locator('.update-float').click();
await page.waitForSelector('.update-float.is-updating', { timeout: 5000 });
await page.waitForTimeout(250);
const progressText = await page.locator('.update-float').innerText().catch(() => '');
ok(progressText.includes(`v${nextVersion}`), `点击更新后按钮进入进度状态并显示目标版本 v${nextVersion}`);
await page.screenshot({ path: '/tmp/scout-update-progress.png' }).catch(() => {});
await page.waitForFunction((expected) => document.querySelector('.app-version')?.textContent?.trim() === expected, `v${nextVersion}`, { timeout: 25000 });
const finalUrl = new URL(page.url());
ok(finalUrl.searchParams.get('__update') === readManifest(dir102).buildId, '更新后以新 buildId 重新加载页面');
ok((await page.locator('.app-version').innerText()).trim() === `v${nextVersion}`, `更新完成后页头显示更新后的版本 v${nextVersion}`);
ok((await page.locator('.players-table tbody tr').count()) === 528, '更新后最新数据正常渲染（528 位现役球员）');
const afterReqs = requests;
ok(afterReqs.some((u) => u.includes('/version.json')), '更新过程重新请求版本清单 version.json');
ok(afterReqs.some((u) => u.includes('/data/nba2k27.json') && u.includes('_t=')), '更新过程绕过缓存下载最新球员数据');
ok(afterReqs.some((u) => u.includes('index.html') && u.includes('__update=')), '更新过程获取最新前端入口页面 index.html');
ok(afterReqs.some((u) => /\/assets\/index-[^/]+\.js/.test(u)) && afterReqs.some((u) => /\/assets\/index-[^/]+\.css/.test(u)), '更新过程预取最新前端 JS 与 CSS 资源');
const savedAfter = await readIdb(page);
ok(!!savedAfter && !!savedBefore && savedAfter.savedAt > savedBefore.savedAt && savedAfter.players === 2294, '最新球员数组已重新写入 IndexedDB（savedAt 更新、2,294 个版本完整）');
const favAfter = await page.evaluate(() => localStorage.getItem('scout27.favorites.v1'));
ok(favAfter === favBefore, '更新后原有收藏数据保持不变');
await page.waitForTimeout(1800);
ok((await page.locator('.update-float').count()) === 0, `更新到 v${nextVersion} 后不再显示旧版本更新按钮`);
ok(errors.length === 0, `更新过程无控制台/脚本错误：${JSON.stringify(errors)}`);
await page.screenshot({ path: '/tmp/scout-update-complete.png' });
await context.close();
} catch (error) {
  console.error('\nUPDATE TEST ERROR:', error);
  process.exitCode = 1;
  checks.push({ label: `未捕获异常：${error?.message || error}`, pass: false });
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server) await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tmp, { recursive: true, force: true });
  // Defensive restore in case anything failed before the restore step.
  if (fs.readFileSync(versionFile, 'utf8') !== originalVersion) {
    fs.writeFileSync(versionFile, originalVersion);
    try { build(); } catch { /* ignore */ }
  }
}

const report = { assertions: checks.length, passed: checks.filter((c) => c.pass).length, checks };
fs.writeFileSync('/tmp/scout-update-e2e-result.json', JSON.stringify(report, null, 2));
fs.writeFileSync(path.join(webRoot, 'docs', 'update-e2e-result.json'), JSON.stringify(report, null, 2));
console.log(`\nUPDATE TESTS ${checks.every((c) => c.pass) ? 'PASSED' : 'FAILED'} (${report.passed}/${report.assertions} assertions)`);
if (checks.some((c) => !c.pass)) process.exit(1);
