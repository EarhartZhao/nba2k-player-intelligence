import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import {
  fetchDatasetFromNetwork, readCachedDataset, refreshCacheInBackground, writeCachedDataset,
} from './dataCache';
import type { Dataset } from './types';
import './index.css';

// Theme: light ("白天模式") is the default; users can switch to dark and the choice persists.
try {
  const savedTheme = localStorage.getItem('scout27.theme.v1');
  document.documentElement.dataset.theme = savedTheme === 'dark' ? 'dark' : 'light';
} catch { document.documentElement.dataset.theme = 'light'; }

// Mobile: prevent pinch-zoom, double-tap zoom and multi-touch page scaling.
const blockGesture = (e: Event) => e.preventDefault();
for (const evt of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(evt, blockGesture, { passive: false });
}
document.addEventListener('touchmove', (e: TouchEvent) => {
  if (e.touches.length > 1) e.preventDefault();
}, { passive: false });
document.addEventListener('dblclick', (e: MouseEvent) => {
  if (window.matchMedia('(pointer: coarse)').matches) e.preventDefault();
}, { passive: false });

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
const nextPaint = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const BOOT_MIN_MS = 780;

function setBoot(percent: number, label: string, detail: string, tag = 'LOADING') {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  const setText = (id: string, text: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  setText('boot-label', label);
  setText('boot-detail', detail);
  setText('boot-percent', `${p}%`);
  setText('boot-timing', tag);
  const fill = document.getElementById('boot-fill');
  if (fill) fill.style.width = `${p}%`;
  const track = document.getElementById('boot-track');
  if (track) track.setAttribute('aria-valuenow', String(p));
}

function showBootError(error: unknown) {
  const splash = document.getElementById('boot-splash');
  const message = error instanceof Error ? error.message : String(error);
  if (splash) splash.classList.add('is-error');
  setBoot(100, '数据加载失败', '', 'ERROR');
  setText('boot-error', `无法载入球员数据：${message}。请确认 data/nba2k27.json 可访问后重试。`);
  const track = document.getElementById('boot-track');
  if (track) track.setAttribute('aria-valuetext', '加载失败');
}

function setText(id: string, text: string) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function formatCount(n: number) {
  return n.toLocaleString('en-US');
}

async function boot() {
  const rootEl = document.getElementById('root');
  if (!rootEl) return;
  const started = performance.now();
  try {
    setBoot(5, '启动球探引擎', '正在准备界面与本地存储…', 'BOOT');
    await nextPaint();
    let data: Dataset;
    let cacheHit = false;

    setBoot(13, '检查本地缓存', '正在查找已保存的球员数组…', 'INDEXEDDB');
    const cached = await readCachedDataset();
    if (cached) {
      cacheHit = true;
      const count = formatCount(cached.data.players.length);
      setBoot(40, '读取本地缓存', `已恢复 ${count} 个球员版本 · 快照 ${cached.data.meta.snapshot}`, 'LOCAL CACHE');
      await sleep(230);
      setBoot(66, '加载界面资源', '样式、图标与字体准备中…', 'ASSETS');
      await Promise.allSettled([document.fonts ? document.fonts.ready : Promise.resolve()]);
      await sleep(140);
      setBoot(88, '整理球探数据', '校验筛选器、徽章与阵容索引…', 'READYING');
      await sleep(150);
      data = cached.data;
    } else {
      setBoot(20, '下载球员数据', '首次访问，正在获取完整数据集…', 'NETWORK');
      data = await fetchDatasetFromNetwork((ratio, received) => {
        const pct = 20 + Math.round(ratio * 54);
        setBoot(pct, '下载球员数据', `已接收 ${(received / 1024 / 1024).toFixed(2)} MB · 共约 3.1 MB`, 'NETWORK');
      });
      setBoot(78, '解析球员数据', `已读取 ${formatCount(data.players.length)} 个球员版本 · ${Object.keys(data.meta.badges).length} 枚徽章`, 'PARSED');
      await sleep(130);
      setBoot(85, '写入本地缓存', '正在把球员数组持久化到浏览器本地存储…', 'INDEXEDDB');
      const saved = await writeCachedDataset(data);
      setBoot(90, saved ? '本地缓存已就绪' : '整理界面资源', saved ? `已缓存 ${formatCount(data.players.length)} 个球员版本，下次可离线读取` : '当前浏览器无法写入本地存储，仍可正常使用', saved ? 'CACHED' : 'ASSETS');
      await Promise.allSettled([document.fonts ? document.fonts.ready : Promise.resolve()]);
    }

    setBoot(95, '准备进入工作台', '全部资源已就绪，正在构建界面…', 'READY');
    const remaining = BOOT_MIN_MS - (performance.now() - started);
    if (remaining > 0) await sleep(remaining);
    setBoot(100, '全部就绪', `${formatCount(data.players.length)} 个球员版本 · ${cacheHit ? '本地缓存命中' : '已下载并缓存'}`, 'READY');
    await sleep(130);
    await nextPaint();

    createRoot(rootEl).render(
      <StrictMode>
        <App data={data} />
      </StrictMode>,
    );
    // Cache-first boot already has a usable page; quietly refresh the local cache for the next visit.
    if (cacheHit) void refreshCacheInBackground();
  } catch (error) {
    showBootError(error);
  }
}

void boot();
