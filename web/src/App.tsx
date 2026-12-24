import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dataset, FiltersState, Player, SortState } from './types';
import {
  DEFAULT_SORT, buildBadgeIndex, buildParams, decodeLocation, findByKey, makeDefaultFilters,
  scopeCounts, sortPlayers, filterPlayers, teamTypesForScopes,
} from './filters';
import {
  clampTarget, computeLineupStats, createLineup, encodeAllLineups, encodeFavorites, encodeLineup,
  DEFAULT_LINEUP_CAPACITY, type Lineup, type LineupDraft,
} from './lineups';
import { IconBasketball, IconGrid, IconMoon, IconRefresh, IconStar, IconSun, IconUsers } from './icons';
import { useAppUpdate } from './useAppUpdate';
import { APP_VERSION } from './updater';
import Sidebar from './components/Sidebar';
import ResultsTable from './components/ResultsTable';
import PlayerDrawer from './components/PlayerDrawer';
import CompareModal from './components/CompareModal';
import FavoritesView from './components/FavoritesView';
import { LineupDetail, LineupsHome } from './components/LineupsView';
import { CreateLineupModal, ExportCodeModal, ImportModal, PlayerPickerModal } from './components/Dialogs';

const LS = {
  favorites: 'scout27.favorites.v1',
  compare: 'scout27.compare.v1',
  cols: 'scout27.columns.v2',
  lineups: 'scout27.lineups.v1',
  theme: 'scout27.theme.v1',
};
const LEGACY_COLS_KEY = 'scout27.columns.v1';
const BASE_DATA_COLS = ['team', 'pos', 'ovr'];
// Default desktop order: 球队 → 位置 → OVR → 三分 → 中距离 → 突破扣篮 → 速度 → 控球 → 外线防守 → 徽章
const DEFAULT_COLS = ['team', 'pos', 'ovr', 'three_point_shot', 'mid_range_shot', 'driving_dunk', 'speed', 'ball_handle', 'perimeter_defense', 'badges'];
type AppView = 'players' | 'lineups' | 'favorites';
type Theme = 'light' | 'dark';

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
function writeLS(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore quota / privacy mode */ }
}

export default function App({ data }: { data: Dataset }) {
  return <ScoutApp data={data} />;
}

interface CreateCtx { presetPlayerId?: string; presetPlayerName?: string }
interface ExportCtx { title: string; subtitle: string; code: string; filename: string }

