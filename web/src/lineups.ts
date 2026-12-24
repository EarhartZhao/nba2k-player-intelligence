import type { Player } from './types';

export type TierKey = '90' | '80' | '70';
export interface TierDef {
  key: TierKey;
  zh: string;
  range: string;
  en: string;
  min: number;
  max: number;
  defaultTarget: number;
}
export const TIER_DEFS: TierDef[] = [
  { key: '90', zh: '90分档', range: '90–99', en: '90–99 TIER', min: 90, max: 99, defaultTarget: 95 },
  { key: '80', zh: '80分档', range: '80–89', en: '80–89 TIER', min: 80, max: 89, defaultTarget: 85 },
  { key: '70', zh: '70分档', range: '70–79', en: '70–79 TIER', min: 70, max: 79, defaultTarget: 75 },
];
export const DEFAULT_TARGETS: Record<TierKey, number> = { '90': 95, '80': 85, '70': 75 };
export const DEFAULT_LINEUP_CAPACITY = 10;
export const LINEUP_FORMAT = 'SCOUT27-LINEUP';
export const LINEUP_FORMAT_VERSION = '1';
export const FAVORITES_FORMAT = 'SCOUT27-FAV';
export const FAVORITES_FORMAT_VERSION = '1';

export interface Lineup {
  id: string;
  name: string;
  capacity: number;
  targets: Record<TierKey, number>;
  playerIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface TierStat extends TierDef {
  target: number;
  players: Player[];
  count: number;
  avg: number | null;
  diff: number | null;
  over: boolean;
}

export interface LineupStats {
  roster: Player[];
  missingIds: string[];
  tierStats: TierStat[];
  other: Player[];
  unrated: Player[];
  ratedCount: number;
  avg: number | null;
  overTiers: TierStat[];
  overCount: number;
  capacityOver: boolean;
  capacity: number;
  count: number;
}

export function newLineupId(): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return `lu_${crypto.randomUUID()}`;
  } catch { /* fallback */ }
  return `lu_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createLineup(opts: { name: string; capacity?: number; targets?: Partial<Record<TierKey, number>>; playerIds?: string[] }): Lineup {
  const now = new Date().toISOString();
  return {
    id: newLineupId(),
    name: opts.name.trim() || '未命名阵容',
    capacity: opts.capacity ?? DEFAULT_LINEUP_CAPACITY,
    targets: { ...DEFAULT_TARGETS, ...(opts.targets ?? {}) },
    playerIds: [...new Set(opts.playerIds ?? [])],
    createdAt: now,
    updatedAt: now,
  };
}

export function tierForOvr(ovr: number | null): TierKey | 'other' | 'unrated' {
  if (ovr == null) return 'unrated';
  if (ovr >= 90) return '90';
  if (ovr >= 80) return '80';
  if (ovr >= 70) return '70';
  return 'other';
}

export function computeLineupStats(lineup: Lineup, byId: Map<string, Player>): LineupStats {
  const roster: Player[] = [];
  const missingIds: string[] = [];
  for (const id of lineup.playerIds) {
    const p = byId.get(id);
    if (p) roster.push(p);
    else missingIds.push(id);
  }
  const buckets: Record<TierKey, Player[]> = { '90': [], '80': [], '70': [] };
  const other: Player[] = [];
  const unrated: Player[] = [];
  for (const p of roster) {
    const t = tierForOvr(p.ovr);
    if (t === 'unrated') unrated.push(p);
    else if (t === 'other') other.push(p);
    else buckets[t].push(p);
  }
  const tierStats: TierStat[] = TIER_DEFS.map((def) => {
    const players = buckets[def.key];
    const count = players.length;
    const avg = count ? players.reduce((s, p) => s + (p.ovr ?? 0), 0) / count : null;
    const target = lineup.targets[def.key];
    const diff = avg == null ? null : avg - target;
    const over = avg != null && avg > target + 1e-9;
    return { ...def, target, players, count, avg, diff, over };
  });
  const overTiers = tierStats.filter((t) => t.over);
  const ratedPlayers = roster.filter((p) => p.ovr != null);
  const avg = ratedPlayers.length ? ratedPlayers.reduce((s, p) => s + (p.ovr ?? 0), 0) / ratedPlayers.length : null;
  return {
    roster,
    missingIds,
    tierStats,
    other,
    unrated,
    ratedCount: ratedPlayers.length,
    avg,
    overTiers,
    overCount: overTiers.length,
    capacityOver: roster.length > lineup.capacity,
    capacity: lineup.capacity,
    count: roster.length,
  };
}

export function formatNum(n: number | null, digits = 1): string {
  if (n == null) return '—';
  return Number.isInteger(n) ? String(n) : n.toFixed(digits);
}

export function clampTarget(key: TierKey, value: number): number {
  const def = TIER_DEFS.find((d) => d.key === key)!;
  if (!Number.isFinite(value)) return def.defaultTarget;
  return Math.min(def.max, Math.max(def.min, Math.round(value * 10) / 10));
}

/** Export a lineup to a deterministic pipe-joined string (player ids are fixed slug ids). */
export function encodeLineup(lineup: Lineup): string {
  return [
    LINEUP_FORMAT,
    LINEUP_FORMAT_VERSION,
    encodeURIComponent(lineup.name),
    String(lineup.capacity),
    String(lineup.targets['90']),
    String(lineup.targets['80']),
    String(lineup.targets['70']),
    lineup.playerIds.join(','),
  ].join('|');
}

export interface LineupDraft {
  name: string;
  capacity: number;
  targets: Record<TierKey, number>;
  playerIds: string[];
  unknownIds: string[];
  duplicateIds: string[];
}
export interface ParseLineupResult {
  ok: boolean;
  error?: string;
  raw?: string;
  draft?: LineupDraft;
}

function splitIds(raw: string, validIds: Set<string>): { ids: string[]; unknown: string[]; duplicates: string[] } {
  const ids: string[] = [];
  const unknown: string[] = [];
  const duplicates: string[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const id = part.trim();
    if (!id) continue;
    if (seen.has(id)) {
      duplicates.push(id);
      continue;
    }
    seen.add(id);
    if (!validIds.has(id)) {
      unknown.push(id);
      continue;
    }
    ids.push(id);
  }
  return { ids, unknown, duplicates };
}

export function parseLineupCode(code: string, validIds: Set<string>): ParseLineupResult {
  const raw = code.trim().replace(/^\ufeff/, '');
  if (!raw) return { ok: false, error: '内容为空，请粘贴阵容导出字符串。' };
  if (raw.includes('\n')) return { ok: false, error: '这里只能解析单个阵容字符串；批量导入请粘贴多行代码。' };
  const parts = raw.split('|');
  if (parts.length !== 8) return { ok: false, error: `格式错误：需要 8 段以 | 分隔的字段，实际为 ${parts.length} 段。` };
  const [prefix, version, encName, rawCap, rawT90, rawT80, rawT70, rawIds] = parts;
  if (prefix !== LINEUP_FORMAT) return { ok: false, error: `格式错误：应以 ${LINEUP_FORMAT} 开头。` };
  if (version !== LINEUP_FORMAT_VERSION) return { ok: false, error: `版本不支持：当前只支持版本 ${LINEUP_FORMAT_VERSION}。` };
  let name: string;
  try {
    name = decodeURIComponent(encName).trim();
  } catch {
    return { ok: false, error: '阵容名称编码无效。' };
  }
  if (!name) return { ok: false, error: '阵容名称不能为空。' };
  name = name.slice(0, 60);
  const capNum = Number(rawCap);
  if (!Number.isInteger(capNum) || capNum < 1 || capNum > 99) return { ok: false, error: '人数必须是 1–99 的整数。' };
  const targets: Record<TierKey, number> = { '90': 95, '80': 85, '70': 75 };
  const rawTargets: [TierKey, string][] = [['90', rawT90], ['80', rawT80], ['70', rawT70]];
  for (const [key, rawTarget] of rawTargets) {
    const v = Number(rawTarget);
    const def = TIER_DEFS.find((d) => d.key === key)!;
    if (!Number.isFinite(v) || v < def.min - 1e-9 || v > def.max + 1e-9) {
      return { ok: false, error: `${def.zh}目标平均分需在 ${def.min}–${def.max} 之间，收到“${rawTarget}”。` };
    }
    targets[key] = Math.round(v * 10) / 10;
  }
  const { ids, unknown, duplicates } = splitIds(rawIds, validIds);
  return { ok: true, draft: { name, capacity: capNum, targets, playerIds: ids, unknownIds: unknown, duplicateIds: duplicates } };
}

export function parseLineupCodes(text: string, validIds: Set<string>): ParseLineupResult[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [{ ok: false, error: '内容为空，请粘贴阵容导出字符串。' }];
  return lines.map((line) => ({ ...parseLineupCode(line, validIds), raw: line }));
}

export function encodeAllLineups(lineups: Lineup[]): string {
  return lineups.map(encodeLineup).join('\n');
}

export function encodeFavorites(ids: string[]): string {
  return [FAVORITES_FORMAT, FAVORITES_FORMAT_VERSION, ids.join(',')].join('|');
}

export interface ParseFavoritesResult {
  ok: boolean;
  error?: string;
  ids: string[];
  unknownIds: string[];
  duplicateIds: string[];
}
export function parseFavoritesCode(code: string, validIds: Set<string>): ParseFavoritesResult {
  const raw = code.trim().replace(/^\ufeff/, '');
  const fail = (error: string): ParseFavoritesResult => ({ ok: false, error, ids: [], unknownIds: [], duplicateIds: [] });
  if (!raw) return fail('内容为空，请粘贴收藏夹导出字符串。');
  const parts = raw.split('|');
  if (parts.length !== 3) return fail(`格式错误：收藏夹字符串应为 3 段（${FAVORITES_FORMAT}|${FAVORITES_FORMAT_VERSION}|球员id列表），实际为 ${parts.length} 段。`);
  if (parts[0] !== FAVORITES_FORMAT) return fail(`格式错误：应以 ${FAVORITES_FORMAT} 开头。`);
  if (parts[1] !== FAVORITES_FORMAT_VERSION) return fail(`版本不支持：当前只支持版本 ${FAVORITES_FORMAT_VERSION}。`);
  const { ids, unknown, duplicates } = splitIds(parts[2], validIds);
  return { ok: true, ids, unknownIds: unknown, duplicateIds: duplicates };
}
