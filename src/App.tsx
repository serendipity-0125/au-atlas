import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CAMERA_PRESETS,
  getCostTier,
  getMineStatusColor,
  isFlagshipMine,
  matchesMineStatusFilter,
  GOLD_MINES,
} from './data/goldMines';
import { COPPER_MINES } from './data/copperMines';
import type { CopperMine, CopperThematicLayer } from './types/copper';
import type {
  CostTier,
  GoldMine,
  JurisdictionRisk,
  MapMode,
  MarketSegment,
  MiningMethod,
  MineStatusFilter,
  ProjectionMode,
  Region,
  ThematicLayer,
} from './types/mine';
import { useMarketSnapshot } from './hooks/useMarketSnapshot';
import { useMacroAlpha } from './hooks/useMacroAlpha';
import {
  parseAtlasHash,
  serializeAtlasHash,
  type GaPolicyParam,
  type RefModeParam,
  type RouteCommodity,
  type RoutePage,
  type WaccModeParam,
} from './utils/hashRouter';
import { MineMap, type SavedMapCamera } from './components/MineMap';
import { MapErrorBoundary } from './components/MapErrorBoundary';
import { TopBar } from './components/TopBar';
import { Sidebar, type SortKey } from './components/Sidebar';
import { MineDossier } from './components/MineDossier';
import { AboutModal } from './components/AboutModal';
import type { ValuationSubTab } from './components/ValuationToolkitPage';
import type { ViewMode } from './components/valuation/ResearchToolbar';

// Route-Level Code Splitting
const CompanyDirectoryPage = lazy(() =>
  import('./components/CompanyDirectoryPage').then((m) => ({
    default: m.CompanyDirectoryPage,
  }))
);
const ValuationToolkitPage = lazy(() =>
  import('./components/ValuationToolkitPage').then((m) => ({
    default: m.ValuationToolkitPage,
  }))
);
const MacroAlphaLabPage = lazy(() =>
  import('./components/MacroAlphaLabPage').then((m) => ({
    default: m.MacroAlphaLabPage,
  }))
);
const SupplyDisruptionPage = lazy(() =>
  import('./components/SupplyDisruptionPage').then((m) => ({
    default: m.SupplyDisruptionPage,
  }))
);
const GoldChainPage = lazy(() =>
  import('./components/GoldChainPage').then((m) => ({
    default: m.GoldChainPage,
  }))
);
const CopperAtlasView = lazy(() =>
  import('./components/CopperAtlasView').then((m) => ({
    default: m.CopperAtlasView,
  }))
);
const CopperCompanyDirectoryPage = lazy(() =>
  import('./components/CopperCompanyDirectoryPage').then((m) => ({
    default: m.CopperCompanyDirectoryPage,
  }))
);
const CopperValuationPage = lazy(() =>
  import('./components/CopperValuationPage').then((m) => ({
    default: m.CopperValuationPage,
  }))
);
const CopperDisruptionPage = lazy(() =>
  import('./components/CopperDisruptionPage').then((m) => ({
    default: m.CopperDisruptionPage,
  }))
);
const CopperChainPage = lazy(() =>
  import('./components/CopperChainPage').then((m) => ({
    default: m.CopperChainPage,
  }))
);

function WorkspaceFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center bg-[var(--atlas-paper)] font-mono-num text-xs text-[var(--atlas-muted)]">
      正在载入研究工作台模块...
    </div>
  );
}

