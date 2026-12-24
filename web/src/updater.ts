import { fetchDatasetFromNetwork, writeCachedDataset } from './dataCache';

export const APP_VERSION = __APP_VERSION__;
export const APP_BUILD_ID = __APP_BUILD_ID__;
export const CURRENT_VERSION_INFO = {
  version: __APP_VERSION__,
  frontendVersion: __APP_FRONTEND_VERSION__,
  dataVersion: __APP_DATA_VERSION__,
  frontendHash: __APP_FRONTEND_HASH__,
  dataHash: __APP_DATA_HASH__,
  buildId: __APP_BUILD_ID__,
} as const;

export interface VersionManifest {
  version: string;
  frontendVersion?: string;
  dataVersion?: string;
  frontendHash?: string;
  dataHash?: string;
  buildId?: string;
  builtAt?: string;
  updatedAt?: string;
  notes?: string;
}

export interface UpdateDetection {
  available: boolean;
  reasons: string[];
  frontendChanged: boolean;
  dataChanged: boolean;
}

export interface UpdateProgress {
  percent: number;
  label: string;
}

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export function evaluateUpdate(remote: VersionManifest | null | undefined): UpdateDetection {
  if (!remote || typeof remote.version !== 'string' || !remote.version.trim()) {
    return { available: false, reasons: [], frontendChanged: false, dataChanged: false };
  }
  const versionChanged = remote.version !== CURRENT_VERSION_INFO.version;
  const frontendChanged =
    versionChanged ||
    (!!remote.frontendVersion && remote.frontendVersion !== CURRENT_VERSION_INFO.frontendVersion) ||
    (!!remote.frontendHash && remote.frontendHash !== CURRENT_VERSION_INFO.frontendHash);
  const dataChanged =
    (!!remote.dataVersion && remote.dataVersion !== CURRENT_VERSION_INFO.dataVersion) ||
    (!!remote.dataHash && remote.dataHash !== CURRENT_VERSION_INFO.dataHash);
  const buildChanged = !!remote.buildId && remote.buildId !== CURRENT_VERSION_INFO.buildId;
  const reasons: string[] = [];
  if (frontendChanged) reasons.push('前端更新');
  if (dataChanged) reasons.push('数据更新');
  if (!frontendChanged && !dataChanged && (versionChanged || buildChanged)) reasons.push('版本更新');
  return { available: frontendChanged || dataChanged || versionChanged || buildChanged, reasons, frontendChanged, dataChanged };
}

export async function fetchLatestManifest(): Promise<VersionManifest> {
  const url = new URL(`${import.meta.env.BASE_URL}version.json`, window.location.href);
  url.searchParams.set('_t', String(Date.now()));
  const res = await fetch(url.toString(), { cache: 'no-store', headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`版本清单获取失败：HTTP ${res.status}`);
  let manifest: unknown;
  try { manifest = await res.json(); } catch { throw new Error('版本清单格式异常'); }
  if (!manifest || typeof manifest !== 'object' || typeof (manifest as VersionManifest).version !== 'string') {
    throw new Error('版本清单缺少 version 字段');
  }
  return manifest as VersionManifest;
}

async function prefetchLatestFrontend(buildId: string, onProgress?: (percent: number) => void): Promise<string> {
  // Fetch a fresh copy of the entry HTML and the hashed JS/CSS assets it references.
  const pageUrl = new URL(window.location.href);
  pageUrl.searchParams.set('__update', buildId);
  pageUrl.searchParams.set('_t', String(Date.now()));
  const indexUrl = new URL(`${import.meta.env.BASE_URL}index.html`, window.location.href);
  indexUrl.searchParams.set('__update', buildId);
  indexUrl.searchParams.set('_t', String(Date.now()));
  onProgress?.(0);
  const htmlRes = await fetch(indexUrl.toString(), { cache: 'no-store', headers: { Accept: 'text/html' } });
  if (!htmlRes.ok) throw new Error(`前端页面获取失败：HTTP ${htmlRes.status}`);
  const html = await htmlRes.text();
  if (!html.includes('id="root"') || !/<script[^>]+type="module"/.test(html)) {
    throw new Error('前端页面内容异常，已取消更新');
  }
  const refs = Array.from(html.matchAll(/(?:src|href)="([^"]+)"/g))
    .map((m) => m[1])
    .filter((ref) => /\.(?:js|css)(?:\?|$)/.test(ref));
  if (refs.length === 0) throw new Error('前端页面未引用可更新资源');
  let done = 0;
  await Promise.all(refs.map(async (ref) => {
    const assetUrl = new URL(ref, indexUrl);
    const r = await fetch(assetUrl.toString(), { cache: 'reload' });
    if (!r.ok) throw new Error(`前端资源获取失败：${assetUrl.pathname}（HTTP ${r.status}）`);
    await r.text();
    done += 1;
    onProgress?.(done / refs.length);
  }));
  return pageUrl.toString();
}

/**
 * Fetch the latest frontend (entry HTML + hashed assets) and latest players array,
 * persist the new data first, then reload into the new build.
 */
export async function applyUpdate(
  manifest: VersionManifest,
  onProgress: (progress: UpdateProgress) => void,
): Promise<void> {
  onProgress({ percent: 5, label: '确认最新版本信息…' });
  const latest = await fetchLatestManifest();
  const detection = evaluateUpdate(latest);
  if (detection.available) manifest = latest;

  onProgress({ percent: 12, label: '下载最新球员数据…' });
  const latestData = await fetchDatasetFromNetwork((ratio) => {
    onProgress({ percent: 12 + Math.round(ratio * 42), label: `下载最新球员数据 ${(ratio * 100).toFixed(0)}%` });
  }, true);

  onProgress({ percent: 58, label: '写入最新数据到本地缓存…' });
  const cached = await writeCachedDataset(latestData);
  await sleep(120);

  onProgress({ percent: 66, label: '获取最新前端页面与资源…' });
  const nextUrl = await prefetchLatestFrontend(manifest.buildId || `${manifest.version}-${Date.now()}`, (ratio) => {
    onProgress({ percent: 66 + Math.round(ratio * 27), label: `下载最新前端资源 ${(ratio * 100).toFixed(0)}%` });
  });

  onProgress({ percent: 96, label: cached ? '前端与数据均已就绪，准备切换…' : '前端与数据已就绪，正在切换…' });
  await sleep(280);
  onProgress({ percent: 100, label: `更新完成，正在加载 v${manifest.version}…` });
  await sleep(180);
  // Hash-named assets are new URLs; the unique query also forces a fresh entry document.
  window.location.replace(nextUrl);
}
