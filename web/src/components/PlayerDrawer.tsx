import { useEffect, useMemo, useRef, useState } from 'react';
import type { Meta, Player } from '../types';
import type { Lineup } from '../lineups';
import {
  IconArrowUpRight, IconBasketball, IconCheck, IconChevronDown, IconCompare, IconPlus, IconStar, IconUsers, IconX,
} from '../icons';
import { DeltaTag, Monogram, TierPill } from './Bits';

interface Props {
  meta: Meta;
  player: Player;
  isFavorite: boolean;
  onToggleFavorite: (key: string) => void;
  inCompare: boolean;
  compareFull: boolean;
  onToggleCompare: (key: string) => void;
  lineups: Lineup[];
  onToggleLineup: (lineupId: string, playerId: string) => void;
  onCreateLineupWithPlayer: (playerId: string) => void;
  onClose: () => void;
}

type TabKey = 'overview' | 'attributes' | 'badges' | 'hotzones';

const TABS: { key: TabKey; zh: string; en: string }[] = [
  { key: 'overview', zh: '概览', en: 'Overview' },
  { key: 'attributes', zh: '属性', en: 'Attributes' },
  { key: 'badges', zh: '徽章', en: 'Badges' },
  { key: 'hotzones', zh: '热区', en: 'Hot Zones' },
];

const RADAR_LABELS = ['外线', '运动', '内线', '组织', '防守', '篮板'];
const HOT_ZONE_SHORT: Record<string, string> = {
  under_the_basket: '篮下',
  close_left: '左侧近距离', close_middle: '中路近距离', close_right: '右侧近距离',
  mid_left: '左中投', mid_elbow_left: '左肘区', mid_middle: '弧顶中投', mid_elbow_right: '右肘区', mid_right: '右中投',
  three_left: '左底角', three_elbow_left: '左翼三分', three_middle: '弧顶三分', three_elbow_right: '右翼三分', three_right: '右底角',
};
const HOT_ZONE_STATUS: Record<string, { zh: string; color: string; fill: string }> = {
  H: { zh: '热区', color: '#fb7185', fill: 'rgba(251,113,133,0.20)' },
  N: { zh: '普通', color: '#64748b', fill: 'rgba(100,116,139,0.17)' },
  C: { zh: '冷区', color: '#38bdf8', fill: 'rgba(56,189,248,0.18)' },
};

function RadarChart({ values }: { values: (number | null)[] }) {
  const cx = 140, cy = 135, R = 86;
  const pts = (radius: number, scale = 1) =>
    values.map((_, i) => {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / 6;
      return [cx + Math.cos(ang) * radius * scale, cy + Math.sin(ang) * radius * scale] as const;
    });
  const valuePts = pts(R, 0).map((_, i) => {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    const v = Math.max(0, Math.min(100, values[i] ?? 0));
    return [cx + Math.cos(ang) * R * (v / 100), cy + Math.sin(ang) * R * (v / 100)] as const;
  });
  const rings = [0.25, 0.5, 0.75, 1];
  return (
    <svg className="radar-svg" viewBox="0 0 280 270" role="img" aria-label="六大类能力雷达图">
      {rings.map((s) => (
        <polygon key={s} points={pts(R * s).map((p) => p.join(',')).join(' ')} fill="none" stroke="rgba(148,163,184,0.17)" strokeWidth="1" />
      ))}
      {pts(R).map((p, i) => (
        <line key={i} x1={cx} y1={cy} x2={p[0]} y2={p[1]} stroke="rgba(148,163,184,0.16)" strokeWidth="1" />
      ))}
      <polygon points={valuePts.map((p) => p.join(',')).join(' ')} fill="rgba(255,122,69,0.24)" stroke="#ff8b57" strokeWidth="2" strokeLinejoin="round" />
      {valuePts.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r="3.2" fill="#ffb089" stroke="#0b1422" strokeWidth="1.4" />
      ))}
      {pts(R + 21).map((p, i) => {
        const txt = RADAR_LABELS[i];
        const val = values[i];
        const anchor = Math.abs(p[0] - cx) < 8 ? 'middle' : p[0] > cx ? 'start' : 'end';
        return (
          <g key={i}>
            <text x={p[0]} y={p[1] - 2} textAnchor={anchor} className="radar-label">{txt}</text>
            <text x={p[0]} y={p[1] + 11} textAnchor={anchor} className="radar-value">{val ?? '—'}</text>
          </g>
        );
      })}
    </svg>
  );
}

