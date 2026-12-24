import type { BadgeCond, Dataset, FiltersState, Meta, Player, Range, SortState, TeamOption } from './types';

export type BadgeIndex = Map<string, Map<string, number>>;

export function makeDefaultFilters(meta: Meta): FiltersState {
  const b = meta.bounds;
  return {
    scopes: ['current'],
    query: '',
    team: '',
    positions: [],
    ovr: [...b.overall] as Range,
    attrs: {},
    badges: [],
    badgeLogic: 'and',
    height: [...b.heightCm] as Range,
    weight: [...b.weightKg] as Range,
    wingspan: [...b.wingspanCm] as Range,
    years: [...b.yearsInLeague] as Range,
    favoritesOnly: false,
  };
}

export const DEFAULT_SORT: SortState = { key: 'overall', dir: 'desc' };

export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’‘']/g, '')
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
}

/** Fuzzy search: case/accent/punctuation-insensitive substring matching (e.g. "threepoint" matches "Three-Point Shot"). */
export function fuzzyIncludes(haystack: string, query: string): boolean {
  const q = normalizeText(query);
  if (!q) return true;
  const h = normalizeText(haystack);
  if (!h) return false;
  return h.includes(q);
}

export function fuzzyMatchAny(texts: (string | null | undefined)[], query: string): boolean {
  const tokens = query.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  return tokens.every((token) => texts.some((t) => t && fuzzyIncludes(t, token)));
}

/** Bilingual substring search used for attribute / badge / column pickers.
 *  Every token must appear (after normalization) inside at least one field; no loose subsequence matching. */
export function textMatchesAny(texts: (string | null | undefined)[], query: string): boolean {
  const tokens = query.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  return tokens.every((token) => {
    const q = normalizeText(token);
    return !q || texts.some((t) => t && normalizeText(t).includes(q));
  });
}

export function isRangeActive(r: Range, bounds: Range): boolean {
  return r[0] > bounds[0] || r[1] < bounds[1];
}

export function rangeLabel(r: Range, bounds: Range, fmt: (n: number) => string = String): string | null {
  if (!isRangeActive(r, bounds)) return null;
  const loActive = r[0] > bounds[0];
  const hiActive = r[1] < bounds[1];
  if (loActive && !hiActive) return `≥ ${fmt(r[0])}`;
  if (!loActive && hiActive) return `≤ ${fmt(r[1])}`;
  return `${fmt(r[0])} – ${fmt(r[1])}`;
}

export function buildBadgeIndex(players: Player[]): BadgeIndex {
  const idx: BadgeIndex = new Map();
  for (const p of players) {
    const m = new Map<string, number>();
    for (const [name, rank] of p.badges) {
      const prev = m.get(name) ?? 0;
      if (rank > prev) m.set(name, rank);
    }
    idx.set(p.key, m);
  }
  return idx;
}

export function matchesPlayerQuery(p: Player, query: string, meta: Meta): boolean {
  if (!query.trim()) return true;
  const aliases = meta.aliases[p.name] ?? [];
  const posTexts = p.pos.flatMap((code) => {
    const d = meta.positions[code];
    return d ? [d.zh, d.short, d.en, code] : [code];
  });
  return fuzzyMatchAny([p.name, p.nameZh, ...aliases, p.teamZh, p.teamEn, ...posTexts], query);
}

