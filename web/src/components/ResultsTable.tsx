import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Dispatch, SetStateAction } from 'react';
import type { FiltersState, Meta, Player, Range, SortState } from '../types';
import {
  attrSearchText, badgeCondLabel, countActiveFilters, isRangeActive, rangeLabel, textMatchesAny, totalBadges,
} from '../filters';
import {
  IconArrowDown, IconArrowUp, IconCheck, IconCompare, IconFilter, IconGrip, IconPlus, IconSearch, IconStar, IconX, IconGrid,
} from '../icons';
import { EmptyState, Monogram, OvrChip } from './Bits';

interface Props {
  meta: Meta;
  filters: FiltersState;
  setFilters: Dispatch<SetStateAction<FiltersState>>;
  filtered: Player[];
  sort: SortState;
  setSort: (s: SortState) => void;
  selectedKey: string | null;
  onSelect: (key: string) => void;
  favorites: Set<string>;
  onToggleFavorite: (key: string) => void;
  compareKeys: string[];
  onToggleCompare: (key: string) => void;
  onOpenCompare: () => void;
  onReset: () => void;
  onOpenFilters: () => void;
  visibleCols: string[];
  setVisibleCols: (cols: string[]) => void;
}

const BASE_COLS = ['team', 'pos', 'ovr'] as const;
const DEFAULT_COLS = ['team', 'pos', 'ovr', 'three_point_shot', 'mid_range_shot', 'driving_dunk', 'speed', 'ball_handle', 'perimeter_defense', 'badges'];

