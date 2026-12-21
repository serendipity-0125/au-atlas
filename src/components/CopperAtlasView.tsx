import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl, {
  type GeoJSONSource,
  type StyleSpecification,
} from 'maplibre-gl';
import type {
  CopperCostTier,
  CopperMarketSegment,
  CopperMine,
  CopperProcessType,
  CopperRegion,
  CopperThematicLayer,
} from '../types/copper';
import type { JurisdictionRisk, MapMode, ProjectionMode } from '../types/mine';
import {
  buildCopperBeltsGeoJSON,
  COPPER_CAMERA_PRESETS,
  COPPER_COMPANY_GROUPS,
  COPPER_MINES,
  COPPER_REGIONS,
  COPPER_SEGMENTS,
  getCopperCostTier,
  getCopperCostTierColor,
  getCopperRiskColor,
  getCopperSegmentColor,
} from '../data/copperMines';
import { COPPER_DISRUPTION_MAP_BY_MINE } from '../data/copperDisruptions';
import { LB_PER_TONNE } from '../utils/copperValuationEngine';
import { detectWebGLSupport, MapFallbackNotice } from './MapErrorBoundary';

interface CopperAtlasViewProps {
  spotCopperUsdTon: number;
  mapMode: MapMode;
  thematicLayer: CopperThematicLayer;
  showBelts: boolean;
  projection: ProjectionMode;
  selectedCompany: string;
  selectedMine: CopperMine | null;
  flyToRequest: {
    center: [number, number];
    zoom: number;
    pitch?: number;
    bearing?: number;
    nonce: number;
  } | null;
  onCompanyChange: (company: string) => void;
  onSelectMine: (mine: CopperMine | null) => void;
  onFlyToPitSatellite: (mine: CopperMine) => void;
  onOpenCompanyProfile: (companyGroup: string) => void;
}

type CuSortKey = 'output' | 'c1' | 'grade' | 'reserves';

function buildCopperMapStyle(mode: MapMode): StyleSpecification {
  if (mode === 'satellite') {
    return {
      version: 8,
      sources: {
        esriSatFallback: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false',
          ],
          tileSize: 256,
          maxzoom: 13,
        },
        esriSat: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false',
          ],
          tileSize: 256,
          maxzoom: 17,
          attribution: 'Esri, Maxar, Earthstar Geographics',
        },
        esriBounds: {
          type: 'raster',
          tiles: [
            'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}?blankTile=false',
          ],
          tileSize: 256,
          maxzoom: 16,
        },
      },
      layers: [
        {
          id: 'sat-fallback',
          type: 'raster',
          source: 'esriSatFallback',
          paint: { 'raster-saturation': -0.15, 'raster-contrast': 0.04 },
        },
        {
          id: 'sat',
          type: 'raster',
          source: 'esriSat',
          paint: { 'raster-saturation': -0.15, 'raster-contrast': 0.04 },
        },
        {
          id: 'lbl',
          type: 'raster',
          source: 'esriBounds',
          paint: { 'raster-opacity': 0.78 },
        },
      ],
    };
  }

  return {
    version: 8,
    sources: {
      terrain: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}?blankTile=false',
        ],
        tileSize: 256,
        maxzoom: 9,
        attribution: 'Esri, USGS, NOAA',
      },
      topoDetail: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}?blankTile=false',
        ],
        tileSize: 256,
        minzoom: 9,
        maxzoom: 13,
      },
      ref: {
        type: 'raster',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Reference_Overlay/MapServer/tile/{z}/{y}/{x}?blankTile=false',
        ],
        tileSize: 256,
        maxzoom: 9,
      },
    },
    layers: [
      {
        id: 't-base',
        type: 'raster',
        source: 'terrain',
        paint: {
          'raster-saturation': -0.68,
          'raster-brightness-min': 0.08,
          'raster-contrast': 0.06,
        },
      },
      {
        id: 't-topo-detail',
        type: 'raster',
        source: 'topoDetail',
        minzoom: 9,
        paint: {
          'raster-saturation': -0.75,
          'raster-brightness-min': 0.08,
          'raster-contrast': 0.05,
        },
      },
      {
        id: 't-ref',
        type: 'raster',
        source: 'ref',
        maxzoom: 9.5,
        paint: { 'raster-opacity': 0.72 },
      },
    ],
  };
}

function getCuLayerColor(
  mine: CopperMine,
  layer: CopperThematicLayer
): string {
  if (mine.status === '违宪停产封存' && layer !== 'segment') return '#8F3A2F';
  if (layer === 'risk') return getCopperRiskColor(mine.jurisdictionRisk);
  if (layer === 'segment') return getCopperSegmentColor(mine.marketSegment);
  if (layer === 'disruption') {
    const shock = COPPER_DISRUPTION_MAP_BY_MINE[mine.id];
    if (!shock) return '#9E998E';
    return shock.annualDeltaKt >= 0 ? '#2F6655' : '#8F3A2F';
  }
  return getCopperCostTierColor(getCopperCostTier(mine.c1UsdPerLb));
}