export function filterPlayers(
  players: Player[],
  f: FiltersState,
  meta: Meta,
  badgeIndex: BadgeIndex,
  favorites: Set<string>,
): Player[] {
  const attrIdx = new Map(meta.attrOrder.map((k, i) => [k, i]));
  const activeAttrs: [number, Range][] = [];
  for (const [key, r] of Object.entries(f.attrs)) {
    const bounds = meta.bounds.attrs[key];
    if (bounds && isRangeActive(r, bounds) && attrIdx.has(key)) activeAttrs.push([attrIdx.get(key)!, r]);
  }
  const ovrActive = isRangeActive(f.ovr, meta.bounds.overall);
  const hActive = isRangeActive(f.height, meta.bounds.heightCm);
  const wActive = isRangeActive(f.weight, meta.bounds.weightKg);
  const wsActive = isRangeActive(f.wingspan, meta.bounds.wingspanCm);
  const yActive = isRangeActive(f.years, meta.bounds.yearsInLeague);
  const scopeSet = new Set(f.scopes);
  const posSet = new Set(f.positions);

  return players.filter((p) => {
    if (!scopeSet.has(p.pt)) return false;
    if (f.favoritesOnly && !favorites.has(p.key)) return false;
    if (f.query.trim() && !matchesPlayerQuery(p, f.query, meta)) return false;
    if (f.team && p.teamSlug !== f.team) return false;
    if (posSet.size > 0 && !p.pos.some((x) => posSet.has(x))) return false;
    if (ovrActive) {
      if (p.ovr == null || p.ovr < f.ovr[0] || p.ovr > f.ovr[1]) return false;
    }
    for (const [idx, r] of activeAttrs) {
      const v = p.attrs[idx]?.[0];
      if (v == null || v < r[0] || v > r[1]) return false;
    }
    if (f.badges.length) {
      const ranks = badgeIndex.get(p.key);
      if (!ranks) return false;
      if (f.badgeLogic === 'and') {
        for (const cond of f.badges) {
          if ((ranks.get(cond.name) ?? 0) < cond.minTier) return false;
        }
      } else if (!f.badges.some((cond) => (ranks.get(cond.name) ?? 0) >= cond.minTier)) {
        return false;
      }
    }
    if (hActive && (p.htCm == null || p.htCm < f.height[0] || p.htCm > f.height[1])) return false;
    if (wActive && (p.wtKg == null || p.wtKg < f.weight[0] || p.wtKg > f.weight[1])) return false;
    if (wsActive && (p.wsCm == null || p.wsCm < f.wingspan[0] || p.wsCm > f.wingspan[1])) return false;
    if (yActive && (p.yrs == null || p.yrs < f.years[0] || p.yrs > f.years[1])) return false;
    return true;
  });
}

export function totalBadges(p: Player): number {
  return p.bc[5] ?? p.badges.length;
}

export function playerSortValue(p: Player, key: string, meta: Meta): number | string | null {
  if (key === 'name') return p.nameZh;
  if (key === 'team') return p.teamZh;
  if (key === 'pos') return meta.positionOrder.indexOf(p.pos[0] ?? '');
  if (key === 'overall') return p.ovr;
  if (key === 'badges') return totalBadges(p);
  if (key === 'height') return p.htCm;
  if (key === 'tier') return p.ovr == null ? -1 : Math.floor(p.ovr);
  if (key.startsWith('attr:')) {
    const ak = key.slice(5);
    const i = meta.attrOrder.indexOf(ak);
    return i >= 0 ? p.attrs[i]?.[0] ?? null : null;
  }
  return null;
}

export function sortPlayers(list: Player[], sort: SortState, meta: Meta): Player[] {
  const dir = sort.dir === 'asc' ? 1 : -1;
  const out = [...list];
  out.sort((a, b) => {
    const va = playerSortValue(a, sort.key, meta);
    const vb = playerSortValue(b, sort.key, meta);
    const aNull = va === null || va === undefined;
    const bNull = vb === null || vb === undefined;
    if (aNull || bNull) {
      if (aNull && bNull) return a.name.localeCompare(b.name);
      return aNull ? 1 : -1; // nulls always last
    }
    let cmp: number;
    if (typeof va === 'string' && typeof vb === 'string') cmp = va.localeCompare(vb, 'zh-Hans-CN');
    else cmp = (va as number) - (vb as number);
    if (cmp === 0) cmp = a.name.localeCompare(b.name);
    return cmp * dir;
  });
  return out;
}