export default function ResultsTable({
  meta, filters, setFilters, filtered, sort, setSort, selectedKey, onSelect, favorites, onToggleFavorite,
  compareKeys, onToggleCompare, onOpenCompare, onReset, onOpenFilters, visibleCols, setVisibleCols,
}: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [colSearch, setColSearch] = useState('');
  const [dragCol, setDragCol] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  type HoverInfo = { kind: 'player' | 'badges'; player: Player; rect: DOMRect };
  const [hoverInfo, setHoverInfo] = useState<HoverInfo | null>(null);
  const showHover = (kind: HoverInfo['kind'], player: Player, target: HTMLElement) => {
    setHoverInfo({ kind, player, rect: target.getBoundingClientRect() });
  };
  const hideHover = () => setHoverInfo(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const onDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) setPickerOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPickerOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [pickerOpen]);

  // On phones the column picker is a bottom sheet: lock the page behind it.
  useEffect(() => {
    if (!pickerOpen || !window.matchMedia('(max-width: 720px)').matches) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [pickerOpen]);

  // Rich hover cards are anchored to a viewport rect; close them when the page/table scrolls or resizes.
  useEffect(() => {
    if (!hoverInfo) return;
    const clear = () => setHoverInfo(null);
    window.addEventListener('scroll', clear, true);
    window.addEventListener('resize', clear);
    return () => {
      window.removeEventListener('scroll', clear, true);
      window.removeEventListener('resize', clear);
    };
  }, [hoverInfo]);

  const activeCount = countActiveFilters(filters, meta);
  const activeAttrKeys = Object.keys(filters.attrs).filter((k) => meta.bounds.attrs[k] && isRangeActive(filters.attrs[k], meta.bounds.attrs[k]));
  const isDataCol = (c: string) => c === 'team' || c === 'pos' || c === 'ovr' || c === 'badges' || !!meta.attrDefs[c];
  // `visibleCols` is the persisted ordered list of data columns (team/pos/OVR/attributes/badges); render it in exactly that order.
  const orderedCols = Array.from(new Set(visibleCols.filter(isDataCol)));

  // Applying an attribute filter reveals that attribute as a column; append it so the user's custom order is preserved.
  useEffect(() => {
    const missing = activeAttrKeys.filter((k) => meta.attrDefs[k] && !visibleCols.includes(k));
    if (missing.length) setVisibleCols([...visibleCols, ...missing]);
  }, [activeAttrKeys, meta, visibleCols, setVisibleCols]);

  const stats = useMemo(() => {
    const rated = filtered.filter((p) => p.ovr != null);
    const avg = rated.length ? rated.reduce((s, p) => s + (p.ovr ?? 0), 0) / rated.length : null;
    const top = rated.reduce<Player | null>((best, p) => (!best || (p.ovr ?? 0) > (best.ovr ?? 0) ? p : best), null);
    return { avg, top, count: filtered.length };
  }, [filtered]);

  const activeChips: { id: string; label: string; onRemove: () => void }[] = [];
  if (!(filters.scopes.length === 1 && filters.scopes[0] === 'current')) {
    activeChips.push({
      id: 'scope',
      label: `范围：${filters.scopes.map((s) => meta.pageTypes.find((p) => p.key === s)?.zh ?? s).join(' + ')}`,
      onRemove: () => setFilters((f) => ({ ...f, scopes: ['current'], team: '' })),
    });
  }
  if (filters.query.trim()) {
    activeChips.push({ id: 'q', label: `搜索：${filters.query.trim()}`, onRemove: () => setFilters((f) => ({ ...f, query: '' })) });
  }
  if (filters.team) {
    const t = meta.teams.find((x) => x.slug === filters.team);
    activeChips.push({ id: 'team', label: `球队：${t?.zh ?? filters.team}`, onRemove: () => setFilters((f) => ({ ...f, team: '' })) });
  }
  if (filters.positions.length) {
    activeChips.push({
      id: 'pos',
      label: `位置：${filters.positions.map((p) => `${meta.positions[p]?.short ?? p} ${p}`).join(' / ')}`,
      onRemove: () => setFilters((f) => ({ ...f, positions: [] })),
    });
  }
  if (isRangeActive(filters.ovr, meta.bounds.overall)) {
    activeChips.push({
      id: 'ovr',
      label: `OVR ${rangeLabel(filters.ovr, meta.bounds.overall)}`,
      onRemove: () => setFilters((f) => ({ ...f, ovr: [...meta.bounds.overall] as Range })),
    });
  }
  for (const ak of activeAttrKeys) {
    const d = meta.attrDefs[ak];
    const b = meta.bounds.attrs[ak];
    activeChips.push({
      id: `attr-${ak}`,
      label: `${d.zh} ${d.en} ${rangeLabel(filters.attrs[ak], b)}`,
      onRemove: () =>
        setFilters((f) => {
          const next = { ...f.attrs };
          delete next[ak];
          return { ...f, attrs: next };
        }),
    });
  }
  for (const c of filters.badges) {
    activeChips.push({
      id: `badge-${c.name}`,
      label: `${badgeCondLabel(c, meta)}${filters.badgeLogic === 'or' ? ' (OR)' : ''}`,
      onRemove: () => setFilters((f) => ({ ...f, badges: f.badges.filter((b) => b.name !== c.name) })),
    });
  }
  const physicalDefs = [
    { key: 'height' as const, b: meta.bounds.heightCm, label: '身高', fmt: (n: number) => `${n}cm` },
    { key: 'weight' as const, b: meta.bounds.weightKg, label: '体重', fmt: (n: number) => `${n}kg` },
    { key: 'wingspan' as const, b: meta.bounds.wingspanCm, label: '臂展', fmt: (n: number) => `${n}cm` },
    { key: 'years' as const, b: meta.bounds.yearsInLeague, label: '球龄', fmt: (n: number) => `${n}年` },
  ];
  for (const pd of physicalDefs) {
    if (isRangeActive(filters[pd.key], pd.b)) {
      activeChips.push({
        id: `ph-${pd.key}`,
        label: `${pd.label} ${rangeLabel(filters[pd.key], pd.b, pd.fmt)}`,
        onRemove: () => setFilters((f) => ({ ...f, [pd.key]: [...pd.b] as Range })),
      });
    }
  }
  if (filters.favoritesOnly) {
    activeChips.push({ id: 'fav', label: '仅看收藏', onRemove: () => setFilters((f) => ({ ...f, favoritesOnly: false })) });
  }

  const toggleSort = (key: string) => {
    if (sort.key === key) setSort({ key, dir: sort.dir === 'desc' ? 'asc' : 'desc' });
    else setSort({ key, dir: key === 'name' || key === 'team' || key === 'pos' ? 'asc' : 'desc' });
  };

  const sortIcon = (key: string) => (sort.key === key ? (sort.dir === 'desc' ? '↓' : '↑') : '');

  const toggleCol = (key: string) => {
    setVisibleCols(visibleCols.includes(key) ? visibleCols.filter((c) => c !== key) : [...visibleCols, key]);
  };

  const colLabel = (key: string) => {
    if (key === 'team') return { zh: '球队', en: 'Team' };
    if (key === 'pos') return { zh: '位置', en: 'Position' };
    if (key === 'ovr') return { zh: '综合评分', en: 'OVR' };
    if (key === 'badges') return { zh: '徽章总数', en: 'Total Badges' };
    const d = meta.attrDefs[key];
    return { zh: d?.zh ?? key, en: d?.en ?? '' };
  };

  const moveCol = (key: string, delta: -1 | 1) => {
    const from = visibleCols.indexOf(key);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= visibleCols.length) return;
    const next = [...visibleCols];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setVisibleCols(next);
  };

  const dropColOn = (source: string, target: string) => {
    if (source === target) return;
    const next = [...visibleCols];
    const from = next.indexOf(source);
    const to = next.indexOf(target);
    if (from < 0 || to < 0) return;
    const [item] = next.splice(from, 1);
    // Drag downward → drop after target; drag upward → drop before target.
    next.splice(to, 0, item);
    setVisibleCols(next);
  };

  const searchColGroups = useMemo(() => {
    const q = colSearch.trim();
    return meta.attrGroups
      .map((g) => ({ ...g, list: g.attrs.filter((k) => !q || textMatchesAny([attrSearchText(k, meta)], q)) }))
      .filter((g) => g.list.length);
  }, [meta, colSearch]);

  // Columns not currently displayed are offered below the ordering list.
  const addColGroups = useMemo(
    () => searchColGroups
      .map((g) => ({ ...g, list: g.list.filter((k) => !visibleCols.includes(k)) }))
      .filter((g) => g.list.length),
    [searchColGroups, visibleCols],
  );
  const badgesHidden = !visibleCols.includes('badges') && (!colSearch.trim() || textMatchesAny(['徽章 总数 Badges'], colSearch));
  const baseHiddenCols = BASE_COLS.filter((c) => !visibleCols.includes(c) && (!colSearch.trim() || textMatchesAny([colLabel(c).zh, colLabel(c).en], colSearch)));

  let hoverCard = null;
  if (hoverInfo) {
    const hp = hoverInfo.player;
    const isPlayerCard = hoverInfo.kind === 'player';
    const cardW = isPlayerCard ? 326 : 236;
    const estH = isPlayerCard ? 138 : 236;
    const margin = 12, gap = 10;
    let left = hoverInfo.rect.left + hoverInfo.rect.width / 2 - cardW / 2;
    left = Math.max(margin, Math.min(left, window.innerWidth - cardW - margin));
    let top = hoverInfo.rect.top - estH - gap;
    if (top < margin) top = hoverInfo.rect.bottom + gap;
    top = Math.max(margin, Math.min(top, window.innerHeight - estH - margin));
    if (isPlayerCard) {
      hoverCard = createPortal(
        <div className="hover-card player-hover-card" role="tooltip" style={{ left, top, width: cardW }}>
          <div className="hover-card-head">
            <b>{hp.nameZh}</b>
            <small>{hp.name}</small>
          </div>
          <div className="player-hover-stats">
            <div className="player-hover-stat" data-stat="height">
              <span>身高 <small>Height</small></span>
              <b>{hp.htCm != null ? `${hp.htCm} cm` : '—'}</b>
              <em>{hp.htDisp || '暂无数据'}</em>
            </div>
            <div className="player-hover-stat" data-stat="wingspan">
              <span>臂展 <small>Wingspan</small></span>
              <b>{hp.wsCm != null ? `${hp.wsCm} cm` : '—'}</b>
              <em>{hp.wsDisp || '暂无数据'}</em>
            </div>
            <div className="player-hover-stat" data-stat="weight">
              <span>体重 <small>Weight</small></span>
              <b>{hp.wtKg != null ? `${hp.wtKg} kg` : (hp.wtLbs != null ? `${hp.wtLbs} lbs` : '—')}</b>
              <em>{hp.wtDisp || (hp.wtLbs != null ? `${hp.wtLbs} lbs` : '暂无数据')}</em>
            </div>
          </div>
        </div>,
        document.body,
      );
    } else {
      const badgeRows = [...meta.tiers].sort((a, b) => b.rank - a.rank).map((tier) => {
        const idx = meta.badgeCountOrder.indexOf(tier.key);
        const count = idx >= 0 ? hp.bc[idx] ?? 0 : 0;
        return { tier, count };
      });
      const totalIdx = meta.badgeCountOrder.indexOf('total');
      const badgeTotal = totalIdx >= 0 && hp.bc[totalIdx] != null ? hp.bc[totalIdx] as number : badgeRows.reduce((sum, r) => sum + r.count, 0);
      hoverCard = createPortal(
        <div className="hover-card badge-hover-card" role="tooltip" style={{ left, top, width: cardW }}>
          <div className="hover-card-head badge-hover-head">
            <b>徽章分布</b>
            <span>共 {badgeTotal} 枚</span>
          </div>
          <div className="badge-hover-list">
            {badgeRows.map(({ tier, count }) => (
              <div className="badge-hover-row" data-tier={tier.key} key={tier.key}>
                <span className="badge-hover-label">
                  <i className="badge-hover-dot" style={{ background: tier.color }} />
                  {tier.zh}<small>{tier.en}</small>
                </span>
                <b>{count}</b>
              </div>
            ))}
            <div className="badge-hover-row total" data-tier="total">
              <span className="badge-hover-label">总计<small>Total Badges</small></span>
              <b>{badgeTotal}</b>
            </div>
          </div>
          <div className="badge-hover-note">按徽章等级统计 · {hp.nameZh}</div>
        </div>,
        document.body,
      );
    }
  }

  return (
    <main className="main-panel">
      <div className="results-head">
        <div className="results-title-wrap">
          <div className="results-eyebrow"><span className="live-dot" /> PLAYER DATABASE</div>
          <h1 className="results-title">
            球员列表
            <span className="results-count"><b>{stats.count.toLocaleString()}</b> 位匹配</span>
          </h1>
          <div className="results-meta">
            {stats.avg != null && <span>平均 OVR <b>{stats.avg.toFixed(1)}</b></span>}
            {stats.top && <span>最高 OVR <b>{stats.top.ovr}</b> · {stats.top.nameZh} <small className="stat-name-en">{stats.top.name}</small></span>}
            <span>数据快照 2026-12-24</span>
          </div>
        </div>
        <div className="toolbar-actions">
          <button type="button" className="btn btn-ghost mobile-filter-btn" onClick={onOpenFilters}>
            <IconFilter size={15} /> 筛选{activeCount > 0 ? ` · ${activeCount}` : ''}
          </button>
          <button
            type="button"
            className={`btn btn-ghost fav-toggle ${filters.favoritesOnly ? 'active' : ''}`}
            onClick={() => setFilters((f) => ({ ...f, favoritesOnly: !f.favoritesOnly }))}
            title="只看已收藏球员"
          >
            <IconStar size={15} filled={filters.favoritesOnly || favorites.size > 0} /> 收藏 {favorites.size > 0 && <span className="btn-count">{favorites.size}</span>}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onOpenCompare} disabled={compareKeys.length === 0} title="并排对比 2–4 位球员">
            <IconCompare size={15} /> 对比 {compareKeys.length > 0 && <span className="btn-count accent">{compareKeys.length}</span>}
          </button>
          {pickerOpen && <div className="col-picker-backdrop" onClick={() => setPickerOpen(false)} />}
          <div className="picker-wrap" ref={pickerRef}>
            <button type="button" className={`btn btn-ghost ${pickerOpen ? 'active' : ''}`} onClick={() => setPickerOpen((v) => !v)} aria-expanded={pickerOpen} aria-haspopup="dialog">
              <IconGrid size={15} /> 列设置
            </button>
            {pickerOpen && (
              <div className="col-picker" role="dialog" aria-modal="false" aria-label="列设置">
                <div className="col-picker-grabber" aria-hidden="true" />
                <div className="col-picker-head">
                  <div><b>列显示与顺序</b><small>COLUMNS & ORDER</small></div>
                  <div className="col-picker-head-actions">
                    <button type="button" className="editor-reset" onClick={() => setVisibleCols([...DEFAULT_COLS])}>恢复默认</button>
                    <button type="button" className="col-picker-close" onClick={() => setPickerOpen(false)} aria-label="关闭列设置"><IconX size={15} /></button>
                  </div>
                </div>
                <div className="search-box compact inside-picker">
                  <IconSearch size={14} />
                  <input value={colSearch} onChange={(e) => setColSearch(e.target.value)} placeholder="搜索列：中文 / English" aria-label="搜索列" />
                  {colSearch && <button type="button" className="clear-input" onClick={() => setColSearch('')} aria-label="清空列搜索"><IconX size={12} /></button>}
                </div>
                <div className="col-picker-list">
                  <div className="col-order-head">
                    <b>已显示列 · 表格顺序</b>
                    <small>拖动左侧手柄，或使用 ↑ ↓ 调整</small>
                  </div>
                  <div className="col-order-list" role="list" aria-label="已显示列排序列表">
                    {visibleCols.length === 0 && (
                      <div className="col-order-empty">还没有显示任何数据列，从下方勾选添加。</div>
                    )}
                    {visibleCols.map((col, idx) => {
                      const label = colLabel(col);
                      return (
                        <div
                          key={col}
                          role="listitem"
                          data-col={col}
                          className={`col-order-item ${dragCol === col ? 'dragging' : ''} ${dragOverCol === col && dragCol !== col ? 'drag-over' : ''}`}
                          draggable
                          onDragStart={(e) => {
                            setDragCol(col);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', col);
                          }}
                          onDragEnd={() => { setDragCol(null); setDragOverCol(null); }}
                          onDragOver={(e) => {
                            if (dragCol && dragCol !== col) {
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                              if (dragOverCol !== col) setDragOverCol(col);
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (dragCol) dropColOn(dragCol, col);
                            setDragCol(null);
                            setDragOverCol(null);
                          }}
                        >
                          <span className="col-drag-handle" title="按住拖动排序" aria-hidden="true"><IconGrip size={15} /></span>
                          <span className="col-order-index">{idx + 1}</span>
                          <span className="col-order-name" title={`${label.zh} / ${label.en}`}>{label.zh}<small>{label.en}</small></span>
                          <span className="col-order-actions">
                            <button type="button" className="col-order-btn" onClick={() => moveCol(col, -1)} disabled={idx === 0} aria-label={`上移 ${label.zh}`} title="上移一列"><IconArrowUp size={13} /></button>
                            <button type="button" className="col-order-btn" onClick={() => moveCol(col, 1)} disabled={idx === visibleCols.length - 1} aria-label={`下移 ${label.zh}`} title="下移一列"><IconArrowDown size={13} /></button>
                            <button type="button" className="col-order-btn col-order-remove" onClick={() => toggleCol(col)} aria-label={`隐藏 ${label.zh}`} title="隐藏该列"><IconX size={13} /></button>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="col-add-section">
                    <div className="col-add-head">
                      <b>添加更多列</b>
                      <small>勾选后追加到顺序末尾</small>
                    </div>
                    {baseHiddenCols.length > 0 && (
                      <div className="col-group">
                        <div className="col-group-title">基础列 <small>Basic Columns</small></div>
                        {baseHiddenCols.map((ck) => {
                          const label = colLabel(ck);
                          return (
                            <label key={ck} className="col-check">
                              <input type="checkbox" checked={false} onChange={() => toggleCol(ck)} />
                              <span className="checkbox-ui"><IconCheck size={12} /></span>
                              <span>{label.zh} <small>{label.en}</small></span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                    {badgesHidden && (
                      <label className="col-check">
                        <input type="checkbox" checked={false} onChange={() => toggleCol('badges')} />
                        <span className="checkbox-ui"><IconCheck size={12} /></span>
                        <span>徽章总数 <small>Total Badges</small></span>
                      </label>
                    )}
                    {addColGroups.map((g) => (
                      <div key={g.key} className="col-group">
                        <div className="col-group-title">{g.zh} <small>{g.en}</small></div>
                        {g.list.map((ak) => {
                          const d = meta.attrDefs[ak];
                          return (
                            <label key={ak} className="col-check">
                              <input type="checkbox" checked={false} onChange={() => toggleCol(ak)} />
                              <span className="checkbox-ui"><IconCheck size={12} /></span>
                              <span>{d.zh} <small>{d.en}</small></span>
                            </label>
                          );
                        })}
                      </div>
                    ))}
                    {baseHiddenCols.length === 0 && !badgesHidden && addColGroups.length === 0 && (
                      <div className="col-add-empty">
                        {colSearch.trim() ? '没有匹配的未显示列。' : '全部属性列均已显示。'}
                      </div>
                    )}
                  </div>
                </div>
                <div className="col-picker-foot">
                  <span>已显示 {visibleCols.length} 个数据列 · 顺序已保存</span>
                  <button type="button" className="btn btn-primary small" onClick={() => setPickerOpen(false)}>完成</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {activeChips.length > 0 && (
        <div className="chips-row">
          <span className="chips-label">当前筛选</span>
          <div className="chips-scroll">
            {activeChips.map((chip) => (
              <span key={chip.id} className="filter-chip">
                {chip.label}
                <button type="button" onClick={chip.onRemove} aria-label={`移除筛选 ${chip.label}`}><IconX size={12} /></button>
              </span>
            ))}
          </div>
          <button type="button" className="chips-clear" onClick={onReset}>清除全部</button>
        </div>
      )}

      <div className="table-shell">
        {filtered.length === 0 ? (
          <EmptyState
            title="没有符合条件的球员"
            hint="试试放宽属性区间、切换数据范围，或者清除部分徽章条件。"
            action={<button type="button" className="btn btn-primary" onClick={onReset}>清除全部筛选</button>}
          />
        ) : (
          <table className="players-table">
            <thead>
              <tr>
                <th className="col-star" aria-label="收藏" />
                <th className="col-cmp" aria-label="加入对比" />
                <th className="col-rank">#</th>
                <th className={`sortable col-player ${sort.key === 'name' ? 'sorted' : ''}`}>
                  <button type="button" onClick={() => toggleSort('name')}>球员 <span>{sortIcon('name')}</span></button>
                </th>
                {orderedCols.map((col) => {
                  if (col === 'team') {
                    return (
                      <th key="team" className={`sortable col-team ${sort.key === 'team' ? 'sorted' : ''}`}>
                        <button type="button" onClick={() => toggleSort('team')}>球队 <span>{sortIcon('team')}</span></button>
                      </th>
                    );
                  }
                  if (col === 'pos') {
                    return (
                      <th key="pos" className={`sortable col-pos ${sort.key === 'pos' ? 'sorted' : ''}`}>
                        <button type="button" onClick={() => toggleSort('pos')}>位置 <span>{sortIcon('pos')}</span></button>
                      </th>
                    );
                  }
                  if (col === 'ovr') {
                    return (
                      <th key="ovr" className={`sortable col-ovr ${sort.key === 'overall' ? 'sorted' : ''}`}>
                        <button type="button" onClick={() => toggleSort('overall')}>OVR <span>{sortIcon('overall')}</span></button>
                      </th>
                    );
                  }
                  if (col === 'badges') {
                    return (
                      <th key="badges" className={`sortable col-attr col-badges ${sort.key === 'badges' ? 'sorted' : ''}`}>
                        <button type="button" onClick={() => toggleSort('badges')}>
                          <span className="th-zh">徽章</span><span className="th-en">Badges</span><span>{sortIcon('badges')}</span>
                        </button>
                      </th>
                    );
                  }
                  const d = meta.attrDefs[col];
                  if (!d) return null;
                  const key = `attr:${col}`;
                  return (
                    <th key={col} className={`sortable col-attr ${sort.key === key ? 'sorted' : ''}`}>
                      <button type="button" onClick={() => toggleSort(key)} title={`${d.zh} / ${d.en}`}>
                        <span className="th-zh">{d.zh}</span>
                        <span className="th-en">{d.en}</span>
                        <span className="th-sort">{sortIcon(key)}</span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {filtered.map((p, idx) => {
                const isFav = favorites.has(p.key);
                const inCompare = compareKeys.includes(p.key);
                const selected = selectedKey === p.key;
                return (
                  <tr
                    key={p.key}
                    className={`player-row ${selected ? 'selected' : ''}`}
                    onClick={() => onSelect(p.key)}
                  >
                    <td className="col-star">
                      <button
                        type="button"
                        className={`row-icon-btn star-btn ${isFav ? 'active' : ''}`}
                        onClick={(e) => { e.stopPropagation(); onToggleFavorite(p.key); }}
                        aria-label={isFav ? `取消收藏 ${p.nameZh}（${p.name}）` : `收藏 ${p.nameZh}（${p.name}）`}
                        title={isFav ? '取消收藏' : '收藏'}
                      >
                        <IconStar size={15} filled={isFav} />
                      </button>
                    </td>
                    <td className="col-cmp">
                      <button
                        type="button"
                        className={`row-icon-btn cmp-btn ${inCompare ? 'active' : ''}`}
                        onClick={(e) => { e.stopPropagation(); onToggleCompare(p.key); }}
                        aria-label={inCompare ? `将 ${p.nameZh}（${p.name}）移出对比` : `将 ${p.nameZh}（${p.name}）加入对比`}
                        title={inCompare ? '移出对比' : (compareKeys.length >= 4 ? '对比最多 4 人' : '加入对比')}
                      >
                        {inCompare ? <IconCheck size={14} /> : <IconPlus size={14} />}
                      </button>
                    </td>
                    <td className="col-rank">{idx + 1}</td>
                    <td className="col-player">
                      <div className="player-cell">
                        <Monogram name={p.name} size={32} />
                        <div className="player-cell-text">
                          <button
                            type="button"
                            className="player-link"
                            onClick={(e) => { e.stopPropagation(); setHoverInfo(null); onSelect(p.key); }}
                            onMouseEnter={(e) => showHover('player', p, e.currentTarget)}
                            onMouseLeave={hideHover}
                            onFocus={(e) => showHover('player', p, e.currentTarget)}
                            onBlur={hideHover}
                            aria-label={`${p.nameZh}（${p.name}）— 查看身高、臂展、体重`}
                          >
                            {p.nameZh}
                          </button>
                          <div className="player-cell-sub" title={p.name}>{p.name}</div>
                        </div>
                      </div>
                    </td>
                    {orderedCols.map((col) => {
                      if (col === 'team') {
                        return (
                          <td key="team" className="col-team" title={`${p.teamZh} / ${p.teamEn}`}>
                            <span className="team-cell">{p.teamZh}</span>
                          </td>
                        );
                      }
                      if (col === 'pos') {
                        return (
                          <td key="pos" className="col-pos">
                            <span className="pos-text">{p.pos.join(' / ')}</span>
                          </td>
                        );
                      }
                      if (col === 'ovr') {
                        return (
                          <td key="ovr" className="col-ovr">
                            {p.avail ? <OvrChip value={p.ovr} delta={p.delta} size="sm" /> : <span className="na-badge" title="站点此版本未提供评分">无评分</span>}
                          </td>
                        );
                      }
                      if (col === 'badges') {
                        const total = totalBadges(p);
                        const goldPlus = p.badges.filter(([, r]) => r >= 3).length;
                        return (
                          <td
                            key="badges"
                            className="col-attr col-badges badge-hover-target"
                            onMouseEnter={(e) => showHover('badges', p, e.currentTarget)}
                            onMouseLeave={hideHover}
                            aria-label={`${p.nameZh} 徽章总数 ${total}，悬停查看各等级徽章个数`}
                          >
                            <div className="badge-count-cell">
                              <span className={total > 0 ? 'badge-total' : 'badge-total zero'}>{total}</span>
                              {goldPlus > 0 && <small>金+ {goldPlus}</small>}
                            </div>
                          </td>
                        );
                      }
                      const i = meta.attrOrder.indexOf(col);
                      const v = i >= 0 ? p.attrs[i]?.[0] ?? null : null;
                      return (
                        <td key={col} className="col-attr">
                          {v == null ? <span className="cell-na">—</span> : <span className={`attr-val ${v >= 90 ? 'elite' : v >= 85 ? 'great' : v >= 75 ? 'good' : 'low'}`}>{v}</span>}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      <div className="results-foot">
        <span>显示 <b>{filtered.length.toLocaleString()}</b> 个球员版本 · 点击任意一行打开球探报告</span>
        <span className="foot-legend"><i className="dot dot-elite" />90+ <i className="dot dot-great" />85+ <i className="dot dot-good" />75+ <i className="dot dot-low" />75 以下</span>
      </div>
      {hoverCard}
    </main>
  );
}