function HotCourt({ meta, player }: { meta: Meta; player: Player }) {
  const statusOf = (i: number) => player.hz?.[i] ?? 'N';
  const counts = { H: 0, N: 0, C: 0 };
  for (let i = 0; i < 14; i++) {
    const s = statusOf(i);
    if (s === 'H' || s === 'N' || s === 'C') counts[s]++;
  }
  const zones: { i: number; x: number; y: number; w: number; h: number }[] = [
    { i: 0, x: 146, y: 38, w: 68, h: 36 },
    { i: 1, x: 32, y: 86, w: 106, h: 40 }, { i: 2, x: 146, y: 86, w: 68, h: 40 }, { i: 3, x: 222, y: 86, w: 106, h: 40 },
    { i: 4, x: 18, y: 140, w: 54, h: 48 }, { i: 5, x: 78, y: 140, w: 54, h: 48 }, { i: 6, x: 138, y: 140, w: 66, h: 48 },
    { i: 7, x: 210, y: 140, w: 54, h: 48 }, { i: 8, x: 270, y: 140, w: 54, h: 48 },
    { i: 9, x: 18, y: 204, w: 54, h: 56 }, { i: 10, x: 78, y: 204, w: 54, h: 56 }, { i: 11, x: 138, y: 204, w: 66, h: 56 },
    { i: 12, x: 210, y: 204, w: 54, h: 56 }, { i: 13, x: 270, y: 204, w: 54, h: 56 },
  ];
  return (
    <div className="hotzones-wrap">
      <div className="hz-summary">
        <div className="hz-counts">
          {(['H', 'N', 'C'] as const).map((s) => (
            <span key={s} className={`hz-count hz-${s}`}>
              <i style={{ background: HOT_ZONE_STATUS[s].color }} /> {HOT_ZONE_STATUS[s].zh} <b>{counts[s]}</b>
            </span>
          ))}
        </div>
        <div className="hz-legend">
          <span>红色 热区</span><span>灰色 普通</span><span>蓝色 冷区</span>
        </div>
      </div>
      <div className="court-card">
        <svg className="court-svg" viewBox="0 0 360 300" role="img" aria-label={`${player.name} 的半场热区图`}>
          <defs>
            <linearGradient id="courtBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#132238" /><stop offset="100%" stopColor="#0c1626" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="360" height="300" rx="18" fill="url(#courtBg)" stroke="rgba(148,163,184,0.14)" />
          <path d="M18 260 Q 22 128 180 126 Q 338 128 342 260" fill="none" stroke="rgba(148,163,184,0.20)" strokeWidth="1.3" strokeDasharray="5 6" />
          <path d="M 72 300 L 72 182 Q 180 132 288 182 L 288 300" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="1.2" />
          <line x1="166" y1="12" x2="194" y2="12" stroke="#cbd5e1" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="180" cy="25" rx="9" ry="3.4" fill="none" stroke="#ff7a45" strokeWidth="2" />
          <path d="M173 28 L171 39 M180 29 L180 41 M187 28 L189 39" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
          {zones.map((z) => {
            const st = statusOf(z.i);
            const style = HOT_ZONE_STATUS[st] ?? HOT_ZONE_STATUS.N;
            const def = meta.hotZoneOrder[z.i];
            const label = HOT_ZONE_SHORT[def.key] ?? def.zh;
            const shortLabel = z.i === 0 ? '篮下' : label;
            return (
              <g key={z.i} className="hz-zone">
                <title>{`${def.zh} · ${style.zh}`}</title>
                <rect x={z.x} y={z.y} width={z.w} height={z.h} rx="10" fill={style.fill} stroke={style.color} strokeOpacity="0.52" strokeWidth="1.2" />
                <text x={z.x + z.w / 2} y={z.y + z.h / 2 + 4} textAnchor="middle" fill={st === 'N' ? '#dbe5f3' : '#ffffff'} fontSize={z.w < 60 ? 10.5 : 11.5} fontWeight="600">{shortLabel}</text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="hz-note">热区仅现役与自由球员版本提供；颜色取自数据源热区图。历史版本未发布该数据。</div>
    </div>
  );
}

export default function PlayerDrawer({ meta, player: p, isFavorite, onToggleFavorite, inCompare, compareFull, onToggleCompare, lineups, onToggleLineup, onCreateLineupWithPlayer, onClose }: Props) {
  const [tab, setTab] = useState<TabKey>('overview');
  const [badgeCat, setBadgeCat] = useState<string>('all');
  const [lineupMenuOpen, setLineupMenuOpen] = useState(false);
  const lineupMenuRef = useRef<HTMLDivElement>(null);
  const memberships = lineups.filter((l) => l.playerIds.includes(p.id));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lineupMenuOpen) { setLineupMenuOpen(false); e.stopPropagation(); }
        else onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, lineupMenuOpen]);

  useEffect(() => {
    if (!lineupMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (lineupMenuRef.current && !lineupMenuRef.current.contains(e.target as Node)) setLineupMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [lineupMenuOpen]);

  const ptDef = meta.pageTypes.find((x) => x.key === p.pt);
  const aliases = (meta.aliases[p.name] ?? []).filter((a) => a.replace(/[·\s'.]/g, '') !== p.nameZh.replace(/[·\s'.]/g, ''));
  const catVal = (key: string): [string | null, number | null, number | null] => {
    const i = meta.categoryOrder.indexOf(key);
    return (i >= 0 ? p.cats[i] : null) ?? [null, null, null];
  };
  const radarValues = ['outside_scoring', 'athleticism', 'inside_scoring', 'playmaking', 'defense', 'rebounding'].map((k) => catVal(k)[1]);
  const hasRadar = p.avail && radarValues.some((v) => v != null);

  const sortedBadges = useMemo(() => {
    return [...p.badges].sort((a, b) => b[1] - a[1] || (meta.badges[a[0]]?.categoryZh ?? '').localeCompare(meta.badges[b[0]]?.categoryZh ?? '', 'zh-Hans-CN') || (meta.badges[a[0]]?.zh ?? a[0]).localeCompare(meta.badges[b[0]]?.zh ?? b[0], 'zh-Hans-CN'));
  }, [p, meta]);
  const badgeCats = useMemo(() => {
    const set = new Set<string>();
    for (const [name] of p.badges) set.add(meta.badges[name]?.category ?? 'Unknown');
    return meta.badgeCategoryOrder.filter((c) => set.has(c));
  }, [p, meta]);
  const visibleBadges = sortedBadges.filter(([name]) => badgeCat === 'all' || meta.badges[name]?.category === badgeCat);
  const totalBadges = p.bc[5] ?? p.badges.length;

  const bioItems = [
    { zh: '身高', en: 'Height', value: p.htDisp ? `${p.htDisp}${p.htCm ? ` · ${p.htCm} cm` : ''}` : p.htCm ? `${p.htCm} cm` : '—' },
    { zh: '体重', en: 'Weight', value: p.wtDisp ? `${p.wtDisp}${p.wtKg ? ` · ${p.wtKg} kg` : ''}` : p.wtKg ? `${p.wtKg} kg` : '—' },
    { zh: '臂展', en: 'Wingspan', value: p.wsDisp ? `${p.wsDisp}${p.wsCm ? ` · ${p.wsCm} cm` : ''}` : p.wsCm ? `${p.wsCm} cm` : '—' },
    { zh: 'NBA 球龄', en: 'Years in NBA', value: p.yrs != null ? `${p.yrs} 年` : '—' },
    { zh: '生日', en: 'Birthdate', value: p.birthIso ? `${p.birthIso}${p.birth && p.birth !== p.birthIso ? ` · ${p.birth}` : ''}` : p.birth ?? '—' },
    { zh: '国籍', en: 'Nationality', value: p.natZh ? (p.natZh !== p.nat ? `${p.natZh} · ${p.nat}` : p.natZh) : p.nat ?? '—' },
    { zh: '家乡', en: 'Hometown', value: p.hometown ?? '—' },
    { zh: '进入 NBA 前', en: 'Prior to NBA', value: p.prior ?? '—' },
  ];

  return (
    <div className="drawer-layer" role="dialog" aria-modal="true" aria-label={`${p.nameZh}（${p.name}）球探报告`}>
      <div className="drawer-scrim" onClick={onClose} />
      <aside className="player-drawer">
        <div className="drawer-hero">
          <div className="drawer-hero-glow" />
          <div className="drawer-topbar">
            <span className="report-tag"><span className="report-dot" /> 球探报告 · SCOUT REPORT</span>
            <div className="drawer-actions">
              <button
                type="button"
                className={`icon-btn ${inCompare ? 'active-cmp' : ''}`}
                onClick={() => onToggleCompare(p.key)}
                title={inCompare ? '移出对比' : compareFull ? '对比最多 4 人' : '加入对比'}
                aria-label={inCompare ? '移出对比' : '加入对比'}
              >
                {inCompare ? <IconCheck size={17} /> : <IconCompare size={17} />}
              </button>
              <button type="button" className="icon-btn close-btn" onClick={onClose} aria-label="关闭球探报告"><IconX size={19} /></button>
            </div>
          </div>
          <div className="drawer-hero-main">
            <Monogram name={p.name} size={72} className="hero-monogram" />
            <div className="hero-info">
              <h2 className="hero-name">{p.nameZh}</h2>
              <div className="hero-name-en">{p.name}</div>
              {aliases.length > 0 && <div className="hero-alias">常用：{aliases.slice(0, 3).join(' / ')}</div>}
              <div className="hero-team">{p.teamZh} <span>{p.teamEn}</span></div>
              <div className="hero-tags">
                {ptDef && <span className="hero-tag pt-tag">{ptDef.icon} {ptDef.zh} <small>{ptDef.en}</small></span>}
                {p.pos.map((code) => (
                  <span key={code} className="hero-tag pos-tag" title={meta.positions[code]?.en}>
                    {meta.positions[code]?.short ?? code} {code}
                  </span>
                ))}
                {p.jersey != null && <span className="hero-tag jersey-tag">#{p.jersey}</span>}
              </div>
            </div>
            <div className="hero-ovr">
              {p.avail && p.ovr != null ? (
                <>
                  <div className="ovr-ring" style={{ ['--pct' as string]: `${Math.min(100, p.ovr)}%` }}>
                    <div><b>{p.ovr}</b><span>OVR</span></div>
                  </div>
                  <div className="ovr-ring-delta">{p.delta != null ? <DeltaTag delta={p.delta} /> : <span className="muted-small">最新评分变化 —</span>}</div>
                </>
              ) : (
                <div className="ovr-unavailable"><b>—</b><span>评分未公布</span></div>
              )}
            </div>
          </div>
          <div className="hero-quick-row">
            <button type="button" className={`hero-quick-btn fav ${isFavorite ? 'active' : ''}`} onClick={() => onToggleFavorite(p.id)} aria-pressed={isFavorite}>
              <IconStar size={15} filled={isFavorite} />
              <span>{isFavorite ? '已收藏' : '快速收藏'}</span>
            </button>
            <div className="lineup-menu-wrap" ref={lineupMenuRef}>
              <button type="button" className={`hero-quick-btn lineup ${lineupMenuOpen ? 'open' : ''}`} onClick={() => setLineupMenuOpen((v) => !v)} aria-expanded={lineupMenuOpen} aria-haspopup="menu">
                <IconUsers size={15} />
                <span>加入阵容</span>
                {memberships.length > 0 && <em>{memberships.length}</em>}
                <IconChevronDown size={13} />
              </button>
              {lineupMenuOpen && (
                <div className="lineup-menu" role="menu" aria-label="加入阵容">
                  <div className="lineup-menu-head">选择要加入 / 移出的阵容 <small>可同时在多个阵容</small></div>
                  {lineups.length === 0 ? (
                    <div className="lineup-menu-empty">还没有阵容，创建一个即可自动加入该球员。</div>
                  ) : (
                    <div className="lineup-menu-list">
                      {lineups.map((l) => {
                        const inLineup = l.playerIds.includes(p.id);
                        const full = !inLineup && l.playerIds.length >= l.capacity;
                        return (
                          <button
                            key={l.id}
                            type="button"
                            role="menuitemcheckbox"
                            aria-checked={inLineup}
                            className={`lineup-menu-item ${inLineup ? 'in' : ''}`}
                            disabled={full}
                            title={full ? '该阵容人数已满' : inLineup ? `点击从「${l.name}」移出` : `点击加入「${l.name}」`}
                            onClick={() => onToggleLineup(l.id, p.id)}
                          >
                            <span className="lineup-menu-mark">{inLineup ? <IconCheck size={13} /> : <IconPlus size={13} />}</span>
                            <span className="lineup-menu-text"><b>{l.name}</b><small>{l.playerIds.length} / {l.capacity} 人{full ? ' · 人数已满' : inLineup ? ' · 已在阵容' : ''}</small></span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <button type="button" className="lineup-menu-create" onClick={() => { setLineupMenuOpen(false); onCreateLineupWithPlayer(p.id); }}>
                    <IconPlus size={13} /> 新建阵容并加入
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="hero-lineups">
            <span className="hero-lineups-label"><IconUsers size={13} /> 当前所在阵容{memberships.length > 0 && <em>{memberships.length}</em>}</span>
            {memberships.length > 0 ? (
              <div className="hero-lineups-chips">
                {memberships.map((l) => (
                  <span key={l.id} className="hero-lineup-chip" title={`${l.name}：${l.playerIds.length} / ${l.capacity} 人`}>
                    {l.name}<small>{l.playerIds.length}/{l.capacity}</small>
                  </span>
                ))}
              </div>
            ) : (
              <span className="hero-lineups-empty">尚未加入任何阵容</span>
            )}
          </div>
        </div>

        <div className="drawer-tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`drawer-tab ${tab === t.key ? 'active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              <span className="drawer-tab-zh">{t.zh}</span>
              <span className="drawer-tab-en">{t.en}</span>
              {t.key === 'badges' && <span className="tab-count">{totalBadges}</span>}
            </button>
          ))}
        </div>

        <div className="drawer-body">
          {tab === 'overview' && (
            <div className="tab-pane">
              {!p.avail && (
                <div className="unavailable-note">
                  <b>该版本未公布综合评分</b>
                  <span>数据源对此页面显示 Rating Unavailable（--）。已发布的基础资料与部分属性仍按原样保留，数值筛选时不会把该版本当作低分球员。</span>
                </div>
              )}
              {p.avail && (
                <section className="detail-card">
                  <div className="detail-card-head">
                    <div><h3>能力雷达 <small>Ability Radar</small></h3><p>六大类综合评分，满分 99</p></div>
                  </div>
                  <div className="radar-wrap">
                    {hasRadar ? <RadarChart values={radarValues} /> : <div className="inline-empty">该版本暂无六大类评分数据。</div>}
                    <div className="category-grid">
                      {meta.categoryOrder.slice(0, 6).map((ck) => {
                        const [grade, num, delta] = catVal(ck);
                        const c = meta.categories[ck];
                        return (
                          <div key={ck} className="cat-card">
                            <div className="cat-card-top"><span>{c.zh}</span><small>{c.en}</small></div>
                            <div className="cat-card-bottom">
                              <b>{grade ?? '—'}</b>
                              {delta != null && <DeltaTag delta={delta} compact />}
                            </div>
                            <div className="cat-bar"><i style={{ width: `${Math.max(0, Math.min(100, num ?? 0))}%` }} /></div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="extra-cats">
                    {['intangibles', 'potential', 'total_attributes'].map((ck) => {
                      const [grade, num, delta] = catVal(ck);
                      const c = meta.categories[ck];
                      const display = ck === 'total_attributes' && num != null ? num.toLocaleString() : grade ?? '—';
                      const bounds = ck === 'intangibles' ? 99 : ck === 'total_attributes' ? 3300 : 0;
                      return (
                        <div key={ck} className="extra-cat-card">
                          <div><span>{c.zh}</span><small>{c.en}</small></div>
                          <div className="extra-cat-val"><b>{display}</b>{delta != null && <DeltaTag delta={delta} compact />}</div>
                          {ck !== 'potential' && num != null && <div className="cat-bar"><i style={{ width: `${Math.min(100, (num / bounds) * 100)}%` }} /></div>}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              <section className="detail-card">
                <div className="detail-card-head">
                  <div><h3>基础资料 <small>Player Bio</small></h3></div>
                </div>
                {p.archetype && (
                  <div className="archetype-row">
                    <span>打法原型 <small>Archetype</small></span>
                    <b>{p.archetype}</b>
                  </div>
                )}
                <div className="bio-grid">
                  {bioItems.map((b) => (
                    <div key={b.en} className="bio-item">
                      <span className="bio-label">{b.zh} <small>{b.en}</small></span>
                      <span className="bio-value">{b.value}</span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {tab === 'attributes' && (
            <div className="tab-pane">
              {!p.avail && <div className="unavailable-note compact"><b>部分属性未公布</b><span>站点对部分单元格显示“--”，对应数值展示为“—”，不参与数值筛选与比较。</span></div>}
              {meta.attrGroups.map((g) => {
                const catKey = g.key;
                const [grade, , delta] = catVal(catKey);
                return (
                  <section key={g.key} className="detail-card attr-detail-card">
                    <div className="detail-card-head attr-detail-head">
                      <div><h3>{g.zh} <small>{g.en}</small></h3></div>
                      <div className="attr-group-grade">
                        {grade && grade !== '--' ? <b>{grade}</b> : <b className="muted">—</b>}
                        {delta != null && <DeltaTag delta={delta} compact />}
                      </div>
                    </div>
                    <div className="detail-attr-list">
                      {g.attrs.map((ak) => {
                        const i = meta.attrOrder.indexOf(ak);
                        const def = meta.attrDefs[ak];
                        const [v, d] = p.attrs[i] ?? [null, null];
                        return (
                          <div key={ak} className={`detail-attr ${v == null ? 'na' : ''}`}>
                            <div className="detail-attr-label">
                              <span className="detail-attr-zh">{def.zh}</span>
                              <small>{def.en}</small>
                            </div>
                            <div className="detail-attr-bar">
                              <div className="detail-attr-track">
                                <i style={{ width: `${v ?? 0}%` }} className={v != null && v >= 90 ? 'elite' : v != null && v >= 85 ? 'great' : ''} />
                                {v != null && v >= 90 && <span className="bar-shine" style={{ left: `${Math.min(v, 96)}%` }} />}
                              </div>
                            </div>
                            <div className="detail-attr-value">{v ?? '—'}</div>
                            <div className="detail-attr-delta">{d != null && d !== 0 ? <DeltaTag delta={d} compact /> : <span className="delta-none">·</span>}</div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
              <div className="detail-footnote">属性数值与 delta 来自 2K27 球员页；涨跌表示当前版本相对上次更新的变化，并非历史评分序列。</div>
            </div>
          )}

          {tab === 'badges' && (
            <div className="tab-pane">
              <section className="detail-card badge-summary-card">
                <div className="detail-card-head">
                  <div><h3>徽章总览 <small>Badge Summary</small></h3><p>共 {totalBadges} 枚徽章 · 按站点的等级与类别统计</p></div>
                </div>
                <div className="badge-tier-summary">
                  {[...meta.tiers].reverse().map((t) => {
                    const count = p.bc[5 - t.rank] ?? 0;
                    return (
                      <div key={t.key} className="tier-stat" style={{ ['--tier-color' as string]: t.color }}>
                        <span className="tier-dot" />
                        <b>{count}</b>
                        <span className="tier-name">{t.zh}<small>{t.en}</small></span>
                      </div>
                    );
                  })}
                  <div className="tier-stat total">
                    <span className="tier-dot" />
                    <b>{totalBadges}</b>
                    <span className="tier-name">总计<small>Total</small></span>
                  </div>
                </div>
              </section>
              {totalBadges === 0 ? (
                <div className="detail-empty">
                  <IconBasketball size={34} />
                  <h4>该版本未列出徽章</h4>
                  <p>数据源的这个历史版本没有徽章信息；现役与自由球员页面通常包含完整徽章。</p>
                </div>
              ) : (
                <>
                  <div className="badge-filter-row">
                    <button type="button" className={`badge-cat-chip ${badgeCat === 'all' ? 'active' : ''}`} onClick={() => setBadgeCat('all')}>全部 <small>{p.badges.length}</small></button>
                    {badgeCats.map((c) => {
                      const n = p.badges.filter(([name]) => meta.badges[name]?.category === c).length;
                      return (
                        <button key={c} type="button" className={`badge-cat-chip ${badgeCat === c ? 'active' : ''}`} onClick={() => setBadgeCat(c)}>
                          {meta.badgeCategories[c] ?? c} <small>{c} · {n}</small>
                        </button>
                      );
                    })}
                  </div>
                  <div className="badge-card-list">
                    {visibleBadges.map(([name, rank], idx) => {
                      const b = meta.badges[name];
                      const tier = meta.tiers.find((t) => t.rank === rank);
                      if (!b) return null;
                      return (
                        <div key={`${name}-${rank}-${idx}`} className="badge-detail-card" style={{ ['--tier-color' as string]: tier?.color ?? '#94a3b8' }} title={b.descEn}>
                          <div className="badge-medal" style={{ background: `linear-gradient(145deg, ${tier?.color ?? '#94a3b8'}, ${tier?.color ?? '#94a3b8'}66)` }}>{tier?.zh.slice(0, 1)}</div>
                          <div className="badge-detail-main">
                            <div className="badge-detail-title">
                              <h4>{b.zh} <small>{b.en}</small></h4>
                              <span className="badge-cat-tag">{meta.badgeCategories[b.category] ?? b.category} <small>{b.category}</small></span>
                            </div>
                            <p>{b.descZh || b.descEn}</p>
                            <div className="badge-detail-foot">
                              <TierPill rank={rank} meta={meta} />
                              <span className="badge-desc-en">{b.descEn}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'hotzones' && (
            <div className="tab-pane">
              {p.hz == null ? (
                <div className="detail-empty">
                  <IconBasketball size={38} />
                  <h4>该版本未发布热区</h4>
                  <p>数据源只为现役球员与自由球员页提供 14 区域热区图；{ptDef?.zh ?? '此范围'}版本没有热区数据。</p>
                </div>
              ) : (
                <section className="detail-card">
                  <div className="detail-card-head">
                    <div><h3>投篮热区 <small>Hot Zones</small></h3><p>14 个区域的冷热分布 · 半场示意图</p></div>
                  </div>
                  <HotCourt meta={meta} player={p} />
                </section>
              )}
            </div>
          )}
        </div>

        <div className="drawer-foot">
          <a href={p.url} target="_blank" rel="noreferrer" className="source-link">
            查看原始数据源 2kratings.com <IconArrowUpRight size={13} />
          </a>
          <span>快照 2026-12-24 · {p.key}</span>
        </div>
      </aside>
    </div>
  );
}
