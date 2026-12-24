import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'data', 'nba2k27.json'), 'utf8'));
const { meta, players } = data;
const attrIdx = Object.fromEntries(meta.attrOrder.map((k, i) => [k, i]));
const current = players.filter((p) => p.pt === 'current');
const bestBadge = (p, name) => Math.max(0, ...p.badges.filter((b) => b[0] === name).map((b) => b[1]));
const count = { ovr90: current.filter((p) => (p.ovr ?? -1) >= 90).length, three85: current.filter((p) => (p.attrs[attrIdx.three_point_shot][0] ?? -1) >= 85).length, deadeye: current.filter((p) => bestBadge(p, 'Deadeye') >= 3).length, pg: current.filter((p) => p.pos.includes('PG')).length, freeAgent: players.filter((p) => p.pt === 'free_agent').length, height200: current.filter((p) => (p.htCm ?? -1) >= 200).length };
const wemby = players.find((p) => p.key === 'victor-wembanyama');
const checks = [];
function ok(cond, msg) {
  if (!cond) throw new Error('ASSERT FAILED: ' + msg);
  checks.push(msg);
  console.log('  ✓ ' + msg);
}
async function waitRows(page, n) {
  await page.waitForFunction((expected) => document.querySelectorAll('.players-table tbody tr').length === expected, n, { timeout: 5000 });
}
async function setRange(page, locator, value, index = 0) {
  await locator.nth(index).evaluate((el, v) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--disable-gpu'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
const page = await context.newPage();
const browserErrors = [];
page.on('pageerror', (e) => browserErrors.push('PAGEERROR ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') browserErrors.push('CONSOLE ' + m.text()); });
page.on('requestfailed', (r) => browserErrors.push('REQFAILED ' + r.url()));
page.on('response', (r) => { if (r.status() >= 400) browserErrors.push(`HTTP ${r.status()} ${r.url()}`); });

console.log('1. 首屏 / 默认范围');
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
await page.waitForSelector('.players-table tbody tr');
ok((await page.locator('.players-table tbody tr').count()) === 528, '默认展示现役 528 人');
ok((await page.locator('.results-count').innerText()).includes('528'), '结果统计显示 528 位匹配');
ok(!(await page.locator('.icon-btn.mobile-only').isVisible()), '桌面端隐藏筛选栏关闭按钮');
ok((await page.locator('.players-table tbody tr').first().innerText()).includes('Victor Wembanyama'), '默认按 OVR 降序，首位 Wembanyama');
ok((await page.locator('.players-table tbody tr').first().innerText()).includes('维克托·文班亚马'), '列表球员显示中文名 维克托·文班亚马');
await page.screenshot({ path: '/tmp/scout-initial.png' });

console.log('2. 中英文属性搜索 / 双语名称 / 属性滑块筛选');
const attrSearch = page.getByPlaceholder('搜索属性：中文 / English / 缩写');
await attrSearch.fill('三分');
await page.waitForFunction(() => document.querySelectorAll('.attr-item').length === 1);
ok((await page.locator('.attr-item').innerText()).includes('Three-Point Shot'), '搜索「三分」命中 三分投篮 / Three-Point Shot');
await attrSearch.fill('speed');
await page.waitForFunction(() => document.querySelectorAll('.attr-item').length === 2);
ok((await page.locator('.attr-item').allInnerTexts()).join(' ').includes('带球速度'), '搜索英文「speed」模糊命中 Speed 与 Speed with Ball');
await attrSearch.fill('SPD');
await page.waitForFunction(() => document.querySelectorAll('.attr-item').length === 1);
ok((await page.locator('.attr-item').innerText()).includes('速度'), '搜索缩写「SPD」命中 速度');
await attrSearch.fill('三分');
await page.waitForFunction(() => document.querySelectorAll('.attr-item').length === 1);
await page.locator('.attr-item .attr-row').click();
const sliders = page.locator('.attr-editor input[type=range]');
ok((await sliders.count()) === 2, '属性展开双滑块');
await setRange(page, sliders, 85, 0);
await waitRows(page, count.three85);
ok(count.three85 < 528 && count.three85 > 0, `三分 ≥ 85 得到 ${count.three85} 人`);
const chipTexts = await page.locator('.filter-chip').allInnerTexts();
ok(chipTexts.some((t) => t.includes('三分投篮 Three-Point Shot ≥ 85')), '生效筛选 chip 显示中英文属性名与条件');
ok((await page.locator('.results-title').innerText()).includes(String(count.three85)), '标题匹配人数与预期一致');
await page.screenshot({ path: '/tmp/scout-attr-filter.png' });
await page.locator('.attr-editor .editor-reset').click();
await waitRows(page, 528);
await attrSearch.fill('');

console.log('3. 球员搜索：中文别名 / 英文模糊 / URL 复现');
const playerSearch = page.getByPlaceholder('搜索球员：中文名 / English / 别名');
await playerSearch.fill('库里');
await waitRows(page, 1);
ok((await page.locator('.players-table tbody tr').first().innerText()).includes('Stephen Curry'), '搜索中文「库里」命中 Stephen Curry');
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('.players-table tbody tr');
ok((await page.getByPlaceholder('搜索球员：中文名 / English / 别名').inputValue()) === '库里', '刷新后 URL 恢复搜索词');
ok((await page.locator('.players-table tbody tr').count()) === 1, '刷新后筛选结果保持 1 人');
await page.getByPlaceholder('搜索球员：中文名 / English / 别名').fill('文班亚马');
await waitRows(page, 1);
ok((await page.locator('.players-table tbody tr').first().innerText()).includes('维克托·文班亚马'), '直接用中文名「文班亚马」搜索命中 维克托·文班亚马');
await page.getByPlaceholder('搜索球员：中文名 / English / 别名').fill('lbj');
await waitRows(page, 1);
ok((await page.locator('.players-table tbody tr').first().innerText()).includes('LeBron James'), '英文模糊搜索「lbj」命中 LeBron James');
await page.getByPlaceholder('搜索球员：中文名 / English / 别名').fill('詹姆斯');
await page.waitForFunction(() => document.querySelectorAll('.players-table tbody tr').length >= 2);
const jamesRows = await page.locator('.players-table tbody tr').allInnerTexts();
ok(jamesRows.some((t) => t.includes('LeBron James')) && jamesRows.some((t) => t.includes('James Harden')), '中文「詹姆斯」同时命中 LeBron James 与 James Harden');
await page.getByPlaceholder('搜索球员：中文名 / English / 别名').fill('');
await waitRows(page, 528);

console.log('4. 范围切换 / 位置 / OVR / 徽章 / 身体条件');
await page.locator('.scope-chip', { hasText: '自由球员' }).click();
await waitRows(page, 528 + count.freeAgent);
ok(true, `现役 + 自由球员 = ${528 + count.freeAgent} 人`);
await page.locator('.scope-chip', { hasText: '现役' }).click();
await waitRows(page, count.freeAgent);
ok(true, `仅自由球员 = ${count.freeAgent} 人`);
await page.locator('.scope-chip', { hasText: '现役' }).click();
await page.locator('.scope-chip', { hasText: '自由球员' }).click();
await waitRows(page, 528);
await page.locator('.pos-toggle', { hasText: 'PG' }).click();
await waitRows(page, count.pg);
ok(true, `位置 PG（控球后卫 / Point Guard）= ${count.pg} 人`);
await page.locator('.pos-toggle', { hasText: 'PG' }).click();
await waitRows(page, 528);
await page.locator('.quick-chip', { hasText: '90+ OVR' }).click();
await waitRows(page, count.ovr90);
ok(true, `OVR 90+ = ${count.ovr90} 人`);
await page.locator('.quick-chip', { hasText: '90+ OVR' }).click();
await waitRows(page, 528);

const badgeSection = page.locator('.filter-section', { hasText: '徽章筛选' });
await badgeSection.locator('.section-head').click();
const badgeSearch = page.getByPlaceholder('搜索徽章：中文 / English');
await badgeSearch.fill('神射');
await page.waitForSelector('.badge-result');
ok((await page.locator('.badge-result').first().innerText()).includes('Deadeye'), '徽章中文搜索「神射」命中 神射手 / Deadeye');
await page.locator('.badge-result').first().click();
await waitRows(page, count.deadeye);
ok(true, `拥有 金+ Deadeye（神射手）= ${count.deadeye} 人`);
ok((await page.locator('.badge-cond').innerText()).includes('Deadeye'), '徽章条件显示中英文名与等级选择');
await page.screenshot({ path: '/tmp/scout-badge-filter.png' });
await page.locator('.badge-cond .remove-mini').click();
await waitRows(page, 528);
await badgeSection.locator('.section-head').click();

const bodySection = page.locator('.filter-section', { hasText: '身体与资历' });
await bodySection.locator('.section-head').click();
const heightRange = bodySection.locator('.body-range', { hasText: '身高' });
await setRange(page, heightRange.locator('input[type=range]'), 200, 0);
await waitRows(page, count.height200);
ok(true, `身高 ≥ 200cm = ${count.height200} 人`);
await heightRange.locator('.editor-reset').click();
await waitRows(page, 528);
await bodySection.locator('.section-head').click();

console.log('5. 列设置');
await page.locator('.toolbar-actions .btn', { hasText: '列设置' }).click();
ok(await page.locator('.col-picker').isVisible(), '列设置面板打开');
await page.locator('.col-picker input[aria-label="搜索列"], .col-picker input').first().fill('弹跳');
await page.waitForTimeout(100);
await page.locator('.col-picker .col-check', { hasText: '弹跳' }).click();
ok((await page.locator('.players-table thead').innerText()).includes('弹跳'), '勾选后表格出现「弹跳 Vertical」列');
await page.locator('.col-picker .editor-reset').click();
await page.keyboard.press('Escape');
ok(!(await page.locator('.col-picker').isVisible()), '列设置面板可关闭');

console.log('5.1 列顺序与基础列设置（球队 / 位置 / OVR）');
const headerOrder = () => page.locator('.players-table thead th.col-attr').evaluateAll((els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
const headerClassOrder = () => page.locator('.players-table thead th').evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== 'none').map((e) => {
  if (e.classList.contains('col-player')) return 'player';
  if (e.classList.contains('col-team')) return 'team';
  if (e.classList.contains('col-pos')) return 'pos';
  if (e.classList.contains('col-ovr')) return 'ovr';
  if (e.classList.contains('col-badges')) return 'badges';
  if (e.classList.contains('col-attr')) return 'attr';
  return 'fixed';
}));
await page.locator('.toolbar-actions .btn', { hasText: '列设置' }).click();
await page.waitForSelector('.col-picker');
let fullOrder = await headerClassOrder();
ok(fullOrder.indexOf('player') < fullOrder.indexOf('team') && fullOrder.indexOf('team') < fullOrder.indexOf('pos') && fullOrder.indexOf('pos') < fullOrder.indexOf('ovr') && fullOrder.indexOf('ovr') < fullOrder.indexOf('attr'), '默认列顺序：球员 → 球队 → 位置 → OVR → 属性/徽章');
ok((await page.locator('.col-picker .col-order-item').count()) === 10, '列设置有序列表包含 10 个数据列（球队/位置/OVR + 默认 7 列）');
ok((await page.locator('.col-picker .col-order-item').evaluateAll((els) => els.slice(0, 3).map((e) => e.getAttribute('data-col')))).join(',') === 'team,pos,ovr', '有序列表前 3 项为球队 / 位置 / OVR');

// 球队 / 位置：隐藏
await page.locator('.col-order-item[data-col="team"] button[aria-label^="隐藏"]').click();
await page.waitForTimeout(140);
fullOrder = await headerClassOrder();
ok(!fullOrder.includes('team') && (await page.locator('.players-table tbody td.col-team').count()) === 0, '隐藏「球队」后表头与数据单元格同时移除');
await page.locator('.col-order-item[data-col="pos"] button[aria-label^="隐藏"]').click();
await page.waitForTimeout(140);
fullOrder = await headerClassOrder();
ok(!fullOrder.includes('pos') && (await page.locator('.players-table tbody td.col-pos').count()) === 0, '隐藏「位置」后表头与数据单元格同时移除');

// 球队 / 位置：从「添加更多列」重新勾选，追加到末尾
await page.locator('.col-picker input[aria-label="搜索列"]').fill('位置');
await page.waitForTimeout(140);
ok((await page.locator('.col-add-section .col-group-title', { hasText: '基础列' }).count()) === 1 && (await page.locator('.col-add-section .col-check', { hasText: '位置' }).count()) === 1, '隐藏的「位置」出现在添加更多列 · 基础列中');
await page.locator('.col-add-section .col-check', { hasText: '位置' }).click();
await page.locator('.col-picker input[aria-label="搜索列"]').fill('球队');
await page.waitForTimeout(140);
await page.locator('.col-add-section .col-check', { hasText: '球队' }).click();
await page.locator('.col-picker input[aria-label="搜索列"]').fill('');
await page.waitForTimeout(140);
fullOrder = await headerClassOrder();
ok(fullOrder.includes('team') && fullOrder.includes('pos') && (await page.locator('.players-table tbody td.col-team').count()) === 528 && (await page.locator('.players-table tbody td.col-pos').count()) === 528, '重新勾选后球队/位置列恢复并显示 528 行数据');
ok(fullOrder.lastIndexOf('team') === fullOrder.length - 1 && fullOrder.lastIndexOf('pos') === fullOrder.length - 2, '重新添加的球队/位置列追加到顺序末尾');
await page.locator('.col-picker .editor-reset').click();
await page.waitForTimeout(150);
fullOrder = await headerClassOrder();
ok(fullOrder.indexOf('team') < fullOrder.indexOf('pos') && fullOrder.indexOf('pos') < fullOrder.indexOf('ovr'), '「恢复默认」恢复球队 → 位置 → OVR 默认顺序');

// 队伍/位置也可以像属性列一样上下移动（位置移到球队之前）
await page.locator('.col-order-item[data-col="pos"] button[aria-label="上移 位置"]').click();
await page.waitForTimeout(150);
fullOrder = await headerClassOrder();
ok(fullOrder.indexOf('pos') < fullOrder.indexOf('team') && fullOrder.indexOf('team') < fullOrder.indexOf('ovr'), '「上移」把位置移到球队之前，表格实时重排');
await page.locator('.col-picker .editor-reset').click();
await page.waitForTimeout(150);

// 属性列上下移动 / 拖拽徽章到第一列 / 持久化
const defaultOrder = await headerOrder();
ok(defaultOrder[0].includes('三分投篮') && defaultOrder[defaultOrder.length - 1].includes('徽章'), '默认属性列顺序：三分投篮 … 徽章总数');
await page.locator('.col-order-item[data-col="speed"] button[aria-label^="上移"]').click();
let reordered = await headerOrder();
ok(reordered.findIndex((x) => x.includes('速度')) < reordered.findIndex((x) => x.includes('突破扣篮')), '「上移」按钮把速度移到突破扣篮之前，表格实时重排');
await page.locator('.col-order-item[data-col="badges"]').dragTo(page.locator('.col-order-item[data-col="team"]'));
await page.waitForTimeout(220);
reordered = await headerOrder();
fullOrder = await headerClassOrder();
ok(reordered[0].includes('徽章') && fullOrder.indexOf('badges') < fullOrder.indexOf('team'), '拖拽「徽章总数」到第一列后，表格徽章列排在首位');
await page.keyboard.press('Escape');
await page.reload({ waitUntil: 'networkidle' });
await waitRows(page, 528);
reordered = await headerOrder();
fullOrder = await headerClassOrder();
ok(reordered[0].includes('徽章') && reordered.findIndex((x) => x.includes('速度')) < reordered.findIndex((x) => x.includes('突破扣篮')) && fullOrder.indexOf('badges') < fullOrder.indexOf('team'), '刷新页面后自定义列顺序（含球队/位置）保持');
const storedCols = await page.evaluate(() => JSON.parse(localStorage.getItem('scout27.columns.v2') || '[]'));
ok(storedCols[0] === 'badges' && storedCols.includes('team') && storedCols.indexOf('speed') < storedCols.indexOf('driving_dunk'), 'localStorage scout27.columns.v2 以有序数组保存列顺序');
await page.locator('.toolbar-actions .btn', { hasText: '列设置' }).click();
await page.waitForSelector('.col-picker');
await page.locator('.col-picker .editor-reset').click();
await page.keyboard.press('Escape');
const resetOrder = await headerOrder();
const resetFull = await headerClassOrder();
ok(resetOrder[0].includes('三分投篮') && resetOrder[resetOrder.length - 1].includes('徽章') && resetFull.indexOf('team') < resetFull.indexOf('pos') && resetFull.indexOf('pos') < resetFull.indexOf('ovr'), '「恢复默认」同时恢复球队/位置/OVR 与属性列默认顺序');

// v1 旧列配置自动迁移：旧版本只有属性/徽章，球队/位置/OVR 从未隐藏，迁移时自动补到最前
await page.evaluate(() => {
  localStorage.removeItem('scout27.columns.v2');
  localStorage.setItem('scout27.columns.v1', JSON.stringify(['three_point_shot', 'badges']));
});
await page.reload({ waitUntil: 'networkidle' });
await waitRows(page, 528);
await page.waitForFunction(() => !!localStorage.getItem('scout27.columns.v2'));
const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem('scout27.columns.v2') || '[]'));
ok(migrated.join(',') === 'team,pos,ovr,three_point_shot,badges', '旧版 scout27.columns.v1 自动迁移为 v2：球队/位置/OVR 保留并排在旧列之前');
const migratedHeader = await headerClassOrder();
ok(migratedHeader.indexOf('team') < migratedHeader.indexOf('pos') && migratedHeader.indexOf('pos') < migratedHeader.indexOf('ovr') && migratedHeader.includes('attr') && migratedHeader.includes('badges'), '迁移后表格正确显示球队/位置/OVR 与旧属性/徽章列');
// 恢复默认，供后续测试使用
await page.locator('.toolbar-actions .btn', { hasText: '列设置' }).click();
await page.waitForSelector('.col-picker');
await page.locator('.col-picker .editor-reset').click();
await page.keyboard.press('Escape');
await page.waitForTimeout(120);

