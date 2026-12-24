import { useEffect, useMemo, useRef, useState } from 'react';
import type { Meta, Player } from '../types';
import {
  clampTarget, DEFAULT_LINEUP_CAPACITY, DEFAULT_TARGETS, encodeFavorites, encodeLineup, FAVORITES_FORMAT,
  LINEUP_FORMAT, parseFavoritesCode, parseLineupCodes, TIER_DEFS, type LineupDraft, type ParseFavoritesResult,
  type ParseLineupResult, type TierKey,
} from '../lineups';
import { matchesPlayerQuery } from '../filters';
import {
  IconCheck, IconCopy, IconDownload, IconPlus, IconSearch, IconUpload, IconX,
} from '../icons';
import { Monogram, OvrChip } from './Bits';
import { LocalNumberInput } from './LineupsView';

function useDismiss(onClose: () => void, active = true) {
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, active]);
}

// ---------------------------------------------------------------------------
// Create lineup
// ---------------------------------------------------------------------------
interface CreateProps {
  suggestedName: string;
  presetPlayerId?: string;
  presetPlayerName?: string;
  onClose: () => void;
  onCreate: (values: { name: string; capacity: number; targets: Record<TierKey, number>; playerIds: string[] }) => void;
}
export function CreateLineupModal({ suggestedName, presetPlayerId, presetPlayerName, onClose, onCreate }: CreateProps) {
  useDismiss(onClose);
  const [name, setName] = useState(suggestedName);
  const [capacity, setCapacity] = useState(DEFAULT_LINEUP_CAPACITY);
  const [targets, setTargets] = useState<Record<TierKey, number>>({ ...DEFAULT_TARGETS });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim() || suggestedName || '未命名阵容';
    onCreate({ name: cleanName.slice(0, 60), capacity, targets: { ...targets }, playerIds: presetPlayerId ? [presetPlayerId] : [] });
  };
  return (
    <div className="dialog-layer" role="dialog" aria-modal="true" aria-label="新建阵容">
      <div className="dialog-scrim" onClick={onClose} />
      <form className="dialog-card create-lineup-dialog" onSubmit={submit}>
        <div className="dialog-head">
          <div>
            <div className="results-eyebrow"><span className="live-dot" /> NEW LINEUP</div>
            <h2>新建阵容 <small>Create Lineup</small></h2>
          </div>
          <button type="button" className="icon-btn close-btn" onClick={onClose} aria-label="关闭新建阵容"><IconX size={18} /></button>
        </div>
        <div className="dialog-body">
          <label className="form-field">
            <span className="form-label">阵容名称 <small>Name</small></span>
            <input className="form-input" type="text" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="例如：王朝首发 / 全明星 / 三分大队" autoFocus aria-label="阵容名称" />
          </label>
          {presetPlayerId && (
            <div className="preset-note"><IconCheck size={14} /> 创建后将自动把 <b>{presetPlayerName ?? presetPlayerId}</b> 加入该阵容。</div>
          )}
          <div className="form-row">
            <div className="form-field">
              <span className="form-label">阵容人数上限 <small>Capacity</small></span>
              <div className="capacity-input-row">
                <LocalNumberInput value={capacity} min={1} max={99} step={1} integer label="阵容人数上限" onCommit={setCapacity} />
                <span>人（默认 {DEFAULT_LINEUP_CAPACITY}）</span>
              </div>
            </div>
          </div>
          <div className="form-label target-label">各档位目标平均分 <small>Tier average targets</small></div>
          <div className="form-target-grid">
            {TIER_DEFS.map((t) => (
              <div key={t.key} className="form-target-item">
                <div className="form-target-title"><b>{t.zh}</b><span>{t.range}</span></div>
                <LocalNumberInput value={targets[t.key]} min={t.min} max={t.max} step={0.5} label={`${t.zh}目标平均分`} onCommit={(n) => setTargets((prev) => ({ ...prev, [t.key]: clampTarget(t.key, n) }))} />
                <small>默认 {t.defaultTarget} · 超过即提示</small>
              </div>
            ))}
          </div>
          <p className="dialog-note">创建后仍可在阵容编辑器里修改名称、人数上限、目标平均分，并随时添加或移除球员。</p>
        </div>
        <div className="dialog-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>取消</button>
          <button type="submit" className="btn btn-primary">创建阵容</button>
        </div>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Export code modal
// ---------------------------------------------------------------------------
interface ExportProps {
  title: string;
  subtitle: string;
  code: string;
  filename: string;
  onClose: () => void;
  onToast: (msg: string) => void;
}
export function ExportCodeModal({ title, subtitle, code, filename, onClose, onToast }: ExportProps) {
  useDismiss(onClose);
  const ref = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    let done = false;
    try {
      await navigator.clipboard.writeText(code);
      done = true;
    } catch {
      try {
        ref.current?.focus();
        ref.current?.select();
        done = document.execCommand('copy');
      } catch { done = false; }
    }
    onToast(done ? '已复制导出字符串到剪贴板' : '请手动全选复制文本框中的字符串');
  };
  const download = () => {
    const blob = new Blob([code + '\n'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onToast(`已下载 ${filename}`);
  };
  return (
    <div className="dialog-layer" role="dialog" aria-modal="true" aria-label={title}>
      <div className="dialog-scrim" onClick={onClose} />
      <div className="dialog-card export-dialog">
        <div className="dialog-head">
          <div>
            <div className="results-eyebrow"><span className="live-dot" /> EXPORT STRING</div>
            <h2>{title} <small>导出字符串</small></h2>
            <p>{subtitle}</p>
          </div>
          <button type="button" className="icon-btn close-btn" onClick={onClose} aria-label="关闭导出"><IconX size={18} /></button>
        </div>
        <div className="dialog-body">
          <textarea ref={ref} className="code-area" readOnly value={code} rows={Math.min(8, Math.max(3, code.split('\n').length))} onFocus={(e) => e.currentTarget.select()} aria-label="导出字符串" />
          <div className="code-meta">共 {code.split('\n').length} 行 · {code.length} 个字符 · 球员使用固定 ID（URL slug）</div>
          <p className="dialog-note">导出的是一个字符串拼接：字段之间用 <code>|</code> 分隔，球员 ID 用 <code>,</code> 连接。把它发给别人或在另一台设备导入即可复现；导入时会校验 ID 与字段格式。</p>
        </div>
        <div className="dialog-foot">
          <button type="button" className="btn btn-ghost" onClick={download}><IconDownload size={15} /> 下载 .txt</button>
          <div className="dialog-foot-right">
            <button type="button" className="btn btn-ghost" onClick={onClose}>关闭</button>
            <button type="button" className="btn btn-primary" onClick={copy}><IconCopy size={15} /> 复制字符串</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Import modal (lineups + favorites)
// ---------------------------------------------------------------------------
interface ImportProps {
  mode: 'lineups' | 'favorites';
  validIds: Set<string>;
  onClose: () => void;
  onImportLineups: (drafts: LineupDraft[]) => void;
  onImportFavorites: (ids: string[], importMode: 'merge' | 'replace') => void;
}
export function ImportModal({ mode, validIds, onClose, onImportLineups, onImportFavorites }: ImportProps) {
  useDismiss(onClose);
  const [text, setText] = useState('');
  const [lineupResults, setLineupResults] = useState<ParseLineupResult[] | null>(null);
  const [favResult, setFavResult] = useState<ParseFavoritesResult | null>(null);
  const isLineups = mode === 'lineups';
  const placeholder = isLineups
    ? `${LINEUP_FORMAT}|1|${encodeURIComponent('我的阵容')}|10|95|85|75|victor-wembanyama,luka-doncic,stephen-curry`
    : `${FAVORITES_FORMAT}|1|victor-wembanyama,stephen-curry,lebron-james`;
  const parse = () => {
    if (isLineups) {
      setLineupResults(parseLineupCodes(text, validIds));
      setFavResult(null);
    } else {
      setFavResult(parseFavoritesCode(text, validIds));
      setLineupResults(null);
    }
  };
  const validDrafts = lineupResults ? lineupResults.filter((r) => r.ok && r.draft).map((r) => r.draft!) : [];
  const validLineCount = lineupResults?.length ?? 0;
  return (
    <div className="dialog-layer" role="dialog" aria-modal="true" aria-label={isLineups ? '导入阵容' : '导入收藏夹'}>
      <div className="dialog-scrim" onClick={onClose} />
      <div className="dialog-card import-dialog">
        <div className="dialog-head">
          <div>
            <div className="results-eyebrow"><span className="live-dot" /> IMPORT STRING</div>
            <h2>{isLineups ? '导入阵容' : '导入收藏夹'} <small>Import</small></h2>
            <p>{isLineups ? '粘贴一个或多个阵容导出字符串（多个请每行一个）' : '粘贴收藏夹导出字符串，解析固定球员 ID'}</p>
          </div>
          <button type="button" className="icon-btn close-btn" onClick={onClose} aria-label="关闭导入"><IconX size={18} /></button>
        </div>
        <div className="dialog-body">
          <textarea
            className="code-area input-area"
            value={text}
            onChange={(e) => { setText(e.target.value); setLineupResults(null); setFavResult(null); }}
            rows={isLineups ? 5 : 4}
            placeholder={placeholder}
            spellCheck={false}
            aria-label={isLineups ? '粘贴阵容导出字符串' : '粘贴收藏夹导出字符串'}
          />
          <div className="format-help">
            {isLineups ? (
              <><b>阵容格式：</b><code>{LINEUP_FORMAT}|1|&lt;编码名称&gt;|&lt;人数&gt;|&lt;90档目标&gt;|&lt;80档目标&gt;|&lt;70档目标&gt;|&lt;id1,id2...&gt;</code></>
            ) : (
              <><b>收藏格式：</b><code>{FAVORITES_FORMAT}|1|&lt;id1,id2...&gt;</code></>
            )}
          </div>

          {isLineups && lineupResults && (
            <div className="parse-preview">
              <div className="parse-preview-head">
                <b>解析结果</b>
                <span>{lineupResults.length} 行 · {validDrafts.length} 个可导入 · {lineupResults.length - validDrafts.length} 个错误</span>
              </div>
              <div className="parse-list">
                {lineupResults.map((r, i) => (
                  <div key={i} className={`parse-item ${r.ok ? 'ok' : 'bad'}`}>
                    <span className="parse-mark">{r.ok ? <IconCheck size={14} /> : <IconX size={14} />}</span>
                    {r.ok && r.draft ? (
                      <div className="parse-item-main">
                        <b>{r.draft.name}</b>
                        <span>人数上限 {r.draft.capacity} · 目标 {r.draft.targets['90']} / {r.draft.targets['80']} / {r.draft.targets['70']} · 有效球员 {r.draft.playerIds.length} 人</span>
                        {(r.draft.unknownIds.length > 0 || r.draft.duplicateIds.length > 0) && (
                          <small className="parse-warn">
                            {r.draft.unknownIds.length > 0 && `忽略 ${r.draft.unknownIds.length} 个未知 ID：${r.draft.unknownIds.slice(0, 4).join(', ')}${r.draft.unknownIds.length > 4 ? '…' : ''}`}
                            {r.draft.unknownIds.length > 0 && r.draft.duplicateIds.length > 0 && ' · '}
                            {r.draft.duplicateIds.length > 0 && `去重 ${r.draft.duplicateIds.length} 个重复 ID`}
                          </small>
                        )}
                      </div>
                    ) : (
                      <div className="parse-item-main"><b>第 {i + 1} 行无法解析</b><span>{r.error}</span></div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {!isLineups && favResult && (
            <div className="parse-preview">
              <div className="parse-preview-head">
                <b>解析结果</b>
                <span>{favResult.ok ? '格式有效' : '格式错误'}</span>
              </div>
              {favResult.ok ? (
                <div className={`parse-item ${favResult.ids.length ? 'ok' : 'bad'}`}>
                  <span className="parse-mark"><IconCheck size={14} /></span>
                  <div className="parse-item-main">
                    <b>识别到 {favResult.ids.length} 个有效球员 ID</b>
                    <span>这些球员可合并到当前收藏夹，或替换当前收藏夹内容。</span>
                    {favResult.unknownIds.length > 0 && <small className="parse-warn">忽略 {favResult.unknownIds.length} 个未知 ID：{favResult.unknownIds.slice(0, 5).join(', ')}{favResult.unknownIds.length > 5 ? '…' : ''}</small>}
                    {favResult.duplicateIds.length > 0 && <small className="parse-warn">去重 {favResult.duplicateIds.length} 个重复 ID</small>}
                  </div>
                </div>
              ) : (
                <div className="parse-item bad"><span className="parse-mark"><IconX size={14} /></span><div className="parse-item-main"><b>无法解析</b><span>{favResult.error}</span></div></div>
              )}
            </div>
          )}

          <p className="dialog-note">
            {isLineups
              ? '每个阵容的球员固定 ID 来自数据源的 URL slug（如 victor-wembanyama）。导入不会覆盖现有阵容，而是新增；未知 ID 与重复 ID 会被跳过并提示。'
              : '收藏夹导出是一个字符串：SCOUT27-FAV|1|球员ID1,球员ID2…；合并会保留现有收藏，替换会用导入列表覆盖当前收藏夹。'}
          </p>
        </div>
        <div className="dialog-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>取消</button>
          <div className="dialog-foot-right">
            <button type="button" className="btn btn-ghost" onClick={parse}>解析预览</button>
            {isLineups ? (
              <button type="button" className="btn btn-primary" disabled={validDrafts.length === 0} onClick={() => { onImportLineups(validDrafts); onClose(); }}>
                <IconUpload size={15} /> 确认导入 {validDrafts.length} 个阵容
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-ghost" disabled={!favResult?.ok} onClick={() => { if (favResult?.ok) { onImportFavorites(favResult.ids, 'replace'); onClose(); } }}>替换收藏夹</button>
                <button type="button" className="btn btn-primary" disabled={!favResult?.ok || favResult.ids.length === 0} onClick={() => { if (favResult?.ok) { onImportFavorites(favResult.ids, 'merge'); onClose(); } }}>合并到收藏夹</button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Player picker (add players to a lineup)
// ---------------------------------------------------------------------------
interface PickerProps {
  meta: Meta;
  players: Player[];
  lineupName: string;
  existingIds: Set<string>;
  capacity: number;
  onAdd: (id: string) => void;
  onClose: () => void;
}
type PickScope = 'all' | 'current' | 'free_agent' | 'history';
const PICK_SCOPES: { key: PickScope; zh: string; en: string }[] = [
  { key: 'all', zh: '全部', en: 'All' },
  { key: 'current', zh: '现役', en: 'Current' },
  { key: 'free_agent', zh: '自由球员', en: 'Free Agents' },
  { key: 'history', zh: '历史版本', en: 'Historical' },
];
export function PlayerPickerModal({ meta, players, lineupName, existingIds, capacity, onAdd, onClose }: PickerProps) {
  useDismiss(onClose);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<PickScope>('all');
  const full = existingIds.size >= capacity;
  const list = useMemo(() => {
    const filtered = players.filter((p) => {
      if (scope === 'current' && p.pt !== 'current') return false;
      if (scope === 'free_agent' && p.pt !== 'free_agent') return false;
      if (scope === 'history' && !['all_time', 'classic', 'all_decade'].includes(p.pt)) return false;
      if (query.trim() && !matchesPlayerQuery(p, query, meta)) return false;
      return true;
    });
    filtered.sort((a, b) => (b.ovr ?? -1) - (a.ovr ?? -1) || a.name.localeCompare(b.name));
    return filtered;
  }, [players, meta, query, scope]);
  const LIMIT = 80;
  const shown = list.slice(0, LIMIT);
  return (
    <div className="dialog-layer picker-layer" role="dialog" aria-modal="true" aria-label="添加球员到阵容">
      <div className="dialog-scrim" onClick={onClose} />
      <div className="dialog-card picker-dialog">
        <div className="dialog-head">
          <div>
            <div className="results-eyebrow"><span className="live-dot" /> ADD PLAYERS</div>
            <h2>添加球员到「{lineupName}」</h2>
            <p>已选 {existingIds.size} / {capacity} 人 · 点击右侧按钮加入，可一次连续添加多名球员</p>
          </div>
          <button type="button" className="icon-btn close-btn" onClick={onClose} aria-label="关闭添加球员"><IconX size={18} /></button>
        </div>
        <div className="picker-toolbar">
          <div className="search-box picker-search">
            <IconSearch size={17} />
            <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索球员：中文名 / English / 别名（例如 文班亚马、库里、wembanyama、lbj）" aria-label="搜索要添加的球员" autoFocus spellCheck={false} />
            {query && <button type="button" className="clear-input" onClick={() => setQuery('')} aria-label="清空搜索"><IconX size={14} /></button>}
          </div>
          <div className="picker-scopes">
            {PICK_SCOPES.map((s) => (
              <button key={s.key} type="button" className={`picker-scope ${scope === s.key ? 'active' : ''}`} onClick={() => setScope(s.key)}>
                {s.zh}<small>{s.en}</small>
              </button>
            ))}
          </div>
        </div>
        {full && <div className="picker-full-note">人数已达上限 {capacity} 人；可先在阵容编辑器提高人数上限或移除球员，再继续添加。</div>}
        <div className="picker-list">
          {shown.map((p) => {
            const exists = existingIds.has(p.id);
            const disabled = exists || full;
            const pt = meta.pageTypes.find((x) => x.key === p.pt);
            return (
              <div key={p.id} className={`picker-row ${exists ? 'exists' : ''}`}>
                <Monogram name={p.name} size={34} />
                <div className="picker-row-main">
                  <div className="picker-row-name">{p.nameZh}<small>{p.name}</small></div>
                  <div className="picker-row-sub">{p.teamZh} · {p.pos.join(' / ')} {pt && <>· {pt.zh}</>}</div>
                </div>
                {p.avail && p.ovr != null ? <OvrChip value={p.ovr} delta={p.delta} size="sm" /> : <span className="na-badge">无评分</span>}
                <button
                  type="button"
                  className={`picker-add-btn ${exists ? 'added' : ''}`}
                  disabled={disabled}
                  onClick={() => onAdd(p.id)}
                  title={exists ? '已在阵容中' : full ? '人数已满' : `加入 ${lineupName}`}
                >
                  {exists ? <><IconCheck size={14} /> 已在阵容</> : full ? '人数已满' : <><IconPlus size={14} /> 添加</>}
                </button>
              </div>
            );
          })}
          {shown.length === 0 && <div className="picker-empty">没有找到符合条件「{query}」的球员，试试中文别名或英文名的一部分。</div>}
        </div>
        <div className="picker-foot">
          <span>共匹配 {list.length} 位{list.length > LIMIT ? `，显示前 ${LIMIT} 位（继续输入可缩小范围）` : '球员'} · 固定 ID 导入导出</span>
          <button type="button" className="btn btn-primary small" onClick={onClose}>完成添加</button>
        </div>
      </div>
    </div>
  );
}
