import type { Meta, Player } from '../types';
import { totalBadges } from '../filters';
import { IconDownload, IconSearch, IconStar, IconUpload, IconX } from '../icons';
import { EmptyState, Monogram, OvrChip, TierPill } from './Bits';

interface Props {
  meta: Meta;
  favorites: Set<string>;
  playersById: Map<string, Player>;
  onOpenPlayer: (id: string) => void;
  onRemoveFavorite: (id: string) => void;
  onExport: () => void;
  onImport: () => void;
  onGoLibrary: () => void;
}

const CARD_ATTRS = ['three_point_shot', 'driving_dunk', 'speed'];

export default function FavoritesView({ meta, favorites, playersById, onOpenPlayer, onRemoveFavorite, onExport, onImport, onGoLibrary }: Props) {
  const favoritePlayers = [...favorites].map((id) => playersById.get(id)).filter((p): p is Player => Boolean(p));
  return (
    <main className="view-page favorites-view">
      <div className="view-head">
        <div>
          <div className="results-eyebrow"><span className="live-dot" /> FAVORITES · 我的收藏夹</div>
          <h1 className="results-title">
            收藏夹
            <span className="results-count"><b>{favoritePlayers.length}</b> 位已收藏</span>
          </h1>
          <div className="results-meta">
            <span>点击卡片查看球探报告</span>
            <span>收藏保存在本机浏览器</span>
            <span>导出为固定球员 ID 字符串</span>
          </div>
        </div>
        <div className="toolbar-actions">
          <button type="button" className="btn btn-ghost" onClick={onImport}><IconUpload size={15} /> 导入收藏</button>
          <button type="button" className="btn btn-ghost" onClick={onExport} disabled={favoritePlayers.length === 0}><IconDownload size={15} /> 导出收藏</button>
          <button type="button" className="btn btn-primary" onClick={onGoLibrary}><IconSearch size={15} /> 去球员库挑选</button>
        </div>
      </div>

      <div className="view-info-strip">
        <IconStar size={15} filled />
        <span>在球员列表点击 <b>☆</b>，或在球员详情中点击 <b>快速收藏</b> 即可添加到这里；同一位球员可同时出现在收藏夹与多个阵容中。</span>
      </div>

      {favoritePlayers.length === 0 ? (
        <div className="view-empty-shell">
          <EmptyState
            title="收藏夹还是空的"
            hint="去球员库收藏喜欢的球员版本；也可以粘贴其他人的收藏字符串，一键导入。"
            action={
              <div className="empty-actions">
                <button type="button" className="btn btn-primary" onClick={onGoLibrary}>去球员库挑选</button>
                <button type="button" className="btn btn-ghost" onClick={onImport}>导入收藏字符串</button>
              </div>
            }
          />
        </div>
      ) : (
        <div className="fav-grid">
          {favoritePlayers.map((p) => {
            const pt = meta.pageTypes.find((x) => x.key === p.pt);
            const alias = (meta.aliases[p.name] ?? []).find((a) => a.replace(/[·\s'.]/g, '') !== p.nameZh.replace(/[·\s'.]/g, ''));
            const bc = p.bc;
            const goldPlus = p.badges.filter(([, r]) => r >= 3).length;
            return (
              <article key={p.id} className="fav-card" onClick={() => onOpenPlayer(p.id)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpenPlayer(p.id); } }}>
                <div className="fav-card-glow" />
                <div className="fav-card-top">
                  <Monogram name={p.name} size={48} />
                  <div className="fav-card-title">
                    <h3>{p.nameZh}</h3>
                    <div className="fav-name-en">{p.name}</div>
                    {alias && <div className="fav-alias">常用：{alias}</div>}
                    <div className="fav-team">{p.teamZh} <small>{p.teamEn}</small></div>
                  </div>
                  <div className="fav-card-ovr">
                    {p.avail && p.ovr != null ? <OvrChip value={p.ovr} delta={p.delta} size="lg" /> : <span className="na-badge">无评分</span>}
                  </div>
                </div>
                <div className="fav-card-tags">
                  {pt && <span className="hero-tag pt-tag">{pt.icon} {pt.zh} <small>{pt.en}</small></span>}
                  {p.pos.map((code) => <span key={code} className="hero-tag pos-tag" title={meta.positions[code]?.en}>{meta.positions[code]?.short ?? code} {code}</span>)}
                  {p.archetype && <span className="fav-archetype" title={p.archetype}>{p.archetype}</span>}
                </div>
                <div className="fav-card-stats">
                  {CARD_ATTRS.map((ak) => {
                    const i = meta.attrOrder.indexOf(ak);
                    const def = meta.attrDefs[ak];
                    const v = p.attrs[i]?.[0] ?? null;
                    return (
                      <div key={ak} className="fav-stat">
                        <span>{def.zh}<small>{def.en}</small></span>
                        <b className={v != null && v >= 90 ? 'elite' : v != null && v >= 85 ? 'great' : ''}>{v ?? '—'}</b>
                      </div>
                    );
                  })}
                  <div className="fav-stat">
                    <span>徽章<small>Badges</small></span>
                    <b>{totalBadges(p)}{goldPlus > 0 && <em>金+{goldPlus}</em>}</b>
                  </div>
                </div>
                <div className="fav-card-foot">
                  <span className="fav-id">ID · {p.id}</span>
                  <button type="button" className="fav-remove" onClick={(e) => { e.stopPropagation(); onRemoveFavorite(p.id); }} title="移出收藏夹">
                    <IconX size={13} /> 移出收藏
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