console.log('5.2 悬浮信息：姓名体测数据 & 徽章分档计数');
const hoverRow = page.locator('.players-table tbody tr').first();
await hoverRow.locator('.player-link').hover();
await page.waitForSelector('.player-hover-card');
const playerTip = await page.locator('.player-hover-card').innerText();
ok(playerTip.includes('维克托·文班亚马') && playerTip.includes('Victor Wembanyama'), '鼠标经过姓名显示球员中文名 + 英文名悬浮卡');
const vitals = await page.locator('.player-hover-card .player-hover-stat').evaluateAll((els) => Object.fromEntries(els.map((e) => [e.getAttribute('data-stat'), e.innerText.replace(/\s+/g, ' ').trim()])));
ok(vitals.height.includes('身高') && vitals.height.includes('224 cm') && vitals.height.includes(`7'4"`), '姓名悬浮卡显示身高：224 cm / 7\'4"');
ok(vitals.wingspan.includes('臂展') && vitals.wingspan.includes('244 cm') && vitals.wingspan.includes(`8'0"`), '姓名悬浮卡显示臂展：244 cm / 8\'0"');
ok(vitals.weight.includes('体重') && vitals.weight.includes('106 kg') && vitals.weight.includes('235lbs'), '姓名悬浮卡显示体重：106 kg / 235lbs');
await page.screenshot({ path: '/tmp/scout-hover-player.png' });
await page.mouse.move(500, 400);
await page.waitForTimeout(120);
ok((await page.locator('.player-hover-card').count()) === 0, '鼠标离开姓名后体测悬浮卡消失');
await hoverRow.locator('td.col-badges').hover();
await page.waitForSelector('.badge-hover-card');
const badgeTip = await page.locator('.badge-hover-card').innerText();
ok(badgeTip.includes('徽章分布') && badgeTip.includes('共 33 枚'), '鼠标经过徽章显示徽章分布悬浮卡与总数 33 枚');
const tierCounts = await page.locator('.badge-hover-card .badge-hover-row').evaluateAll((els) => Object.fromEntries(els.map((e) => [e.getAttribute('data-tier'), Number(e.querySelector('b')?.textContent || 0)])));
ok(tierCounts.legendary === 0 && tierCounts.hall_of_fame === 6 && tierCounts.gold === 9 && tierCounts.silver === 9 && tierCounts.bronze === 9 && tierCounts.total === 33, '徽章悬浮卡显示各等级具体个数：传奇 0 / 名人堂 6 / 金 9 / 银 9 / 铜 9 / 总计 33');
await page.screenshot({ path: '/tmp/scout-hover-badges.png' });
await page.mouse.move(500, 400);
await page.waitForTimeout(120);
ok((await page.locator('.badge-hover-card').count()) === 0, '鼠标离开徽章区域后分布悬浮卡消失');

