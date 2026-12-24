import { useEffect, useState } from 'react';
import type { Meta, Player } from '../types';
import {
  clampTarget, computeLineupStats, formatNum, TIER_DEFS, type Lineup, type LineupStats, type TierKey,
} from '../lineups';
import {
  IconChevronRight, IconDownload, IconInfo, IconPlus, IconReset, IconTrash, IconUpload, IconUsers, IconX,
} from '../icons';
import { EmptyState, Monogram, OvrChip } from './Bits';

interface HomeProps {
  meta: Meta;
  lineups: Lineup[];
  playersById: Map<string, Player>;
  onCreate: () => void;
  onImport: () => void;
  onExportAll: () => void;
  onSelect: (id: string) => void;
  onExportLineup: (lineup: Lineup) => void;
  onGoLibrary: () => void;
}

function fmtDate(iso: string): string {
  try {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  } catch {
    return '';
  }
}

export function LineupsHome({ meta, lineups, playersById, onCreate, onImport, onExportAll, onSelect, onExportLineup, onGoLibrary }: HomeProps) {
  return (
    <main className="view-page lineups-view">
      <div className="view-head">
        <div>
          <div className="results-eyebrow"><span className="live-dot" /> LINEUPS · 我的阵容</div>
          <h1 className="results-title">
            阵容管理
            <span className="results-count"><b>{lineups.length}</b> 个阵容</span>
          </h1>
          <div className="results-meta">
            <span>可创建多个阵容</span>
            <span>每名球员可同时加入多个阵容</span>
            <span>默认 {10} 人 · 档位目标 95 / 85 / 75</span>
          </div>
        </div>
        <div className="toolbar-actions">
          <button type="button" className="btn btn-ghost" onClick={onImport}><IconUpload size={15} /> 导入阵容</button>
          <button type="button" className="btn btn-ghost" onClick={onExportAll} disabled={lineups.length === 0}><IconDownload size={15} /> 导出全部</button>
          <button type="button" className="btn btn-primary" onClick={onCreate}><IconPlus size={15} /> 新建阵容</button>
        </div>
      </div>

      <div className="view-info-strip">
        <IconInfo size={15} />
        <span>每个阵容独立设置 <b>人数上限</b> 与三档 <b>目标平均分</b>（90档 90–99 默认 95、80档 80–89 默认 85、70档 70–79 默认 75）；任意档位实际平均分超过目标时会立即提示。</span>
      </div>

      {lineups.length === 0 ? (
        <div className="view-empty-shell">
          <EmptyState
            title="还没有阵容"
            hint="创建一个阵容，设置人数上限与 90 / 80 / 70 分档目标平均分；也可以粘贴导出字符串直接导入。"
            action={
              <div className="empty-actions">
                <button type="button" className="btn btn-primary" onClick={onCreate}><IconPlus size={15} /> 新建阵容</button>
                <button type="button" className="btn btn-ghost" onClick={onImport}><IconUpload size={15} /> 导入阵容字符串</button>
                <button type="button" className="btn btn-ghost" onClick={onGoLibrary}>先去球员库看看</button>
              </div>
            }
          />
        </div>
      ) : (
        <div className="lineup-grid">
          {lineups.map((lineup) => {
            const stats = computeLineupStats(lineup, playersById);
            const hasWarning = stats.overCount > 0 || stats.capacityOver;
            return (
              <article
                key={lineup.id}
                className={`lineup-card ${hasWarning ? 'has-warning' : ''}`}
                onClick={() => onSelect(lineup.id)}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(lineup.id); } }}
              >
                <div className="lineup-card-glow" />
                <div className="lineup-card-head">
                  <div className="lineup-card-icon"><IconUsers size={20} /></div>
                  <div className="lineup-card-title">
                    <h3>{lineup.name}</h3>
                    <span>更新于 {fmtDate(lineup.updatedAt)}</span>
                  </div>
                  <button type="button" className="row-icon-btn card-export-btn" onClick={(e) => { e.stopPropagation(); onExportLineup(lineup); }} title="导出该阵容字符串" aria-label={`导出 ${lineup.name}`}>
                    <IconDownload size={15} />
                  </button>
                </div>
                <div className="lineup-card-summary">
                  <div className="lineup-big-stat">
                    <span>整体平均 OVR</span>
                    <b>{formatNum(stats.avg)}</b>
                  </div>
                  <div className={`lineup-count-pill ${stats.capacityOver ? 'over' : ''}`}>
                    <b>{stats.count}</b><span>/ {lineup.capacity} 人</span>
                  </div>
                </div>
                <div className="lineup-mini-tiers">
                  {stats.tierStats.map((t) => (
                    <div key={t.key} className={`mini-tier ${t.over ? 'over' : ''} ${t.count === 0 ? 'empty' : ''}`}>
                      <div className="mini-tier-name">{t.zh}<small>{t.range}</small></div>
                      <div className="mini-tier-avg">{formatNum(t.avg)}</div>
                      <div className="mini-tier-status">
                        {t.count === 0 ? '暂无球员' : t.over ? `超出 +${formatNum(t.diff)}` : `未超 · 目标 ${t.target}`}
                      </div>
                    </div>
                  ))}
                </div>
                {hasWarning && (
                  <div className="lineup-card-warning">
                    <IconInfo size={14} />
                    <span>
                      {stats.overCount > 0 && `${stats.overCount} 个档位平均分超出目标`}
                      {stats.overCount > 0 && stats.capacityOver ? ' · ' : ''}
                      {stats.capacityOver && `人数超出 ${stats.count - lineup.capacity} 人`}
                    </span>
                  </div>
                )}
                <div className="lineup-card-roster">
                  {stats.roster.length === 0 ? (
                    <span className="lineup-empty-hint">还没有球员，点击卡片进入并添加</span>
                  ) : (
                    <>
                      <div className="roster-stack">
                        {stats.roster.slice(0, 7).map((p) => <Monogram key={p.id} name={p.name} size={27} />)}
                        {stats.roster.length > 7 && <span className="roster-more">+{stats.roster.length - 7}</span>}
                      </div>
                      <div className="lineup-card-names">{stats.roster.slice(0, 3).map((p) => p.nameZh).join(' · ')}{stats.roster.length > 3 ? ' 等' : ''}</div>
                    </>
                  )}
                </div>
                <div className="lineup-card-foot">
                  <span>查看并编辑阵容</span>
                  <IconChevronRight size={15} />
                </div>
              </article>
            );
          })}
          <button type="button" className="lineup-card add-lineup-card" onClick={onCreate}>
            <div className="add-lineup-plus"><IconPlus size={24} /></div>
            <b>新建阵容</b>
            <span>设置人数与三档目标平均分</span>
          </button>
        </div>
      )}
    </main>
  );
}

