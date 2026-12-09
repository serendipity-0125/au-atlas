import type { GoldMine, MapMode, ProjectionMode, ThematicLayer } from '../types/mine';

export type ActivePage = 'map' | 'companies' | 'chain';

interface TopBarProps {
  activePage: ActivePage;
  filteredMines: GoldMine[];
  totalMinesCount: number;
  totalCompaniesCount: number;
  mapMode: MapMode;
  thematicLayer: ThematicLayer;
  showBelts: boolean;
  projection: ProjectionMode;
  onPageChange: (page: ActivePage) => void;
  onToggleMapMode: (mode: MapMode) => void;
  onThematicLayerChange: (layer: ThematicLayer) => void;
  onToggleShowBelts: () => void;
  onToggleProjection: (mode: ProjectionMode) => void;
  onOpenAbout: () => void;
}

export function TopBar({
  activePage,
  filteredMines,
  totalMinesCount,
  totalCompaniesCount,
  mapMode,
  thematicLayer,
  showBelts,
  projection,
  onPageChange,
  onToggleMapMode,
  onThematicLayerChange,
  onToggleShowBelts,
  onToggleProjection,
  onOpenAbout,
}: TopBarProps) {
  const totalTonnes = filteredMines.reduce((acc, m) => acc + m.outputTonnes, 0);
  const totalReserves = filteredMines.reduce((acc, m) => acc + m.reservesTonnes, 0);
  const weightedAisc =
    totalTonnes > 0
      ? Math.round(
          filteredMines.reduce((acc, m) => acc + m.aiscUsdPerOz * m.outputTonnes, 0) /
            totalTonnes
        )
      : 0;

  return (
    <header className="fixed top-0 right-0 left-0 z-30 flex h-12 items-center justify-between border-b border-[var(--border-strong)] bg-[var(--bg-paper)] px-4">
      {/* Brand Identity + Primary Page Navigation */}
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => onPageChange('map')}
          className="flex items-center gap-2.5 text-left"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="1.5"
              y="1.5"
              width="21"
              height="21"
              stroke="#1A1A18"
              strokeWidth="1.2"
            />
            <polygon points="12,4 19,12 12,20 5,12" stroke="#9A742B" strokeWidth="1.4" />
            <circle cx="12" cy="12" r="2.2" fill="#2F6655" />
            <line x1="12" y1="1.5" x2="12" y2="4" stroke="#1A1A18" strokeWidth="1" />
            <line x1="12" y1="20" x2="12" y2="22.5" stroke="#1A1A18" strokeWidth="1" />
            <line x1="1.5" y1="12" x2="5" y2="12" stroke="#1A1A18" strokeWidth="1" />
            <line x1="19" y1="12" x2="22.5" y2="12" stroke="#1A1A18" strokeWidth="1" />
          </svg>
          <span className="font-serif-editorial text-[16px] font-bold tracking-wider text-[var(--ink-primary)]">
            AU·ATLAS
          </span>
        </button>

        {/* Primary Level-1 Navigation */}
        <nav
          aria-label="主导航"
          className="flex h-12 items-center border-l border-[var(--border-strong)] pl-2 text-xs"
        >
          {(
            [
              { key: 'map', label: '全球金矿图谱' },
              { key: 'companies', label: `上市矿企库 (${totalCompaniesCount})` },
              { key: 'chain', label: '产业链全解' },
            ] as const
          ).map((nav) => (
            <button
              key={nav.key}
              type="button"
              onClick={() => onPageChange(nav.key)}
              className={`flex h-full items-center px-2.5 transition ${
                activePage === nav.key
                  ? 'border-b-2 border-[var(--ink-primary)] font-bold text-[var(--ink-primary)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </nav>

        {/* Thematic Layer Switcher + Metallogenic Belt Overlay (Map View) */}
        {activePage === 'map' && (
          <div className="hidden items-center gap-1 border-l border-[var(--border-hairline)] pl-3 text-[11px] lg:flex">
            <span className="mr-1 text-[10px] tracking-wider text-[var(--ink-muted)]">
              专题
            </span>
            {(
              [
                { key: 'aisc', label: 'AISC' },
                { key: 'risk', label: '法域' },
                { key: 'segment', label: '板块' },
              ] as const
            ).map((item) => {
              const active = thematicLayer === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onThematicLayerChange(item.key)}
                  className={`px-2 py-0.5 transition ${
                    active
                      ? 'bg-[var(--bg-active)] font-semibold text-[var(--ink-primary)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <span className="mx-1 h-3 w-[1px] bg-[var(--border-hairline)]" />
            <button
              type="button"
              onClick={onToggleShowBelts}
              className={`border px-2 py-0.5 text-[10.5px] transition ${
                showBelts
                  ? 'border-[var(--mineral-gold)] bg-[var(--mineral-gold-soft)] font-semibold text-[var(--ink-primary)]'
                  : 'border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
              title="叠加全球九大黄金成矿省地质边界"
            >
              成矿带
            </button>
          </div>
        )}
      </div>

      {/* Live KPI Strip */}
      {activePage === 'map' && (
        <div className="hidden items-center divide-x divide-[var(--border-hairline)] text-[11px] 2xl:flex">
          <div className="px-2.5">
            <span className="text-[var(--ink-muted)]">样本 </span>
            <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
              {filteredMines.length}/{totalMinesCount}矿
            </span>
          </div>
          <div className="px-2.5">
            <span className="text-[var(--ink-muted)]">年产 </span>
            <span className="font-mono-num font-semibold text-[var(--mineral-gold)]">
              {totalTonnes.toFixed(1)}t
            </span>
          </div>
          <div className="px-2.5">
            <span className="text-[var(--ink-muted)]">储量 </span>
            <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
              {totalReserves.toLocaleString()}t
            </span>
          </div>
          <div className="px-2.5">
            <span className="text-[var(--ink-muted)]">加权AISC </span>
            <span className="font-mono-num font-semibold text-[var(--copper-green)]">
              {weightedAisc > 0 ? `$${weightedAisc.toLocaleString()}` : '—'}
            </span>
          </div>
        </div>
      )}

      {/* Right Controls */}
      <div className="flex items-center gap-2.5 text-[11px]">
        {activePage === 'map' && (
          <>
            <div className="flex border border-[var(--border-strong)] bg-[var(--bg-surface)]">
              <button
                type="button"
                onClick={() => onToggleMapMode('terrain')}
                className={`px-2.5 py-1 font-medium transition ${
                  mapMode === 'terrain'
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                地形图
              </button>
              <button
                type="button"
                onClick={() => onToggleMapMode('satellite')}
                className={`border-l border-[var(--border-strong)] px-2.5 py-1 font-medium transition ${
                  mapMode === 'satellite'
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                卫星图
              </button>
            </div>

            <div className="hidden border border-[var(--border-strong)] bg-[var(--bg-surface)] sm:flex">
              <button
                type="button"
                onClick={() => onToggleProjection('globe')}
                className={`px-2 py-1 font-mono-num font-medium transition ${
                  projection === 'globe'
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                3D
              </button>
              <button
                type="button"
                onClick={() => onToggleProjection('mercator')}
                className={`border-l border-[var(--border-strong)] px-2 py-1 font-medium transition ${
                  projection === 'mercator'
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                平面
              </button>
            </div>
          </>
        )}

        <button
          type="button"
          onClick={onOpenAbout}
          className="border-b border-[var(--ink-primary)] pb-0.5 font-semibold text-[var(--ink-primary)] transition hover:border-[var(--mineral-gold)] hover:text-[var(--mineral-gold)]"
        >
          关于研究
        </button>
      </div>
    </header>
  );
}