console.log('6. 球员详情：概览 / 属性 / 徽章 / 热区');
const ps = page.getByPlaceholder('搜索球员：中文名 / English / 别名');
await ps.fill('wembanyama');
await waitRows(page, 1);
await page.locator('.players-table tbody tr').first().click();
await page.waitForSelector('.player-drawer');
ok((await page.locator('.hero-name').innerText()) === '维克托·文班亚马' && (await page.locator('.hero-name-en').innerText()) === 'Victor Wembanyama', '抽屉显示 中文名 维克托·文班亚马 + 英文名 Victor Wembanyama');
ok((await page.locator('.hero-alias').innerText()).includes('文班亚马'), '抽屉显示中文别名');
ok((await page.locator('.radar-svg').isVisible()) && (await page.locator('.cat-card').count()) === 6, '概览包含雷达图与 6 大类卡片');
await page.waitForTimeout(400);
await page.screenshot({ path: '/tmp/scout-detail-overview.png' });
await page.locator('.drawer-tab', { hasText: '属性' }).click();
ok((await page.locator('.detail-attr').count()) === 35, '属性页包含 35 项属性');
const attrPaneText = await page.locator('.drawer-body').innerText();
ok(attrPaneText.includes('三分投篮') && attrPaneText.includes('Three-Point Shot') && attrPaneText.includes('突破扣篮') && attrPaneText.includes('Driving Dunk'), '属性使用 中文 / English 双语名称');
await page.screenshot({ path: '/tmp/scout-detail-attrs.png' });
await page.locator('.drawer-tab', { hasText: '徽章' }).click();
ok((await page.locator('.badge-detail-card').count()) === wemby.badges.length, `徽章页列出 ${wemby.badges.length} 条徽章记录`);
const badgePaneText = await page.locator('.drawer-body').innerText();
ok(/[\u4e00-\u9fff]/.test(badgePaneText) && badgePaneText.toLowerCase().includes('legendary'), '徽章名称/说明中文展示且保留英文等级');
await page.screenshot({ path: '/tmp/scout-detail-badges.png' });
await page.locator('.drawer-tab', { hasText: '热区' }).click();
ok((await page.locator('.hz-zone').count()) === 14 && (await page.locator('.court-svg').isVisible()), '热区页显示 14 区域半场图');
await page.screenshot({ path: '/tmp/scout-detail-hotzones.png' });
await page.locator('.player-drawer .close-btn').click();
ok(!(await page.locator('.player-drawer').isVisible()), '详情抽屉可关闭');

