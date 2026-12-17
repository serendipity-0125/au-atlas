import { isPositive, weightedMineAisc } from '../data/goldMines';
import type { CopperMine, CopperThematicLayer } from '../types/copper';
import type {
  GoldMine,
  MapMode,
  ProjectionMode,
  ThematicLayer,
} from '../types/mine';

export type ActiveCommodity = 'Au' | 'Cu';
export type ActivePage =
  | 'map'
  | 'companies'
  | 'valuation'
  | 'macro'
  | 'disruptions'
  | 'chain';

interface TopBarProps {
  activeCommodity: ActiveCommodity;
  activePage: ActivePage;
  filteredMines: GoldMine[];
  totalMinesCount: number;
  totalCompaniesCount: number;
  copperMines: CopperMine[];
  totalCopperCompaniesCount: number;
  spotGoldUsdOz: number;
  spotCopperUsdTon: number;
  mapMode: MapMode;
  thematicLayer: ThematicLayer;
  copperThematicLayer: CopperThematicLayer;
  showBelts: boolean;
  showCopperBelts: boolean;
  projection: ProjectionMode;
  onCommodityChange: (commodity: ActiveCommodity) => void;
  onPageChange: (page: ActivePage) => void;
  onToggleMapMode: (mode: MapMode) => void;
  onThematicLayerChange: (layer: ThematicLayer) => void;
  onCopperThematicLayerChange: (layer: CopperThematicLayer) => void;
  onToggleShowBelts: () => void;
  onToggleShowCopperBelts: () => void;
  onToggleProjection: (mode: ProjectionMode) => void;
  onOpenAbout: () => void;
}