interface LocalNumProps {
  value: number;
  onCommit: (n: number) => void;
  min: number;
  max: number;
  step?: number;
  integer?: boolean;
  label: string;
}
export function LocalNumberInput({ value, onCommit, min, max, step = 1, integer = false, label }: LocalNumProps) {
  const [text, setText] = useState(String(value));
  useEffect(() => { setText(String(value)); }, [value]);
  const normalize = (raw: string): number | null => {
    if (raw.trim() === '') return null;
    let n = Number(raw);
    if (!Number.isFinite(n)) return null;
    n = integer ? Math.round(n) : Math.round(n * 10) / 10;
    n = Math.min(max, Math.max(min, n));
    return n;
  };
  const commit = (raw: string) => {
    const n = normalize(raw);
    if (n == null) { setText(String(value)); return; }
    onCommit(n);
    setText(String(n));
  };
  return (
    <input
      className="num-input"
      type="number"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={text}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        const n = normalize(raw);
        if (n != null && Math.abs(n - Number(raw)) < 1e-9) onCommit(n);
      }}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
      onClick={(e) => e.stopPropagation()}
    />
  );
}

interface DetailProps {
  meta: Meta;
  lineup: Lineup;
  stats: LineupStats;
  onBack: () => void;
  onUpdate: (patch: Partial<Pick<Lineup, 'name' | 'capacity' | 'targets' | 'playerIds'>>) => void;
  onDelete: () => void;
  onExport: () => void;
  onImport: () => void;
  onOpenPlayer: (id: string) => void;
  onOpenAddPlayer: () => void;
  onRemovePlayer: (id: string) => void;
}