console.log('7. 收藏');
await waitRows(page, 1);
await page.locator('.players-table tbody tr .star-btn').click();
ok((await page.locator('.players-table tbody tr .star-btn').getAttribute('class')).includes('active'), '收藏按钮点亮');
await ps.fill('');
await waitRows(page, 528);
await page.locator('.fav-toggle').click();
await waitRows(page, 1);
ok((await page.locator('.players-table tbody tr').innerText()).includes('Victor Wembanyama'), '仅看收藏只显示已收藏球员');
await page.locator('.fav-toggle').click();
await page.locator('.players-table tbody tr .star-btn').first().click();
await waitRows(page, 528);

console.log('8. 对比（最多 4 人）');
for (let i = 0; i < 5; i++) await page.locator('.players-table tbody tr .cmp-btn').nth(i).click();
await page.waitForTimeout(150);
ok((await page.locator('.toolbar-actions .btn', { hasText: '对比' }).innerText()).includes('4'), '对比最多保留 4 人');
ok((await page.locator('.toast').innerText()).includes('最多同时对比 4 位球员'), '尝试加入第 5 人给出提示');
await page.locator('.toolbar-actions .btn', { hasText: '对比' }).click();
await page.waitForSelector('.compare-modal');
ok((await page.locator('.cmp-player-head').count()) === 4, '对比弹窗显示 4 位球员');
ok((await page.locator('.cmp-cell.best').count()) > 0, '对比表格高亮更优数值');
await page.screenshot({ path: '/tmp/scout-compare.png' });
await page.locator('.compare-head-actions .btn', { hasText: '清空对比' }).click();
ok((await page.locator('.compare-modal').count()) === 0, '清空对比后弹窗关闭');

