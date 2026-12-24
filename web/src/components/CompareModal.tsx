import { useEffect, useMemo } from 'react';
import type { Meta, Player } from '../types';
import { totalBadges } from '../filters';
import { IconX } from '../icons';
import { DeltaTag, Monogram, TierPill } from './Bits';

interface Props {
  meta: Meta;
  players: Player[];
  onRemove: (key: string) => void;
  onClear: () => void;
  onClose: () => void;
}

function bestIdx(vals: (number | null)[]): Set<number> {
  const nums = vals.filter((v): v is number => v != null);
  const res = new Set<number>();
  if (nums.length < 2) return res;
  const max = Math.max(...nums);
  const min = Math.min(...nums);
  if (max === min) return res;
  vals.forEach((v, i) => { if (v === max) res.add(i); });
  return res;
}

export default function CompareModal({ meta, players, onRemove, onClear, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const badgeMaps = useMemo(() => players.map((p) => {
    const m = new Map<string, number>();
    for (const [name, rank] of p.badges) if ((m.get(name) ?? 0) < rank) m.set(name, rank);
    return m;
  }), [players]);

  const badgeNames = useMemo(() => {
    const names = new Set<string>();
    for (const m of badgeMaps) for (const [n] of m) names.add(n);
    return [...names].sort((a, b) => {
      const ca = meta.badgeCategoryOrder.indexOf(meta.badges[a]?.category ?? '');
      const cb = meta.badgeCategoryOrder.indexOf(meta.badges[b]?.category ?? '');
      if (ca !== cb) return ca - cb;
      let ma = 0, mb = 0;
      for (const m of badgeMaps) { ma = Math.max(ma, m.get(a) ?? 0); mb = Math.max(mb, m.get(b) ?? 0); }
      if (mb !== ma) return mb - ma;
      return (meta.badges[a]?.zh ?? a).localeCompare(meta.badges[b]?.zh ?? b, 'zh-Hans-CN');
    });
  }, [badgeMaps, meta]);

  const catNum = (p: Player, i: number) => p.cats[i]?.[1] ?? null;
  const catText = (p: Player, i: number) => p.cats[i]?.[0] ?? '—';
  const colCount = players.length + 1;

  const renderBestRow = (labelZh: string, labelEn: string, vals: (number | null)[], fmt: (v: number | null, i: number) => React.ReactNode = (v) => (v == null ? '—' : v), showDeltaFrom?: (i: number) => number | null) => {
    const best = bestIdx(vals);
    return (
      <tr>
        <th className="cmp-row-label"><span>{labelZh}</span><small>{labelEn}</small></th>
        {vals.map((v, i) => (
          <td key={i} className={`cmp-cell ${best.has(i) ? 'best' : ''}`}>
            <span className="cmp-val">{fmt(v, i)}</span>
            {showDeltaFrom && <DeltaTag delta={showDeltaFrom(i)} compact />}
          </td>
        ))}
      </tr>
    );
  };

  const ovrVals = players.map((p) => p.ovr);
  const totalAttrVals = players.map((p) => catNum(p, 8));

  return (
    <div className="modal-layer" role="dialog" aria-modal="true" aria-label="球员对比">
      <div className="modal-scrim" onClick={onClose} />
      <div className="compare-modal">
        <div className="compare-head">
          <div>
            <div className="results-eyebrow"><span className="live-dot" /> HEAD-TO-HEAD</div>
            <h2>球员对比 <small>Player Comparison</small> <span className="compare-count">{players.length} / 4</span></h2>
          </div>
          <div className="compare-head-actions">
            <button type="button" className="btn btn-ghost small" onClick={onClear}>清空对比</button>
            <button type="button" className="icon-btn close-btn" onClick={onClose} aria-label="关闭对比"><IconX size={19} /></button>
          </div>
        </div>
        <div className="compare-scroll">
          <table className="compare-table" style={{ minWidth: `${200 + players.length * 170}px` }}>
            <thead>
              <tr>
                <th className="cmp-corner">
                  <div className="cmp-hint">高亮单元格 <span className="best-sample">最佳</span></div>
                  <small>数值越大越优</small>
                </th>
                {players.map((p) => (
                  <th key={p.key} className="cmp-player-head">
                    <button type="button" className="cmp-remove" onClick={() => onRemove(p.key)} aria-label={`移除 ${p.nameZh}（${p.name}）`}><IconX size={13} /></button>
                    <Monogram name={p.name} size={46} />
                    <div className="cmp-player-name">{p.nameZh}</div>
                    <div className="cmp-player-en">{p.name}</div>
                    <div className="cmp-player-meta">
                      <span>{p.pos.join(' / ')}</span>
                      <span>{p.teamZh}</span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="cmp-section-row"><td colSpan={colCount}><span>核心数据</span><small>Core</small></td></tr>
              {renderBestRow('综合评分', 'Overall', ovrVals, (v) => (v == null ? '—' : <span className={`ovr-chip ovr-${v >= 95 ? 'elite' : v >= 90 ? 'great' : v >= 85 ? 'good' : v >= 80 ? 'solid' : 'base'}`}>{v}</span>), (i) => players[i].delta)}
              {renderBestRow('属性总和', 'Total Attributes', totalAttrVals, (v) => (v == null ? '—' : v.toLocaleString()), (i) => players[i].cats[8]?.[2] ?? null)}
              <tr>
                <th className="cmp-row-label"><span>徽章总数</span><small>Total Badges</small></th>
                {players.map((p, i) => {
                  const vals = players.map(totalBadges);
                  const best = bestIdx(vals);
                  return (
                    <td key={i} className={`cmp-cell ${best.has(i) ? 'best' : ''}`}>
                      <span className="cmp-val">{totalBadges(p)}</span>
                      <small className="cmp-goldplus">金+ {p.badges.filter(([, r]) => r >= 3).length}</small>
                    </td>
                  );
                })}
              </tr>
              <tr>
                <th className="cmp-row-label"><span>基础资料</span><small>Bio</small></th>
                {players.map((p) => (
                  <td key={p.key} className="cmp-cell cmp-bio-cell">
                    <div>{p.htCm ? `${p.htCm} cm` : '—'} <small>身高</small></div>
                    <div>{p.wtKg ? `${p.wtKg} kg` : '—'} <small>体重</small></div>
                    <div>{p.wsCm ? `${p.wsCm} cm` : '—'} <small>臂展</small></div>
                    <div>{p.yrs != null ? `${p.yrs} 年` : '—'} <small>球龄</small></div>
                  </td>
                ))}
              </tr>

              <tr className="cmp-section-row"><td colSpan={colCount}><span>综合类别</span><small>Categories</small></td></tr>
              {meta.categoryOrder.map((ck, i) => {
                const vals = players.map((p) => catNum(p, i));
                const isNumeric = ck !== 'potential';
                const best = isNumeric ? bestIdx(vals) : new Set<number>();
                return (
                  <tr key={ck}>
                    <th className="cmp-row-label"><span>{meta.categories[ck].zh}</span><small>{meta.categories[ck].en}</small></th>
                    {players.map((p, j) => (
                      <td key={j} className={`cmp-cell ${best.has(j) ? 'best' : ''}`}>
                        <span className="cmp-val">{ck === 'total_attributes' ? (p.avail ? (p.cats[i]?.[0] ?? '—') : '—') : catText(p, i)}</span>
                        {p.cats[i]?.[2] != null && <DeltaTag delta={p.cats[i][2]} compact />}
                      </td>
                    ))}
                  </tr>
                );
              })}

              {meta.attrGroups.map((g) => (
                <FragmentGroup key={g.key} zh={g.zh} en={g.en} colCount={colCount}>
                  {g.attrs.map((ak) => {
                    const i = meta.attrOrder.indexOf(ak);
                    const def = meta.attrDefs[ak];
                    const vals = players.map((p) => p.attrs[i]?.[0] ?? null);
                    const best = bestIdx(vals);
                    return (
                      <tr key={ak}>
                        <th className="cmp-row-label"><span>{def.zh}</span><small>{def.en}</small></th>
                        {players.map((p, j) => {
                          const v = vals[j];
                          const d = p.attrs[i]?.[1] ?? null;
                          return (
                            <td key={p.key} className={`cmp-cell ${best.has(j) ? 'best' : ''}`}>
                              <span className="cmp-val">{v == null ? '—' : v}</span>
                              {d != null && d !== 0 && <DeltaTag delta={d} compact />}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </FragmentGroup>
              ))}

              <tr className="cmp-section-row"><td colSpan={colCount}><span>徽章明细</span><small>Badge Matrix · 每名球员取该徽章最高等级</small></td></tr>
              {badgeNames.length === 0 ? (
                <tr><td colSpan={colCount} className="cmp-empty-cell">所选球员均未列出徽章</td></tr>
              ) : (
                badgeNames.map((name) => {
                  const ranks = badgeMaps.map((m) => m.get(name) ?? 0);
                  const maxR = Math.max(...ranks);
                  const minR = Math.min(...ranks);
                  const b = meta.badges[name];
                  return (
                    <tr key={name}>
                      <th className="cmp-row-label badge-row-label">
                        <span>{b?.zh ?? name}<small>{b?.en ?? name}</small></span>
                        <em>{b?.categoryZh ?? ''}</em>
                      </th>
                      {players.map((p, j) => {
                        const rank = ranks[j];
                        const best = rank === maxR && maxR > minR && maxR > 0;
                        return (
                          <td key={p.key} className={`cmp-cell cmp-badge-cell ${best ? 'best' : ''}`}>
                            {rank > 0 ? <TierPill rank={rank} meta={meta} short /> : <span className="cell-na">—</span>}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="compare-foot">
          <span><b>最佳</b> 高亮仅在所选球员该项数值不完全相同时出现；缺失值不参与比较。</span>
          <span>徽章：传奇 &gt; 名人堂 &gt; 金 &gt; 银 &gt; 铜</span>
        </div>
      </div>
    </div>
  );
}

function FragmentGroup({ zh, en, colCount, children }: { zh: string; en: string; colCount: number; children: React.ReactNode }) {
  return (
    <>
      <tr className="cmp-section-row"><td colSpan={colCount}><span>{zh}</span><small>{en}</small></td></tr>
      {children}
    </>
  );
}