export function countActiveFilters(f: FiltersState, meta: Meta): number {
  let n = 0;
  if (f.scopes.length !== 1 || f.scopes[0] !== 'current') n++;
  if (f.query.trim()) n++;
  if (f.team) n++;
  if (f.positions.length) n++;
  if (isRangeActive(f.ovr, meta.bounds.overall)) n++;
  for (const [k, r] of Object.entries(f.attrs)) if (meta.bounds.attrs[k] && isRangeActive(r, meta.bounds.attrs[k])) n++;
  n += f.badges.length;
  if (isRangeActive(f.height, meta.bounds.heightCm)) n++;
  if (isRangeActive(f.weight, meta.bounds.weightKg)) n++;
  if (isRangeActive(f.wingspan, meta.bounds.wingspanCm)) n++;
  if (isRangeActive(f.years, meta.bounds.yearsInLeague)) n++;
  if (f.favoritesOnly) n++;
  return n;
}

// ---------------- URL state ----------------
const clampRange = (r: Range, b: Range): Range => [Math.min(Math.max(r[0], b[0]), b[1]), Math.min(Math.max(r[1], b[0]), b[1])];

function parseRange(s: string | null, b: Range): Range | null {
  if (!s) return null;
  const m = s.match(/^(-?\d+)-(-?\d+)$/);
  if (!m) return null;
  return clampRange([Number(m[1]), Number(m[2])], b);
}

export function decodeLocation(meta: Meta): { filters: FiltersState; sort: SortState; selectedKey: string | null } {
  const f = makeDefaultFilters(meta);
  const sort: SortState = { ...DEFAULT_SORT };
  let selectedKey: string | null = null;
  const sp = new URLSearchParams(window.location.search);
  const sc = sp.get('scope');
  if (sc) {
    const known = new Set(meta.pageTypes.map((p) => p.key));
    const arr = sc.split(',').filter((x) => known.has(x));
    if (arr.length) f.scopes = arr;
  }
  f.query = sp.get('q') ?? '';
  f.team = sp.get('team') ?? '';
  const pos = sp.get('pos');
  if (pos) f.positions = pos.split(',').filter((x) => meta.positionOrder.includes(x));
  f.ovr = parseRange(sp.get('ovr'), meta.bounds.overall) ?? f.ovr;
  f.height = parseRange(sp.get('ht'), meta.bounds.heightCm) ?? f.height;
  f.weight = parseRange(sp.get('wt'), meta.bounds.weightKg) ?? f.weight;
  f.wingspan = parseRange(sp.get('ws'), meta.bounds.wingspanCm) ?? f.wingspan;
  f.years = parseRange(sp.get('yrs'), meta.bounds.yearsInLeague) ?? f.years;
  const attrs = sp.get('attrs');
  if (attrs) {
    for (const part of attrs.split(',')) {
      const [key, raw] = part.split(':');
      if (!key || !raw || !meta.bounds.attrs[key]) continue;
      const r = parseRange(raw, meta.bounds.attrs[key]);
      if (r && isRangeActive(r, meta.bounds.attrs[key])) f.attrs[key] = r;
    }
  }
  const badges = sp.get('badges');
  if (badges) {
    for (const part of badges.split(',')) {
      const [rawName, rawTier] = part.split(':');
      const name = decodeURIComponent(rawName ?? '');
      const tier = Number(rawTier);
      if (meta.badges[name] && tier >= 1 && tier <= 5) f.badges.push({ name, minTier: tier });
    }
  }
  f.badgeLogic = sp.get('blogic') === 'or' ? 'or' : 'and';
  f.favoritesOnly = sp.get('fav') === '1';
  const sortRaw = sp.get('sort');
  if (sortRaw) {
    const [key, dir] = sortRaw.split(':');
    const validDir = dir === 'asc' || dir === 'desc' ? dir : 'desc';
    if (key) sort.key = key;
    sort.dir = validDir;
  }
  selectedKey = sp.get('p');
  return { filters: f, sort, selectedKey };
}