console.log('9. 导出 CSV 已移除');
ok((await page.locator('.toolbar-actions .btn', { hasText: '导出 CSV' }).count()) === 0 && !(await page.locator('.main-panel').innerText()).includes('导出 CSV'), '球员库工具栏与主区域不再出现导出 CSV');
ok((await page.locator('.toolbar-actions .btn', { hasText: '导出' }).count()) === 0, '球员库工具栏不提供其它导出入口（阵容/收藏夹导出仍保留）');

console.log('9.1 主题切换：默认白天 / 夜间模式 / 持久化');
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
await page.waitForSelector('.players-table tbody tr');
const lightState = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, colorScheme: getComputedStyle(document.documentElement).colorScheme, bg: getComputedStyle(document.body).backgroundColor, header: getComputedStyle(document.querySelector('.app-header')).backgroundColor }));
ok(lightState.theme === 'light' && lightState.colorScheme === 'light', '默认主题为白天模式（data-theme=light / color-scheme=light）');
ok(lightState.bg === 'rgb(243, 246, 251)' && lightState.header.includes('255, 255, 255'), '白天模式使用浅色页面背景与白色页头');
ok((await page.locator('.theme-toggle').isVisible()) && (await page.locator('.theme-toggle').innerText()).includes('夜间模式'), '页头显示主题切换按钮（当前白天 → 夜间模式）');
await page.screenshot({ path: '/tmp/scout-light-home.png' });
await page.locator('.theme-toggle').click();
await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
await page.waitForTimeout(250);
const darkState = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, colorScheme: getComputedStyle(document.documentElement).colorScheme, bg: getComputedStyle(document.body).backgroundColor, header: getComputedStyle(document.querySelector('.app-header')).backgroundColor, stored: localStorage.getItem('scout27.theme.v1') }));
ok(darkState.theme === 'dark' && darkState.colorScheme === 'dark' && darkState.stored === 'dark', '点击后切换到夜间模式并写入 localStorage（scout27.theme.v1=dark）');
ok(darkState.bg === 'rgb(7, 12, 21)' && darkState.header.includes('7, 12, 21'), '夜间模式恢复深色页面与页头');
ok((await page.locator('.theme-toggle').innerText()).includes('白天模式'), '夜间模式下按钮提示切回白天模式');
await page.screenshot({ path: '/tmp/scout-dark-home.png' });
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('.players-table tbody tr');
ok((await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark', '刷新后保持夜间模式（localStorage 持久化）');
await page.locator('.theme-toggle').click();
await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
ok((await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, stored: localStorage.getItem('scout27.theme.v1') }))).stored === 'light', '切回白天模式并持久化为 light');

