export interface AttrDef {
  key: string;
  zh: string;
  en: string;
  abbr: string;
  group: string;
  groupZh: string;
}
export interface AttrGroup {
  key: string;
  zh: string;
  en: string;
  attrs: string[];
}
export interface TierDef {
  key: string;
  zh: string;
  en: string;
  rank: number;
  color: string;
}
export interface BadgeDef {
  zh: string;
  en: string;
  category: string;
  categoryZh: string;
  descEn: string;
  descZh: string;
}
export interface PageTypeDef {
  key: string;
  zh: string;
  en: string;
  desc: string;
  icon: string;
}
export interface TeamOption {
  slug: string;
  key: string;
  en: string;
  zh: string;
  type: string;
}
export interface HotZoneDef {
  key: string;
  zh: string;
}
export interface Meta {
  game: string;
  source: string;
  snapshot: string;
  scope: string;
  generatedAt: string;
  counts: { players: number; uniqueNames: number };
  attrOrder: string[];
  attrDefs: Record<string, AttrDef>;
  attrGroups: AttrGroup[];
  categoryOrder: string[];
  categories: Record<string, { zh: string; en: string }>;
  tiers: TierDef[];
  badgeCountOrder: string[];
  badgeCategoryOrder: string[];
  badgeCategories: Record<string, string>;
  badges: Record<string, BadgeDef>;
  positions: Record<string, { zh: string; short: string; en: string }>;
  positionOrder: string[];
  pageTypes: PageTypeDef[];
  hotZoneOrder: HotZoneDef[];
  teams: TeamOption[];
  aliases: Record<string, string[]>;
  bounds: {
    overall: [number, number];
    attrs: Record<string, [number, number]>;
    heightCm: [number, number];
    weightKg: [number, number];
    wingspanCm: [number, number];
    yearsInLeague: [number, number];
  };
}
/** cats: [gradeText, gradeNumeric, delta] aligned to meta.categoryOrder
 *  attrs: [value, delta] aligned to meta.attrOrder
 *  bc: [legendary, hall_of_fame, gold, silver, bronze, total] aligned to meta.badgeCountOrder
 *  badges: [badgeName, tierRank] (rank 1 bronze .. 5 legendary)
 */
export interface Player {
  id: string;
  key: string;
  url: string;
  name: string;
  nameZh: string;
  pt: string;
  teamSlug: string;
  teamEn: string;
  teamZh: string;
  pos: string[];
  jersey: string | null;
  archetype: string | null;
  htCm: number | null;
  htDisp: string | null;
  wtKg: number | null;
  wtLbs: number | null;
  wtDisp: string | null;
  wsCm: number | null;
  wsDisp: string | null;
  yrs: number | null;
  birth: string | null;
  birthIso: string | null;
  hometown: string | null;
  prior: string | null;
  nat: string | null;
  natZh: string | null;
  ovr: number | null;
  avail: boolean;
  delta: number | null;
  cats: [string | null, number | null, number | null][];
  attrs: [number | null, number | null][];
  bc: (number | null)[];
  badges: [string, number][];
  hz: string | null;
}
export interface Dataset {
  meta: Meta;
  players: Player[];
}
export type Range = [number, number];
export interface BadgeCond {
  name: string;
  minTier: number;
}
export interface FiltersState {
  scopes: string[];
  query: string;
  team: string;
  positions: string[];
  ovr: Range;
  attrs: Record<string, Range>;
  badges: BadgeCond[];
  badgeLogic: 'and' | 'or';
  height: Range;
  weight: Range;
  wingspan: Range;
  years: Range;
  favoritesOnly: boolean;
}
export interface SortState {
  key: string;
  dir: 'asc' | 'desc';
}
