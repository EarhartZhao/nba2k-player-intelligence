import { useMemo, useState } from 'react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import type { FiltersState, Meta, Range } from '../types';
import {
  attrSearchText, badgeSearchText, countActiveFilters, isRangeActive, textMatchesAny,
  rangeLabel, teamOptionsForScopes, teamTypesForScopes,
} from '../filters';
import { IconCheck, IconChevronDown, IconChevronRight, IconPlus, IconReset, IconSearch, IconX } from '../icons';
import RangeSlider from './RangeSlider';

interface Props {
  meta: Meta;
  filters: FiltersState;
  setFilters: Dispatch<SetStateAction<FiltersState>>;
  scopeCounts: Record<string, number>;
  favoritesCount: number;
  resultCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onReset: () => void;
}

function Section({ title, en, badge, defaultOpen = true, children }: { title: string; en?: string; badge?: ReactNode; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`filter-section ${open ? 'is-open' : ''}`}>
      <button type="button" className="section-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="section-title">
          <span className="section-zh">{title}</span>
          {en && <span className="section-en">{en}</span>}
        </span>
        <span className="section-right">
          {badge}
          {open ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
        </span>
      </button>
      {open && <div className="section-body">{children}</div>}
    </section>
  );
}

const QUICK_BADGES = ['Deadeye', 'Posterizer', 'Interceptor', 'Dimer', 'Limitless Range', 'Challenger'];