console.log('10. 评分不可用历史版本优雅展示');
await page.goto('http://127.0.0.1:4173/?p=charles-barkley-all-time-phoenix-suns', { waitUntil: 'networkidle' });
await page.waitForSelector('.player-drawer');
ok((await page.locator('.unavailable-note').first().innerText()).includes('未公布综合评分'), '无评分历史版本展示说明');
ok((await page.locator('.ovr-unavailable').isVisible()), '无评分显示 “评分未公布” 而非错误');
await page.locator('.player-drawer .close-btn').click();

console.log('11. 移动端');
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForSelector('.players-table tbody tr');
await page.waitForTimeout(200);
ok(await page.locator('.mobile-filter-btn').isVisible(), '移动端显示「筛选」按钮');
ok(await page.locator('.theme-toggle').isVisible() && (await page.locator('.theme-toggle').boundingBox())?.width >= 30, '移动端页头保留主题切换按钮');
ok(!(await page.locator('.sidebar').evaluate((el) => el.classList.contains('mobile-open'))), '移动端筛选栏默认收起');
const viewportMeta = await page.locator('meta[name="viewport"]').getAttribute('content');
ok(viewportMeta.includes('maximum-scale=1.0') && viewportMeta.includes('user-scalable=no'), '移动端 viewport 禁止页面缩放（maximum-scale=1, user-scalable=no）');
ok((await page.evaluate(() => getComputedStyle(document.documentElement).touchAction)).includes('manipulation'), '移动端根文档启用 touch-action: manipulation 防双击放大');
ok((await page.locator('.search-box input').first().evaluate((el) => getComputedStyle(el).fontSize)) === '16px', '移动端输入框字号 16px，避免 iOS 聚焦自动放大页面');
ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '移动端页面宽度不超出视口（无横向撑大）');
await page.screenshot({ path: '/tmp/scout-mobile.png' });