export function LineupDetail({ meta, lineup, stats, onBack, onUpdate, onDelete, onExport, onImport, onOpenPlayer, onOpenAddPlayer, onRemovePlayer }: DetailProps) {
  const [confirmDel, setConfirmDel] = useState(false);
  const full = stats.count >= lineup.capacity;
  const overfull = stats.count > lineup.capacity;
  const lowOrUnrated = [...stats.other, ...stats.unrated];

  return (
    <main className="view-page lineup-detail-view">
      <div className="lineup-detail-top">
        <button type="button" className="back-btn" onClick={onBack}><IconChevronRight size={14} className="back-icon" /> 全部阵容</button>
        <span className="lineup-detail-crumb">LINEUP EDITOR · 阵容编辑器</span>
      </div>

      <div className="lineup-detail-head">
        <div className="lineup-title-block">
          <div className="lineup-title-icon"><IconUsers size={22} /></div>
          <div className="lineup-title-fields">
            <label htmlFor="lineup-name-input" className="sr-only">阵容名称</label>
            <input
              id="lineup-name-input"
              className="lineup-name-input"
              value={lineup.name}
              maxLength={60}
              onChange={(e) => onUpdate({ name: e.target.value.slice(0, 60) })}
              placeholder="阵容名称"
              aria-label="阵容名称"
            />
            <div className="lineup-title-meta">更新于 {fmtDate(lineup.updatedAt)} · {lineup.playerIds.length} 个固定球员 ID</div>
          </div>
        </div>
        <div className="toolbar-actions lineup-detail-actions">
          <button type="button" className="btn btn-ghost" onClick={onImport}><IconUpload size={15} /> 导入阵容</button>
          <button type="button" className="btn btn-ghost" onClick={onExport}><IconDownload size={15} /> 导出阵容</button>
          {!confirmDel ? (
            <button type="button" className="btn btn-ghost danger" onClick={() => setConfirmDel(true)}><IconTrash size={15} /> 删除</button>
          ) : (
            <span className="delete-confirm">
              <button type="button" className="btn btn-danger small" onClick={() => { setConfirmDel(false); onDelete(); }}>确认删除</button>
              <button type="button" className="btn btn-ghost small" onClick={() => setConfirmDel(false)}>取消</button>
            </span>
          )}
          <button type="button" className="btn btn-primary" onClick={onOpenAddPlayer} disabled={full} title={full ? '人数已达上限，请先增加人数或移除球员' : '搜索并添加球员'}>
            <IconPlus size={15} /> 添加球员
          </button>
        </div>
      </div>

      {(stats.overCount > 0 || stats.capacityOver) ? (
        <div className="lineup-alert" role="alert">
          <div className="lineup-alert-icon"><IconInfo size={20} /></div>
          <div>
            <b>阵容超过平均分提示</b>
            <ul>
              {stats.overTiers.map((t) => (
                <li key={t.key}>{t.zh}（{t.range}）当前平均 <strong>{formatNum(t.avg)}</strong>，超过设定目标 <strong>{t.target}</strong>，超出 <em>+{formatNum(t.diff)}</em> 分</li>
              ))}
              {stats.capacityOver && <li>阵容人数 <strong>{stats.count}</strong> 超过设定人数 <strong>{lineup.capacity}</strong>，超出 <em>{stats.count - lineup.capacity}</em> 人</li>}
            </ul>
          </div>
        </div>
      ) : stats.ratedCount > 0 ? (
        <div className="lineup-ok-bar">
          <span className="ok-dot" />
          各档位平均分均未超过目标（90档 ≤ {lineup.targets['90']} · 80档 ≤ {lineup.targets['80']} · 70档 ≤ {lineup.targets['70']}）
        </div>
      ) : null}

      <div className="lineup-summary-row">
        <div className={`summary-card capacity-card ${stats.capacityOver ? 'over' : ''}`}>
          <div className="summary-card-label">阵容人数 <small>ROSTER SIZE</small></div>
          <div className="capacity-control">
            <LocalNumberInput value={lineup.capacity} min={1} max={99} step={1} integer label="阵容人数上限" onCommit={(n) => onUpdate({ capacity: n })} />
            <span className="capacity-unit">人上限</span>
            <span className={`capacity-now ${stats.capacityOver ? 'over' : ''}`}>当前 <b>{stats.count}</b> / {lineup.capacity}</span>
          </div>
          <div className="summary-card-hint">{stats.capacityOver ? `超出 ${stats.count - lineup.capacity} 人，请增加上限或移除球员` : full ? '人数已达上限，添加按钮暂时停用' : `还可添加 ${lineup.capacity - stats.count} 人`}</div>
        </div>
        <div className="summary-card avg-card">
          <div className="summary-card-label">整体平均 OVR <small>LINEUP AVG</small></div>
          <div className="summary-avg-value">{formatNum(stats.avg)}<small>/ 99</small></div>
          <div className="summary-card-hint">{stats.ratedCount} 名有评分球员参与计算{stats.unrated.length > 0 ? ` · ${stats.unrated.length} 名无评分未计入` : ''}</div>
        </div>
        <div className={`summary-card status-card ${stats.overCount > 0 ? 'over' : ''}`}>
          <div className="summary-card-label">档位均值状态 <small>TIER CHECK</small></div>
          <div className="summary-tier-statuses">
            {stats.tierStats.map((t) => (
              <span key={t.key} className={`tier-status-pill ${t.over ? 'over' : t.count === 0 ? 'empty' : 'ok'}`}>
                {t.zh} {formatNum(t.avg)} {t.over ? `↑ 超 +${formatNum(t.diff)}` : t.count === 0 ? '暂无' : 'OK'}
              </span>
            ))}
          </div>
          <div className="summary-card-hint">{stats.overCount > 0 ? `${stats.overCount} 个档位超过目标平均分` : '实际平均分 > 目标平均分时触发提示'}</div>
        </div>
      </div>

      <div className="tier-grid">
        {stats.tierStats.map((t) => {
          const pct = Math.max(0, Math.min(100, t.avg ?? 0));
          const targetPct = Math.max(0, Math.min(100, t.target));
          return (
            <section key={t.key} className={`tier-card ${t.over ? 'is-over' : ''} ${t.count === 0 ? 'is-empty' : ''}`}>
              <div className="tier-card-head">
                <div>
                  <h3>{t.zh} <span>{t.range}</span></h3>
                  <small>{t.en} · {t.count} 人</small>
                </div>
                <span className={`tier-state-badge ${t.over ? 'over' : t.count === 0 ? 'empty' : 'ok'}`}>
                  {t.count === 0 ? '暂无球员' : t.over ? `超出 +${formatNum(t.diff)}` : '未超目标'}
                </span>
              </div>
              <div className="tier-metrics">
                <div className="tier-avg-box">
                  <span>实际平均分 <small>Actual Avg</small></span>
                  <b>{formatNum(t.avg, 2)}</b>
                </div>
                <div className="tier-target-box">
                  <label htmlFor={`tier-target-${t.key}`}>目标平均分 <small>Target</small></label>
                  <div className="target-input-wrap">
                    <LocalNumberInput
                      value={t.target}
                      min={t.min}
                      max={t.max}
                      step={0.5}
                      label={`${t.zh}目标平均分（${t.min}-${t.max}）`}
                      onCommit={(n) => onUpdate({ targets: { ...lineup.targets, [t.key as TierKey]: clampTarget(t.key as TierKey, n) } })}
                    />
                    <button type="button" className="target-reset-mini" title={`恢复默认 ${t.defaultTarget}`} onClick={() => onUpdate({ targets: { ...lineup.targets, [t.key as TierKey]: t.defaultTarget } })}>
                      <IconReset size={12} />
                    </button>
                  </div>
                </div>
              </div>
              <div className="tier-meter" title={`实际平均 ${formatNum(t.avg, 2)} / 目标 ${t.target}`}>
                <div className="tier-meter-fill" style={{ width: `${pct}%` }} />
                <div className="tier-meter-target" style={{ left: `${targetPct}%` }}><span>目标 {t.target}</span></div>
              </div>
              <div className="tier-meter-axis"><span>{t.min}</span><span>{t.max}</span></div>
              {t.count === 0 ? (
                <div className="tier-empty-state">此档位暂无球员，可点击右上角「添加球员」加入 OVR {t.range} 的球员。</div>
              ) : (
                <div className="tier-player-list">
                  {t.players.map((p) => (
                    <div
                      key={p.id}
                      className="tier-player-row"
                      onClick={() => onOpenPlayer(p.id)}
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpenPlayer(p.id); } }}
                    >
                      <Monogram name={p.name} size={30} />
                      <div className="tier-player-text">
                        <b title={p.name}>{p.nameZh}</b>
                        <small title={`${p.name} · ${p.teamZh} · ${p.pos.join(' / ')}`}>{p.name} · {p.teamZh} · {p.pos.join(' / ')}</small>
                      </div>
                      <OvrChip value={p.ovr} delta={p.delta} size="sm" />
                      <button type="button" className="tier-remove-btn" title={`从阵容移除 ${p.nameZh}（${p.name}）`} aria-label={`从阵容移除 ${p.nameZh}（${p.name}）`} onClick={(e) => { e.stopPropagation(); onRemovePlayer(p.id); }}>
                        <IconX size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {lowOrUnrated.length > 0 && (
        <section className="lineup-uncounted-card">
          <div className="uncounted-head">
            <div><h3>未计入档位均值的球员 <small>Uncounted for tier averages</small></h3><p>OVR 低于 70 或没有评分的球员仍计入阵容人数，但不参与 90 / 80 / 70 档平均分计算。</p></div>
          </div>
          <div className="uncounted-list">
            {lowOrUnrated.map((p) => (
              <div key={p.id} className="tier-player-row uncounted-row" onClick={() => onOpenPlayer(p.id)}>
                <Monogram name={p.name} size={28} />
                <div className="tier-player-text"><b title={p.name}>{p.nameZh}</b><small title={p.name}>{p.name} · {p.teamZh} · {p.ovr == null ? '无评分' : `OVR ${p.ovr}（70 以下）`}</small></div>
                {p.ovr != null ? <OvrChip value={p.ovr} size="sm" /> : <span className="na-badge">无评分</span>}
                <button type="button" className="tier-remove-btn" title={`从阵容移除 ${p.nameZh}（${p.name}）`} aria-label={`从阵容移除 ${p.nameZh}（${p.name}）`} onClick={(e) => { e.stopPropagation(); onRemovePlayer(p.id); }}><IconX size={14} /></button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="lineup-rule-note">
        <IconInfo size={14} />
        <span>统计规则：按 OVR 分为 90分档（90–99）、80分档（80–89）、70分档（70–79）；每档实际平均分超过该档设定目标时给出提示。默认目标为 95 / 85 / 75，可随时调整。阵容为空或某档暂无球员时不触发该档提示。</span>
      </div>
    </main>
  );
}