export function TopBar({
  activeCommodity,
  activePage,
  filteredMines,
  totalMinesCount,
  totalCompaniesCount,
  copperMines,
  totalCopperCompaniesCount,
  spotGoldUsdOz,
  spotCopperUsdTon,
  mapMode,
  thematicLayer,
  copperThematicLayer,
  showBelts,
  showCopperBelts,
  projection,
  onCommodityChange,
  onPageChange,
  onToggleMapMode,
  onThematicLayerChange,
  onCopperThematicLayerChange,
  onToggleShowBelts,
  onToggleShowCopperBelts,
  onToggleProjection,
  onOpenAbout,
}: TopBarProps) {
  const totalTonnes = filteredMines.reduce(
    (acc, m) => isPositive(m.outputTonnes) ? acc + m.outputTonnes : acc, 0
  );
  const weightedAisc = weightedMineAisc(filteredMines, 'full');

  const activeCuMines = copperMines.filter(
    (m) => m.status !== '违宪停产封存' && m.outputKt > 0
  );
  const totalCuKt = activeCuMines.reduce((acc, m) => acc + m.outputKt, 0);
  const weightedCuC1 =
    totalCuKt > 0
      ? (
          activeCuMines.reduce(
            (acc, m) => acc + m.c1UsdPerLb * m.outputKt,
            0
          ) / totalCuKt
        ).toFixed(2)
      : '0.00';

  const navItems: { key: ActivePage; label: string }[] =
    activeCommodity === 'Au'
      ? [
          { key: 'map', label: '金矿图谱' },
          { key: 'companies', label: `金企库(${totalCompaniesCount})` },
          { key: 'valuation', label: '估值与选股' },
          { key: 'macro', label: '宏观与资金流' },
          { key: 'disruptions', label: '供给扰动' },
          { key: 'chain', label: '产业链全解' },
        ]
      : [
          { key: 'map', label: '铜矿图谱' },
          { key: 'companies', label: `铜企库(${totalCopperCompaniesCount})` },
          { key: 'valuation', label: '估值与成本工具' },
          { key: 'disruptions', label: '供给扰动' },
          { key: 'chain', label: '产业链全解' },
        ];

  return (
    <header className="fixed top-0 right-0 left-0 z-30 flex h-12 items-center justify-between border-b border-[var(--border-strong)] bg-[var(--bg-paper)] px-3.5">
      {/* Left: Brand Identity + Commodity Switcher + Full 5-Tab Primary Navigation */}
      <div className="flex items-center gap-3 overflow-x-auto">
        <button
          type="button"
          onClick={() => onPageChange('map')}
          className="flex shrink-0 items-center gap-2 text-left"
        >
          <svg
            width="21"
            height="21"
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
            <polygon
              points="12,4 19,12 12,20 5,12"
              stroke={activeCommodity === 'Au' ? '#9A742B' : '#2F6655'}
              strokeWidth="1.4"
            />
            <circle
              cx="12"
              cy="12"
              r="2.2"
              fill={activeCommodity === 'Au' ? '#2F6655' : '#9A742B'}
            />
          </svg>
          <span className="font-serif-editorial text-[15.5px] font-bold tracking-wider text-[var(--ink-primary)]">
            {activeCommodity === 'Au' ? 'AU·ATLAS' : 'CU·ATLAS'}
          </span>
        </button>

        {/* Top-Level Multi-Commodity Switcher */}
        <div
          className="flex shrink-0 border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[11px]"
          title="切换金属研究品种"
        >
          <button
            type="button"
            onClick={() => onCommodityChange('Au')}
            className={`px-2 py-0.5 font-mono-num font-semibold transition ${
              activeCommodity === 'Au'
                ? 'bg-[var(--mineral-gold)] text-white'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            Au 黄金
          </button>
          <button
            type="button"
            onClick={() => onCommodityChange('Cu')}
            className={`border-l border-[var(--border-strong)] px-2 py-0.5 font-mono-num font-semibold transition ${
              activeCommodity === 'Cu'
                ? 'bg-[var(--copper-green)] text-white'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            Cu 铜
          </button>
        </div>

        {/* Unified 5-Tab Level-1 Navigation for BOTH Au and Cu */}
        <nav
          aria-label="主导航"
          className="flex h-12 items-center border-l border-[var(--border-strong)] pl-1.5 text-[11.5px]"
        >
          {navItems.map((nav) => (
            <button
              key={nav.key}
              type="button"
              onClick={() => onPageChange(nav.key)}
              className={`flex h-full items-center px-2.5 whitespace-nowrap transition ${
                activePage === nav.key
                  ? 'border-b-2 border-[var(--ink-primary)] font-bold text-[var(--ink-primary)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </nav>

        {/* Thematic Layer Switcher + Metallogenic Belt Overlay (Gold Map View) */}
        {activeCommodity === 'Au' && activePage === 'map' && (
          <div className="flex shrink-0 items-center gap-1 border-l border-[var(--border-hairline)] pl-2.5 text-[10.5px] whitespace-nowrap">
            {(
              [
                { key: 'aisc', label: 'AISC' },
                { key: 'risk', label: '法域' },
                { key: 'segment', label: '板块' },
                { key: 'disruption', label: '冲击' },
                { key: 'status', label: '状态' },
              ] as const
            ).map((item) => {
              const active = thematicLayer === item.key;
              return (
                <button
                  key={item.key}
                  aria-pressed={active}
                  type="button"
                  onClick={() => onThematicLayerChange(item.key)}
                  className={`px-1.5 py-0.5 transition ${
                    active
                      ? 'bg-[var(--bg-active)] font-semibold text-[var(--ink-primary)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={onToggleShowBelts}
              className={`ml-0.5 border px-1.5 py-0.5 text-[10px] transition ${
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

        {/* Thematic Layer Switcher + Metallogenic Belt Overlay (Copper Map View) */}
        {activeCommodity === 'Cu' && activePage === 'map' && (
          <div className="hidden items-center gap-1 border-l border-[var(--border-hairline)] pl-2.5 text-[10.5px] xl:flex">
            {(
              [
                { key: 'c1', label: 'C1成本' },
                { key: 'risk', label: '法域' },
                { key: 'segment', label: '板块' },
                { key: 'disruption', label: '冲击' },
              ] as const
            ).map((item) => {
              const active = copperThematicLayer === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onCopperThematicLayerChange(item.key)}
                  className={`px-1.5 py-0.5 transition ${
                    active
                      ? 'bg-[var(--bg-active)] font-semibold text-[var(--ink-primary)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={onToggleShowCopperBelts}
              className={`ml-0.5 border px-1.5 py-0.5 text-[10px] transition ${
                showCopperBelts
                  ? 'border-[var(--copper-green)] bg-[#2F6655]/10 font-semibold text-[var(--ink-primary)]'
                  : 'border-[var(--border-hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
              title="叠加全球六大铜成矿带地质边界"
            >
              成矿带
            </button>
          </div>
        )}
      </div>

      {/* Right Live Benchmark & Map Controls */}
      <div className="flex shrink-0 items-center gap-2.5 text-[11px]">
        <div className="hidden items-center divide-x divide-[var(--border-hairline)] font-mono-num text-[10.5px] 2xl:flex">
          <span className="px-2.5">
            Au{' '}
            <strong className="text-[var(--mineral-gold)]">
              ${Math.round(spotGoldUsdOz)}
            </strong>
          </span>
          <span className="px-2.5">
            Cu{' '}
            <strong className="text-[var(--copper-green)]">
              ${Math.round(spotCopperUsdTon)}
            </strong>
          </span>
          {activeCommodity === 'Au' && activePage === 'map' && (
            <span className="px-2.5">
              {filteredMines.length}/{totalMinesCount}矿 · 均AISC{' '}
              <strong title={`已披露产量合计 ${totalTonnes > 0 ? totalTonnes.toFixed(1) + 't' : '—'}，均值仅含产量及成本均有效的矿山`}>
                {weightedAisc === null ? '—' : `$${weightedAisc}`}
              </strong>
            </span>
          )}
          {activeCommodity === 'Cu' && activePage === 'map' && (
            <span className="px-2.5">
              {copperMines.length}矿 · 均C1 <strong>${weightedCuC1}/lb</strong>
            </span>
          )}
        </div>

        {activePage === 'map' && (
          <>
            <div className="flex border border-[var(--border-strong)] bg-[var(--bg-surface)]">
              <button
                type="button"
                onClick={() => onToggleMapMode('terrain')}
                className={`px-2 py-1 font-medium transition ${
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
                className={`border-l border-[var(--border-strong)] px-2 py-1 font-medium transition ${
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
          className="border-b border-[var(--ink-primary)] pb-0.5 font-semibold whitespace-nowrap text-[var(--ink-primary)] transition hover:border-[var(--mineral-gold)] hover:text-[var(--mineral-gold)]"
        >
          关于研究
        </button>
      </div>
    </header>
  );
}
