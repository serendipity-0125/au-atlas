import { useMemo, useState } from 'react';
import {
  CAMERA_PRESETS,
  COMPANY_GROUPS,
  getCostTier,
  GOLD_MINES,
} from './data/goldMines';
import type {
  CostTier,
  GoldMine,
  JurisdictionRisk,
  MapMode,
  MarketSegment,
  MiningMethod,
  ProjectionMode,
  Region,
  ThematicLayer,
} from './types/mine';
import { useMarketSnapshot } from './hooks/useMarketSnapshot';
import { MineMap } from './components/MineMap';
import { TopBar, type ActiveCommodity, type ActivePage } from './components/TopBar';
import { Sidebar, type SortKey } from './components/Sidebar';
import { MineDossier } from './components/MineDossier';
import { AboutModal } from './components/AboutModal';
import { GoldChainPage } from './components/GoldChainPage';
import { CompanyDirectoryPage } from './components/CompanyDirectoryPage';
import { ValuationToolkitPage } from './components/ValuationToolkitPage';
import { SupplyDisruptionPage } from './components/SupplyDisruptionPage';
import { CopperAtlasView } from './components/CopperAtlasView';

export default function App() {
  const { snapshot } = useMarketSnapshot();

  const [activeCommodity, setActiveCommodity] = useState<ActiveCommodity>('Au');
  const [activePage, setActivePage] = useState<ActivePage>('map');
  const [focusedCompanyGroup, setFocusedCompanyGroup] = useState<string | null>(
    '紫金矿业'
  );
  const [mapMode, setMapMode] = useState<MapMode>('terrain');
  const [thematicLayer, setThematicLayer] = useState<ThematicLayer>('aisc');
  const [showBelts, setShowBelts] = useState<boolean>(true);
  const [projection, setProjection] = useState<ProjectionMode>('globe');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSegment, setSelectedSegment] = useState<MarketSegment | 'ALL'>('ALL');
  const [selectedCompany, setSelectedCompany] = useState<string>('ALL');
  const [selectedRegion, setSelectedRegion] = useState<Region | 'ALL'>('ALL');
  const [selectedMethod, setSelectedMethod] = useState<MiningMethod | 'ALL'>('ALL');
  const [selectedCostTier, setSelectedCostTier] = useState<CostTier | 'ALL'>('ALL');
  const [selectedRisk, setSelectedRisk] = useState<JurisdictionRisk | 'ALL'>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('output');

  // Selection & camera state
  const [selectedMine, setSelectedMine] = useState<GoldMine | null>(null);
  const [flyToRequest, setFlyToRequest] = useState<{
    center: [number, number];
    zoom: number;
    pitch?: number;
    bearing?: number;
    nonce: number;
  } | null>(null);

  const filteredMines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = GOLD_MINES.filter((mine) => {
      if (selectedSegment !== 'ALL' && mine.marketSegment !== selectedSegment) {
        return false;
      }
      if (selectedCompany !== 'ALL' && mine.companyGroup !== selectedCompany) {
        return false;
      }
      if (selectedRegion !== 'ALL' && mine.region !== selectedRegion) return false;
      if (selectedMethod !== 'ALL' && mine.method !== selectedMethod) return false;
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
        const hay = `${mine.nameCn} ${mine.nameEn} ${mine.countryCn} ${mine.countryEn} ${mine.companyGroup} ${mine.ticker} ${mine.operator} ${mine.ownership} ${mine.depositType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'output') return b.outputTonnes - a.outputTonnes;
      if (sortBy === 'aisc') return a.aiscUsdPerOz - b.aiscUsdPerOz;
      return b.reservesTonnes - a.reservesTonnes;
    });
  }, [
    searchQuery,
    selectedSegment,
    selectedCompany,
    selectedRegion,
    selectedMethod,
    selectedCostTier,
    selectedRisk,
    sortBy,
  ]);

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

  const legendItems =
    thematicLayer === 'aisc'
      ? [
          { color: '#2F6655', label: 'AISC <$1,000' },
          { color: '#9A742B', label: '$1,000–$1,300' },
          { color: '#8F3A2F', label: '>$1,300' },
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
              { color: '#9E998E', label: '稳态运营矿山' },
            ]
          : [
              { color: '#9A742B', label: 'A/H股中资上市' },
              { color: '#2F6655', label: '海外上市巨头' },
              { color: '#4D4B45', label: '主权/国有' },
            ];

  const isGoldMapVisible = activeCommodity === 'Au' && activePage === 'map';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[var(--bg-canvas)]">
      {/* Editorial Top Masthead */}
      <TopBar
        activeCommodity={activeCommodity}
        activePage={activePage}
        filteredMines={filteredMines}
        totalMinesCount={GOLD_MINES.length}
        totalCompaniesCount={COMPANY_GROUPS.length}
        spotGoldUsdOz={snapshot.benchmarks.spotGoldUsdOz}
        spotCopperUsdTon={snapshot.benchmarks.spotCopperUsdTon}
        mapMode={mapMode}
        thematicLayer={thematicLayer}
        showBelts={showBelts}
        projection={projection}
        onCommodityChange={setActiveCommodity}
        onPageChange={setActivePage}
        onToggleMapMode={setMapMode}
        onThematicLayerChange={setThematicLayer}
        onToggleShowBelts={() => setShowBelts((v) => !v)}
        onToggleProjection={setProjection}
        onOpenAbout={() => setAboutOpen(true)}
      />

      {/* Keep Gold Map Mounted Behind When Switching Gold Pages */}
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

        {/* Bottom Cartographic Legend & Regional Presets */}
        <div className="pointer-events-none fixed right-0 bottom-3 left-0 z-10 flex flex-col items-center gap-1.5 px-4">
          <div className="pointer-events-auto hidden items-center divide-x divide-[var(--border-hairline)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 md:flex">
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

          <div className="pointer-events-auto hidden items-center gap-3.5 border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-3.5 py-1 text-[10.5px] text-[var(--ink-secondary)] sm:flex">
            <span className="font-medium text-[var(--ink-muted)]">面积 = 年产量</span>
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

        {selectedMine && (
          <MineDossier
            mine={selectedMine}
            allMines={GOLD_MINES}
            onClose={() => setSelectedMine(null)}
            onFlyToPitSatellite={handleFlyToPitSatellite}
            onOpenCompanyProfile={handleOpenCompanyProfile}
          />
        )}
      </div>

      {/* Gold Sub-Pages */}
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
          onOpenCompanyProfile={handleOpenCompanyProfile}
          onFilterCompanyOnMap={handleNavigateToMapWithCompany}
        />
      )}

      {activeCommodity === 'Au' && activePage === 'disruptions' && (
        <SupplyDisruptionPage
          onSelectMineOnMap={handleSelectMineFromDirectory}
          onOpenCompanyProfile={handleOpenCompanyProfile}
        />
      )}

      {activeCommodity === 'Au' && activePage === 'chain' && (
        <GoldChainPage onNavigateToMapWithCompany={handleNavigateToMapWithCompany} />
      )}

      {/* Multi-Commodity Architecture: Second Core Metal (Copper Cu) */}
      {activeCommodity === 'Cu' && (
        <CopperAtlasView
          spotCopperUsdTon={snapshot.benchmarks.spotCopperUsdTon}
          fxUsdCny={snapshot.fx.USDCNY ?? 6.67}
        />
      )}

      {/* Research Terminal Specification & Author Modal */}
      <AboutModal open={aboutOpen} onClose={() => setAboutOpen(false)} />
    </div>
  );
}