export default function App() {
  const {
    status: snapshotStatus,
    snapshot,
    normalized,
    errorMessage: snapshotError,
    retry: retrySnapshot,
    isDemoMode,
    enterDemoMode,
    exitDemoMode,
  } = useMarketSnapshot();
  const {
    macroData,
    status: macroStatus,
    errorMessage: macroError,
    retry: retryMacro,
  } = useMacroAlpha();

  // Initialize from URL hash (defaults to Au / valuation "公司比较")
  const initialHash = useMemo(
    () =>
      parseAtlasHash(typeof window !== 'undefined' ? window.location.hash : ''),
    []
  );

  const [activeCommodity, setActiveCommodity] = useState<RouteCommodity>(
    initialHash.commodity
  );
  const [activePage, setActivePage] = useState<RoutePage>(initialHash.page);
  const [toolsSubTab, setToolsSubTab] = useState<'chain' | 'macro'>(
    initialHash.page === 'macro' ? 'macro' : 'chain'
  );
  const [commoditySwitchNotice, setCommoditySwitchNotice] = useState<string | null>(
    null
  );

  // Route-restored valuation parameters (including gaPolicy, refMode & samples!)
  const [routeValuationParams, setRouteValuationParams] = useState<{
    subtab: ValuationSubTab;
    issuer: string | null;
    mode: WaccModeParam | null;
    ga: number | null;
    gaPolicy: GaPolicyParam | null;
    ref: number | null;
    refMode: RefModeParam | null;
    view: ViewMode | null;
    samples: boolean | null;
    snap: string | null;
    routeNonce: number;
  }>({
    subtab: (initialHash.subtab as ValuationSubTab) || 'valuation',
    issuer: initialHash.issuer,
    mode: initialHash.mode,
    ga: initialHash.ga,
    gaPolicy: initialHash.gaPolicy,
    ref: initialHash.ref,
    refMode: initialHash.refMode,
    view: initialHash.view,
    samples: initialHash.samples,
    snap: initialHash.snap,
    routeNonce: 0,
  });

  // Listen to browser Back / Forward hash changes
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseAtlasHash(window.location.hash);
      setActiveCommodity(parsed.commodity);
      setActivePage(parsed.page);
      if (parsed.page === 'macro') setToolsSubTab('macro');
      if (parsed.page === 'chain') setToolsSubTab('chain');
      setRouteValuationParams((prev) => ({
        subtab: (parsed.subtab as ValuationSubTab) || 'valuation',
        issuer: parsed.issuer,
        mode: parsed.mode,
        ga: parsed.ga,
        gaPolicy: parsed.gaPolicy,
        ref: parsed.ref,
        refMode: parsed.refMode,
        view: parsed.view,
        samples: parsed.samples,
        snap: parsed.snap,
        routeNonce: prev.routeNonce + 1,
      }));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const pushRouteHash = useCallback(
    (
      commodity: RouteCommodity,
      page: RoutePage,
      extra?: {
        subtab?: string | null;
        issuer?: string | null;
        mode?: WaccModeParam | null;
        ga?: number | null;
        gaPolicy?: GaPolicyParam | null;
        ref?: number | null;
        refMode?: RefModeParam | null;
        view?: ViewMode | null;
        samples?: boolean | null;
        pushHistory?: boolean;
      }
    ) => {
      const nextHash = serializeAtlasHash({
        commodity,
        page,
        ...extra,
      });
      if (typeof window !== 'undefined' && window.location.hash !== nextHash) {
        if (extra?.pushHistory) {
          window.history.pushState(null, '', nextHash);
        } else {
          window.history.replaceState(null, '', nextHash);
        }
      }
    },
    []
  );

  const navigateTo = useCallback(
    (commodity: RouteCommodity, page: RoutePage) => {
      setActiveCommodity(commodity);
      setActivePage(page);
      const nextHash = serializeAtlasHash({ commodity, page });
      if (typeof window !== 'undefined' && window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
    },
    []
  );

  const handleSyncValuationParams = useCallback(
    (params: {
      subtab?: string | null;
      issuer?: string | null;
      mode?: WaccModeParam | null;
      ga?: number | null;
      gaPolicy?: GaPolicyParam | null;
      ref?: number | null;
      refMode?: RefModeParam | null;
      view?: ViewMode | null;
      samples?: boolean | null;
      pushHistory?: boolean;
    }) => {
      if (activeCommodity === 'Au' && activePage === 'valuation') {
        pushRouteHash('Au', 'valuation', params);
      }
    },
    [activeCommodity, activePage, pushRouteHash]
  );

  // Shared Map Controls (Default 2D Mercator per M4.4!)
  const [mapMode, setMapMode] = useState<MapMode>('terrain');
  const [projection, setProjection] = useState<ProjectionMode>('mercator');
  const [aboutOpen, setAboutOpen] = useState(false);
  const savedGoldCameraRef = useRef<SavedMapCamera | null>(null);

  // Gold-Specific State
  const [focusedCompanyGroup, setFocusedCompanyGroup] = useState<string | null>(
    '紫金矿业'
  );
  const [thematicLayer, setThematicLayer] = useState<ThematicLayer>('status');
  const [showBelts, setShowBelts] = useState<boolean>(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSegment, setSelectedSegment] = useState<
    MarketSegment | 'ALL'
  >('ALL');
  const [selectedCompany, setSelectedCompany] = useState<string>('ALL');
  const [selectedRegion, setSelectedRegion] = useState<Region | 'ALL'>('ALL');
  const [selectedMethod, setSelectedMethod] = useState<MiningMethod | 'ALL'>(
    'ALL'
  );
  const [selectedCostTier, setSelectedCostTier] = useState<CostTier | 'ALL'>(
    'ALL'
  );
  const [selectedRisk, setSelectedRisk] = useState<JurisdictionRisk | 'ALL'>(
    'ALL'
  );
  const [onlyFlagship, setOnlyFlagship] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<MineStatusFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('output');
  const [selectedMine, setSelectedMine] = useState<GoldMine | null>(null);
  const [flyToRequest, setFlyToRequest] = useState<{
    center: [number, number];
    zoom: number;
    pitch?: number;
    bearing?: number;
    nonce: number;
  } | null>(null);

  // Copper-Specific State
  const [focusedCopperCompany, setFocusedCopperCompany] = useState<
    string | null
  >('紫金矿业');
  const [copperThematicLayer, setCopperThematicLayer] =
    useState<CopperThematicLayer>('c1');
  const [showCopperBelts, setShowCopperBelts] = useState<boolean>(true);
  const [selectedCopperCompany, setSelectedCopperCompany] =
    useState<string>('ALL');
  const [selectedCopperMine, setSelectedCopperMine] =
    useState<CopperMine | null>(
      COPPER_MINES.find((m) => m.id === 'cu-kamoa-kakula') ?? COPPER_MINES[0]
    );
  const [copperFlyToRequest, setCopperFlyToRequest] = useState<{
    center: [number, number];
    zoom: number;
    pitch?: number;
    bearing?: number;
    nonce: number;
  } | null>(null);

  const filteredMines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = GOLD_MINES.filter((mine) => {
      if (onlyFlagship && !isFlagshipMine(mine)) return false;
      if (!matchesMineStatusFilter(mine.status, selectedStatus)) return false;
      if (selectedSegment !== 'ALL' && mine.marketSegment !== selectedSegment) {
        return false;
      }
      if (selectedCompany !== 'ALL' && mine.companyGroup !== selectedCompany) {
        return false;
      }
      if (selectedRegion !== 'ALL' && mine.region !== selectedRegion)
        return false;
      if (selectedMethod !== 'ALL' && mine.method !== selectedMethod)
        return false;
      if (selectedRisk !== 'ALL' && mine.jurisdictionRisk !== selectedRisk)
        return false;
      if (
        selectedCostTier !== 'ALL' &&
        getCostTier(mine.aiscUsdPerOz) !== selectedCostTier
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${mine.nameCn} ${mine.nameEn} ${mine.countryCn} ${mine.countryEn} ${mine.companyGroup} ${mine.ticker} ${mine.operator} ${mine.tags.join(' ')} ${mine.ownership} ${mine.depositType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'output') return (b.outputTonnes ?? -1) - (a.outputTonnes ?? -1);
      if (sortBy === 'aisc') {
        return (
          (a.aiscUsdPerOz ?? Number.MAX_VALUE) -
          (b.aiscUsdPerOz ?? Number.MAX_VALUE)
        );
      }
      return (b.reservesTonnes ?? -1) - (a.reservesTonnes ?? -1);
    });
  }, [
    onlyFlagship,
    selectedStatus,
    searchQuery,
    selectedSegment,
    selectedCompany,
    selectedRegion,
    selectedMethod,
    selectedCostTier,
    selectedRisk,
    sortBy,
  ]);

  // --- Gold Navigation Handlers ---
  const handleSelectMine = (mine: GoldMine) => {
    setSelectedMine(mine);
    setFlyToRequest({
      center: mine.coordinates,
      zoom: mapMode === 'satellite' ? mine.pitZoom : 5.2,
      pitch: mapMode === 'satellite' ? 42 : 14,
      nonce: Date.now(),
    });
  };

  const handleFlyToPitSatellite = (mine: GoldMine) => {
    setMapMode('satellite');
    setFlyToRequest({
      center: mine.coordinates,
      zoom: mine.pitZoom,
      pitch: 45,
      bearing: 20,
      nonce: Date.now(),
    });
  };

  const handleResetFilters = () => {
    setOnlyFlagship(false);
    setSelectedStatus('ALL');
    setSearchQuery('');
    setSelectedSegment('ALL');
    setSelectedCompany('ALL');
    setSelectedRegion('ALL');
    setSelectedMethod('ALL');
    setSelectedCostTier('ALL');
    setSelectedRisk('ALL');
  };

  const handlePresetClick = (preset: (typeof CAMERA_PRESETS)[number]) => {
    setFlyToRequest({
      center: preset.center,
      zoom: preset.zoom,
      pitch: preset.pitch ?? 0,
      bearing: 0,
      nonce: Date.now(),
    });
  };

  const handleNavigateToMapWithCompany = (companyGroup: string) => {
    handleResetFilters();
    setSelectedCompany(companyGroup);
    setSelectedMine(null);
    setSidebarCollapsed(false);
    navigateTo('Au', 'map');
    setFlyToRequest({
      center: [22, 18],
      zoom: 1.75,
      pitch: 0,
      bearing: 0,
      nonce: Date.now(),
    });
  };

  const handleSelectMineFromDirectory = (mine: GoldMine) => {
    handleResetFilters();
    navigateTo('Au', 'map');
    handleSelectMine(mine);
  };

  const handleOpenCompanyProfile = (companyGroup: string) => {
    setFocusedCompanyGroup(companyGroup);
    navigateTo('Au', 'companies');
  };

  // --- Copper Navigation Handlers ---
  const handleFlyToCopperPitSatellite = (mine: CopperMine) => {
    setMapMode('satellite');
    setSelectedCopperMine(mine);
    setCopperFlyToRequest({
      center: mine.coordinates,
      zoom: mine.pitZoom,
      pitch: 45,
      bearing: 20,
      nonce: Date.now(),
    });
  };

  const handleNavigateToCopperMapWithCompany = (companyGroup: string) => {
    setSelectedCopperCompany(companyGroup);
    setSelectedCopperMine(null);
    navigateTo('Cu', 'map');
    setCopperFlyToRequest({
      center: [15, 8],
      zoom: 1.75,
      pitch: 0,
      bearing: 0,
      nonce: Date.now(),
    });
  };

  const handleSelectCopperMineFromDirectory = (mine: CopperMine) => {
    setSelectedCopperCompany('ALL');
    setSelectedCopperMine(mine);
    navigateTo('Cu', 'map');
    setCopperFlyToRequest({
      center: mine.coordinates,
      zoom: mapMode === 'satellite' ? mine.pitZoom : 5.0,
      pitch: mapMode === 'satellite' ? 42 : 16,
      nonce: Date.now(),
    });
  };

  const handleOpenCopperCompanyProfile = (companyGroup: string) => {
    setFocusedCopperCompany(companyGroup);
    navigateTo('Cu', 'companies');
  };

  const handleCommodityChange = (nextCommodity: RouteCommodity) => {
    setCommoditySwitchNotice(null);
    if (
      nextCommodity === 'Cu' &&
      (activePage === 'macro' || (activePage === 'tools' && toolsSubTab === 'macro'))
    ) {
      setCommoditySwitchNotice(
        '铜板块暂未配置独立宏观滤波实验，已自动切换至铜公司比较（未带入黄金参数）。'
      );
      setToolsSubTab('chain');
      navigateTo('Cu', 'valuation');
      return;
    }
    navigateTo(nextCommodity, activePage);
  };

  const legendItems =
    thematicLayer === 'status'
      ? [
          { color: getMineStatusColor('在产'), label: '在产 / 扩建中' },
          { color: getMineStatusColor('复产爬坡'), label: '复产 / 建设 / 规划' },
          { color: getMineStatusColor('勘探/探矿权'), label: '勘探/探矿权' },
          { color: getMineStatusColor('停产/维护'), label: '停产/维护' },
          { color: getMineStatusColor('已闭矿/过期'), label: '已闭矿/过期' },
        ]
      : thematicLayer === 'aisc'
        ? [
            { color: '#2F6655', label: 'AISC <$1,000' },
            { color: '#9A742B', label: '$1,000–$1,300' },
            { color: '#8F3A2F', label: '>$1,300' },
            { color: '#9E998E', label: '未披露成本' },
          ]
        : thematicLayer === 'risk'
          ? [
              { color: '#2F6655', label: 'Tier-1 低风险' },
              { color: '#9A742B', label: 'Tier-2 中等' },
              { color: '#8F3A2F', label: 'Tier-3 高风险' },
            ]
          : thematicLayer === 'disruption'
            ? [
                { color: '#2F6655', label: '扩产/复产增量' },
                { color: '#8F3A2F', label: '停产/衰减冲击' },
                { color: '#9E998E', label: '无事件记录' },
              ]
            : [
                { color: '#9A742B', label: '中资上市' },
                { color: '#2F6655', label: '海外上市' },
                { color: '#4D4B45', label: '非上市/国有' },
              ];

  const isMapView = activePage === 'map';

  return (
    <div
      className={
        isMapView
          ? 'relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--atlas-paper)]'
          : 'min-h-screen bg-[var(--atlas-paper)]'
      }
    >
      {/* Institutional Masthead + Status Bar */}
      <TopBar
        activeCommodity={activeCommodity}
        activePage={activePage}
        snapshotStatus={snapshotStatus}
        snapshotDate={normalized?.snapshotDate ?? null}
        snapshotAtUtc={normalized?.snapshotAtUtc ?? null}
        isDemoMode={isDemoMode}
        errorMessage={snapshotError}
        onCommodityChange={handleCommodityChange}
        onPageChange={(page) => {
          setCommoditySwitchNotice(null);
          navigateTo(activeCommodity, page);
        }}
        onRetrySnapshot={retrySnapshot}
        onEnterDemoMode={enterDemoMode}
        onOpenSources={() => setAboutOpen(true)}
      />

      {commoditySwitchNotice && (
        <div
          role="status"
          className="border-b border-[#aa663d] bg-[#efe8dc] px-[clamp(16px,4vw,64px)] py-2 text-xs text-[#76402e]"
        >
          <div className="mx-auto flex max-w-[1540px] items-center justify-between gap-2">
            <span>{commoditySwitchNotice}</span>
            <button
              type="button"
              onClick={() => setCommoditySwitchNotice(null)}
              className="font-mono-num underline"
            >
              关闭
            </button>
          </div>
        </div>
      )}

      {/* ==================== GOLD MAP (MOUNTED ONLY ON #/au/map!) ==================== */}
      {activeCommodity === 'Au' && activePage === 'map' && (
        <div className="relative flex-1 overflow-hidden">
          {/* Map-Dedicated Inline Toolbar (moved out of global TopBar per M4.1!) */}
          <div
            className={`absolute top-2.5 z-20 flex flex-wrap items-center gap-1.5 border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-2.5 py-1.5 text-[11px] ${
              sidebarCollapsed ? 'left-12' : 'left-2 md:left-[300px]'
            }`}
          >
            <div className="flex items-center gap-1">
              {(
                [
                  { key: 'status', label: '状态' },
                  { key: 'aisc', label: '成本' },
                  { key: 'risk', label: '法域' },
                  { key: 'segment', label: '板块' },
                  { key: 'disruption', label: '冲击' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={thematicLayer === item.key}
                  onClick={() => setThematicLayer(item.key)}
                  className={`px-2 py-0.5 transition ${
                    thematicLayer === item.key
                      ? 'bg-[var(--atlas-ink)] font-semibold text-white'
                      : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <span className="h-3.5 w-[1px] bg-[var(--atlas-line)]" />
            <button
              type="button"
              onClick={() => setShowBelts((v) => !v)}
              aria-pressed={showBelts}
              className={`border px-2 py-0.5 ${
                showBelts
                  ? 'border-[var(--mineral-gold)] bg-[#efe8dc] font-semibold text-[var(--atlas-text)]'
                  : 'border-[var(--atlas-line)] text-[var(--atlas-muted)]'
              }`}
            >
              成矿带
            </button>
            <div className="flex border border-[var(--atlas-line)]">
              <button
                type="button"
                onClick={() => setMapMode('terrain')}
                className={`px-2 py-0.5 ${
                  mapMode === 'terrain'
                    ? 'bg-[var(--atlas-ink)] text-white'
                    : 'text-[var(--atlas-muted)]'
                }`}
              >
                地形
              </button>
              <button
                type="button"
                onClick={() => setMapMode('satellite')}
                className={`border-l border-[var(--atlas-line)] px-2 py-0.5 ${
                  mapMode === 'satellite'
                    ? 'bg-[var(--atlas-ink)] text-white'
                    : 'text-[var(--atlas-muted)]'
                }`}
              >
                卫星
              </button>
            </div>
            <div className="hidden border border-[var(--atlas-line)] sm:flex">
              <button
                type="button"
                onClick={() => setProjection('mercator')}
                className={`px-2 py-0.5 ${
                  projection === 'mercator'
                    ? 'bg-[var(--atlas-ink)] text-white'
                    : 'text-[var(--atlas-muted)]'
                }`}
              >
                二维
              </button>
              <button
                type="button"
                onClick={() => setProjection('globe')}
                className={`border-l border-[var(--atlas-line)] px-2 py-0.5 ${
                  projection === 'globe'
                    ? 'bg-[var(--atlas-ink)] text-white'
                    : 'text-[var(--atlas-muted)]'
                }`}
              >
                3D
              </button>
            </div>
          </div>

          <MapErrorBoundary
            resetKey={`au-${mapMode}`}
            onOpenValuation={() => navigateTo('Au', 'valuation')}
          >
            <MineMap
              mines={filteredMines}
              selectedMine={selectedMine}
              mapMode={mapMode}
              thematicLayer={thematicLayer}
              showBelts={showBelts}
              projection={projection}
              initialCamera={savedGoldCameraRef.current}
              onCameraSave={(cam) => {
                savedGoldCameraRef.current = cam;
              }}
              onOpenValuation={() => navigateTo('Au', 'valuation')}
              flyToRequest={flyToRequest}
              onSelectMine={handleSelectMine}
            />
          </MapErrorBoundary>

          <Sidebar
            mines={filteredMines}
            selectedMineId={selectedMine?.id ?? null}
            collapsed={sidebarCollapsed}
            searchQuery={searchQuery}
            selectedSegment={selectedSegment}
            selectedCompany={selectedCompany}
            selectedRegion={selectedRegion}
            selectedMethod={selectedMethod}
            selectedCostTier={selectedCostTier}
            selectedRisk={selectedRisk}
            onlyFlagship={onlyFlagship}
            selectedStatus={selectedStatus}
            onFlagshipChange={setOnlyFlagship}
            onStatusChange={setSelectedStatus}
            sortBy={sortBy}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            onSearchChange={setSearchQuery}
            onSegmentChange={(seg) => {
              setSelectedSegment(seg);
              setSelectedCompany('ALL');
            }}
            onCompanyChange={setSelectedCompany}
            onRegionChange={setSelectedRegion}
            onMethodChange={setSelectedMethod}
            onCostTierChange={setSelectedCostTier}
            onRiskChange={setSelectedRisk}
            onSortChange={setSortBy}
            onResetFilters={handleResetFilters}
            onSelectMine={handleSelectMine}
          />

          <div
            className={`pointer-events-none absolute bottom-3 z-10 flex flex-col items-center gap-1.5 px-3 ${
              sidebarCollapsed ? 'left-0' : 'left-0 md:left-[288px]'
            } ${
              selectedMine && filteredMines.includes(selectedMine)
                ? 'right-0 lg:right-[360px]'
                : 'right-0'
            }`}
          >
            <div className="pointer-events-auto hidden max-w-full items-center divide-x overflow-x-auto whitespace-nowrap divide-[var(--border-hairline)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 md:flex">
              {CAMERA_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetClick(preset)}
                  className="px-2.5 py-1 text-[10.5px] font-medium text-[var(--ink-secondary)] transition hover:bg-[var(--atlas-ink)] hover:text-white"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Single primary color legend + hollow circle note (M4.4) */}
            <div className="pointer-events-auto hidden max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-3.5 py-1 text-[10.5px] text-[var(--ink-secondary)] sm:flex">
              <span className="font-medium text-[var(--ink-muted)]">
                实心点按产量分档 · 空心点为缺失产量
              </span>
              <span className="h-3 w-[1px] bg-[var(--border-hairline)]" />
              {legendItems.map((item) => (
                <span key={item.label} className="flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.label}</span>
                </span>
              ))}
            </div>
          </div>

          {selectedMine && filteredMines.includes(selectedMine) && (
            <MineDossier
              mine={selectedMine}
              allMines={GOLD_MINES}
              onClose={() => setSelectedMine(null)}
              onFlyToPitSatellite={handleFlyToPitSatellite}
              onOpenCompanyProfile={handleOpenCompanyProfile}
            />
          )}
        </div>
      )}

      {/* ==================== LAZY WORKBENCH VIEWS ==================== */}
      <Suspense fallback={<WorkspaceFallback />}>
        {activeCommodity === 'Au' && activePage === 'valuation' && (
          <ValuationToolkitPage
            snapshot={snapshot}
            normalized={normalized}
            isDemoMode={isDemoMode}
            snapshotError={snapshotError}
            royaltyPeers={macroData.royaltyPeers}
            macroStatus={macroStatus}
            macroError={macroError}
            onRetryMacro={retryMacro}
            initialSubTab={routeValuationParams.subtab}
            initialIssuer={routeValuationParams.issuer}
            initialMode={routeValuationParams.mode}
            initialGa={routeValuationParams.ga}
            initialGaPolicy={routeValuationParams.gaPolicy}
            initialRef={routeValuationParams.ref}
            initialRefMode={routeValuationParams.refMode}
            initialView={routeValuationParams.view}
            initialIncludeSamples={routeValuationParams.samples}
            requestedMissingSnap={routeValuationParams.snap}
            routeSyncNonce={routeValuationParams.routeNonce}
            onSyncRouteParams={handleSyncValuationParams}
            onRetrySnapshot={retrySnapshot}
            onEnterDemoMode={enterDemoMode}
            onExitDemoMode={exitDemoMode}
            onOpenCompanyProfile={handleOpenCompanyProfile}
            onFilterCompanyOnMap={handleNavigateToMapWithCompany}
            onSelectMineOnMap={handleSelectMineFromDirectory}
          />
        )}

        {activeCommodity === 'Au' && activePage === 'companies' && (
          <CompanyDirectoryPage
            initialCompanyGroup={focusedCompanyGroup}
            onSelectMineOnMap={handleSelectMineFromDirectory}
            onFilterCompanyOnMap={handleNavigateToMapWithCompany}
          />
        )}

        {activeCommodity === 'Au' && activePage === 'disruptions' && (
          <SupplyDisruptionPage
            onSelectMineOnMap={handleSelectMineFromDirectory}
            onOpenCompanyProfile={handleOpenCompanyProfile}
          />
        )}

        {activeCommodity === 'Au' &&
          (activePage === 'tools' || activePage === 'chain' || activePage === 'macro') && (
            <div>
              <div className="border-b border-[var(--atlas-line)] bg-[var(--atlas-paper)] px-[clamp(16px,4vw,64px)] py-2">
                <div className="mx-auto flex max-w-[1540px] flex-wrap items-center gap-4 text-[13px]">
                  <button
                    type="button"
                    onClick={() => setToolsSubTab('chain')}
                    className={`pb-0.5 ${
                      toolsSubTab === 'chain'
                        ? 'border-b-2 border-[var(--atlas-ink)] font-bold text-[var(--atlas-ink)]'
                        : 'text-[var(--atlas-muted)]'
                    }`}
                  >
                    黄金产业链全解
                  </button>
                  <button
                    type="button"
                    onClick={() => setToolsSubTab('macro')}
                    className={`pb-0.5 ${
                      toolsSubTab === 'macro'
                        ? 'border-b-2 border-[var(--atlas-ink)] font-bold text-[var(--atlas-ink)]'
                        : 'text-[var(--atlas-muted)]'
                    }`}
                  >
                    宏观与资金流（研究实验）
                  </button>
                  <button
                    type="button"
                    onClick={() => setAboutOpen(true)}
                    className="text-[var(--atlas-focus)] underline"
                  >
                    方法与数据来源说明
                  </button>
                </div>
              </div>
              {toolsSubTab === 'macro' ? (
                <MacroAlphaLabPage snapshot={snapshot} macroData={macroData} />
              ) : (
                <GoldChainPage
                  onNavigateToMapWithCompany={handleNavigateToMapWithCompany}
                />
              )}
            </div>
          )}

        {/* ==================== COPPER (CU·ATLAS) VIEWS ==================== */}
        {activeCommodity === 'Cu' && activePage === 'map' && (
          <div className="relative flex-1 overflow-hidden">
            {/* Copper Map Inline Toolbar */}
            <div className="absolute top-2.5 left-2 z-20 flex flex-wrap items-center gap-1.5 border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-2.5 py-1.5 text-[11px] md:left-[300px]">
              {(
                [
                  { key: 'c1', label: 'C1成本' },
                  { key: 'risk', label: '法域' },
                  { key: 'segment', label: '板块' },
                  { key: 'disruption', label: '冲击' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setCopperThematicLayer(item.key)}
                  className={`px-2 py-0.5 ${
                    copperThematicLayer === item.key
                      ? 'bg-[var(--atlas-ink)] font-semibold text-white'
                      : 'text-[var(--atlas-muted)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowCopperBelts((v) => !v)}
                className={`border px-2 py-0.5 ${
                  showCopperBelts
                    ? 'border-[var(--copper-green)] bg-[#e2ece8] font-semibold'
                    : 'border-[var(--atlas-line)] text-[var(--atlas-muted)]'
                }`}
              >
                成矿带
              </button>
              <button
                type="button"
                onClick={() =>
                  setMapMode((m) => (m === 'terrain' ? 'satellite' : 'terrain'))
                }
                className="border border-[var(--atlas-line)] px-2 py-0.5"
              >
                {mapMode === 'terrain' ? '切卫星' : '切地形'}
              </button>
            </div>

            <MapErrorBoundary
              resetKey={`cu-${mapMode}`}
              onOpenValuation={() => navigateTo('Cu', 'valuation')}
            >
              <CopperAtlasView
                spotCopperUsdTon={
                  normalized?.benchmarks.copperFuturesProxyTon.value ?? 11945
                }
                mapMode={mapMode}
                thematicLayer={copperThematicLayer}
                showBelts={showCopperBelts}
                projection={projection}
                selectedCompany={selectedCopperCompany}
                selectedMine={selectedCopperMine}
                flyToRequest={copperFlyToRequest}
                onCompanyChange={setSelectedCopperCompany}
                onSelectMine={setSelectedCopperMine}
                onFlyToPitSatellite={handleFlyToCopperPitSatellite}
                onOpenCompanyProfile={handleOpenCopperCompanyProfile}
              />
            </MapErrorBoundary>
          </div>
        )}

        {activeCommodity === 'Cu' && activePage === 'companies' && (
          <CopperCompanyDirectoryPage
            initialCompanyGroup={focusedCopperCompany}
            onSelectMineOnMap={handleSelectCopperMineFromDirectory}
            onFilterCompanyOnMap={handleNavigateToCopperMapWithCompany}
          />
        )}

        {activeCommodity === 'Cu' && activePage === 'valuation' && (
          <CopperValuationPage
            snapshot={snapshot}
            normalized={normalized}
            isDemoMode={isDemoMode}
            snapshotError={snapshotError}
            onRetrySnapshot={retrySnapshot}
            onEnterDemoMode={enterDemoMode}
            onOpenCompanyProfile={handleOpenCopperCompanyProfile}
            onFilterCompanyOnMap={handleNavigateToCopperMapWithCompany}
          />
        )}

        {activeCommodity === 'Cu' && activePage === 'disruptions' && (
          <CopperDisruptionPage
            onSelectMineOnMap={handleSelectCopperMineFromDirectory}
            onOpenCompanyProfile={handleOpenCopperCompanyProfile}
          />
        )}

        {activeCommodity === 'Cu' &&
          (activePage === 'tools' || activePage === 'chain') && (
            <CopperChainPage
              onNavigateToMapWithCompany={handleNavigateToCopperMapWithCompany}
            />
          )}
      </Suspense>

      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}