console.log('11.0 移动端表格固定表头');
const mobileScroll = await page.evaluate(() => {
  const shell = document.querySelector('.table-shell');
  const th = document.querySelector('.players-table thead th.col-player');
  const sorted = document.querySelector('.players-table thead th.sorted');
  const sr = shell.getBoundingClientRect();
  const tr = th.getBoundingClientRect();
  return { scrollH: shell.scrollHeight, clientH: shell.clientHeight, shellTop: sr.top, thTop: tr.top, position: getComputedStyle(th).position, sortedBg: getComputedStyle(sorted).backgroundColor };
});
ok(mobileScroll.scrollH > mobileScroll.clientH + 500 && mobileScroll.position === 'sticky', '移动端表格内部可纵向滚动且表头为 position: sticky');
ok(!mobileScroll.sortedBg.startsWith('rgba'), `移动端吸顶排序列使用不透明背景（${mobileScroll.sortedBg}）`);
await page.locator('.table-shell').evaluate((el) => { el.scrollTop = 420; });
await page.waitForTimeout(200);
const stickyState = await page.evaluate(() => {
  const shell = document.querySelector('.table-shell');
  const ths = [...document.querySelectorAll('.players-table thead th')].filter((e) => getComputedStyle(e).display !== 'none');
  const sr = shell.getBoundingClientRect();
  const tops = ths.map((e) => e.getBoundingClientRect().top);
  return { scrollTop: shell.scrollTop, shellTop: sr.top, maxDelta: Math.max(...tops.map((t) => Math.abs(t - sr.top - 1))) };
});
ok(stickyState.scrollTop >= 400 && stickyState.maxDelta <= 1.5, '移动端向下滚动 420px 后，全部可见表头仍固定在表格顶部');
await page.screenshot({ path: '/tmp/scout-mobile-sticky.png' });
await page.locator('.table-shell').evaluate((el) => { el.scrollTop = 0; el.scrollLeft = 0; });
await page.waitForTimeout(120);