export function CopperAtlasView({
  spotCopperUsdTon,
  mapMode,
  thematicLayer,
  showBelts,
  projection,
  selectedCompany,
  selectedMine,
  flyToRequest,
  onCompanyChange,
  onSelectMine,
  onFlyToPitSatellite,
  onOpenCompanyProfile,
}: CopperAtlasViewProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSegment, setSelectedSegment] = useState<
    CopperMarketSegment | 'ALL'
  >('ALL');
  const [selectedRegion, setSelectedRegion] = useState<CopperRegion | 'ALL'>(
    'ALL'
  );
  const [selectedProcess, setSelectedProcess] = useState<
    CopperProcessType | 'ALL'
  >('ALL');
  const [selectedCostTier, setSelectedCostTier] = useState<
    CopperCostTier | 'ALL'
  >('ALL');
  const [selectedRisk, setSelectedRisk] = useState<JurisdictionRisk | 'ALL'>(
    'ALL'
  );
  const [sortBy, setSortBy] = useState<CuSortKey>('output');
  const [localFlyRequest, setLocalFlyRequest] =
    useState<CopperAtlasViewProps['flyToRequest']>(null);

  const filteredMines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return COPPER_MINES.filter((m) => {
      if (selectedSegment !== 'ALL' && m.marketSegment !== selectedSegment) {
        return false;
      }
      if (selectedCompany !== 'ALL') {
        const isIvanhoeKamoa =
          selectedCompany === 'Ivanhoe Mines' && m.id === 'cu-kamoa-kakula';
        if (m.companyGroup !== selectedCompany && !isIvanhoeKamoa) {
          return false;
        }
      }
      if (selectedRegion !== 'ALL' && m.region !== selectedRegion) return false;
      if (selectedProcess !== 'ALL' && m.processType !== selectedProcess) {
        return false;
      }
      if (selectedRisk !== 'ALL' && m.jurisdictionRisk !== selectedRisk) {
        return false;
      }
      if (
        selectedCostTier !== 'ALL' &&
        getCopperCostTier(m.c1UsdPerLb) !== selectedCostTier
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${m.nameCn} ${m.nameEn} ${m.countryCn} ${m.countryEn} ${m.companyGroup} ${m.ticker} ${m.depositType} ${m.byProducts.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      if (sortBy === 'output') return b.outputKt - a.outputKt;
      if (sortBy === 'c1') return a.c1UsdPerLb - b.c1UsdPerLb;
      if (sortBy === 'grade') return b.gradePct - a.gradePct;
      return b.reservesMt - a.reservesMt;
    });
  }, [
    searchQuery,
    selectedSegment,
    selectedCompany,
    selectedRegion,
    selectedProcess,
    selectedCostTier,
    selectedRisk,
    sortBy,
  ]);

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedSegment('ALL');
    onCompanyChange('ALL');
    setSelectedRegion('ALL');
    setSelectedProcess('ALL');
    setSelectedCostTier('ALL');
    setSelectedRisk('ALL');
  };

  const legendItems =
    thematicLayer === 'c1'
      ? [
          { color: '#2F6655', label: '净C1 <$1.40/lb' },
          { color: '#9A742B', label: '$1.40–$1.85/lb' },
          { color: '#8F3A2F', label: '>$1.85/lb 或封存' },
        ]
      : thematicLayer === 'risk'
        ? [
            { color: '#2F6655', label: 'Tier-1 低风险' },
            { color: '#9A742B', label: 'Tier-2 中等' },
            { color: '#8F3A2F', label: 'Tier-3 高风险' },
          ]
        : thematicLayer === 'disruption'
          ? [
              { color: '#2F6655', label: '绿地/深井扩产增量' },
              { color: '#8F3A2F', label: '违宪关停/干旱/岩爆冲击' },
              { color: '#9E998E', label: '稳态运营铜矿' },
            ]
          : [
              { color: '#9A742B', label: '中资 A/H 股上市' },
              { color: '#2F6655', label: '海外上市铜巨头' },
              { color: '#4D4B45', label: '智利国铜 Codelco' },
            ];

  const totalActiveKt = filteredMines.reduce(
    (acc, m) => acc + (m.status === '违宪停产封存' ? 0 : m.outputKt),
    0
  );

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Center Full-Screen WebGL Copper Map */}
      <CopperMapCanvas
        mines={filteredMines}
        selectedMine={selectedMine}
        mapMode={mapMode}
        thematicLayer={thematicLayer}
        showBelts={showBelts}
        projection={projection}
        flyToRequest={flyToRequest ?? localFlyRequest}
        onSelectMine={(m) => {
          onSelectMine(m);
          setLocalFlyRequest({
            center: m.coordinates,
            zoom: mapMode === 'satellite' ? m.pitZoom : 4.8,
            pitch: mapMode === 'satellite' ? 42 : 14,
            nonce: Date.now(),
          });
        }}
      />

      {/* Left Collapsible Financial Terminal Sidebar */}
      {sidebarCollapsed ? (
        <button
          type="button"
          onClick={() => setSidebarCollapsed(false)}
          className="fixed top-16 left-3 z-20 border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono-num text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-active)]"
        >
          展开铜矿索引 [{filteredMines.length}] →
        </button>
      ) : (
        <aside className="absolute top-0 bottom-0 left-0 z-20 flex w-[314px] flex-col border-r border-[var(--border-strong)] bg-[var(--bg-surface)]">
          <div className="border-b border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--copper-green)] uppercase">
                CU·INDEX · {filteredMines.length}/{COPPER_MINES.length} 矿 ·{' '}
                {(totalActiveKt / 10).toFixed(0)}万t
              </span>
              <div className="flex items-center gap-2 text-[10.5px]">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  重置
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(true)}
                  className="font-mono-num text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  title="折叠侧栏扩大地图"
                >
                  [←]
                </button>
              </div>
            </div>

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索铜矿、国家、矿企、伴生金钼钴..."
              className="mt-1.5 w-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--ink-primary)] placeholder-[var(--ink-faint)] focus:border-[var(--ink-primary)] focus:outline-none"
            />

            {/* Segment Strip */}
            <div className="mt-1.5 grid grid-cols-4 border border-[var(--border-subtle)] text-[10px]">
              {COPPER_SEGMENTS.map((seg, i) => (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() => {
                    setSelectedSegment(seg.key);
                    onCompanyChange('ALL');
                  }}
                  className={`py-1 font-medium transition ${
                    i > 0 ? 'border-l border-[var(--border-subtle)]' : ''
                  } ${
                    selectedSegment === seg.key
                      ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                      : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                  }`}
                >
                  {seg.label}
                </button>
              ))}
            </div>

            {/* Compact Multi-Dimensional Filter Grid */}
            <div className="mt-1.5 grid grid-cols-2 gap-1 text-[10.5px]">
              <select
                value={selectedCompany}
                onChange={(e) => onCompanyChange(e.target.value)}
                className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 focus:outline-none"
              >
                <option value="ALL">全部母公司 (28)</option>
                {COPPER_COMPANY_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
                {!COPPER_COMPANY_GROUPS.includes('Ivanhoe Mines') && (
                  <option value="Ivanhoe Mines">Ivanhoe Mines</option>
                )}
              </select>

              <select
                value={selectedRegion}
                onChange={(e) =>
                  setSelectedRegion(e.target.value as CopperRegion | 'ALL')
                }
                className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 focus:outline-none"
              >
                {COPPER_REGIONS.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </select>

              <select
                value={selectedProcess}
                onChange={(e) =>
                  setSelectedProcess(
                    e.target.value as CopperProcessType | 'ALL'
                  )
                }
                className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 focus:outline-none"
              >
                <option value="ALL">全部选冶路线</option>
                <option value="浮选铜精矿">浮选铜精矿 (火法)</option>
                <option value="湿法阴极铜 (SX-EW)">湿法电积 (SX-EW)</option>
                <option value="精矿 + 湿法联合">精矿 + 湿法联合</option>
              </select>

              <select
                value={selectedCostTier}
                onChange={(e) =>
                  setSelectedCostTier(e.target.value as CopperCostTier | 'ALL')
                }
                className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 focus:outline-none"
              >
                <option value="ALL">全部 C1 成本分位</option>
                <option value="low">低成本 (&lt;$1.40/lb)</option>
                <option value="mid">中等 ($1.40–$1.85)</option>
                <option value="high">高成本 (&gt;$1.85/lb)</option>
              </select>

              <select
                value={selectedRisk}
                onChange={(e) =>
                  setSelectedRisk(e.target.value as JurisdictionRisk | 'ALL')
                }
                className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 focus:outline-none"
              >
                <option value="ALL">全部法域风险</option>
                <option value="Tier-1">Tier-1 低风险法域</option>
                <option value="Tier-2">Tier-2 中等法域</option>
                <option value="Tier-3">Tier-3 高风险法域</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as CuSortKey)}
                className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 focus:outline-none"
              >
                <option value="output">排序: 年产铜规模</option>
                <option value="c1">排序: 净 C1 成本最低</option>
                <option value="grade">排序: 原矿铜品位最高</option>
                <option value="reserves">排序: 铜金属储量最大</option>
              </select>
            </div>
          </div>

          {/* Table Column Header */}
          <div className="grid grid-cols-[1fr_52px_50px] border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1 text-[10px] font-medium text-[var(--ink-muted)]">
            <span>矿山 / 所属集团</span>
            <span className="text-right">
              {sortBy === 'grade'
                ? '品位'
                : sortBy === 'reserves'
                  ? '储量Mt'
                  : '年产万t'}
            </span>
            <span className="text-right">C1/lb</span>
          </div>

          {/* High-Density Mine Rows */}
          <div className="flex-1 divide-y divide-[var(--border-hairline)] overflow-y-auto">
            {filteredMines.map((m, idx) => {
              const isSelected = selectedMine?.id === m.id;
              const barColor = getCuLayerColor(m, thematicLayer);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onSelectMine(m);
                    setLocalFlyRequest({
                      center: m.coordinates,
                      zoom: mapMode === 'satellite' ? m.pitZoom : 4.8,
                      pitch: mapMode === 'satellite' ? 42 : 14,
                      nonce: Date.now(),
                    });
                  }}
                  className={`relative grid w-full grid-cols-[1fr_52px_50px] items-center gap-1 px-3 py-1.5 text-left transition ${
                    isSelected
                      ? 'bg-[var(--bg-active)]'
                      : 'hover:bg-[var(--bg-paper)]'
                  }`}
                >
                  <span
                    className="absolute top-0 bottom-0 left-0 w-[2.5px]"
                    style={{ backgroundColor: barColor }}
                  />
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono-num text-[9.5px] text-[var(--ink-faint)]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate text-[11.5px] font-semibold text-[var(--ink-primary)]">
                        {m.nameCn}
                      </span>
                    </div>
                    <div className="truncate pl-4 text-[10px] text-[var(--ink-muted)]">
                      {m.countryCn} · {m.companyGroup}
                    </div>
                  </div>
                  <div className="text-right font-mono-num text-[11px] font-bold text-[var(--ink-primary)]">
                    {sortBy === 'grade'
                      ? `${m.gradePct.toFixed(2)}%`
                      : sortBy === 'reserves'
                        ? m.reservesMt.toFixed(1)
                        : m.status === '违宪停产封存'
                          ? '封存'
                          : (m.outputKt / 10).toFixed(1)}
                  </div>
                  <div
                    className="text-right font-mono-num text-[10.5px] font-semibold"
                    style={{
                      color: getCopperCostTierColor(
                        getCopperCostTier(m.c1UsdPerLb)
                      ),
                    }}
                  >
                    ${m.c1UsdPerLb.toFixed(2)}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      )}

      {/* Bottom Regional Camera Presets & Dynamic Thematic Legend */}
      <div className="pointer-events-none fixed right-0 bottom-3 left-0 z-10 flex flex-col items-center gap-1.5 px-4">
        <div className="pointer-events-auto hidden items-center divide-x divide-[var(--border-hairline)] border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 md:flex">
          {COPPER_CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                setLocalFlyRequest({
                  center: preset.center,
                  zoom: preset.zoom,
                  pitch: preset.pitch ?? 0,
                  bearing: 0,
                  nonce: Date.now(),
                })
              }
              className="px-2.5 py-1 text-[10.5px] font-medium text-[var(--ink-secondary)] transition hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto hidden items-center gap-3.5 border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-3.5 py-1 text-[10.5px] text-[var(--ink-secondary)] sm:flex">
          <span className="font-medium text-[var(--ink-muted)]">
            圆面积 = 年产铜规模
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
                <span className="inline-block h-2 w-3 border border-dashed border-[#2F6655] bg-[#2F6655]/15" />
                <span>全球六大铜成矿带 (点击查看地质特征)</span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* Right 2-Tab Institutional Copper Mine Dossier */}
      {selectedMine && (
        <CopperMineDossier
          mine={selectedMine}
          allMines={COPPER_MINES}
          spotCopperUsdTon={spotCopperUsdTon}
          onClose={() => onSelectMine(null)}
          onFlyToPitSatellite={onFlyToPitSatellite}
          onOpenCompanyProfile={onOpenCompanyProfile}
        />
      )}
    </div>
  );
}

