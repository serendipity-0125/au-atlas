import { lazy, Suspense, useMemo, useState } from 'react';
import {
  CAMERA_PRESETS,
  COMPANY_GROUPS,
  getCostTier,
  getMineStatusColor,
  isFlagshipMine,
  matchesMineStatusFilter,
  GOLD_MINES,
} from './data/goldMines';
import { COPPER_MINES } from './data/copperMines';
import { COPPER_COMPANY_PROFILES } from './data/copperCompanies';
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
import { MineMap } from './components/MineMap';
import {
  TopBar,
  type ActiveCommodity,
  type ActivePage,
} from './components/TopBar';
import { Sidebar, type SortKey } from './components/Sidebar';
import { MineDossier } from './components/MineDossier';
import { AboutModal } from './components/AboutModal';

// Route-Level Code Splitting for Non-Initial Heavy Workbenches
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
    <div className="fixed top-12 right-0 bottom-0 left-0 z-20 flex items-center justify-center bg-[var(--bg-paper)] font-mono-num text-xs text-[var(--ink-muted)]">
      正在载入研究工作台模块...
    </div>
  );
}

export default function App() {
  const { snapshot } = useMarketSnapshot();
  const { macroData } = useMacroAlpha();

  const [activeCommodity, setActiveCommodity] =
    useState<ActiveCommodity>('Au');
  const [activePage, setActivePage] = useState<ActivePage>('map');

  // Shared Map Controls
  const [mapMode, setMapMode] = useState<MapMode>('terrain');
  const [projection, setProjection] = useState<ProjectionMode>('globe');
  const [aboutOpen, setAboutOpen] = useState(false);

  // Gold-Specific State
  const [focusedCompanyGroup, setFocusedCompanyGroup] = useState<string | null>(
    '紫金矿业'
  );
  const [thematicLayer, setThematicLayer] = useState<ThematicLayer>('aisc');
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
      if (selectedRisk !== 'ALL' && mine.jurisdictionRisk !== selectedRisk) {
        return false;
      }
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
        return (a.aiscUsdPerOz ?? Number.MAX_VALUE) - (b.aiscUsdPerOz ?? Number.MAX_VALUE);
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
    setActiveCommodity('Au');
    handleResetFilters();
    setSelectedCompany(companyGroup);
    setSelectedMine(null);
    setSidebarCollapsed(false);
    setActivePage('map');
    setFlyToRequest({
      center: [22, 18],
      zoom: 1.75,
      pitch: 0,
      bearing: 0,
      nonce: Date.now(),
    });
  };

  const handleSelectMineFromDirectory = (mine: GoldMine) => {
    setActiveCommodity('Au');
    handleResetFilters();
    setActivePage('map');
    handleSelectMine(mine);
  };

  const handleOpenCompanyProfile = (companyGroup: string) => {
    setActiveCommodity('Au');
    setFocusedCompanyGroup(companyGroup);
    setActivePage('companies');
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
    setActiveCommodity('Cu');
    setSelectedCopperCompany(companyGroup);
    setSelectedCopperMine(null);
    setActivePage('map');
    setCopperFlyToRequest({
      center: [15, 8],
      zoom: 1.75,
      pitch: 0,
      bearing: 0,
      nonce: Date.now(),
    });
  };

  const handleSelectCopperMineFromDirectory = (mine: CopperMine) => {
    setActiveCommodity('Cu');
    setSelectedCopperCompany('ALL');
    setSelectedCopperMine(mine);
    setActivePage('map');
    setCopperFlyToRequest({
      center: mine.coordinates,
      zoom: mapMode === 'satellite' ? mine.pitZoom : 5.0,
      pitch: mapMode === 'satellite' ? 42 : 16,
      nonce: Date.now(),
    });
  };

  const handleOpenCopperCompanyProfile = (companyGroup: string) => {
    setActiveCommodity('Cu');
    setFocusedCopperCompany(companyGroup);
    setActivePage('companies');
  };

  const legendItems =
    thematicLayer === 'aisc'
      ? [
          { color: '#2F6655', label: 'AISC <$1,000' },
          { color: '#9A742B', label: '$1,000–$1,300' },
          { color: '#8F3A2F', label: '>$1,300' },
          { color: '#9E998E', label: '灰点 = 未披露/暂无产出' },
        ]
      : thematicLayer === 'status'
        ? [
            { color: getMineStatusColor('在产'), label: '在产 / 扩建中' },
            { color: getMineStatusColor('复产爬坡'), label: '复产爬坡 / 建设爬坡 / 规划可研' },
            { color: getMineStatusColor('勘探/探矿权'), label: '勘探/探矿权' },
            { color: getMineStatusColor('停产/维护'), label: '停产/维护' },
            { color: getMineStatusColor('已闭矿/过期'), label: '已闭矿/过期' },
          ]
      : thematicLayer === 'risk'
        ? [
            { color: '#2F6655', label: 'Tier-1 低风险' },
            { color: '#9A742B', label: 'Tier-2 中等' },
            { color: '#8F3A2F', label: 'Tier-3 高风险' },
          ]
        : thematicLayer === 'disruption'
          ? [
              { color: '#2F6655', label: '绿地/复产正向增量' },
              { color: '#8F3A2F', label: '停产/税改/衰减冲击' },
              { color: '#9E998E', label: '暂无冲击记录' },
            ]
          : [
              { color: '#9A742B', label: 'A/H股中资上市' },
              { color: '#2F6655', label: '海外上市巨头' },
              { color: '#4D4B45', label: '主权/国有' },
            ];

  const isGoldMapVisible = activeCommodity === 'Au' && activePage === 'map';
  const isCopperMapVisible = activeCommodity === 'Cu' && activePage === 'map';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[var(--bg-canvas)]">
      {/* Editorial Top Masthead */}
      <TopBar
        activeCommodity={activeCommodity}
        activePage={activePage}
        filteredMines={filteredMines}
        totalMinesCount={GOLD_MINES.length}
        totalCompaniesCount={COMPANY_GROUPS.length}
        copperMines={COPPER_MINES}
        totalCopperCompaniesCount={COPPER_COMPANY_PROFILES.length}
        spotGoldUsdOz={snapshot.benchmarks.spotGoldUsdOz}
        spotCopperUsdTon={snapshot.benchmarks.spotCopperUsdTon}
        mapMode={mapMode}
        thematicLayer={thematicLayer}
        copperThematicLayer={copperThematicLayer}
        showBelts={showBelts}
        showCopperBelts={showCopperBelts}
        projection={projection}
        onCommodityChange={(c) => {
          setActiveCommodity(c);
          if (c === 'Cu' && activePage === 'macro') {
            setActivePage('valuation');
          }
        }}
        onPageChange={setActivePage}
        onToggleMapMode={setMapMode}
        onThematicLayerChange={setThematicLayer}
        onCopperThematicLayerChange={setCopperThematicLayer}
        onToggleShowBelts={() => setShowBelts((v) => !v)}
        onToggleShowCopperBelts={() => setShowCopperBelts((v) => !v)}
        onToggleProjection={setProjection}
        onOpenAbout={() => setAboutOpen(true)}
      />

      {/* ==================== GOLD (AU·ATLAS) VIEWS ==================== */}
      <div className={isGoldMapVisible ? 'block h-full w-full' : 'hidden'}>
        <MineMap
          mines={filteredMines}
          selectedMine={selectedMine}
          mapMode={mapMode}
          thematicLayer={thematicLayer}
          showBelts={showBelts}
          projection={projection}
          flyToRequest={flyToRequest}
          onSelectMine={handleSelectMine}
        />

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

        <div className={`pointer-events-none fixed bottom-3 z-10 flex flex-col items-center gap-1.5 px-3 ${sidebarCollapsed ? 'left-0' : 'left-0 md:left-[288px]'} ${selectedMine && filteredMines.includes(selectedMine) ? 'right-0 lg:right-[360px]' : 'right-0'}`}>
          <div className="pointer-events-auto hidden max-w-full items-center divide-x overflow-x-auto whitespace-nowrap divide-[var(--border-hairline)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 md:flex">
            {CAMERA_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handlePresetClick(preset)}
                className="px-2.5 py-1 text-[10.5px] font-medium text-[var(--ink-secondary)] transition hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="pointer-events-auto hidden max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-3.5 py-1 text-[10.5px] text-[var(--ink-secondary)] sm:flex">
            <span className="font-medium text-[var(--ink-muted)]">
              点径随年产量增加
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
            {showBelts && (
              <>
                <span className="hidden h-3 w-[1px] bg-[var(--border-hairline)] xl:inline-block" />
                <span className="hidden items-center gap-1.5 xl:flex">
                  <span className="inline-block h-2 w-3 border border-dashed border-[#9A742B] bg-[#9A742B]/15" />
                  <span>全球九大金成矿省 (点击查看地质特征)</span>
                </span>
              </>
            )}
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

      <Suspense fallback={<WorkspaceFallback />}>
        {activeCommodity === 'Au' && activePage === 'companies' && (
          <CompanyDirectoryPage
            initialCompanyGroup={focusedCompanyGroup}
            onSelectMineOnMap={handleSelectMineFromDirectory}
            onFilterCompanyOnMap={handleNavigateToMapWithCompany}
          />
        )}

        {activeCommodity === 'Au' && activePage === 'valuation' && (
          <ValuationToolkitPage
            snapshot={snapshot}
            royaltyPeers={macroData.royaltyPeers}
            onOpenCompanyProfile={handleOpenCompanyProfile}
            onFilterCompanyOnMap={handleNavigateToMapWithCompany}
            onSelectMineOnMap={handleSelectMineFromDirectory}
          />
        )}

        {activeCommodity === 'Au' && activePage === 'macro' && (
          <MacroAlphaLabPage snapshot={snapshot} macroData={macroData} />
        )}

        {activeCommodity === 'Au' && activePage === 'disruptions' && (
          <SupplyDisruptionPage
            onSelectMineOnMap={handleSelectMineFromDirectory}
            onOpenCompanyProfile={handleOpenCompanyProfile}
          />
        )}

        {activeCommodity === 'Au' && activePage === 'chain' && (
          <GoldChainPage
            onNavigateToMapWithCompany={handleNavigateToMapWithCompany}
          />
        )}

        {/* ==================== COPPER (CU·ATLAS) VIEWS ==================== */}
        {activeCommodity === 'Cu' && isCopperMapVisible && (
          <CopperAtlasView
            spotCopperUsdTon={snapshot.benchmarks.spotCopperUsdTon}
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

        {activeCommodity === 'Cu' && activePage === 'chain' && (
          <CopperChainPage
            onNavigateToMapWithCompany={handleNavigateToCopperMapWithCompany}
          />
        )}
      </Suspense>

      {/* Research Terminal Specification & Author Modal */}
      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}