console.log('11.1 移动端列设置底部抽屉');
await page.locator('.toolbar-actions .btn', { hasText: '列设置' }).click();
await page.waitForSelector('.col-picker');
await page.waitForTimeout(380);
const cpBox = await page.locator('.col-picker').boundingBox();
ok(!!cpBox && Math.abs(cpBox.width - 390) < 1 && Math.abs(cpBox.x) < 1 && Math.abs((cpBox.y + cpBox.height) - 844) < 1, '移动端列设置为全宽底部抽屉并贴合视口底部');
ok(await page.locator('.col-picker-backdrop').isVisible(), '移动端列设置带遮罩层');
ok(await page.locator('.col-picker-grabber').isVisible(), '移动端列设置显示顶部拖动手柄');
ok(await page.locator('.col-picker-foot').isVisible(), '移动端列设置显示底部已选数量与完成按钮');
ok((await page.locator('.col-order-item').count()) === 10 && (await page.locator('.col-order-item').first().boundingBox())?.height >= 44, '移动端列设置显示可触控排序列表（每项 ≥44px，10 个已显示列含球队/位置）');
const cbSize = await page.locator('.col-picker-list .checkbox-ui').first().evaluate((el) => el.getBoundingClientRect().width);
const rowHeight = await page.locator('.col-picker-list .col-check').first().evaluate((el) => el.getBoundingClientRect().height);
ok(cbSize >= 21 && rowHeight >= 44, '移动端列设置复选框 22px、选项触控高度 ≥44px');
await page.screenshot({ path: '/tmp/scout-mobile-columns.png' });
await page.locator('.col-picker-foot .btn', { hasText: '完成' }).click();
await page.waitForSelector('.col-picker', { state: 'detached' });
ok((await page.locator('.col-picker-backdrop').count()) === 0, '点击完成后关闭列设置抽屉与遮罩');
await page.locator('.mobile-filter-btn').click();
await page.waitForTimeout(350);
ok(await page.locator('.sidebar').evaluate((el) => el.classList.contains('mobile-open')), '点击后筛选抽屉打开');
await page.screenshot({ path: '/tmp/scout-mobile-filters.png' });
await page.locator('.sidebar-mobile-foot .btn').click();
await page.waitForTimeout(350);
ok(!(await page.locator('.sidebar').evaluate((el) => el.classList.contains('mobile-open'))), '点击「查看 N 位球员」关闭筛选抽屉');
await page.locator('.players-table tbody tr').first().click();
await page.waitForSelector('.player-drawer');
const drawerBox = await page.locator('.player-drawer').boundingBox();
ok(drawerBox && drawerBox.width >= 380, '移动端详情抽屉全宽显示');
await page.waitForTimeout(400);
await page.screenshot({ path: '/tmp/scout-mobile-detail.png' });

ok(browserErrors.length === 0, '浏览器无 console error / pageerror / 请求失败：' + JSON.stringify(browserErrors));

fs.writeFileSync('/tmp/scout-e2e-result.json', JSON.stringify({ checks, browserErrors, counts: count }, null, 2));
console.log(`\nALL PASSED (${checks.length} assertions)`);
await browser.close();