function ScoutApp({ data }: { data: Dataset }) {
  const { meta, players } = data;
  const initial = useMemo(() => decodeLocation(meta), [meta]);
  const initialView = useMemo<AppView>(() => {
    const v = new URLSearchParams(window.location.search).get('view');
    return v === 'lineups' || v === 'favorites' ? v : 'players';
  }, []);
  const [view, setView] = useState<AppView>(initialView);
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'));
  const [filters, setFilters] = useState<FiltersState>(initial.filters);
  const [sort, setSort] = useState<SortState>(initial.sort);
  const [selectedKey, setSelectedKey] = useState<string | null>(initial.selectedKey);
  const [selectedLineupId, setSelectedLineupId] = useState<string | null>(() => initialView === 'lineups' ? new URLSearchParams(window.location.search).get('lineup') : null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);

  const playersById = useMemo(() => new Map(players.map((p) => [p.id ?? p.key, p])), [players]);
  const validIds = useMemo(() => new Set(playersById.keys()), [playersById]);

  const [favorites, setFavorites] = useState<Set<string>>(() => new Set(readLS<string[]>(LS.favorites, []).filter((id) => playersById.has(id))));
  const [lineups, setLineups] = useState<Lineup[]>(() => {
    const raw = readLS<Lineup[]>(LS.lineups, []);
    if (!Array.isArray(raw)) return [];
    return raw.filter((l) => l && typeof l.id === 'string' && typeof l.name === 'string' && Array.isArray(l.playerIds)).map((l) => ({
      id: l.id,
      name: l.name || '未命名阵容',
      capacity: Math.min(99, Math.max(1, Math.round(Number(l.capacity) || DEFAULT_LINEUP_CAPACITY))),
      targets: {
        '90': clampTarget('90', Number(l.targets?.['90'] ?? 95)),
        '80': clampTarget('80', Number(l.targets?.['80'] ?? 85)),
        '70': clampTarget('70', Number(l.targets?.['70'] ?? 75)),
      },
      playerIds: [...new Set(l.playerIds.filter((id): id is string => typeof id === 'string' && validIds.has(id)))],
      createdAt: l.createdAt || new Date().toISOString(),
      updatedAt: l.updatedAt || new Date().toISOString(),
    }));
  });
  const [compareKeys, setCompareKeys] = useState<string[]>(() => readLS<string[]>(LS.compare, []).filter((k) => players.some((p) => p.key === k)).slice(0, 4));
  const [visibleCols, setVisibleCols] = useState<string[]>(() => {
    const allowed = (k: unknown): k is string => typeof k === 'string' && (BASE_DATA_COLS.includes(k) || k === 'badges' || meta.attrOrder.includes(k));
    const sanitize = (raw: unknown[]): string[] => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const k of raw) {
        if (allowed(k) && !seen.has(k)) { seen.add(k); out.push(k); }
      }
      return out;
    };
    const stored = readLS<string[] | null>(LS.cols, null);
    if (Array.isArray(stored)) return sanitize(stored);
    // Migrate the v1 list (attributes + badges only): team/pos/OVR were always visible before, so prepend them.
    const legacy = readLS<string[] | null>(LEGACY_COLS_KEY, null);
    if (Array.isArray(legacy)) return sanitize([...BASE_DATA_COLS, ...legacy]);
    return [...DEFAULT_COLS];
  });
  const [createCtx, setCreateCtx] = useState<CreateCtx | null>(null);
  const [exportCtx, setExportCtx] = useState<ExportCtx | null>(null);
  const [importMode, setImportMode] = useState<'lineups' | 'favorites' | null>(null);
  const [pickerLineupId, setPickerLineupId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ id: number; msg: string } | null>(null);
  const toastTimer = useRef<number | null>(null);
  const { state: updateState, startUpdate } = useAppUpdate();

  const showToast = (msg: string) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), msg });
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  };
  useEffect(() => () => { if (toastTimer.current) window.clearTimeout(toastTimer.current); }, []);

  // theme persistence + browser chrome color
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(LS.theme, theme); } catch { /* ignore */ }
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#080d17' : '#f3f6fb');
  }, [theme]);

  // persistence
  useEffect(() => writeLS(LS.favorites, [...favorites]), [favorites]);
  useEffect(() => writeLS(LS.compare, compareKeys), [compareKeys]);
  useEffect(() => writeLS(LS.cols, visibleCols), [visibleCols]);
  useEffect(() => writeLS(LS.lineups, lineups), [lineups]);

  // URL sync (filters + view + selected player / lineup)
  useEffect(() => {
    const raw = buildParams(filters, sort, selectedKey, meta);
    const u = new URL(raw, window.location.origin);
    if (view !== 'players') u.searchParams.set('view', view);
    if (view === 'lineups' && selectedLineupId) u.searchParams.set('lineup', selectedLineupId);
    window.history.replaceState(null, '', u.pathname + u.search + u.hash);
  }, [filters, sort, selectedKey, meta, view, selectedLineupId]);

  // browser back/forward
  useEffect(() => {
    const onPop = () => {
      const d = decodeLocation(meta);
      setFilters(d.filters);
      setSort(d.sort);
      setSelectedKey(d.selectedKey);
      const sp = new URLSearchParams(window.location.search);
      const v = sp.get('view');
      const nextView: AppView = v === 'lineups' || v === 'favorites' ? v : 'players';
      setView(nextView);
      setSelectedLineupId(nextView === 'lineups' ? sp.get('lineup') : null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [meta]);

  // Esc closes mobile sidebar
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSidebarOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarOpen]);

  const badgeIndex = useMemo(() => buildBadgeIndex(players), [players]);
  const filtered = useMemo(() => {
    const list = filterPlayers(players, filters, meta, badgeIndex, favorites);
    return sortPlayers(list, sort, meta);
  }, [players, filters, meta, badgeIndex, favorites, sort]);

  const counts = useMemo(() => scopeCounts(players), [players]);
  const selectedPlayer = useMemo(() => findByKey(players, selectedKey), [players, selectedKey]);
  const comparePlayers = useMemo(() => compareKeys.map((k) => findByKey(players, k)).filter((p): p is Player => Boolean(p)), [players, compareKeys]);
  const selectedLineup = useMemo(() => lineups.find((l) => l.id === selectedLineupId) ?? null, [lineups, selectedLineupId]);
  const selectedLineupStats = useMemo(() => selectedLineup ? computeLineupStats(selectedLineup, playersById) : null, [selectedLineup, playersById]);
  const pickerLineup = useMemo(() => lineups.find((l) => l.id === pickerLineupId) ?? null, [lineups, pickerLineupId]);

  useEffect(() => { if (compareOpen && comparePlayers.length === 0) setCompareOpen(false); }, [compareOpen, comparePlayers.length]);
  useEffect(() => { if (selectedKey && !selectedPlayer) setSelectedKey(null); }, [selectedKey, selectedPlayer]);
  useEffect(() => {
    if (!filters.team) return;
    const types = teamTypesForScopes(filters.scopes);
    const valid = meta.teams.some((t) => t.type && types.has(t.type) && t.slug === filters.team);
    if (!valid) setFilters((f) => (f.team === filters.team ? { ...f, team: '' } : f));
  }, [filters.team, filters.scopes, meta]);
  useEffect(() => {
    if (selectedLineupId && !lineups.some((l) => l.id === selectedLineupId)) setSelectedLineupId(null);
  }, [selectedLineupId, lineups]);

  const goView = (next: AppView) => {
    setView(next);
    setSidebarOpen(false);
    if (next === 'lineups') setSelectedLineupId(null);
    window.scrollTo(0, 0);
  };
  const openPlayer = (id: string) => setSelectedKey(id);

  const resetAll = () => {
    setFilters(makeDefaultFilters(meta));
    setSort({ ...DEFAULT_SORT });
    showToast('已清除全部筛选，恢复默认现役视图');
  };

  const toggleFavorite = (key: string) => {
    const has = favorites.has(key);
    const next = new Set(favorites);
    if (has) next.delete(key); else next.add(key);
    setFavorites(next);
    showToast(has ? '已从收藏夹移除' : '已加入收藏夹');
  };

  const toggleCompare = (key: string) => {
    setCompareKeys((prev) => {
      if (prev.includes(key)) {
        showToast('已移出对比');
        return prev.filter((k) => k !== key);
      }
      if (prev.length >= 4) {
        showToast('最多同时对比 4 位球员');
        return prev;
      }
      showToast(`已加入对比（${prev.length + 1}/4）`);
      return [...prev, key];
    });
  };


  // ---------------- lineups ----------------
  const handleCreateLineup = (values: { name: string; capacity: number; targets: Record<'90' | '80' | '70', number>; playerIds: string[] }) => {
    const lineup = createLineup(values);
    setLineups((prev) => [...prev, lineup]);
    setCreateCtx(null);
    setSelectedKey(null);
    setView('lineups');
    setSelectedLineupId(lineup.id);
    window.scrollTo(0, 0);
    showToast(`已创建阵容「${lineup.name}」${lineup.playerIds.length > 0 ? '并加入 1 位球员' : ''}`);
  };
  const updateLineup = (id: string, patch: Partial<Pick<Lineup, 'name' | 'capacity' | 'targets' | 'playerIds'>>) => {
    setLineups((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch, updatedAt: new Date().toISOString() } : l)));
  };
  const deleteLineup = (id: string) => {
    const lu = lineups.find((l) => l.id === id);
    setLineups((prev) => prev.filter((l) => l.id !== id));
    setSelectedLineupId(null);
    showToast(`已删除阵容「${lu?.name ?? ''}」`);
  };
  const togglePlayerInLineup = (lineupId: string, playerId: string) => {
    const lu = lineups.find((l) => l.id === lineupId);
    if (!lu) return;
    const player = playersById.get(playerId);
    const has = lu.playerIds.includes(playerId);
    if (has) {
      updateLineup(lineupId, { playerIds: lu.playerIds.filter((id) => id !== playerId) });
      showToast(`已将 ${player?.nameZh ?? player?.name ?? playerId} 从「${lu.name}」移出`);
      return;
    }
    if (lu.playerIds.length >= lu.capacity) {
      showToast(`「${lu.name}」人数已满（${lu.capacity} 人），请增加人数上限或先移除球员`);
      return;
    }
    updateLineup(lineupId, { playerIds: [...lu.playerIds, playerId] });
    showToast(`已将 ${player?.nameZh ?? player?.name ?? playerId} 加入「${lu.name}」`);
  };
  const addPlayerToLineup = (lineupId: string, playerId: string) => {
    const lu = lineups.find((l) => l.id === lineupId);
    if (!lu) return;
    const player = playersById.get(playerId);
    if (lu.playerIds.includes(playerId)) { showToast(`该球员已在「${lu.name}」中`); return; }
    if (lu.playerIds.length >= lu.capacity) { showToast(`「${lu.name}」人数已满（上限 ${lu.capacity} 人）`); return; }
    updateLineup(lineupId, { playerIds: [...lu.playerIds, playerId] });
    showToast(`已将 ${player?.nameZh ?? player?.name ?? playerId}（OVR ${player?.ovr ?? '—'}）加入「${lu.name}」`);
  };
  const removePlayerFromLineup = (lineupId: string, playerId: string) => {
    const lu = lineups.find((l) => l.id === lineupId);
    if (!lu) return;
    const player = playersById.get(playerId);
    updateLineup(lineupId, { playerIds: lu.playerIds.filter((id) => id !== playerId) });
    showToast(`已将 ${player?.nameZh ?? player?.name ?? playerId} 从「${lu.name}」移出`);
  };
  const openExportLineup = (lineup: Lineup) => {
    const safe = lineup.name.replace(/[^\w\u4e00-\u9fff-]+/g, '_').slice(0, 24) || 'lineup';
    setExportCtx({
      title: `导出阵容「${lineup.name}」`,
      subtitle: `共 ${lineup.playerIds.length} 位球员 · 人数上限 ${lineup.capacity} · 目标平均分 ${lineup.targets['90']} / ${lineup.targets['80']} / ${lineup.targets['70']}`,
      code: encodeLineup(lineup),
      filename: `scout27-lineup-${safe}.txt`,
    });
  };
  const exportAllLineups = () => {
    if (!lineups.length) { showToast('还没有阵容可以导出'); return; }
    setExportCtx({ title: '导出全部阵容', subtitle: `共 ${lineups.length} 个阵容 · 每行一个可导入字符串`, code: encodeAllLineups(lineups), filename: 'scout27-lineups-all.txt' });
  };
  const exportFavorites = () => {
    if (favorites.size === 0) { showToast('收藏夹为空，先去收藏球员吧'); return; }
    setExportCtx({ title: '导出收藏夹', subtitle: `共 ${favorites.size} 位球员 · 固定球员 ID 字符串`, code: encodeFavorites([...favorites]), filename: 'scout27-favorites.txt' });
  };
  const handleImportLineups = (drafts: LineupDraft[]) => {
    const newOnes = drafts.map((d) => createLineup({ name: d.name, capacity: d.capacity, targets: d.targets, playerIds: d.playerIds }));
    const unknownCount = drafts.reduce((s, d) => s + d.unknownIds.length, 0);
    setLineups((prev) => [...prev, ...newOnes]);
    setImportMode(null);
    if (newOnes.length > 0) {
      setSelectedKey(null);
      setView('lineups');
      setSelectedLineupId(newOnes[0].id);
      window.scrollTo(0, 0);
    }
    showToast(`已导入 ${newOnes.length} 个阵容${unknownCount > 0 ? `，忽略 ${unknownCount} 个未知球员 ID` : ''}`);
  };
  const handleImportFavorites = (ids: string[], importMode: 'merge' | 'replace') => {
    const clean = ids.filter((id) => validIds.has(id));
    const added = clean.filter((id) => !favorites.has(id)).length;
    if (importMode === 'replace') setFavorites(new Set(clean));
    else setFavorites((prev) => { const next = new Set(prev); clean.forEach((id) => next.add(id)); return next; });
    setImportMode(null);
    showToast(importMode === 'replace' ? `已用 ${clean.length} 位球员替换收藏夹` : `已合并到收藏夹，新增 ${added} 位球员`);
  };
  const handleOpenCreateWithPlayer = (playerId: string) => {
    const p = playersById.get(playerId);
    setCreateCtx({ presetPlayerId: playerId, presetPlayerName: p?.name ?? playerId });
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <button type="button" className="brand brand-btn" onClick={() => goView('players')} aria-label="返回球员库">
          <div className="brand-mark"><IconBasketball size={25} /></div>
          <div className="brand-text">
            <div className="brand-line">
              <span className="brand-name">SCOUT<span>27</span></span>
              <span className="brand-slash">/</span>
              <span className="brand-zh">球探工作台</span>
            </div>
            <div className="brand-sub">NBA 2K27 PLAYER INTELLIGENCE</div>
          </div>
        </button>

        <nav className="main-nav" aria-label="主导航">
          <button type="button" className={`nav-item ${view === 'players' ? 'active' : ''}`} onClick={() => goView('players')}>
            <IconGrid size={15} /><span>球员库</span><small>Players</small>
          </button>
          <button type="button" className={`nav-item ${view === 'lineups' ? 'active' : ''}`} onClick={() => goView('lineups')}>
            <IconUsers size={15} /><span>阵容</span><small>Lineups</small>{lineups.length > 0 && <em className="nav-count">{lineups.length}</em>}
          </button>
          <button type="button" className={`nav-item ${view === 'favorites' ? 'active' : ''}`} onClick={() => goView('favorites')}>
            <IconStar size={15} filled={favorites.size > 0} /><span>收藏夹</span><small>Favorites</small>{favorites.size > 0 && <em className="nav-count">{favorites.size}</em>}
          </button>
        </nav>

        <div className="header-stats">
          <div className="header-pill"><span className="live-dot" /> 快照 {meta.snapshot}</div>
          <div className="header-stat"><b>{meta.counts.players.toLocaleString()}</b><span>版本页</span></div>
          <div className="header-stat"><b>{meta.counts.uniqueNames.toLocaleString()}</b><span>位球员</span></div>
          <div className="header-stat"><b>35</b><span>项属性</span></div>
          <div className="header-stat"><b>53</b><span>种徽章</span></div>
        </div>
        <div className="header-right">
          <span className="app-version" title={`当前版本 v${APP_VERSION}`}>v{APP_VERSION}</span>
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            title={theme === 'light' ? '切换到黑夜模式' : '切换到白天模式'}
            aria-label={theme === 'light' ? '切换到黑夜模式' : '切换到白天模式'}
            aria-pressed={theme === 'dark'}
          >
            {theme === 'light' ? <IconMoon size={15} /> : <IconSun size={15} />}
            <span>{theme === 'light' ? '夜间模式' : '白天模式'}</span>
          </button>
          <span className="header-chip">纯前端 · 本地缓存</span>
        </div>
      </header>

      {view === 'players' && (
        <div className="workspace">
          <Sidebar
            meta={meta}
            filters={filters}
            setFilters={setFilters}
            scopeCounts={counts}
            favoritesCount={favorites.size}
            resultCount={filtered.length}
            mobileOpen={sidebarOpen}
            onCloseMobile={() => setSidebarOpen(false)}
            onReset={resetAll}
          />
          <ResultsTable
            meta={meta}
            filters={filters}
            setFilters={setFilters}
            filtered={filtered}
            sort={sort}
            setSort={setSort}
            selectedKey={selectedKey}
            onSelect={openPlayer}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            compareKeys={compareKeys}
            onToggleCompare={toggleCompare}
            onOpenCompare={() => setCompareOpen(true)}
            onReset={resetAll}
            onOpenFilters={() => setSidebarOpen(true)}
            visibleCols={visibleCols}
            setVisibleCols={setVisibleCols}
          />
        </div>
      )}

      {view === 'lineups' && selectedLineup && selectedLineupStats && (
        <LineupDetail
          meta={meta}
          lineup={selectedLineup}
          stats={selectedLineupStats}
          onBack={() => { setSelectedLineupId(null); window.scrollTo(0, 0); }}
          onUpdate={(patch) => updateLineup(selectedLineup.id, patch)}
          onDelete={() => deleteLineup(selectedLineup.id)}
          onExport={() => openExportLineup(selectedLineup)}
          onImport={() => setImportMode('lineups')}
          onOpenPlayer={openPlayer}
          onOpenAddPlayer={() => setPickerLineupId(selectedLineup.id)}
          onRemovePlayer={(pid) => removePlayerFromLineup(selectedLineup.id, pid)}
        />
      )}
      {view === 'lineups' && !(selectedLineup && selectedLineupStats) && (
        <LineupsHome
          meta={meta}
          lineups={lineups}
          playersById={playersById}
          onCreate={() => setCreateCtx({})}
          onImport={() => setImportMode('lineups')}
          onExportAll={exportAllLineups}
          onSelect={(id) => { setSelectedLineupId(id); window.scrollTo(0, 0); }}
          onExportLineup={openExportLineup}
          onGoLibrary={() => goView('players')}
        />
      )}

      {view === 'favorites' && (
        <FavoritesView
          meta={meta}
          favorites={favorites}
          playersById={playersById}
          onOpenPlayer={openPlayer}
          onRemoveFavorite={(id) => { const p = playersById.get(id); toggleFavorite(id); if (!p) return; }}
          onExport={exportFavorites}
          onImport={() => setImportMode('favorites')}
          onGoLibrary={() => goView('players')}
        />
      )}

      {selectedPlayer && (
        <PlayerDrawer
          key={selectedPlayer.key}
          meta={meta}
          player={selectedPlayer}
          isFavorite={favorites.has(selectedPlayer.id)}
          onToggleFavorite={toggleFavorite}
          inCompare={compareKeys.includes(selectedPlayer.key)}
          compareFull={compareKeys.length >= 4}
          onToggleCompare={toggleCompare}
          lineups={lineups}
          onToggleLineup={togglePlayerInLineup}
          onCreateLineupWithPlayer={handleOpenCreateWithPlayer}
          onClose={() => setSelectedKey(null)}
        />
      )}

      {compareOpen && comparePlayers.length > 0 && (
        <CompareModal
          meta={meta}
          players={comparePlayers}
          onRemove={(key) => setCompareKeys((prev) => prev.filter((k) => k !== key))}
          onClear={() => { setCompareKeys([]); setCompareOpen(false); showToast('已清空对比'); }}
          onClose={() => setCompareOpen(false)}
        />
      )}

      {createCtx && (
        <CreateLineupModal
          suggestedName={`我的阵容 ${lineups.length + 1}`}
          presetPlayerId={createCtx.presetPlayerId}
          presetPlayerName={createCtx.presetPlayerName}
          onClose={() => setCreateCtx(null)}
          onCreate={handleCreateLineup}
        />
      )}
      {exportCtx && <ExportCodeModal {...exportCtx} onClose={() => setExportCtx(null)} onToast={showToast} />}
      {importMode && (
        <ImportModal
          mode={importMode}
          validIds={validIds}
          onClose={() => setImportMode(null)}
          onImportLineups={handleImportLineups}
          onImportFavorites={handleImportFavorites}
        />
      )}
      {pickerLineup && (
        <PlayerPickerModal
          meta={meta}
          players={players}
          lineupName={pickerLineup.name}
          existingIds={new Set(pickerLineup.playerIds)}
          capacity={pickerLineup.capacity}
          onAdd={(pid) => addPlayerToLineup(pickerLineup.id, pid)}
          onClose={() => setPickerLineupId(null)}
        />
      )}

      {(updateState.status === 'available' || updateState.status === 'updating' || updateState.status === 'error') && updateState.manifest && (
        <button
          type="button"
          className={`update-float is-${updateState.status}`}
          onClick={() => { if (updateState.status !== 'updating') void startUpdate(); }}
          disabled={updateState.status === 'updating'}
          title={updateState.status === 'error' ? (updateState.error || '更新失败，点击重试') : `更新到 v${updateState.manifest.version}，获取最新前端与数据`}
          aria-live="polite"
        >
          <span className="update-float-icon"><IconRefresh size={16} /></span>
          <span className="update-float-text">
            <b>
              {updateState.status === 'updating'
                ? `正在更新 v${updateState.manifest.version} · ${updateState.progress?.percent ?? 0}%`
                : updateState.status === 'error'
                  ? '更新失败，点击重试'
                  : `发现新版本 v${updateState.manifest.version}`}
            </b>
            <small>
              {updateState.status === 'updating'
                ? (updateState.progress?.label || '正在获取最新前端与数据…')
                : updateState.status === 'error'
                  ? (updateState.error || '请检查网络后重试')
                  : `当前 v${APP_VERSION} · ${(updateState.reasons || []).join(' + ') || '版本已发布'} · 点击获取最新前端与数据`}
            </small>
          </span>
          <span className="update-float-cta">
            {updateState.status === 'updating' ? `${updateState.progress?.percent ?? 0}%` : updateState.status === 'error' ? '重试' : '立即更新'}
          </span>
          {updateState.status === 'updating' && (
            <span className="update-float-bar" aria-hidden="true"><i style={{ width: `${updateState.progress?.percent ?? 0}%` }} /></span>
          )}
        </button>
      )}
      {toast && <div className="toast" key={toast.id}>{toast.msg}</div>}
    </div>
  );
}