// ==================== Right 2-Tab Editorial Copper Mine Dossier ====================

function CopperMineDossier({
  mine,
  allMines,
  spotCopperUsdTon,
  onClose,
  onFlyToPitSatellite,
  onOpenCompanyProfile,
}: {
  mine: CopperMine;
  allMines: CopperMine[];
  spotCopperUsdTon: number;
  onClose: () => void;
  onFlyToPitSatellite: (mine: CopperMine) => void;
  onOpenCompanyProfile: (companyGroup: string) => void;
}) {
  const [tab, setTab] = useState<'fundamentals' | 'sensitivity'>(
    'fundamentals'
  );
  const [simCopperTon, setSimCopperTon] = useState<number>(
    spotCopperUsdTon || 12100
  );
  const [simTcUsdDmt, setSimTcUsdDmt] = useState<number>(15);

  const equityKt = (mine.outputKt * mine.equityPct) / 100;
  const tierColor = getCopperCostTierColor(getCopperCostTier(mine.c1UsdPerLb));

  // Real cumulative C1 curve position across active copper mines
  const curveStats = useMemo(() => {
    const active = allMines
      .filter((m) => m.outputKt > 0 && m.status !== '违宪停产封存')
      .sort((a, b) => a.c1UsdPerLb - b.c1UsdPerLb);
    let cum = 0;
    let mineMidKt = 0;
    const pts = active.map((m) => {
      const start = cum;
      cum += m.outputKt;
      if (m.id === mine.id) mineMidKt = (start + cum) / 2;
      return { mine: m, start, end: cum };
    });
    const percentile =
      cum > 0 && mine.status !== '违宪停产封存'
        ? Math.round((mineMidKt / cum) * 100)
        : null;
    return { pts, totalKt: cum, percentile };
  }, [allMines, mine]);

  // Sensitivity Calculations (baseline C1 assumes ~$60/dmt benchmark TC for concentrate mines)
  const concShare =
    mine.processType === '浮选铜精矿'
      ? 1.0
      : mine.processType === '精矿 + 湿法联合'
        ? 0.65
        : 0.0;
  const tcAdjUsdLb = concShare * ((simTcUsdDmt - 60) / 10) * 0.0274;
  const effAiscLb = Math.max(0.2, mine.aiscUsdPerLb + tcAdjUsdLb);
  const effAiscTon = Math.round(effAiscLb * LB_PER_TONNE);
  const effC1Ton = Math.round((mine.c1UsdPerLb + tcAdjUsdLb) * LB_PER_TONNE);
  const activeOutputTonnes =
    mine.status === '违宪停产封存' ? 0 : mine.outputKt * 1000;
  const preTaxFcf100UsdM =
    ((simCopperTon - effAiscTon) * activeOutputTonnes) / 1_000_000;
  const preTaxFcfEqUsdM = (preTaxFcf100UsdM * mine.equityPct) / 100;
  const marginPct =
    simCopperTon > 0 ? ((simCopperTon - effAiscTon) / simCopperTon) * 100 : 0;

  return (
    <aside className="absolute top-0 right-0 bottom-0 z-20 flex w-[364px] max-w-[92vw] flex-col border-l border-[var(--border-strong)] bg-[var(--bg-surface)]">
      {/* Header */}
      <div className="relative border-b border-[var(--border-strong)] bg-[var(--bg-paper)] px-5 pt-4 pb-3">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3.5 right-4 font-mono-num text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          [×]
        </button>

        <div className="pr-8">
          <button
            type="button"
            onClick={() => onOpenCompanyProfile(mine.companyGroup)}
            className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--copper-green)] uppercase underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--ink-primary)]"
          >
            {mine.companyGroup} · {mine.ticker} →
          </button>
          <h2 className="font-serif-editorial mt-1 text-[19px] leading-snug font-bold text-[var(--ink-primary)]">
            {mine.nameCn}
          </h2>
          <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
            {mine.nameEn} · {mine.countryCn}
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2 text-[11px]">
          <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
            {Math.abs(mine.coordinates[1]).toFixed(3)}°
            {mine.coordinates[1] >= 0 ? 'N' : 'S'},{' '}
            {Math.abs(mine.coordinates[0]).toFixed(3)}°
            {mine.coordinates[0] >= 0 ? 'E' : 'W'}
          </span>
          <button
            type="button"
            onClick={() => onFlyToPitSatellite(mine)}
            className="border border-[var(--ink-primary)] bg-[var(--ink-primary)] px-2.5 py-1 text-[10.5px] font-medium text-[var(--bg-surface)] transition hover:border-[var(--copper-green)] hover:bg-[var(--copper-green)]"
          >
            卫星影像定位矿区
          </button>
        </div>
      </div>

      {/* 2 Sub-Tabs */}
      <div className="grid grid-cols-2 border-b border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[11px]">
        <button
          type="button"
          onClick={() => setTab('fundamentals')}
          className={`py-2 font-semibold transition ${
            tab === 'fundamentals'
              ? 'border-b-2 border-[var(--ink-primary)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
          }`}
        >
          基本面档案
        </button>
        <button
          type="button"
          onClick={() => setTab('sensitivity')}
          className={`border-l border-[var(--border-subtle)] py-2 font-semibold transition ${
            tab === 'sensitivity'
              ? 'border-b-2 border-[var(--ink-primary)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
          }`}
        >
          铜价与TC/RC敏感性
        </button>
      </div>

      {tab === 'fundamentals' ? (
        <div className="flex-1 divide-y divide-[var(--border-hairline)] overflow-y-auto px-5 text-xs">
          {/* Editorial Hero Metrics */}
          <section className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] py-3.5">
            <div className="pr-3">
              <div className="text-[10px] text-[var(--ink-muted)]">
                年产铜金属 (100% 口径)
              </div>
              <div className="mt-1 font-mono-num text-2xl font-bold text-[var(--ink-primary)]">
                {mine.status === '违宪停产封存'
                  ? '0.0'
                  : (mine.outputKt / 10).toFixed(1)}{' '}
                <span className="text-xs font-normal">万吨</span>
              </div>
              <div className="mt-0.5 font-mono-num text-[10.5px] text-[var(--ink-secondary)]">
                {mine.status === '违宪停产封存' ? (
                  <span className="text-[var(--iron-rust)]">
                    停产前产能 {(mine.outputKt / 10).toFixed(0)}万吨/年
                  </span>
                ) : (
                  <>
                    权益 {mine.equityPct}% ≈{' '}
                    <strong className="text-[var(--mineral-gold)]">
                      {(equityKt / 10).toFixed(1)}万t
                    </strong>
                  </>
                )}
              </div>
            </div>

            <div className="pl-3">
              <div className="text-[10px] text-[var(--ink-muted)]">
                净现金成本 C1 / AISC
              </div>
              <div
                className="mt-1 font-mono-num text-2xl font-bold"
                style={{ color: tierColor }}
              >
                ${mine.c1UsdPerLb.toFixed(2)}
                <span className="text-xs font-normal text-[var(--ink-muted)]">
                  /lb
                </span>
              </div>
              <div className="mt-0.5 font-mono-num text-[10.5px] text-[var(--ink-secondary)]">
                AISC ${mine.aiscUsdPerLb.toFixed(2)}/lb ($
                {Math.round(mine.aiscUsdPerLb * LB_PER_TONNE).toLocaleString()}
                /t)
              </div>
            </div>
          </section>

          {/* Compact Technical Data Table */}
          <section className="py-3">
            <table className="w-full border-collapse text-[11px]">
              <tbody className="divide-y divide-[var(--border-hairline)]">
                <tr>
                  <td className="py-1.5 text-[var(--ink-muted)]">运营状态</td>
                  <td className="py-1.5 text-right font-semibold">
                    {mine.status} · {mine.jurisdictionRisk}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 text-[var(--ink-muted)]">
                    原矿铜入选品位
                  </td>
                  <td className="py-1.5 text-right font-mono-num font-bold text-[var(--mineral-gold)]">
                    {mine.gradePct.toFixed(2)}% Cu
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 text-[var(--ink-muted)]">
                    证实与概略铜储量 (P&P)
                  </td>
                  <td className="py-1.5 text-right font-mono-num font-semibold">
                    {(mine.reservesMt * 100).toFixed(0)} 万吨 ({mine.reservesMt.toFixed(1)} Mt)
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 text-[var(--ink-muted)]">
                    剩余矿山寿命 (LOM)
                  </td>
                  <td className="py-1.5 text-right font-mono-num">
                    ~{mine.estimatedLomYears} 年 · {mine.method}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 text-[var(--ink-muted)]">
                    选冶产品路线
                  </td>
                  <td className="py-1.5 text-right font-medium text-[var(--copper-green)]">
                    {mine.processType}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 text-[var(--ink-muted)]">
                    矿床地质成因
                  </td>
                  <td className="py-1.5 pl-4 text-right text-[10.5px]">
                    {mine.depositType}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 text-[var(--ink-muted)]">
                    伴生副产抵扣
                  </td>
                  <td className="py-1.5 text-right">
                    {mine.byProducts.length > 0
                      ? mine.byProducts.join(' / ')
                      : '纯铜为主'}
                  </td>
                </tr>
                <tr>
                  <td className="py-1.5 text-[var(--ink-muted)]">权益结构</td>
                  <td className="py-1.5 pl-4 text-right text-[10.5px] text-[var(--ink-secondary)]">
                    {mine.ownership}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* Real Cumulative Copper C1 Cost Curve Position */}
          <section className="py-3.5">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[11px] font-bold">
                全球在产铜矿累计产量 C1 成本分位
              </h3>
              <span className="font-mono-num text-[10.5px] font-bold text-[var(--copper-green)]">
                {curveStats.percentile !== null
                  ? `全球 P${curveStats.percentile} 分位`
                  : '封存停产未计入在产曲线'}
              </span>
            </div>
            <MiniCopperCostCurveSvg
              pts={curveStats.pts}
              totalKt={curveStats.totalKt}
              selectedId={mine.id}
            />
          </section>

          {/* 5-Year Historical Production Chart */}
          <section className="py-3.5">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[11px] font-bold">
                2020–2024 历史矿产铜产量序列 (万吨)
              </h3>
              <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                100% 矿山实际值
              </span>
            </div>
            <MiniCopperHistoryChart history={mine.history} />
          </section>

          {/* Thesis & Catalyst */}
          <section className="py-3.5">
            <h3 className="text-[11px] font-bold text-[var(--ink-primary)]">
              资产基因与产业地位
            </h3>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--ink-secondary)]">
              {mine.summary}
            </p>
            <div className="mt-2.5 border-t border-[var(--border-hairline)] pt-2">
              <span className="text-[11px] font-bold text-[var(--iron-rust)]">
                核心边际催化 / 约束：
              </span>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--ink-secondary)]">
                {mine.keyRiskOrCatalyst}
              </p>
            </div>
          </section>

          {/* Chronological Events */}
          {mine.events.length > 0 && (
            <section className="py-3.5">
              <h3 className="text-[11px] font-bold">关键工程与扰动事件纪要</h3>
              <div className="mt-2 space-y-2.5">
                {mine.events.map((ev) => (
                  <div
                    key={`${ev.year}-${ev.title}`}
                    className="border-l-2 pl-2.5"
                    style={{
                      borderColor:
                        ev.category === 'disruption'
                          ? '#8F3A2F'
                          : ev.category === 'expansion'
                            ? '#2F6655'
                            : '#9A742B',
                    }}
                  >
                    <div className="font-mono-num text-[10px] font-bold text-[var(--ink-muted)]">
                      {ev.year}
                    </div>
                    <div className="text-[11px] font-semibold text-[var(--ink-primary)]">
                      {ev.title}
                    </div>
                    <div className="mt-0.5 text-[10.5px] leading-snug text-[var(--ink-secondary)]">
                      {ev.description}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        /* SUB-TAB 2: COPPER PRICE & TC/RC SENSITIVITY MODULE */
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
          <div className="border border-[var(--border-strong)] bg-[var(--bg-paper)] p-3.5">
            <div className="font-mono-num text-[10px] font-semibold text-[var(--copper-green)] uppercase">
              MINE-LEVEL FCF & TC/RC ELASTICITY
            </div>
            <div className="mt-2.5 space-y-3">
              <div>
                <div className="flex justify-between text-[11px]">
                  <span>假设 LME 铜价 ($/t)</span>
                  <strong className="font-mono-num text-[var(--copper-green)]">
                    ${simCopperTon.toLocaleString()}/t ($
                    {(simCopperTon / LB_PER_TONNE).toFixed(2)}/lb)
                  </strong>
                </div>
                <input
                  type="range"
                  min={7500}
                  max={16500}
                  step={250}
                  value={simCopperTon}
                  onChange={(e) => setSimCopperTon(Number(e.target.value))}
                  className="mt-1.5 w-full accent-[#2F6655]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px]">
                  <span>精矿粗炼费 TC 假设 ($/dmt)</span>
                  <strong className="font-mono-num">
                    {concShare === 0
                      ? '湿法阴极铜免付 TC/RC'
                      : `$${simTcUsdDmt}/dmt`}
                  </strong>
                </div>
                <input
                  type="range"
                  min={-15}
                  max={95}
                  step={5}
                  disabled={concShare === 0}
                  value={simTcUsdDmt}
                  onChange={(e) => setSimTcUsdDmt(Number(e.target.value))}
                  className="mt-1.5 w-full accent-[#9A742B] disabled:opacity-40"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 font-mono-num">
            <div className="border border-[var(--border-strong)] bg-[var(--bg-paper)] p-3">
              <div className="text-[10px] text-[var(--ink-muted)]">
                100% 税前自由现金流
              </div>
              <div
                className="mt-1 text-lg font-bold"
                style={{
                  color: preTaxFcf100UsdM >= 0 ? '#2F6655' : '#8F3A2F',
                }}
              >
                ${Math.round(preTaxFcf100UsdM).toLocaleString()}M
              </div>
            </div>
            <div className="border border-[var(--border-strong)] bg-[var(--bg-paper)] p-3">
              <div className="text-[10px] text-[var(--ink-muted)]">
                归属母公司权益现金流
              </div>
              <div
                className="mt-1 text-lg font-bold"
                style={{
                  color: preTaxFcfEqUsdM >= 0 ? '#9A742B' : '#8F3A2F',
                }}
              >
                ${Math.round(preTaxFcfEqUsdM).toLocaleString()}M
              </div>
            </div>
            <div className="border border-[var(--border-subtle)] p-2.5">
              <div className="text-[10px] text-[var(--ink-muted)]">
                动态全维持成本 AISC
              </div>
              <div className="mt-0.5 font-bold">
                ${effAiscTon.toLocaleString()}/t (${effAiscLb.toFixed(2)}/lb)
              </div>
            </div>
            <div className="border border-[var(--border-subtle)] p-2.5">
              <div className="text-[10px] text-[var(--ink-muted)]">
                单吨铜经营利润率
              </div>
              <div className="mt-0.5 font-bold">{marginPct.toFixed(1)}%</div>
            </div>
          </div>

          {/* Multi-Price Scenario Matrix */}
          <div>
            <h3 className="text-[11px] font-bold">
              不同铜价阶梯下矿山年化权益现金流矩阵
            </h3>
            <table className="mt-2 w-full border-collapse font-mono-num text-[11px]">
              <thead>
                <tr className="border-y border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[10px] text-[var(--ink-muted)]">
                  <th className="py-1 text-left">铜价情景</th>
                  <th className="py-1 text-right">单吨净利($/t)</th>
                  <th className="py-1 text-right">权益现金流($M)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {[8500, 10000, 12000, 14000, 16000].map((px) => {
                  const marginT = px - effAiscTon;
                  const eqFcf =
                    ((marginT * activeOutputTonnes) / 1_000_000) *
                    (mine.equityPct / 100);
                  return (
                    <tr key={px}>
                      <td className="py-1.5 font-semibold">
                        ${px.toLocaleString()}/t
                      </td>
                      <td
                        className="py-1.5 text-right"
                        style={{ color: marginT >= 0 ? '#2F6655' : '#8F3A2F' }}
                      >
                        {marginT >= 0 ? '+' : ''}${marginT.toLocaleString()}
                      </td>
                      <td className="py-1.5 text-right font-bold">
                        ${Math.round(eqFcf).toLocaleString()}M
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="mt-2 text-[10.5px] text-[var(--ink-muted)]">
              现金盈亏平衡点：C1 底线 ${effC1Ton.toLocaleString()}/t · AISC 维持线 $
              {effAiscTon.toLocaleString()}/t
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

// ==================== Mini Dossier Charts ====================

function MiniCopperCostCurveSvg({
  pts,
  totalKt,
  selectedId,
}: {
  pts: { mine: CopperMine; start: number; end: number }[];
  totalKt: number;
  selectedId: string;
}) {
  const W = 315;
  const H = 96;
  const padL = 32;
  const padR = 8;
  const padT = 10;
  const padB = 18;
  const pw = W - padL - padR;
  const ph = H - padT - padB;
  const maxC1 = 2.6;

  if (totalKt <= 0) return null;
  const xOf = (kt: number) => padL + (kt / totalKt) * pw;
  const yOf = (c1: number) =>
    padT + ph - (Math.min(maxC1, Math.max(0, c1)) / maxC1) * ph;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full">
      {[1.0, 2.0].map((v) => (
        <g key={v}>
          <line
            x1={padL}
            y1={yOf(v)}
            x2={padL + pw}
            y2={yOf(v)}
            stroke="#E5DFD3"
            strokeWidth="0.8"
          />
          <text
            x={padL - 4}
            y={yOf(v) + 3}
            textAnchor="end"
            fontSize="8.5"
            fill="#6E6A61"
          >
            ${v.toFixed(1)}
          </text>
        </g>
      ))}
      {pts.map((p) => {
        const x = xOf(p.start);
        const w = Math.max(1.2, xOf(p.end) - x);
        const y = yOf(p.mine.c1UsdPerLb);
        const h = Math.max(2, padT + ph - y);
        const isSel = p.mine.id === selectedId;
        return (
          <rect
            key={p.mine.id}
            x={x}
            y={y}
            width={w}
            height={h}
            fill={isSel ? '#8F3A2F' : '#2F6655'}
            fillOpacity={isSel ? 1 : 0.32}
          />
        );
      })}
      <line
        x1={padL}
        y1={padT + ph}
        x2={padL + pw}
        y2={padT + ph}
        stroke="#1A1A18"
        strokeWidth="1"
      />
      <text x={padL} y={H - 4} fontSize="8.5" fill="#6E6A61">
        0%
      </text>
      <text
        x={padL + pw / 2}
        y={H - 4}
        textAnchor="middle"
        fontSize="8.5"
        fill="#6E6A61"
      >
        累计在产 {(totalKt / 10).toFixed(0)}万吨
      </text>
      <text
        x={padL + pw}
        y={H - 4}
        textAnchor="end"
        fontSize="8.5"
        fill="#6E6A61"
      >
        100%
      </text>
    </svg>
  );
}

function MiniCopperHistoryChart({
  history,
}: {
  history: { year: number; outputKt: number }[];
}) {
  const W = 315;
  const H = 92;
  const padL = 12;
  const padR = 12;
  const padT = 18;
  const padB = 20;
  const pw = W - padL - padR;
  const ph = H - padT - padB;
  const maxVal = Math.max(10, ...history.map((h) => h.outputKt));
  const step = pw / Math.max(1, history.length);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full">
      <line
        x1={padL}
        y1={padT + ph}
        x2={padL + pw}
        y2={padT + ph}
        stroke="#1A1A18"
        strokeWidth="1"
      />
      {history.map((item, idx) => {
        const cx = padL + idx * step + step / 2;
        const bh = (item.outputKt / maxVal) * ph;
        const y = padT + ph - bh;
        return (
          <g key={item.year}>
            <rect
              x={cx - 9}
              y={y}
              width="18"
              height={Math.max(1.5, bh)}
              fill="#2F6655"
            />
            <text
              x={cx}
              y={y - 4}
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="700"
              fill="#1A1A18"
            >
              {(item.outputKt / 10).toFixed(1)}
            </text>
            <text
              x={cx}
              y={H - 5}
              textAnchor="middle"
              fontSize="8.5"
              fill="#6E6A61"
            >
              {item.year}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ==================== Center MapLibre WebGL Canvas ====================

function CopperMapCanvas({
  mines,
  selectedMine,
  mapMode,
  thematicLayer,
  showBelts,
  projection,
  flyToRequest,
  onSelectMine,
}: {
  mines: CopperMine[];
  selectedMine: CopperMine | null;
  mapMode: MapMode;
  thematicLayer: CopperThematicLayer;
  showBelts: boolean;
  projection: ProjectionMode;
  flyToRequest: CopperAtlasViewProps['flyToRequest'];
  onSelectMine: (mine: CopperMine) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);

  const minesRef = useRef(mines);
  const selectedIdRef = useRef<string | null>(selectedMine?.id ?? null);
  const layerRef = useRef(thematicLayer);
  const beltsRef = useRef(showBelts);
  const projRef = useRef(projection);
  const modeRef = useRef(mapMode);
  const onSelectRef = useRef(onSelectMine);

  const [cursor, setCursor] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [zoom, setZoom] = useState<number>(1.65);
  const [mapFatalError, setMapFatalError] = useState<string | null>(null);
  const [tileDegraded, setTileDegraded] = useState<boolean>(false);
  const [retryNonce, setRetryNonce] = useState<number>(0);

  minesRef.current = mines;
  selectedIdRef.current = selectedMine?.id ?? null;
  layerRef.current = thematicLayer;
  beltsRef.current = showBelts;
  projRef.current = projection;
  onSelectRef.current = onSelectMine;

  const buildGeo = (
    list: CopperMine[],
    selId: string | null,
    layer: CopperThematicLayer
  ): GeoJSON.FeatureCollection<GeoJSON.Point> => ({
    type: 'FeatureCollection',
    features: list.map((m) => ({
      type: 'Feature',
      id: m.id,
      geometry: { type: 'Point', coordinates: m.coordinates },
      properties: {
        id: m.id,
        nameCn: m.nameCn,
        countryCn: m.countryCn,
        companyGroup: m.companyGroup,
        outputKt: Math.max(25, m.outputKt),
        rawOutputKt: m.outputKt,
        gradePct: m.gradePct,
        c1UsdPerLb: m.c1UsdPerLb,
        status: m.status,
        color: getCuLayerColor(m, layer),
        selected: m.id === selId ? 1 : 0,
      },
    })),
  });

  const attachOverlays = (map: maplibregl.Map) => {
    if (!map.getSource('cu-belts')) {
      map.addSource('cu-belts', {
        type: 'geojson',
        data: buildCopperBeltsGeoJSON(),
      });

      map.addLayer({
        id: 'cu-belts-fill',
        type: 'fill',
        source: 'cu-belts',
        layout: { visibility: beltsRef.current ? 'visible' : 'none' },
        paint: { 'fill-color': '#2F6655', 'fill-opacity': 0.11 },
      });

      map.addLayer({
        id: 'cu-belts-line',
        type: 'line',
        source: 'cu-belts',
        layout: { visibility: beltsRef.current ? 'visible' : 'none' },
        paint: {
          'line-color': '#2F6655',
          'line-width': 1.25,
          'line-dasharray': [3, 2],
          'line-opacity': 0.85,
        },
      });
    }

    const geo = buildGeo(
      minesRef.current,
      selectedIdRef.current,
      layerRef.current
    );
    if (map.getSource('cu-mines')) {
      (map.getSource('cu-mines') as GeoJSONSource).setData(geo);
      return;
    }

    map.addSource('cu-mines', { type: 'geojson', data: geo });

    map.addLayer({
      id: 'cu-selected-ring',
      type: 'circle',
      source: 'cu-mines',
      filter: ['==', ['get', 'selected'], 1],
      paint: {
        'circle-radius': [
          'interpolate',
          ['linear'],
          ['get', 'outputKt'],
          20,
          10,
          200,
          15,
          500,
          19,
          1200,
          24,
        ],
        'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': '#1A1A18',
        'circle-stroke-width': 1.9,
      },
    });

    map.addLayer({
      id: 'cu-circle',
      type: 'circle',
      source: 'cu-mines',
      paint: {
        'circle-radius': [
          'interpolate',
          ['linear'],
          ['get', 'outputKt'],
          20,
          4.5,
          150,
          7.8,
          450,
          12.0,
          1200,
          17.0,
        ],
        'circle-color': ['get', 'color'],
        'circle-opacity': 0.88,
        'circle-stroke-color': '#FBF9F4',
        'circle-stroke-width': [
          'case',
          ['==', ['get', 'selected'], 1],
          2.2,
          1.3,
        ],
      },
    });
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const glCheck = detectWebGLSupport();
    if (!glCheck.supported) {
      setMapFatalError(glCheck.reason ?? 'WebGL 不可用');
      return;
    }

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: buildCopperMapStyle(mapMode),
        center: [15, 8],
        zoom: 1.65,
        minZoom: 1.1,
        maxZoom: 18,
        attributionControl: false,
      });
    } catch (err) {
      setMapFatalError(
        err instanceof Error ? err.message : '铜矿地图引擎初始化失败'
      );
      return;
    }

    setMapFatalError(null);
    setTileDegraded(false);

    map.addControl(
      new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }),
      'bottom-right'
    );
    map.addControl(
      new maplibregl.NavigationControl({
        showCompass: true,
        visualizePitch: true,
      }),
      'bottom-right'
    );
    map.addControl(
      new maplibregl.AttributionControl({ compact: false }),
      'bottom-right'
    );

    const popup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
    });
    popupRef.current = popup;

    const canvas = map.getCanvas();
    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      setMapFatalError('WebGL 上下文已丢失，请点击重试恢复地图画布');
    };
    const handleContextRestored = () => setMapFatalError(null);
    canvas.addEventListener('webglcontextlost', handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

    map.on('error', (e: { error?: { message?: string }; sourceId?: string }) => {
      const msg = e?.error?.message ?? '';
      if (e?.sourceId || /tile|fetch|network|404|failed to load/i.test(msg)) {
        setTileDegraded(true);
        return;
      }
      if (/webgl|context|shader/i.test(msg)) {
        setMapFatalError(msg || 'WebGL 渲染异常');
      }
    });

    map.on('style.load', () => {
      try {
        map.setProjection({ type: projRef.current });
      } catch {
        // ignore
      }
      attachOverlays(map);
    });

    map.on('mousemove', (e) => {
      setCursor({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    });
    map.on('zoom', () => setZoom(map.getZoom()));

    map.on('click', 'cu-belts-fill', (e) => {
      const hits = map.queryRenderedFeatures(e.point, {
        layers: ['cu-circle'],
      });
      if (hits.length > 0) return;
      const feat = e.features?.[0];
      if (!feat) return;
      const props = feat.properties ?? {};
      new maplibregl.Popup({ closeButton: true, maxWidth: '310px' })
        .setLngLat(e.lngLat)
        .setHTML(
          `<div style="font-family:Inter,sans-serif;padding:4px 2px;color:#1A1A18;">
            <div style="font-size:10px;font-weight:700;color:#2F6655;">${props.globalShareNote ?? ''}</div>
            <div style="font-size:13px;font-weight:700;margin-top:2px;">${props.nameCn ?? ''}</div>
            <div style="font-size:10.5px;color:#57534A;margin-top:3px;">${props.depositStyle ?? ''}</div>
            <div style="font-size:11px;line-height:1.45;margin-top:5px;">${props.summary ?? ''}</div>
          </div>`
        )
        .addTo(map);
    });

    map.on('mouseenter', 'cu-circle', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const feat = e.features?.[0];
      if (!feat || feat.geometry.type !== 'Point') return;
      const p = feat.properties ?? {};
      const coords = feat.geometry.coordinates.slice() as [number, number];
      popup
        .setLngLat(coords)
        .setHTML(
          `<div style="font-family:Inter,sans-serif;font-size:11px;color:#1A1A18;line-height:1.4;">
            <div style="font-weight:700;">${p.nameCn}</div>
            <div style="color:#57534A;font-size:10px;">${p.countryCn} · ${p.companyGroup}</div>
            <div style="margin-top:3px;font-family:JetBrains Mono,monospace;font-size:10.5px;">
              产铜 <strong>${(Number(p.rawOutputKt) / 10).toFixed(1)}万t</strong> · 品位 ${Number(p.gradePct).toFixed(2)}% · C1 <strong>$${Number(p.c1UsdPerLb).toFixed(2)}/lb</strong>
            </div>
          </div>`
        )
        .addTo(map);
    });

    map.on('mouseleave', 'cu-circle', () => {
      map.getCanvas().style.cursor = '';
      popup.remove();
    });

    map.on('click', 'cu-circle', (e) => {
      const id = e.features?.[0]?.properties?.id;
      const found = minesRef.current.find((m) => m.id === id);
      if (found) onSelectRef.current(found);
    });

    mapRef.current = map;
    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost, false);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored, false);
      popup.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryNonce]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const src = map.getSource('cu-mines') as GeoJSONSource | undefined;
    if (src) {
      src.setData(buildGeo(mines, selectedMine?.id ?? null, thematicLayer));
    }
  }, [mines, selectedMine, thematicLayer]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const vis = showBelts ? 'visible' : 'none';
    if (map.getLayer('cu-belts-fill')) {
      map.setLayoutProperty('cu-belts-fill', 'visibility', vis);
    }
    if (map.getLayer('cu-belts-line')) {
      map.setLayoutProperty('cu-belts-line', 'visibility', vis);
    }
  }, [showBelts]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    try {
      map.setProjection({ type: projection });
    } catch {
      // ignore
    }
  }, [projection]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || modeRef.current === mapMode) return;
    modeRef.current = mapMode;
    map.setStyle(buildCopperMapStyle(mapMode));
  }, [mapMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToRequest) return;
    map.flyTo({
      center: flyToRequest.center,
      zoom: flyToRequest.zoom,
      pitch: flyToRequest.pitch ?? 0,
      bearing: flyToRequest.bearing ?? 0,
      duration: 1350,
    });
  }, [flyToRequest]);

  if (mapFatalError) {
    return (
      <MapFallbackNotice
        detail={mapFatalError}
        onRetry={() => {
          setMapFatalError(null);
          setRetryNonce((n) => n + 1);
        }}
      />
    );
  }

  return (
    <div className="relative h-full w-full bg-[#E6E0D3]">
      <div ref={containerRef} className="h-full w-full" />
      {tileDegraded && (
        <div
          role="status"
          className="absolute top-3 left-1/2 z-10 -translate-x-1/2 border border-[#aa663d] bg-[#efe8dc]/95 px-3 py-1 text-[11px] text-[#76402e]"
        >
          部分外部底图瓦片加载受限，铜矿列表与详情仍可查阅。
        </div>
      )}

      {/* Top-Right Cartographic Coordinate & Zoom Readout */}
      <div className="pointer-events-none absolute top-3 right-4 z-10 hidden border border-[var(--border-strong)] bg-[var(--bg-surface)]/92 px-2.5 py-1 font-mono-num text-[10px] text-[var(--ink-secondary)] lg:block">
        {cursor
          ? `${Math.abs(cursor.lat).toFixed(2)}°${cursor.lat >= 0 ? 'N' : 'S'}  ${Math.abs(cursor.lng).toFixed(2)}°${cursor.lng >= 0 ? 'E' : 'W'}`
          : '15.00°E  08.00°N'}{' '}
        · Z {zoom.toFixed(1)}
      </div>
    </div>
  );
}
