import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl, { type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import {
  COPPER_BELTS,
  COPPER_MINES,
  type CopperMine,
} from '../data/copperMines';
import type { MapMode } from '../types/mine';

interface CopperAtlasViewProps {
  spotCopperUsdTon: number;
  fxUsdCny: number;
}

type CopperTab = 'map' | 'tcrc';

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
          paint: {
            'raster-saturation': -0.15,
            'raster-contrast': 0.04,
          },
        },
        {
          id: 'sat',
          type: 'raster',
          source: 'esriSat',
          paint: {
            'raster-saturation': -0.15,
            'raster-contrast': 0.04,
          },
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

function getCuMarkerColor(mine: CopperMine): string {
  if (mine.status === '违宪停产封存') return '#8F3A2F';
  if (mine.isChineseBacked) return '#9A742B';
  return '#2F6655';
}

export function CopperAtlasView({
  spotCopperUsdTon,
  fxUsdCny,
}: CopperAtlasViewProps) {
  const [subTab, setSubTab] = useState<CopperTab>('map');
  const [mapMode, setMapMode] = useState<MapMode>('terrain');
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [onlyChinese, setOnlyChinese] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'output' | 'c1' | 'grade'>('output');
  const [selectedMine, setSelectedMine] = useState<CopperMine | null>(
    COPPER_MINES.find((m) => m.id === 'kamoa-kakula') ?? COPPER_MINES[0]
  );

  const filteredMines = useMemo(() => {
    return COPPER_MINES.filter((m) => {
      if (regionFilter !== 'ALL' && m.region !== regionFilter) return false;
      if (onlyChinese && !m.isChineseBacked) return false;
      return true;
    }).sort((a, b) => {
      if (sortBy === 'output') return b.outputKt - a.outputKt;
      if (sortBy === 'c1') return a.c1UsdPerLb - b.c1UsdPerLb;
      return b.gradePct - a.gradePct;
    });
  }, [regionFilter, onlyChinese, sortBy]);

  // --- TC/RC Smelter Cash Margin Simulator State ---
  const [spotTcUsdDmt, setSpotTcUsdDmt] = useState<number>(8);
  const [sulfuricAcidRmbTon, setSulfuricAcidRmbTon] = useState<number>(460);
  const [freeMetalPremiumRmb, setFreeMetalPremiumRmb] = useState<number>(1150);
  const [smeltingOpCostRmb, setSmeltingOpCostRmb] = useState<number>(2550);

  // 1 tonne cathode Cu requires ~3.85 dry metric tonnes of 26% Cu concentrate -> produces ~3.5t sulfuric acid
  // Combined TC + RC revenue in USD per tonne cathode Cu = TC / 0.26 + RC_equiv (standard 10c/lb when TC=$100 -> 1:1 ratio => total USD/t Cu ≈ TC * 6.05)
  const tcRcRevenueRmbPerTonCu = spotTcUsdDmt * 6.05 * fxUsdCny;
  const acidRevenueRmbPerTonCu = sulfuricAcidRmbTon * 3.5;
  const totalSmelterRevenueRmb =
    tcRcRevenueRmbPerTonCu + acidRevenueRmbPerTonCu + freeMetalPremiumRmb;
  const netSmelterCashMarginRmb = totalSmelterRevenueRmb - smeltingOpCostRmb;

  return (
    <div className="fixed top-12 right-0 bottom-0 left-0 overflow-hidden bg-[var(--bg-paper)]">
      {/* Sub-Header Bar for Copper Module */}
      <div className="flex h-10 items-center justify-between border-b border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 text-xs">
        <div className="flex items-center gap-4">
          <span className="font-mono-num text-[10.5px] font-bold tracking-wider text-[var(--copper-green)]">
            CU·ATLAS · 全球主力铜矿与冶炼博弈专题
          </span>
          <div className="flex items-center gap-2 border-l border-[var(--border-strong)] pl-3">
            <button
              type="button"
              onClick={() => setSubTab('map')}
              className={`px-2.5 py-0.5 font-semibold transition ${
                subTab === 'map'
                  ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              全球旗舰铜矿图谱 ({COPPER_MINES.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('tcrc')}
              className={`px-2.5 py-0.5 font-semibold transition ${
                subTab === 'tcrc'
                  ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              火法/湿法产业链 &amp; TC/RC 冶炼盈亏沙盘
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden font-mono-num text-[11px] text-[var(--ink-secondary)] md:inline">
            基准铜价 <strong className="text-[var(--copper-green)]">${spotCopperUsdTon.toLocaleString()}/t</strong>
          </span>
          {subTab === 'map' && (
            <div className="flex border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[11px]">
              <button
                type="button"
                onClick={() => setMapMode('terrain')}
                className={`px-2 py-0.5 ${
                  mapMode === 'terrain'
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                    : ''
                }`}
              >
                地形图
              </button>
              <button
                type="button"
                onClick={() => setMapMode('satellite')}
                className={`border-l border-[var(--border-strong)] px-2 py-0.5 ${
                  mapMode === 'satellite'
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                    : ''
                }`}
              >
                卫星图
              </button>
            </div>
          )}
        </div>
      </div>

      {/* VIEW A: 3-Column Interactive Copper Mine Atlas */}
      {subTab === 'map' ? (
        <div className="relative h-[calc(100%-2.5rem)] w-full">
          {/* Left Compact Terminal Index */}
          <aside className="absolute top-0 bottom-0 left-0 z-20 flex w-[288px] flex-col border-r border-[var(--border-strong)] bg-[var(--bg-surface)]">
            <div className="space-y-2 border-b border-[var(--border-strong)] bg-[var(--bg-paper)] p-3 text-[11px]">
              <div className="flex items-center justify-between">
                <select
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value)}
                  className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] outline-none"
                >
                  <option value="ALL">全部成矿区 ({COPPER_MINES.length})</option>
                  <option value="拉美安第斯">拉美安第斯带</option>
                  <option value="中非铜钴带">中非高品位铜钴带</option>
                  <option value="中国及周边">中国及周边斑岩带</option>
                  <option value="北美与亚太">北美与亚太</option>
                </select>

                <label className="flex cursor-pointer items-center gap-1 text-[10.5px]">
                  <input
                    type="checkbox"
                    checked={onlyChinese}
                    onChange={(e) => setOnlyChinese(e.target.checked)}
                    className="accent-[var(--ink-primary)]"
                  />
                  <span>仅看中资控股</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-[1fr_54px_50px] border-b border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[10px] font-semibold text-[var(--ink-secondary)]">
              <span>铜矿 / 控股主体</span>
              <button
                type="button"
                onClick={() => setSortBy(sortBy === 'output' ? 'grade' : 'output')}
                className="text-right underline"
              >
                {sortBy === 'grade' ? '品位%' : '年产(万t)'}
              </button>
              <button
                type="button"
                onClick={() => setSortBy('c1')}
                className="text-right hover:text-[var(--ink-primary)]"
              >
                C1($/lb)
              </button>
            </div>

            <div className="flex-1 divide-y divide-[var(--border-hairline)] overflow-y-auto">
              {filteredMines.map((m, i) => {
                const isSel = selectedMine?.id === m.id;
                const color = getCuMarkerColor(m);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMine(m)}
                    className={`relative grid w-full grid-cols-[1fr_54px_50px] items-center gap-1 px-3 py-1.5 text-left transition ${
                      isSel
                        ? 'bg-[var(--bg-active)]'
                        : 'hover:bg-[var(--bg-paper)]'
                    }`}
                  >
                    <span
                      className="absolute top-0 bottom-0 left-0 w-[2px]"
                      style={{ backgroundColor: color }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono-num text-[9.5px] text-[var(--ink-faint)]">
                          {String(i + 1).padStart(2, '0')}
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
                        : (m.outputKt / 10).toFixed(1)}
                    </div>
                    <div className="text-right font-mono-num text-[10.5px] font-semibold text-[var(--copper-green)]">
                      ${m.c1UsdPerLb.toFixed(2)}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Center WebGL Map */}
          <CopperMapCanvas
            mines={filteredMines}
            selectedMine={selectedMine}
            mapMode={mapMode}
            onSelectMine={setSelectedMine}
          />

          {/* Bottom Legend */}
          <div className="pointer-events-none absolute right-0 bottom-3 left-0 z-10 flex justify-center">
            <div className="pointer-events-auto hidden items-center gap-4 border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-3.5 py-1 text-[10.5px] text-[var(--ink-secondary)] md:flex">
              <span>圆点面积 = 年产铜金属量</span>
              <span>|</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#9A742B]" />
                <span>中资控股/主导铜矿</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#2F6655]" />
                <span>海外矿业巨头</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#8F3A2F]" />
                <span>违宪停产黑天鹅 (Cobre Panamá)</span>
              </span>
            </div>
          </div>

          {/* Right Copper Dossier */}
          {selectedMine && (
            <aside className="absolute top-0 right-0 bottom-0 z-20 flex w-[356px] flex-col border-l border-[var(--border-strong)] bg-[var(--bg-surface)]">
              <div className="border-b border-[var(--border-strong)] bg-[var(--bg-paper)] px-5 py-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-[10px] font-semibold text-[var(--copper-green)]">
                    {selectedMine.companyGroup} · {selectedMine.ticker}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedMine(null)}
                    className="font-mono-num text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  >
                    [×]
                  </button>
                </div>
                <h2 className="font-serif-editorial mt-1 text-lg font-bold text-[var(--ink-primary)]">
                  {selectedMine.nameCn}
                </h2>
                <div className="mt-0.5 flex items-center justify-between text-[11px] text-[var(--ink-secondary)]">
                  <span>
                    {selectedMine.nameEn} · {selectedMine.countryCn}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMapMode('satellite')}
                    className="border border-[var(--ink-primary)] bg-[var(--ink-primary)] px-2 py-0.5 text-[10px] text-[var(--bg-surface)] hover:bg-[var(--copper-green)]"
                  >
                    卫星俯瞰矿坑
                  </button>
                </div>
              </div>

              <div className="flex-1 divide-y divide-[var(--border-hairline)] overflow-y-auto px-5 text-xs">
                <section className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] py-4">
                  <div className="pr-3">
                    <div className="text-[10px] text-[var(--ink-muted)]">
                      年产铜金属 (100% 口径)
                    </div>
                    <div className="mt-1 font-mono-num text-2xl font-bold text-[var(--ink-primary)]">
                      {(selectedMine.outputKt / 10).toFixed(1)}{' '}
                      <span className="text-xs font-normal">万吨</span>
                    </div>
                    <div className="mt-1 font-mono-num text-[10.5px] text-[var(--ink-secondary)]">
                      权益 {selectedMine.equityPct}% ≈{' '}
                      <strong className="text-[var(--mineral-gold)]">
                        {((selectedMine.outputKt / 10) * (selectedMine.equityPct / 100)).toFixed(1)}万t
                      </strong>
                    </div>
                  </div>
                  <div className="pl-3">
                    <div className="text-[10px] text-[var(--ink-muted)]">
                      净现金成本 (C1 Cost)
                    </div>
                    <div className="mt-1 font-mono-num text-2xl font-bold text-[var(--copper-green)]">
                      ${selectedMine.c1UsdPerLb.toFixed(2)}
                      <span className="text-xs font-normal text-[var(--ink-muted)]">/lb</span>
                    </div>
                    <div className="mt-1 font-mono-num text-[10.5px] text-[var(--ink-secondary)]">
                      ≈ ${Math.round(selectedMine.c1UsdPerLb * 2204.62).toLocaleString()}/t Cu
                    </div>
                  </div>
                </section>

                <section className="py-3.5">
                  <table className="w-full border-collapse text-[11px]">
                    <tbody className="divide-y divide-[var(--border-hairline)]">
                      <tr>
                        <td className="py-1.5 text-[var(--ink-muted)]">运营状态</td>
                        <td className="py-1.5 text-right font-semibold text-[var(--ink-primary)]">
                          {selectedMine.status}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 text-[var(--ink-muted)]">原矿铜入选品位</td>
                        <td className="py-1.5 text-right font-mono-num font-bold text-[var(--mineral-gold)]">
                          {selectedMine.gradePct.toFixed(2)}% Cu
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 text-[var(--ink-muted)]">证实铜金属储量</td>
                        <td className="py-1.5 text-right font-mono-num font-semibold">
                          {selectedMine.reservesMt.toFixed(1)} 百万吨 ({(selectedMine.reservesMt * 100).toFixed(0)}万吨)
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 text-[var(--ink-muted)]">产品与选冶工艺</td>
                        <td className="py-1.5 text-right font-medium">
                          {selectedMine.processType}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 text-[var(--ink-muted)]">核心伴生副产</td>
                        <td className="py-1.5 text-right">
                          {selectedMine.byProducts.length > 0
                            ? selectedMine.byProducts.join(' / ')
                            : '纯铜为主'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </section>

                <section className="py-3.5">
                  <h3 className="text-[11px] font-bold text-[var(--ink-primary)]">
                    资产基因与产业地位
                  </h3>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--ink-secondary)]">
                    {selectedMine.summary}
                  </p>
                </section>

                <section className="py-3.5">
                  <h3 className="text-[11px] font-bold text-[var(--iron-rust)]">
                    核心边际催化 / 供给约束风向标
                  </h3>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--ink-secondary)]">
                    {selectedMine.keyRiskOrCatalyst}
                  </p>
                </section>
              </div>
            </aside>
          )}
        </div>
      ) : (
        /* VIEW B: Copper Dual-Route Schematic & Spot TC/RC Smelter Cash Margin Sandbox */
        <div className="h-[calc(100%-2.5rem)] overflow-y-auto px-6 py-6">
          <div className="mx-auto max-w-[1140px] space-y-8">
            {/* Dual Route Process SVG */}
            <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
              <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--copper-green)]">
                COPPER VALUE CHAIN · PYROMETALLURGY (TC/RC) vs. HYDROMETALLURGY (SX-EW)
              </div>
              <h2 className="font-serif-editorial mt-0.5 text-lg font-bold text-[var(--ink-primary)]">
                铜与黄金的核心产业差异：火法精矿冶炼瓶颈（~80%）vs 湿法直产阴极铜（~20%）
              </h2>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                黄金矿山直接产出合质金，冶炼费微不足道；而全球 80% 的矿产铜需先选出含铜 25%–30% 的铜精矿，跨洋运往中国等火法冶炼厂赚取粗炼/精炼费（TC/RC）。当上游矿山资本开支不足（或巴拿马大矿停产）撞上中游冶炼产能扩张时，现货 TC/RC 崩塌便成为全产业链最敏锐的紧缺信号。
              </p>

              <div className="mt-4 overflow-x-auto">
                <svg viewBox="0 0 1000 175" className="w-full min-w-[700px]">
                  {/* Route 1: Sulfide -> Concentrate -> Smelter */}
                  <text x="12" y="18" fill="#2F6655" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    主流路线 (~80% 供给)：原生硫化铜矿 → 浮选铜精矿 → 火法闪速熔炼 + 电解精炼
                  </text>
                  <rect x="12" y="26" width="195" height="52" fill="#E2ECE8" stroke="#2F6655" strokeWidth="1.2" />
                  <text x="110" y="48" textAnchor="middle" fill="#1A1A18" fontSize="11.5" fontWeight="700">
                    硫化矿磨矿浮选
                  </text>
                  <text x="110" y="65" textAnchor="middle" fill="#2F6655" fontSize="10">
                    产出铜精矿 (含铜 25%–30%)
                  </text>

                  <line x1="207" y1="52" x2="258" y2="52" stroke="#1A1A18" strokeWidth="1.4" />
                  <text x="232" y="45" textAnchor="middle" fill="#8F3A2F" fontSize="9.5" fontWeight="700">
                    TC/RC 博弈
                  </text>

                  <rect x="260" y="26" width="235" height="52" fill="#EFE4CE" stroke="#9A742B" strokeWidth="1.3" />
                  <text x="377" y="48" textAnchor="middle" fill="#1A1A18" fontSize="11.5" fontWeight="700">
                    火法粗炼 (冰铜/粗铜) + 电解精炼
                  </text>
                  <text x="377" y="65" textAnchor="middle" fill="#9A742B" fontSize="10">
                    副产：每吨铜产出 ~3.5吨硫酸 + 阳极泥金银
                  </text>

                  <line x1="495" y1="52" x2="545" y2="88" stroke="#1A1A18" strokeWidth="1.4" />

                  {/* Route 2: Oxide -> SX-EW */}
                  <text x="12" y="106" fill="#4D4B45" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    第二路线 (~20% 供给)：表层氧化铜矿 → 硫酸堆浸 — 溶剂萃取 — 电积 (SX-EW，绕开火法冶炼厂)
                  </text>
                  <rect x="12" y="114" width="483" height="46" fill="#FBF9F4" stroke="#4D4B45" strokeWidth="1.1" />
                  <text x="253" y="135" textAnchor="middle" fill="#1A1A18" fontSize="11.5" fontWeight="600">
                    矿山现场稀硫酸喷淋堆浸 → 萃取富集铜离子 → 电积槽直接产出阴极铜板
                  </text>
                  <text x="253" y="151" textAnchor="middle" fill="#7C786E" fontSize="9.5">
                    代表：刚果金 TFM/KFM 氧化矿、美国 Morenci、智利阿塔卡马表层矿（老矿表层氧化带渐趋枯竭）
                  </text>

                  <line x1="495" y1="137" x2="545" y2="102" stroke="#4D4B45" strokeWidth="1.3" />

                  {/* Convergence: Cathode -> End Demand */}
                  <rect x="548" y="62" width="175" height="68" fill="#1A1A18" />
                  <text x="635" y="90" textAnchor="middle" fill="#FBF9F4" fontSize="12" fontWeight="700">
                    标准阴极铜 (99.99% Cu)
                  </text>
                  <text x="635" y="109" textAnchor="middle" fill="#EFE4CE" fontSize="10" fontFamily="JetBrains Mono, monospace">
                    LME / SHFE / COMEX 交割
                  </text>

                  <line x1="723" y1="96" x2="758" y2="96" stroke="#1A1A18" strokeWidth="1.4" />

                  <rect x="760" y="34" width="228" height="122" fill="#FBF9F4" stroke="#1A1A18" strokeWidth="1.2" />
                  <text x="774" y="56" fill="#1A1A18" fontSize="11.5" fontWeight="700">
                    下游终端需求结构 (铜材加工)
                  </text>
                  <text x="774" y="76" fill="#2F6655" fontSize="10.5" fontWeight="600">
                    • 电力电网与风光电缆 (~46%)
                  </text>
                  <text x="774" y="95" fill="#4D4B45" fontSize="10.5">
                    • 家电空调铜管与建筑 (~28%)
                  </text>
                  <text x="774" y="114" fill="#9A742B" fontSize="10.5" fontWeight="600">
                    • 新能源车 / 充电桩 / 锂电铜箔 (~15%)
                  </text>
                  <text x="774" y="133" fill="#1A1A18" fontSize="10.5" fontWeight="600">
                    • AI 算力数据中心与高速铜缆 (~11%)
                  </text>
                </svg>
              </div>
            </section>

            {/* Interactive Copper Smelter TC/RC Cash Margin Simulator */}
            <section className="grid grid-cols-1 gap-6 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 lg:grid-cols-[360px_1fr]">
              <div className="space-y-4 text-xs">
                <div>
                  <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
                    SMELTER BREAK-EVEN SANDBOX
                  </div>
                  <h3 className="font-serif-editorial text-base font-bold text-[var(--ink-primary)]">
                    中国火法铜冶炼厂单吨现金毛利推演沙盘
                  </h3>
                  <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">
                    定量回答行业经典困惑：为何现货 TC 跌破 $10/吨甚至转负时，国内大型冶炼厂仍未大规模停炉？秘密在于硫酸涨价与游离金属回收补贴！
                  </p>
                </div>

                <div>
                  <div className="flex justify-between">
                    <span>铜精矿加工费 TC ($/干吨精矿)</span>
                    <strong className="font-mono-num text-[var(--mineral-gold)]">
                      ${spotTcUsdDmt}/dmt
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={-15}
                    max={90}
                    step={5}
                    value={spotTcUsdDmt}
                    onChange={(e) => setSpotTcUsdDmt(Number(e.target.value))}
                    className="atlas-range mt-2 w-full"
                  />
                  <div className="mt-0.5 flex justify-between font-mono-num text-[9.5px] text-[var(--ink-muted)]">
                    <span>-$15 (极度紧缺)</span>
                    <span>$40</span>
                    <span>$90 (宽松)</span>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between">
                    <span>副产硫酸出厂价 (元/吨 · 吨铜产3.5t酸)</span>
                    <strong className="font-mono-num text-[var(--copper-green)]">
                      ¥{sulfuricAcidRmbTon}/t
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={80}
                    max={850}
                    step={20}
                    value={sulfuricAcidRmbTon}
                    onChange={(e) => setSulfuricAcidRmbTon(Number(e.target.value))}
                    className="atlas-range mt-2 w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between">
                    <span>游离铜及金银综合回收溢价 (元/吨铜)</span>
                    <strong className="font-mono-num">¥{freeMetalPremiumRmb}</strong>
                  </div>
                  <input
                    type="range"
                    min={500}
                    max={2000}
                    step={100}
                    value={freeMetalPremiumRmb}
                    onChange={(e) => setFreeMetalPremiumRmb(Number(e.target.value))}
                    className="atlas-range mt-2 w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between">
                    <span>粗炼+电解完全现金加工成本 (元/吨铜)</span>
                    <strong className="font-mono-num">¥{smeltingOpCostRmb}</strong>
                  </div>
                  <input
                    type="range"
                    min={2000}
                    max={3400}
                    step={100}
                    value={smeltingOpCostRmb}
                    onChange={(e) => setSmeltingOpCostRmb(Number(e.target.value))}
                    className="atlas-range mt-2 w-full"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-between border-t border-[var(--border-hairline)] pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
                <div>
                  <div className="text-xs font-bold text-[var(--ink-primary)]">
                    单吨阴极铜冶炼现金收支拆解 (元 / 吨阴极铜)
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-4 border-y border-[var(--border-strong)] py-3 sm:grid-cols-4">
                    <div>
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        1. TC/RC 加工费收入
                      </div>
                      <div className="mt-0.5 font-mono-num text-base font-bold">
                        ¥{Math.round(tcRcRevenueRmbPerTonCu).toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        2. 副产硫酸收入 (3.5t)
                      </div>
                      <div className="mt-0.5 font-mono-num text-base font-bold text-[var(--copper-green)]">
                        +¥{Math.round(acidRevenueRmbPerTonCu).toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        3. 游离金属回收溢价
                      </div>
                      <div className="mt-0.5 font-mono-num text-base font-bold text-[var(--mineral-gold)]">
                        +¥{freeMetalPremiumRmb.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-semibold text-[var(--ink-primary)]">
                        单吨冶炼净现金毛利
                      </div>
                      <div
                        className="mt-0.5 font-mono-num text-xl font-bold"
                        style={{
                          color: netSmelterCashMarginRmb >= 0 ? '#2F6655' : '#8F3A2F',
                        }}
                      >
                        {netSmelterCashMarginRmb >= 0 ? '+' : ''}¥
                        {Math.round(netSmelterCashMarginRmb).toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 border-l-2 border-[var(--copper-green)] bg-[var(--bg-paper)] p-3.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  <strong className="text-[var(--ink-primary)]">买方选股启示：</strong>
                  在“矿紧冶炼宽”周期（TC 极低）中，利润几乎 100% 向上游高自给率纯矿山企业（如<strong>紫金矿业、洛阳钼业、西部矿业、五矿资源、金诚信</strong>）集中；而外购精矿占比较高的纯冶炼环节仅能依靠长单 TC 保护垫与磷肥化工景气拉动的硫酸副产价格维持微利现金流平衡。
                </div>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

function CopperMapCanvas({
  mines,
  selectedMine,
  mapMode,
  onSelectMine,
}: {
  mines: CopperMine[];
  selectedMine: CopperMine | null;
  mapMode: MapMode;
  onSelectMine: (mine: CopperMine) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const minesRef = useRef(mines);
  const selectedIdRef = useRef(selectedMine?.id ?? null);
  const onSelectRef = useRef(onSelectMine);
  const modeRef = useRef(mapMode);

  minesRef.current = mines;
  selectedIdRef.current = selectedMine?.id ?? null;
  onSelectRef.current = onSelectMine;

  const buildGeo = (list: CopperMine[], selId: string | null) => ({
    type: 'FeatureCollection' as const,
    features: list.map((m) => ({
      type: 'Feature' as const,
      id: m.id,
      geometry: { type: 'Point' as const, coordinates: m.coordinates },
      properties: {
        id: m.id,
        nameCn: m.nameCn,
        outputKt: m.outputKt,
        gradePct: m.gradePct,
        c1: m.c1UsdPerLb,
        color: getCuMarkerColor(m),
        selected: m.id === selId ? 1 : 0,
      },
    })),
  });

  const attachLayers = (map: maplibregl.Map) => {
    if (!map.getSource('cu-belts')) {
      map.addSource('cu-belts', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: COPPER_BELTS.map((b) => ({
            type: 'Feature',
            geometry: { type: 'Polygon', coordinates: [b.polygon] },
            properties: { nameCn: b.nameCn, summary: b.summary },
          })),
        },
      });

      map.addLayer({
        id: 'cu-belts-fill',
        type: 'fill',
        source: 'cu-belts',
        paint: { 'fill-color': '#2F6655', 'fill-opacity': 0.11 },
      });
      map.addLayer({
        id: 'cu-belts-line',
        type: 'line',
        source: 'cu-belts',
        paint: {
          'line-color': '#2F6655',
          'line-width': 1.3,
          'line-dasharray': [3, 2],
        },
      });
    }

    if (!map.getSource('cu-mines')) {
      map.addSource('cu-mines', {
        type: 'geojson',
        data: buildGeo(minesRef.current, selectedIdRef.current),
      });

      map.addLayer({
        id: 'cu-ring',
        type: 'circle',
        source: 'cu-mines',
        filter: ['==', ['get', 'selected'], 1],
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['get', 'outputKt'],
            120,
            12,
            450,
            18,
            1200,
            24,
          ],
          'circle-color': 'rgba(0,0,0,0)',
          'circle-stroke-color': '#1A1A18',
          'circle-stroke-width': 2,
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
            120,
            6,
            450,
            11,
            1200,
            17,
          ],
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.9,
          'circle-stroke-color': '#FBF9F4',
          'circle-stroke-width': 1.5,
        },
      });
    }
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildCopperMapStyle(mapMode),
      center: [-15, -6],
      zoom: 1.65,
      minZoom: 1.1,
      maxZoom: 18,
      attributionControl: false,
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: true }),
      'bottom-right'
    );

    map.on('style.load', () => attachLayers(map));
    map.on('click', 'cu-circle', (e) => {
      const id = e.features?.[0]?.properties?.id;
      const found = minesRef.current.find((m) => m.id === id);
      if (found) onSelectRef.current(found);
    });
    map.on('mouseenter', 'cu-circle', () => {
      map.getCanvas().style.cursor = 'pointer';
    });
    map.on('mouseleave', 'cu-circle', () => {
      map.getCanvas().style.cursor = '';
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    const src = map.getSource('cu-mines') as GeoJSONSource | undefined;
    if (src) src.setData(buildGeo(mines, selectedMine?.id ?? null));
  }, [mines, selectedMine]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || modeRef.current === mapMode) return;
    modeRef.current = mapMode;
    map.setStyle(buildCopperMapStyle(mapMode));
  }, [mapMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedMine) return;
    map.flyTo({
      center: selectedMine.coordinates,
      zoom: mapMode === 'satellite' ? selectedMine.pitZoom : 4.6,
      pitch: mapMode === 'satellite' ? 42 : 12,
      duration: 1300,
    });
  }, [selectedMine, mapMode]);

  return <div ref={containerRef} className="h-full w-full bg-[#E6E0D3]" />;
}