export default function Sidebar({ meta, filters, setFilters, scopeCounts, resultCount, mobileOpen, onCloseMobile, onReset }: Props) {
  const [attrSearch, setAttrSearch] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ outside_scoring: true });
  const [editingAttr, setEditingAttr] = useState<string | null>(null);
  const [badgeSearch, setBadgeSearch] = useState('');
  const activeCount = countActiveFilters(filters, meta);

  const teamOptions = useMemo(() => {
    const types = teamTypesForScopes(filters.scopes);
    return teamOptionsForScopes(meta, filters.scopes).sort((a, b) => a.zh.localeCompare(b.zh, 'zh-Hans-CN'));
  }, [meta, filters.scopes]);

  const attrGroups = useMemo(() => {
    const q = attrSearch.trim();
    return meta.attrGroups
      .map((g) => ({
        ...g,
        list: g.attrs.filter((k) => !q || textMatchesAny([attrSearchText(k, meta)], q)),
      }))
      .filter((g) => g.list.length > 0);
  }, [meta, attrSearch]);

  const badgeMatches = useMemo(() => {
    const q = badgeSearch.trim();
    if (!q) return [];
    return Object.keys(meta.badges)
      .filter((name) => textMatchesAny([badgeSearchText(name, meta)], q))
      .slice(0, 14);
  }, [meta, badgeSearch]);

  const setRange = (key: 'ovr' | 'height' | 'weight' | 'wingspan' | 'years', bounds: Range, v: Range) => {
    setFilters((f) => ({ ...f, [key]: v[0] <= bounds[0] && v[1] >= bounds[1] ? [...bounds] as Range : v }));
  };

  const toggleScope = (key: string) => {
    setFilters((f) => {
      const has = f.scopes.includes(key);
      let next = has ? f.scopes.filter((x) => x !== key) : [...f.scopes, key];
      if (next.length === 0) next = [key];
      // preserve canonical page-type order from meta
      next = meta.pageTypes.map((p) => p.key).filter((k) => next.includes(k));
      const types = teamTypesForScopes(next);
      const validSlugs = new Set(meta.teams.filter((t) => types.has(t.type)).map((t) => t.slug));
      const team = f.team && !validSlugs.has(f.team) ? '' : f.team;
      return { ...f, scopes: next, team };
    });
  };

  const togglePosition = (code: string) => {
    setFilters((f) => ({
      ...f,
      positions: f.positions.includes(code) ? f.positions.filter((x) => x !== code) : [...f.positions, code],
    }));
  };

  const setAttr = (ak: string, v: Range) => {
    const bounds = meta.bounds.attrs[ak];
    setFilters((f) => {
      const active = v[0] > bounds[0] || v[1] < bounds[1];
      if (!active) {
        const next = { ...f.attrs };
        delete next[ak];
        return { ...f, attrs: next };
      }
      return { ...f, attrs: { ...f.attrs, [ak]: v } };
    });
  };

  const addBadge = (name: string) => {
    setFilters((f) => (f.badges.some((b) => b.name === name) ? f : { ...f, badges: [...f.badges, { name, minTier: 3 }] }));
    setBadgeSearch('');
  };
  const removeBadge = (name: string) => setFilters((f) => ({ ...f, badges: f.badges.filter((b) => b.name !== name) }));
  const setBadgeTier = (name: string, rank: number) =>
    setFilters((f) => ({ ...f, badges: f.badges.map((b) => (b.name === name ? { ...b, minTier: rank } : b)) }));

  const attrActiveCount = Object.keys(filters.attrs).filter((k) => {
    const b = meta.bounds.attrs[k];
    return b && isRangeActive(filters.attrs[k], b);
  }).length;

  const bodyBounds = {
    height: { bounds: meta.bounds.heightCm, key: 'height' as const, fmt: (n: number) => `${n}cm`, label: '身高' },
    wingspan: { bounds: meta.bounds.wingspanCm, key: 'wingspan' as const, fmt: (n: number) => `${n}cm`, label: '臂展' },
    weight: { bounds: meta.bounds.weightKg, key: 'weight' as const, fmt: (n: number) => `${n}kg`, label: '体重' },
    years: { bounds: meta.bounds.yearsInLeague, key: 'years' as const, fmt: (n: number) => `${n}年`, label: '球龄' },
  };

  return (
    <>
      <div className={`sidebar-backdrop ${mobileOpen ? 'show' : ''}`} onClick={onCloseMobile} />
      <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`} aria-label="筛选条件">
        <div className="sidebar-top">
          <div className="sidebar-title-row">
            <div>
              <div className="sidebar-title">筛选球员</div>
              <div className="sidebar-subtitle">FILTER PLAYERS</div>
            </div>
            <div className="sidebar-top-actions">
              {activeCount > 0 && (
                <button type="button" className="ghost-btn small" onClick={onReset} title="重置全部筛选">
                  <IconReset size={14} /> 重置
                </button>
              )}
              <button type="button" className="icon-btn mobile-only" onClick={onCloseMobile} aria-label="关闭筛选">
                <IconX size={18} />
              </button>
            </div>
          </div>

          {/* Player search */}
          <div className="search-box">
            <IconSearch size={17} />
            <input
              type="text"
              value={filters.query}
              onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
              placeholder="搜索球员：中文名 / English / 别名"
              aria-label="搜索球员：中文或英文"
              spellCheck={false}
              autoComplete="off"
            />
            {filters.query && (
              <button type="button" className="clear-input" onClick={() => setFilters((f) => ({ ...f, query: '' }))} aria-label="清空搜索">
                <IconX size={14} />
              </button>
            )}
          </div>
          <div className="search-hint">支持中文译名、英文名模糊匹配与常见球星别名</div>
        </div>

        <div className="sidebar-scroll">
          <Section title="数据范围" en="POOL" badge={<span className="mini-count">{filters.scopes.length}/5</span>}>
            <div className="scope-list">
              {meta.pageTypes.map((pt) => {
                const active = filters.scopes.includes(pt.key);
                return (
                  <button
                    key={pt.key}
                    type="button"
                    className={`scope-chip ${active ? 'active' : ''}`}
                    onClick={() => toggleScope(pt.key)}
                    aria-pressed={active}
                    title={`${pt.desc} · ${pt.en}`}
                  >
                    <span className="scope-icon">{pt.icon}</span>
                    <span className="scope-text">
                      <span className="scope-zh">{pt.zh}</span>
                      <span className="scope-en">{pt.en}</span>
                    </span>
                    <span className="scope-count">{scopeCounts[pt.key] ?? 0}</span>
                    {active && <span className="scope-check"><IconCheck size={12} /></span>}
                  </button>
                );
              })}
            </div>
            <div className="scope-note">可多选范围；当前范围共 {meta.pageTypes.filter((p) => filters.scopes.includes(p.key)).reduce((acc, p) => acc + (scopeCounts[p.key] ?? 0), 0)} 个版本页</div>
          </Section>

          <Section title="球队与位置" en="TEAM & POSITION">
            <label className="field-label" htmlFor="team-select">球队 <span>Team</span></label>
            <div className="select-wrap">
              <select
                id="team-select"
                className="dark-select"
                value={filters.team}
                onChange={(e) => setFilters((f) => ({ ...f, team: e.target.value }))}
              >
                <option value="">全部球队 · All Teams（{teamOptions.length}）</option>
                {teamOptions.map((t) => (
                  <option key={t.slug} value={t.slug}>
                    {t.zh} · {t.en}
                  </option>
                ))}
              </select>
              <IconChevronDown size={15} className="select-caret" />
            </div>

            <div className="field-label mt-14">位置 <span>Position</span> <em>可多选</em></div>
            <div className="pos-grid">
              {meta.positionOrder.map((code) => {
                const d = meta.positions[code];
                const active = filters.positions.includes(code);
                return (
                  <button
                    key={code}
                    type="button"
                    className={`pos-toggle ${active ? 'active' : ''}`}
                    onClick={() => togglePosition(code)}
                    aria-pressed={active}
                    title={`${d.zh} · ${d.en}`}
                  >
                    <span className="pos-code">{code}</span>
                    <span className="pos-zh">{d.short}</span>
                  </button>
                );
              })}
            </div>
          </Section>

          <Section
            title="综合评分"
            en="OVERALL"
            badge={isRangeActive(filters.ovr, meta.bounds.overall) ? <span className="active-dot" /> : undefined}
          >
            <RangeSlider
              min={meta.bounds.overall[0]}
              max={meta.bounds.overall[1]}
              value={filters.ovr}
              onChange={(v) => setRange('ovr', meta.bounds.overall, v)}
              label="OVR"
            />
            <div className="quick-row">
              {[90, 85, 80, 75].map((n) => {
                const active = filters.ovr[0] === n && filters.ovr[1] === meta.bounds.overall[1];
                return (
                  <button
                    key={n}
                    type="button"
                    className={`quick-chip ${active ? 'active' : ''}`}
                    onClick={() =>
                      setFilters((f) => ({
                        ...f,
                        ovr: active ? [...meta.bounds.overall] as Range : [n, meta.bounds.overall[1]],
                      }))
                    }
                  >
                    {n}+ OVR
                  </button>
                );
              })}
            </div>
          </Section>

          <Section title="属性筛选" en="ATTRIBUTES" badge={attrActiveCount > 0 ? <span className="count-badge">{attrActiveCount}</span> : undefined}>
            <div className="search-box compact">
              <IconSearch size={15} />
              <input
                type="text"
                value={attrSearch}
                onChange={(e) => setAttrSearch(e.target.value)}
                placeholder="搜索属性：中文 / English / 缩写"
                aria-label="搜索属性：中文或英文"
                spellCheck={false}
                autoComplete="off"
              />
              {attrSearch && (
                <button type="button" className="clear-input" onClick={() => setAttrSearch('')} aria-label="清空属性搜索">
                  <IconX size={13} />
                </button>
              )}
            </div>
            <div className="attr-groups">
              {attrGroups.map((g) => {
                const open = attrSearch.trim() ? true : (openGroups[g.key] ?? g.key === 'outside_scoring');
                const activeInGroup = g.list.filter((k) => filters.attrs[k] && isRangeActive(filters.attrs[k], meta.bounds.attrs[k])).length;
                return (
                  <div key={g.key} className={`attr-group ${open ? 'open' : ''}`}>
                    <button
                      type="button"
                      className="attr-group-head"
                      onClick={() => setOpenGroups((s) => ({ ...s, [g.key]: !open }))}
                      aria-expanded={open}
                    >
                      <span className="attr-group-titles">
                        <span>{g.zh}</span>
                        <small>{g.en}</small>
                      </span>
                      <span className="attr-group-right">
                        {activeInGroup > 0 && <span className="count-badge tiny">{activeInGroup}</span>}
                        <span className="attr-group-count">{g.list.length}</span>
                        {open ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
                      </span>
                    </button>
                    {open && (
                      <div className="attr-rows">
                        {g.list.map((ak) => {
                          const def = meta.attrDefs[ak];
                          const bounds = meta.bounds.attrs[ak];
                          const current = filters.attrs[ak] ?? bounds;
                          const active = isRangeActive(current, bounds);
                          const expanded = editingAttr === ak;
                          return (
                            <div key={ak} className={`attr-item ${active ? 'active' : ''}`}>
                              <button
                                type="button"
                                className="attr-row"
                                onClick={() => setEditingAttr(expanded ? null : ak)}
                                aria-expanded={expanded}
                              >
                                <span className="attr-name">
                                  <span className="attr-zh">{def.zh}</span>
                                  <span className="attr-en">{def.en}</span>
                                </span>
                                <span className="attr-side">
                                  {active && <span className="range-badge">{rangeLabel(current, bounds)}</span>}
                                  {!active && <span className="attr-abbr">{def.abbr}</span>}
                                  {expanded ? <IconChevronDown size={13} /> : <IconChevronRight size={13} />}
                                </span>
                              </button>
                              {expanded && (
                                <div className="attr-editor">
                                  <RangeSlider
                                    min={bounds[0]}
                                    max={bounds[1]}
                                    value={current}
                                    onChange={(v) => setAttr(ak, v)}
                                    label={`${def.zh} ${def.en}`}
                                  />
                                  {active && (
                                    <button type="button" className="editor-reset" onClick={() => setAttr(ak, [...bounds] as Range)}>
                                      清除此项
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              {attrGroups.length === 0 && (
                <div className="inline-empty">没有找到匹配“{attrSearch}”的属性，试试「三分」「speed」「3PT」。</div>
              )}
            </div>
          </Section>

          <Section title="徽章筛选" en="BADGES" defaultOpen={false} badge={filters.badges.length > 0 ? <span className="count-badge">{filters.badges.length}</span> : undefined}>
            <div className="search-box compact">
              <IconSearch size={15} />
              <input
                type="text"
                value={badgeSearch}
                onChange={(e) => setBadgeSearch(e.target.value)}
                placeholder="搜索徽章：中文 / English"
                aria-label="搜索徽章：中文或英文"
                spellCheck={false}
                autoComplete="off"
              />
              {badgeSearch && (
                <button type="button" className="clear-input" onClick={() => setBadgeSearch('')} aria-label="清空徽章搜索">
                  <IconX size={13} />
                </button>
              )}
            </div>
            {badgeSearch.trim() && (
              <div className="badge-results">
                {badgeMatches.map((name) => {
                  const b = meta.badges[name];
                  const added = filters.badges.some((x) => x.name === name);
                  return (
                    <button
                      key={name}
                      type="button"
                      className={`badge-result ${added ? 'added' : ''}`}
                      onClick={() => !added && addBadge(name)}
                      disabled={added}
                    >
                      <span className="badge-result-main">
                        <span className="badge-result-zh">{b.zh}</span>
                        <span className="badge-result-en">{b.en}</span>
                      </span>
                      <span className="badge-result-meta">
                        <span className="cat-pill cat-neutral">{b.categoryZh}</span>
                        {added ? <IconCheck size={14} /> : <IconPlus size={14} />}
                      </span>
                    </button>
                  );
                })}
                {badgeMatches.length === 0 && <div className="inline-empty">没有找到匹配“{badgeSearch}”的徽章。</div>}
              </div>
            )}
            {filters.badges.length > 0 && (
              <div className="badge-conds">
                {filters.badges.map((cond) => {
                  const b = meta.badges[cond.name];
                  const tier = meta.tiers.find((t) => t.rank === cond.minTier);
                  return (
                    <div key={cond.name} className="badge-cond" style={{ ['--tier-color' as string]: tier?.color ?? '#94a3b8' }}>
                      <span className="badge-cond-mark" />
                      <div className="badge-cond-name">
                        <div><b>{b.zh}</b> <small>{b.en}</small></div>
                        <span className="badge-cond-en">{b.categoryZh} · {b.category}</span>
                      </div>
                      <div className="badge-cond-controls">
                        <select
                          className="tier-select"
                          value={cond.minTier}
                          onChange={(e) => setBadgeTier(cond.name, Number(e.target.value))}
                          aria-label={`${b.zh} 最低等级`}
                        >
                          {[...meta.tiers].reverse().map((t) => (
                            <option key={t.rank} value={t.rank}>
                              {t.zh}+ {t.en}
                            </option>
                          ))}
                        </select>
                        <button type="button" className="remove-mini" onClick={() => removeBadge(cond.name)} aria-label={`移除 ${b.zh} 条件`}>
                          <IconX size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
                <div className="logic-row">
                  <span>匹配方式</span>
                  <div className="segmented tiny">
                    <button type="button" className={filters.badgeLogic === 'and' ? 'active' : ''} onClick={() => setFilters((f) => ({ ...f, badgeLogic: 'and' }))} title="必须同时拥有所选全部徽章">
                      全部拥有 AND
                    </button>
                    <button type="button" className={filters.badgeLogic === 'or' ? 'active' : ''} onClick={() => setFilters((f) => ({ ...f, badgeLogic: 'or' }))} title="拥有所选徽章中的任意一个">
                      任一拥有 OR
                    </button>
                  </div>
                </div>
              </div>
            )}
            {!badgeSearch.trim() && filters.badges.length === 0 && (
              <>
                <div className="field-label mt-8">常用徽章 <span>Quick add</span></div>
                <div className="quick-badges">
                  {QUICK_BADGES.map((name) => {
                    const b = meta.badges[name];
                    if (!b) return null;
                    return (
                      <button key={name} type="button" className="quick-badge" onClick={() => addBadge(name)} title={`${b.en} · ${b.descZh}`}>
                        + {b.zh} <small>{b.en}</small>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            <div className="field-hint">默认门槛为「金+ Gold+」，可逐条改为铜、银、金、名人堂或传奇；等级越高越稀有。</div>
          </Section>

          <Section title="身体与资历" en="PHYSICAL & EXPERIENCE" defaultOpen={false}>
            <div className="body-filter">
              {(['height', 'wingspan', 'weight', 'years'] as const).map((k) => {
                const cfg = bodyBounds[k];
                const cur = filters[cfg.key];
                const active = isRangeActive(cur, cfg.bounds);
                return (
                  <div key={k} className={`body-range ${active ? 'active' : ''}`}>
                    <div className="body-range-head">
                      <span>{cfg.label} <small>{cfg.key === 'height' ? 'Height' : cfg.key === 'wingspan' ? 'Wingspan' : cfg.key === 'weight' ? 'Weight' : 'Years in NBA'}</small></span>
                      {active && (
                        <button type="button" className="editor-reset" onClick={() => setFilters((f) => ({ ...f, [cfg.key]: [...cfg.bounds] as Range }))}>
                          清除
                        </button>
                      )}
                    </div>
                    <RangeSlider
                      min={cfg.bounds[0]}
                      max={cfg.bounds[1]}
                      value={cur}
                      onChange={(v) => setRange(cfg.key, cfg.bounds, v)}
                      format={cfg.fmt}
                      label={cfg.label}
                    />
                  </div>
                );
              })}
            </div>
          </Section>

          <div className="sidebar-foot">
            {activeCount > 0 ? (
              <button type="button" className="btn btn-ghost full" onClick={onReset}>
                <IconReset size={15} /> 清除全部 {activeCount} 项筛选
              </button>
            ) : (
              <div className="sidebar-foot-hint">已开启 0 项筛选 · 默认展示现役 NBA 球员</div>
            )}
          </div>
        </div>

        <div className="sidebar-mobile-foot">
          <button type="button" className="btn btn-primary full" onClick={onCloseMobile}>
            查看 {resultCount} 位球员
          </button>
        </div>
      </aside>
    </>
  );
}