export function buildParams(f: FiltersState, sort: SortState, selectedKey: string | null, meta: Meta): string {
  const sp = new URLSearchParams();
  if (!(f.scopes.length === 1 && f.scopes[0] === 'current')) sp.set('scope', f.scopes.join(','));
  if (f.query.trim()) sp.set('q', f.query.trim());
  if (f.team) sp.set('team', f.team);
  if (f.positions.length) sp.set('pos', f.positions.join(','));
  if (isRangeActive(f.ovr, meta.bounds.overall)) sp.set('ovr', `${f.ovr[0]}-${f.ovr[1]}`);
  const attrParts: string[] = [];
  for (const [key, r] of Object.entries(f.attrs)) {
    const b = meta.bounds.attrs[key];
    if (b && isRangeActive(r, b)) attrParts.push(`${key}:${r[0]}-${r[1]}`);
  }
  if (attrParts.length) sp.set('attrs', attrParts.join(','));
  if (f.badges.length) sp.set('badges', f.badges.map((b) => `${encodeURIComponent(b.name)}:${b.minTier}`).join(','));
  if (f.badgeLogic === 'or') sp.set('blogic', 'or');
  if (isRangeActive(f.height, meta.bounds.heightCm)) sp.set('ht', `${f.height[0]}-${f.height[1]}`);
  if (isRangeActive(f.weight, meta.bounds.weightKg)) sp.set('wt', `${f.weight[0]}-${f.weight[1]}`);
  if (isRangeActive(f.wingspan, meta.bounds.wingspanCm)) sp.set('ws', `${f.wingspan[0]}-${f.wingspan[1]}`);
  if (isRangeActive(f.years, meta.bounds.yearsInLeague)) sp.set('yrs', `${f.years[0]}-${f.years[1]}`);
  if (f.favoritesOnly) sp.set('fav', '1');
  if (sort.key !== DEFAULT_SORT.key || sort.dir !== DEFAULT_SORT.dir) sp.set('sort', `${sort.key}:${sort.dir}`);
  if (selectedKey) sp.set('p', selectedKey);
  const s = sp.toString();
  return s ? `?${s}` : window.location.pathname;
}

export function teamTypesForScopes(scopes: string[]): Set<string> {
  const map: Record<string, string> = {
    current: 'current',
    free_agent: 'free_agency',
    all_time: 'all_time',
    classic: 'classic',
    all_decade: 'all_decade',
  };
  return new Set(scopes.map((s) => map[s]).filter(Boolean));
}

export function formatDelta(delta: number | null): string {
  if (delta == null) return '';
  if (delta > 0) return `↑ ${delta}`;
  if (delta < 0) return `↓ ${Math.abs(delta)}`;
  return '持平';
}

export function attrSearchText(key: string, meta: Meta): string {
  const a = meta.attrDefs[key];
  return `${a.zh} ${a.en} ${a.abbr} ${a.groupZh} ${a.group}`;
}

export function badgeSearchText(name: string, meta: Meta): string {
  const b = meta.badges[name];
  return `${b.zh} ${b.en} ${b.categoryZh} ${b.category} ${b.descZh}`;
}

export function badgeCondLabel(c: BadgeCond, meta: Meta): string {
  const tier = meta.tiers.find((t) => t.rank === c.minTier);
  const b = meta.badges[c.name];
  return `${b?.zh ?? c.name} ${tier?.zh ?? c.minTier}+`;
}


export function teamOptionsForScopes(meta: Meta, scopes: string[]): TeamOption[] {
  const types = teamTypesForScopes(scopes);
  return meta.teams.filter((t) => types.has(t.type));
}

export function scopeCounts(players: Player[]): Record<string, number> {
  const c: Record<string, number> = {};
  for (const p of players) c[p.pt] = (c[p.pt] ?? 0) + 1;
  return c;
}

export function findByKey(players: Player[], key: string | null): Player | undefined {
  if (!key) return undefined;
  return players.find((p) => p.key === key);
}

export type { Dataset };
