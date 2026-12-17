import { useEffect, useMemo, useState } from 'react';
import type { GoldMine } from '../types/mine';
import type { MarketSnapshot } from '../types/market';
import type { RoyaltyPeerQuote } from '../utils/kalmanGoldEngine';
import { GOLD_MINES } from '../data/goldMines';
import {
  computeCompanyValuationRows,
  computeDynamicCostCurve,
  type CompanyValuationRow,
} from '../utils/valuationEngine';
import { AhGoldEarningsPage } from './AhGoldEarningsPage';
import {
  CutoffGradeAndGeologyPanel,
  ReserveCliffAndRoyaltyPanel,
} from './GoldMiningAlphaPanels';

interface ValuationToolkitPageProps {
  snapshot: MarketSnapshot;
  royaltyPeers: RoyaltyPeerQuote[];
  onOpenCompanyProfile: (companyGroup: string) => void;
  onFilterCompanyOnMap: (companyGroup: string) => void;
  onSelectMineOnMap: (mine: GoldMine) => void;
}

type ToolkitTab = 'valuation' | 'ahScreener' | 'costCurve' | 'maRoyalty';
type ValSortKey =
  | 'impliedGold'
  | 'discount'
  | 'marketCap'
  | 'evGold'
  | 'evPerReserve'
  | 'aisc';

const TROY_OZ_GRAMS = 31.1034768;

export function ValuationToolkitPage({
  snapshot,
  royaltyPeers,
  onOpenCompanyProfile,
  onFilterCompanyOnMap,
  onSelectMineOnMap,
}: ValuationToolkitPageProps) {
  const [activeTab, setActiveTab] = useState<ToolkitTab>('valuation');

  // --- Sub-module 1: Valuation & Implied Gold Price State ---
  const [spotAssumption, setSpotAssumption] = useState<number>(
    Math.round(snapshot.benchmarks.spotGoldUsdOz)
  );
  const [tieredWacc, setTieredWacc] = useState<boolean>(true);
  const [onlyPureGold, setOnlyPureGold] = useState<boolean>(false);
  const [marketScope, setMarketScope] = useState<'ALL' | 'CN' | 'GLOBAL'>('ALL');
  const [valSort, setValSort] = useState<ValSortKey>('impliedGold');
  const [hoveredCompany, setHoveredCompany] = useState<string | null>(null);

  useEffect(() => {
    if (snapshot.benchmarks.spotGoldUsdOz > 0) {
      setSpotAssumption(Math.round(snapshot.benchmarks.spotGoldUsdOz));
    }
  }, [snapshot.benchmarks.spotGoldUsdOz]);

  const valuationRows = useMemo(() => {
    const all = computeCompanyValuationRows(snapshot, {
      spotGoldUsdOz: spotAssumption,
      useJurisdictionTieredWacc: tieredWacc,
      uniformWaccPct: 9.0,
      effectiveTaxRatePct: 28,
      corporateOverheadPct: 7,
      onlyPureGoldMiners: onlyPureGold,
    });

    const filtered = all.filter((r) => {
      if (marketScope === 'CN') {
        return (
          r.profile.marketCategory === 'A_SHARE' ||
          r.profile.marketCategory === 'AH_DUAL' ||
          r.profile.marketCategory === 'HK_SHARE'
        );
      }
      if (marketScope === 'GLOBAL') {
        return (
          r.profile.marketCategory === 'OVERSEAS' ||
          r.profile.marketCategory === 'STATE_UNLISTED'
        );
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      // Unlisted companies go to bottom
      if (a.isListed !== b.isListed) return a.isListed ? -1 : 1;
      if (valSort === 'impliedGold') return a.impliedGoldUsdOz - b.impliedGoldUsdOz;
      if (valSort === 'discount') return b.discountToSpotPct - a.discountToSpotPct;
      if (valSort === 'marketCap') return b.marketCapUsdM - a.marketCapUsdM;
      if (valSort === 'evGold') return b.evGoldUsdM - a.evGoldUsdM;
      if (valSort === 'evPerReserve') return a.evPerReserveOz - b.evPerReserveOz;
      return a.corpAiscUsdOz - b.corpAiscUsdOz;
    });
  }, [snapshot, spotAssumption, tieredWacc, onlyPureGold, marketScope, valSort]);

  // --- Sub-module 2: Dynamic Cost Curve State ---
  const [energyShockPct, setEnergyShockPct] = useState<number>(0);
  const [fxDeprecPct, setFxDeprecPct] = useState<number>(0);
  const [copperShockPct, setCopperShockPct] = useState<number>(0);
  const [minorShockPct, setMinorShockPct] = useState<number>(0);
  const [royaltyHikePct, setRoyaltyHikePct] = useState<number>(0);

  const dynamicCurve = useMemo(() => {
    return computeDynamicCostCurve(GOLD_MINES, {
      energyShockPct,
      localCurrencyDeprecPct: fxDeprecPct,
      copperPriceShockPct: copperShockPct,
      minorByProductShockPct: minorShockPct,
      royaltyHikePct,
      spotGoldUsdOz: spotAssumption,
    });
  }, [
    energyShockPct,
    fxDeprecPct,
    copperShockPct,
    minorShockPct,
    royaltyHikePct,
    spotAssumption,
  ]);

  // --- Sub-module 3: Desk Calculators State ---
  const [cnUnitCostRmbG, setCnUnitCostRmbG] = useState<number>(238);
  const [fxUsdCny, setFxUsdCny] = useState<number>(
    Number(snapshot.fx.USDCNY?.toFixed(4) ?? 6.67)
  );
  const [ddaDeductRmbG, setDdaDeductRmbG] = useState<number>(36);
  const [sustainingCapexRmbG, setSustainingCapexRmbG] = useState<number>(52);
  const [corpGaRmbG, setCorpGaRmbG] = useState<number>(18);
  const [reclamationTaxRmbG, setReclamationTaxRmbG] = useState<number>(14);

  const [sgeInputRmbG, setSgeInputRmbG] = useState<number>(
    snapshot.benchmarks.sgeAu9999RmbG
  );
  const [lbmaInputUsdOz, setLbmaInputUsdOz] = useState<number>(
    snapshot.benchmarks.spotGoldUsdOz
  );
  const [lmeCuUsdTon, setLmeCuUsdTon] = useState<number>(
    snapshot.benchmarks.spotCopperUsdTon
  );
  const [shfeCuRmbTon, setShfeCuRmbTon] = useState<number>(
    Math.round(snapshot.benchmarks.spotCopperUsdTon * (snapshot.fx.USDCNY ?? 6.67) * 1.13)
  );
  const [yangshanPremiumUsd, setYangshanPremiumUsd] = useState<number>(58);

  useEffect(() => {
    if (snapshot.fx.USDCNY) setFxUsdCny(Number(snapshot.fx.USDCNY.toFixed(4)));
    if (snapshot.benchmarks.sgeAu9999RmbG)
      setSgeInputRmbG(snapshot.benchmarks.sgeAu9999RmbG);
    if (snapshot.benchmarks.spotGoldUsdOz)
      setLbmaInputUsdOz(snapshot.benchmarks.spotGoldUsdOz);
    if (snapshot.benchmarks.spotCopperUsdTon) {
      setLmeCuUsdTon(snapshot.benchmarks.spotCopperUsdTon);
      setShfeCuRmbTon(
        Math.round(
          snapshot.benchmarks.spotCopperUsdTon *
            (snapshot.fx.USDCNY ?? 6.67) *
            1.13
        )
      );
    }
  }, [snapshot]);

  // Bridge calculations
  const c1EquivRmbG = Math.max(0, cnUnitCostRmbG - ddaDeductRmbG + reclamationTaxRmbG);
  const aiscEquivRmbG = c1EquivRmbG + sustainingCapexRmbG + corpGaRmbG;
  const rawBookUsdOz = (cnUnitCostRmbG * TROY_OZ_GRAMS) / Math.max(1, fxUsdCny);
  const c1EquivUsdOz = (c1EquivRmbG * TROY_OZ_GRAMS) / Math.max(1, fxUsdCny);
  const aiscEquivUsdOz = (aiscEquivRmbG * TROY_OZ_GRAMS) / Math.max(1, fxUsdCny);

  // SGE vs LBMA calculations
  const parityRmbG = (lbmaInputUsdOz * fxUsdCny) / TROY_OZ_GRAMS;
  const sgeImpliedUsdOz = (sgeInputRmbG * TROY_OZ_GRAMS) / Math.max(1, fxUsdCny);
  const goldSpreadRmbG = sgeInputRmbG - parityRmbG;
  const goldSpreadUsdOz = sgeImpliedUsdOz - lbmaInputUsdOz;

  // Copper import parity calculations (13% VAT + misc port fee ~150 RMB/t)
  const cuLandedCostRmb = (lmeCuUsdTon + yangshanPremiumUsd) * fxUsdCny * 1.13 + 150;
  const cuImportPnLRmb = shfeCuRmbTon - cuLandedCostRmb;
  const shfeLmeRatio = lmeCuUsdTon > 0 ? shfeCuRmbTon / lmeCuUsdTon : 0;

  return (
    <div className="fixed top-12 right-0 bottom-0 left-0 overflow-y-auto bg-[var(--bg-paper)]">
      <div className="mx-auto max-w-[1220px] px-6 py-6">
        {/* Top Market Snapshot Live Ticker Strip + Sub-Navigation */}
        <header className="border-b-2 border-[var(--ink-primary)] pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono-num text-[10.5px] text-[var(--ink-muted)]">
            <span>
              QUANT &amp; VALUATION WORKBENCH · 行情快照 {snapshot.snapshotDate} (实时报价{' '}
              {snapshot.liveQuoteCount}/{snapshot.totalTrackedListed} 矿企)
            </span>
            <div className="flex flex-wrap items-center gap-3 text-[var(--ink-primary)]">
              <span>
                COMEX金{' '}
                <strong className="text-[var(--mineral-gold)]">
                  ${snapshot.benchmarks.spotGoldUsdOz.toLocaleString()}/oz
                </strong>
              </span>
              <span>|</span>
              <span>
                沪金Au99.99{' '}
                <strong>¥{snapshot.benchmarks.sgeAu9999RmbG.toFixed(2)}/g</strong>
              </span>
              <span>|</span>
              <span>
                COMEX铜{' '}
                <strong className="text-[var(--copper-green)]">
                  ${snapshot.benchmarks.spotCopperUsdTon.toLocaleString()}/t
                </strong>
              </span>
              <span>|</span>
              <span>USDCNY {snapshot.fx.USDCNY?.toFixed(4)}</span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-serif-editorial text-[24px] font-bold text-[var(--ink-primary)]">
                黄金买方估值、A/H 季报选股、地质经济与并购研究总台
              </h1>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                打通全球 SOTP 隐含金价、20 家中资 A/H 季报克金拆解、动态 AISC 边界品位悖论、以及储量悬崖 M&amp;A 与 Royalty 金属流对照。
              </p>
            </div>

            {/* 4-Way Refined Sub-Tab Switcher */}
            <div className="flex flex-wrap border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs">
              {(
                [
                  { key: 'valuation', label: '01 · 全球 SOTP 隐含金价与比价' },
                  { key: 'ahScreener', label: '02 · A/H 季报前瞻与吨金选股' },
                  { key: 'costCurve', label: '03 · 动态 AISC 与边界品位悖论' },
                  { key: 'maRoyalty', label: '04 · 储量悬崖 M&A 与金属流' },
                ] as const
              ).map((t, i) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className={`px-3 py-1.5 font-semibold transition ${
                    i > 0 ? 'border-l border-[var(--border-strong)]' : ''
                  } ${
                    activeTab === t.key
                      ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </header>

        {/* TAB 02: EMBEDDED A/H-SHARE GOLD QUARTERLY EARNINGS & UNIT MCAP SCREENER */}
        {activeTab === 'ahScreener' && (
          <AhGoldEarningsPage
            embedded
            snapshot={snapshot}
            onOpenCompanyProfile={onOpenCompanyProfile}
            onFilterCompanyOnMap={onFilterCompanyOnMap}
          />
        )}

        {/* TAB 04: RESERVE CLIFF M&A MATRIX & ROYALTY STREAMING BENCHMARK */}
        {activeTab === 'maRoyalty' && (
          <div className="pt-5 pb-10">
            <ReserveCliffAndRoyaltyPanel
              snapshot={snapshot}
              royaltyPeers={royaltyPeers}
              onOpenCompanyProfile={onOpenCompanyProfile}
              onSelectMineOnMap={onSelectMineOnMap}
            />
          </div>
        )}

        {/* ====================================================================
            TAB 1: SOTP VALUATION & MARKET-IMPLIED GOLD PRICE MATRIX
            ==================================================================== */}
        {activeTab === 'valuation' && (
          <div className="space-y-6 pt-5">
            {/* Control Strip */}
            <div className="flex flex-wrap items-center justify-between gap-4 border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-[var(--ink-muted)]">市场范围：</span>
                  {(
                    [
                      { key: 'ALL', label: '全球全部' },
                      { key: 'CN', label: 'A/H股中资' },
                      { key: 'GLOBAL', label: '海外上市' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setMarketScope(m.key)}
                      className={`px-2 py-0.5 transition ${
                        marketScope === m.key
                          ? 'bg-[var(--ink-primary)] font-semibold text-[var(--bg-surface)]'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <label className="flex cursor-pointer items-center gap-1.5 text-[var(--ink-primary)]">
                  <input
                    type="checkbox"
                    checked={tieredWacc}
                    onChange={(e) => setTieredWacc(e.target.checked)}
                    className="accent-[var(--ink-primary)]"
                  />
                  <span>启用法域风险分层折现率 (Tier-1 8% / T2 10% / T3 13%，无有效单矿成本及产量样本时用统一 9%)</span>
                </label>

                <label className="flex cursor-pointer items-center gap-1.5 text-[var(--ink-primary)]">
                  <input
                    type="checkbox"
                    checked={onlyPureGold}
                    onChange={(e) => setOnlyPureGold(e.target.checked)}
                    className="accent-[var(--ink-primary)]"
                  />
                  <span>仅看高纯度金企 (自产金毛利 ≥70%)</span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[var(--ink-muted)]">现货基准金价 ($/oz)：</span>
                <input
                  type="number"
                  step={50}
                  value={spotAssumption}
                  onChange={(e) => setSpotAssumption(Number(e.target.value) || 2500)}
                  className="w-20 border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-0.5 text-right font-mono-num font-bold text-[var(--mineral-gold)] outline-none"
                />
              </div>
            </div>

            {/* Quadrant Scatter Chart: AISC vs Market-Implied Gold Price */}
            <ValuationQuadrantChart
              rows={valuationRows.filter((r) => r.isListed)}
              spotGoldUsdOz={spotAssumption}
              hoveredCompany={hoveredCompany}
              onHoverCompany={setHoveredCompany}
              onSelectCompany={onOpenCompanyProfile}
            />

            {/* High-Density Bloomberg Valuation Table */}
            <div className="overflow-x-auto border border-[var(--border-strong)] bg-[var(--bg-surface)]">
              <table className="w-full min-w-[960px] border-collapse text-right text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[10.5px] text-[var(--ink-secondary)]">
                    <th className="px-3.5 py-2 text-left font-semibold">
                      上市矿企 / 代码 ({valuationRows.length})
                    </th>
                    <th className="px-2.5 py-2 font-semibold">最新股价 (1M)</th>
                    <th
                      onClick={() => setValSort('marketCap')}
                      className="cursor-pointer px-2.5 py-2 font-semibold hover:text-[var(--ink-primary)]"
                    >
                      总市值 ($M)
                    </th>
                    <th
                      onClick={() => setValSort('evGold')}
                      className="cursor-pointer px-2.5 py-2 font-semibold hover:text-[var(--ink-primary)]"
                    >
                      黄金业务 EV_Au ($M)
                    </th>
                    <th
                      onClick={() => setValSort('evPerReserve')}
                      className="cursor-pointer px-2.5 py-2 font-semibold hover:text-[var(--ink-primary)]"
                    >
                      EV_Au/储量 ($/oz)
                    </th>
                    <th
                      onClick={() => setValSort('aisc')}
                      className="cursor-pointer px-2.5 py-2 font-semibold hover:text-[var(--ink-primary)]"
                    >
                      参考 AISC
                    </th>
                    <th className="px-2.5 py-2 font-semibold">折现率 WACC</th>
                    <th
                      onClick={() => setValSort('impliedGold')}
                      className="cursor-pointer px-3 py-2 font-bold text-[var(--ink-primary)] underline"
                    >
                      隐含长期金价
                    </th>
                    <th
                      onClick={() => setValSort('discount')}
                      className="cursor-pointer px-3.5 py-2 font-bold text-[var(--ink-primary)]"
                    >
                      安全边际 (vs 现价)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)] font-mono-num text-[11.5px]">
                  {valuationRows.map((row, idx) => {
                    const isCn =
                      row.profile.marketCategory !== 'OVERSEAS' &&
                      row.profile.marketCategory !== 'STATE_UNLISTED';
                    const isHovered = hoveredCompany === row.profile.companyGroup;

                    return (
                      <tr
                        key={row.profile.companyGroup}
                        onMouseEnter={() => setHoveredCompany(row.profile.companyGroup)}
                        onMouseLeave={() => setHoveredCompany(null)}
                        className={`transition ${
                          isHovered
                            ? 'bg-[var(--bg-active)]'
                            : 'hover:bg-[var(--bg-paper)]'
                        }`}
                      >
                        <td className="px-3.5 py-2 text-left font-sans">
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono-num text-[10px] text-[var(--ink-faint)]">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenCompanyProfile(row.profile.companyGroup)
                              }
                              className="font-semibold text-[var(--ink-primary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--mineral-gold)]"
                            >
                              {row.profile.companyGroup}
                            </button>
                            <span
                              className="font-mono-num text-[10px]"
                              style={{ color: isCn ? '#9A742B' : '#2F6655' }}
                            >
                              {row.profile.primaryTicker}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onFilterCompanyOnMap(row.profile.companyGroup)
                              }
                              className="ml-auto text-[10px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                              title="在地图点亮旗下矿山"
                            >
                              [地图]
                            </button>
                          </div>
                        </td>

                        <td className="px-2.5 py-2">
                          {row.isListed && row.quote && row.quote.sharePrice > 0 ? (
                            <div>
                              <span className="text-[var(--ink-primary)]">
                                {row.quote.currency} {row.quote.sharePrice.toFixed(2)}
                              </span>
                              <span
                                className="ml-1.5 text-[10px]"
                                style={{
                                  color:
                                    row.quote.change1mPct >= 0 ? '#2F6655' : '#8F3A2F',
                                }}
                              >
                                {row.quote.change1mPct >= 0 ? '+' : ''}
                                {row.quote.change1mPct.toFixed(1)}%
                              </span>
                            </div>
                          ) : (
                            <span className="font-sans text-[10.5px] text-[var(--ink-muted)]">
                              {row.isListed ? '基准市值' : '未上市国有'}
                            </span>
                          )}
                        </td>

                        <td className="px-2.5 py-2 text-[var(--ink-primary)]">
                          {row.isListed ? row.marketCapUsdM.toLocaleString() : '—'}
                        </td>

                        <td className="px-2.5 py-2 text-[var(--ink-secondary)]">
                          {row.isListed ? (
                            <span>
                              {Math.round(row.evGoldUsdM).toLocaleString()}{' '}
                              <span className="text-[10px] text-[var(--ink-muted)]">
                                ({row.goldPurityPct}%)
                              </span>
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>

                        <td className="px-2.5 py-2 text-[var(--ink-secondary)]">
                          {row.isListed ? `$${row.evPerReserveOz.toLocaleString()}` : '—'}
                        </td>

                        <td className="px-2.5 py-2 font-semibold text-[var(--ink-primary)]">
                          ${row.corpAiscUsdOz.toLocaleString()}
                        </td>

                        <td className="px-2.5 py-2 text-[var(--ink-muted)]">
                          {row.appliedWaccPct.toFixed(1)}%
                        </td>

                        <td className="px-3 py-2 text-sm font-bold text-[var(--ink-primary)]">
                          {row.isListed
                            ? `$${row.impliedGoldUsdOz.toLocaleString()}/oz`
                            : '—'}
                        </td>

                        <td
                          className="px-3.5 py-2 font-bold"
                          style={{
                            color: !row.isListed
                              ? '#7C786E'
                              : row.discountToSpotPct >= 15
                                ? '#2F6655'
                                : row.discountToSpotPct >= 0
                                  ? '#9A742B'
                                  : '#8F3A2F',
                          }}
                        >
                          {row.isListed
                            ? `${row.discountToSpotPct >= 0 ? '+' : ''}${row.discountToSpotPct.toFixed(1)}%`
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Methodology Disclosure */}
            <footer className="border-t border-[var(--border-hairline)] pt-3 text-[10.5px] leading-relaxed text-[var(--ink-muted)]">
              <strong>SOTP 反推公式说明：</strong>黄金业务归属企业价值{' '}
              <span className="font-mono-num">
                EV_Au = (总市值 + 净负债) × 自产矿产金毛利纯度
              </span>
              （有效剥离紫金/自由港的铜业务及恒邦/湖南黄金的外购冶炼与锑业务）。令矿山剩余储量年限（上限 25 年）在折现率 WACC、有效税率 28% 及总部费用率 7% 下的稳态税后经营现金流现值等于{' '}
              <span className="font-mono-num">EV_Au</span>，闭式反解出当前股价计入的长期隐含金价{' '}
              <span className="font-mono-num">P_implied</span>。正的安全边际代表当前市值隐含金价低于现货金价基准。
            </footer>
          </div>
        )}

        {/* ====================================================================
            TAB 2: PARAMETERIZED DYNAMIC GLOBAL AISC COST CURVE GENERATOR
            ==================================================================== */}
        {activeTab === 'costCurve' && (
          <div className="space-y-6 pt-5">
            {/* Quick Macro Scenario Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[var(--ink-primary)]">
                  一键加载宏观压力情景：
                </span>
                {[
                  {
                    label: '滞胀高油价冲击 (油价+40%)',
                    apply: () => {
                      setEnergyShockPct(40);
                      setFxDeprecPct(-5);
                      setCopperShockPct(-10);
                      setMinorShockPct(0);
                      setRoyaltyHikePct(1.5);
                    },
                  },
                  {
                    label: '强美元 + 资源国本币贬值20%',
                    apply: () => {
                      setEnergyShockPct(-10);
                      setFxDeprecPct(20);
                      setCopperShockPct(0);
                      setMinorShockPct(0);
                      setRoyaltyHikePct(0);
                    },
                  },
                  {
                    label: '铜锑大牛市副产抵扣 (铜+35% / 锑+50%)',
                    apply: () => {
                      setEnergyShockPct(5);
                      setFxDeprecPct(0);
                      setCopperShockPct(35);
                      setMinorShockPct(50);
                      setRoyaltyHikePct(0);
                    },
                  },
                  {
                    label: '资源民族主义全面加税 (+3.5% Royalty)',
                    apply: () => {
                      setEnergyShockPct(0);
                      setFxDeprecPct(0);
                      setCopperShockPct(0);
                      setMinorShockPct(0);
                      setRoyaltyHikePct(3.5);
                    },
                  },
                ].map((sc) => (
                  <button
                    key={sc.label}
                    type="button"
                    onClick={sc.apply}
                    className="border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-primary)] transition hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
                  >
                    {sc.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setEnergyShockPct(0);
                  setFxDeprecPct(0);
                  setCopperShockPct(0);
                  setMinorShockPct(0);
                  setRoyaltyHikePct(0);
                }}
                className="text-[11px] font-semibold text-[var(--mineral-gold)] hover:underline"
              >
                重置为静态基准
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_1fr]">
              {/* Left Factor Sliders */}
              <div className="space-y-4 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 text-xs">
                <div className="border-b border-[var(--border-hairline)] pb-2 font-bold text-[var(--ink-primary)]">
                  宏观成本驱动因子调节
                </div>

                <div>
                  <div className="flex justify-between">
                    <span>柴油 / 原油能源价格变动</span>
                    <strong className="font-mono-num">
                      {energyShockPct >= 0 ? '+' : ''}
                      {energyShockPct}%
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={-30}
                    max={50}
                    step={5}
                    value={energyShockPct}
                    onChange={(e) => setEnergyShockPct(Number(e.target.value))}
                    className="atlas-range mt-2 w-full"
                  />
                  <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                    露天矿卡高耗能权重 ~22%，自备水电矿 ~8%
                  </div>
                </div>

                <div>
                  <div className="flex justify-between">
                    <span>产金国本币相对美元贬值</span>
                    <strong className="font-mono-num">
                      {fxDeprecPct >= 0 ? '+' : ''}
                      {fxDeprecPct}%
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={-20}
                    max={25}
                    step={5}
                    value={fxDeprecPct}
                    onChange={(e) => setFxDeprecPct(Number(e.target.value))}
                    className="atlas-range mt-2 w-full"
                  />
                  <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                    澳/加/俄/中/南非本币贬值压低美元计价人力成本
                  </div>
                </div>

                <div>
                  <div className="flex justify-between">
                    <span>伴生铜价变动 (副产抵扣)</span>
                    <strong className="font-mono-num text-[var(--copper-green)]">
                      {copperShockPct >= 0 ? '+' : ''}
                      {copperShockPct}%
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={-30}
                    max={50}
                    step={5}
                    value={copperShockPct}
                    onChange={(e) => setCopperShockPct(Number(e.target.value))}
                    className="atlas-range mt-2 w-full"
                  />
                  <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                    显著影响 Grasberg、Cadia、Boddington、甲玛等斑岩矿
                  </div>
                </div>

                <div>
                  <div className="flex justify-between">
                    <span>伴生锑 / 白银价格变动</span>
                    <strong className="font-mono-num text-[var(--mineral-gold)]">
                      {minorShockPct >= 0 ? '+' : ''}
                      {minorShockPct}%
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={-30}
                    max={60}
                    step={10}
                    value={minorShockPct}
                    onChange={(e) => setMinorShockPct(Number(e.target.value))}
                    className="atlas-range mt-2 w-full"
                  />
                  <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                    仅纳入有独立产量和 AISC 的伴生矿山
                  </div>
                </div>

                <div>
                  <div className="flex justify-between">
                    <span>新兴法域阶梯资源税上调</span>
                    <strong className="font-mono-num text-[var(--iron-rust)]">
                      +{royaltyHikePct.toFixed(1)}%
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={5}
                    step={0.5}
                    value={royaltyHikePct}
                    onChange={(e) => setRoyaltyHikePct(Number(e.target.value))}
                    className="atlas-range mt-2 w-full"
                  />
                  <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                    按现货金价比例增加 Tier-2 / Tier-3 资源国特许权税
                  </div>
                </div>
              </div>

              {/* Right Dynamic Cumulative Cost Curve Chart & Summary */}
              {dynamicCurve.baseSorted.length === 0 ? (
                <p className="py-4 text-xs text-[var(--ink-muted)]">暂无同时披露产量和 AISC 的矿山样本。</p>
              ) : (
              <div className="space-y-4 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
                <div className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] border-b border-[var(--border-strong)] pb-3 sm:grid-cols-4">
                  <div className="pr-3">
                    <div className="text-[10px] text-[var(--ink-muted)]">
                      基准中位成本 (P50)
                    </div>
                    <div className="mt-0.5 font-mono-num text-lg font-bold text-[var(--ink-secondary)]">
                      ${dynamicCurve.baseP50}/oz
                    </div>
                  </div>
                  <div className="px-3">
                    <div className="text-[10px] text-[var(--ink-muted)]">
                      冲击后中位成本 (P50)
                    </div>
                    <div className="mt-0.5 font-mono-num text-lg font-bold text-[var(--ink-primary)]">
                      ${dynamicCurve.shockP50}/oz{' '}
                      <span
                        className="text-xs"
                        style={{
                          color:
                            dynamicCurve.shockP50 - dynamicCurve.baseP50 <= 0
                              ? '#2F6655'
                              : '#8F3A2F',
                        }}
                      >
                        ({dynamicCurve.shockP50 - dynamicCurve.baseP50 >= 0 ? '+' : ''}
                        {dynamicCurve.shockP50 - dynamicCurve.baseP50})
                      </span>
                    </div>
                  </div>
                  <div className="px-3">
                    <div className="text-[10px] text-[var(--ink-muted)]">
                      基准 90 分位支撑线 (P90)
                    </div>
                    <div className="mt-0.5 font-mono-num text-lg font-bold text-[var(--ink-secondary)]">
                      ${dynamicCurve.baseP90}/oz
                    </div>
                  </div>
                  <div className="pl-3">
                    <div className="text-[10px] text-[var(--ink-muted)]">
                      冲击后 P90 边际地板
                    </div>
                    <div className="mt-0.5 font-mono-num text-lg font-bold text-[var(--mineral-gold)]">
                      ${dynamicCurve.shockP90}/oz{' '}
                      <span
                        className="text-xs"
                        style={{
                          color:
                            dynamicCurve.shockP90 - dynamicCurve.baseP90 <= 0
                              ? '#2F6655'
                              : '#8F3A2F',
                        }}
                      >
                        ({dynamicCurve.shockP90 - dynamicCurve.baseP90 >= 0 ? '+' : ''}
                        {dynamicCurve.shockP90 - dynamicCurve.baseP90})
                      </span>
                    </div>
                  </div>
                </div>

                <DynamicCurveSvg result={dynamicCurve} />

                {/* Top Movers Table */}
                <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-hairline)] pt-3 text-[11px] sm:grid-cols-2">
                  <div>
                    <div className="mb-1 font-bold text-[var(--copper-green)]">
                      成本下移最显著矿山 (受益最大)
                    </div>
                    {dynamicCurve.biggestDrops.map((d) => (
                      <div
                        key={d.mine.id}
                        className="flex justify-between border-b border-[var(--border-hairline)] py-1"
                      >
                        <span>
                          {d.mine.nameCn}{' '}
                          <span className="text-[10px] text-[var(--ink-muted)]">
                            ({d.mine.countryCn})
                          </span>
                        </span>
                        <span className="font-mono-num font-semibold text-[var(--copper-green)]">
                          ${d.baseAisc} → ${d.dynamicAisc} ({d.deltaAisc >= 0 ? '+' : ''}
                          {d.deltaAisc})
                        </span>
                      </div>
                    ))}
                  </div>

                  <div>
                    <div className="mb-1 font-bold text-[var(--iron-rust)]">
                      成本抬升最显著矿山 (承压最大)
                    </div>
                    {dynamicCurve.biggestHikes.map((d) => (
                      <div
                        key={d.mine.id}
                        className="flex justify-between border-b border-[var(--border-hairline)] py-1"
                      >
                        <span>
                          {d.mine.nameCn}{' '}
                          <span className="text-[10px] text-[var(--ink-muted)]">
                            ({d.mine.countryCn})
                          </span>
                        </span>
                        <span className="font-mono-num font-semibold text-[var(--iron-rust)]">
                          ${d.baseAisc} → ${d.dynamicAisc} ({d.deltaAisc >= 0 ? '+' : ''}
                          {d.deltaAisc})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              )}
            </div>

            {/* Cut-off Grade Paradox Simulator & Log-Log Grade-Tonnage Diagram */}
            <div className="mt-6">
              <CutoffGradeAndGeologyPanel
                spotGoldUsdOz={snapshot.benchmarks.spotGoldUsdOz}
                onSelectMineOnMap={onSelectMineOnMap}
              />
            </div>
          </div>
        )}

        {/* ====================================================================
            ANALYST DESK CALCULATORS (APPENDED UNDER TAB 01 VALUATION FOR SEAMLESS ACCESS)
            ==================================================================== */}
        {activeTab === 'valuation' && (
          <div className="grid grid-cols-1 gap-6 pt-6 pb-10 lg:grid-cols-2">
            {/* Left Calculator: Domestic RMB/g to International AISC ($/oz) Bridge */}
            <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 text-xs">
              <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
                TOOL 01 · ACCOUNTING COST BRIDGE
              </div>
              <h2 className="font-serif-editorial mt-0.5 text-base font-bold text-[var(--ink-primary)]">
                中资年报「克金销售成本 (元/克)」↔ 国际标准「AISC ($/oz)」桥接器
              </h2>
              <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">
                解决跨 A/H/美股对比的核心痛点：剔除非付现折旧摊销，补齐维持性资本开支（井巷开拓/设备更新）与总部管理费分摊。
              </p>

              {/* Presets */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-y border-[var(--border-hairline)] py-2">
                <span className="text-[10.5px] text-[var(--ink-muted)]">快速代入参考：</span>
                {[
                  { label: '山金国际 (~¥178/g)', cost: 178, dda: 28, sus: 38, ga: 14 },
                  { label: '紫金矿业 (~¥232/g)', cost: 232, dda: 35, sus: 48, ga: 16 },
                  { label: '招金矿业 (~¥238/g)', cost: 238, dda: 36, sus: 54, ga: 19 },
                  { label: '山东黄金 (~¥258/g)', cost: 258, dda: 40, sus: 62, ga: 22 },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setCnUnitCostRmbG(p.cost);
                      setDdaDeductRmbG(p.dda);
                      setSustainingCapexRmbG(p.sus);
                      setCorpGaRmbG(p.ga);
                    }}
                    className="border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-0.5 text-[10.5px] hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="mt-3 space-y-2.5">
                {[
                  {
                    label: '1. 国内年报披露克金销售成本 (元/克)',
                    val: cnUnitCostRmbG,
                    set: setCnUnitCostRmbG,
                  },
                  {
                    label: '2. 汇率假设 USD/CNY',
                    val: fxUsdCny,
                    set: setFxUsdCny,
                    step: 0.05,
                  },
                  {
                    label: '3. 减：年报成本中已含折旧摊销 D&A (元/克)',
                    val: ddaDeductRmbG,
                    set: setDdaDeductRmbG,
                  },
                  {
                    label: '4. 加：资源税及精炼运输补差 (元/克)',
                    val: reclamationTaxRmbG,
                    set: setReclamationTaxRmbG,
                  },
                  {
                    label: '5. 加：维持性资本开支 Sustaining CapEx (元/克)',
                    val: sustainingCapexRmbG,
                    set: setSustainingCapexRmbG,
                  },
                  {
                    label: '6. 加：集团总部管理费与股权激励分摊 (元/克)',
                    val: corpGaRmbG,
                    set: setCorpGaRmbG,
                  },
                ].map((field) => (
                  <div
                    key={field.label}
                    className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-1.5"
                  >
                    <span className="text-[var(--ink-secondary)]">{field.label}</span>
                    <input
                      type="number"
                      step={field.step ?? 2}
                      value={field.val}
                      onChange={(e) => field.set(Number(e.target.value) || 0)}
                      className="w-24 border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-0.5 text-right font-mono-num font-semibold text-[var(--ink-primary)] outline-none"
                    />
                  </div>
                ))}
              </div>

              {/* Bridge Output Box */}
              <div className="mt-4 grid grid-cols-3 divide-x divide-[var(--border-strong)] border border-[var(--ink-primary)] bg-[var(--bg-paper)] p-3 text-center">
                <div>
                  <div className="text-[10px] text-[var(--ink-muted)]">简单汇率直折(失真)</div>
                  <div className="mt-1 font-mono-num text-base font-bold text-[var(--ink-muted)]">
                    ${Math.round(rawBookUsdOz)}/oz
                  </div>
                  <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                    ¥{cnUnitCostRmbG}/g
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--ink-muted)]">等效国际 C1 现金成本</div>
                  <div className="mt-1 font-mono-num text-base font-bold text-[var(--copper-green)]">
                    ${Math.round(c1EquivUsdOz)}/oz
                  </div>
                  <div className="font-mono-num text-[10px] text-[var(--ink-secondary)]">
                    ¥{c1EquivRmbG.toFixed(0)}/g
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold text-[var(--ink-primary)]">
                    等效国际标准 AISC
                  </div>
                  <div className="mt-1 font-mono-num text-lg font-bold text-[var(--mineral-gold)]">
                    ${Math.round(aiscEquivUsdOz)}/oz
                  </div>
                  <div className="font-mono-num text-[10px] text-[var(--ink-secondary)]">
                    ¥{aiscEquivRmbG.toFixed(0)}/g
                  </div>
                </div>
              </div>
            </div>

            {/* Right Calculator: Cross-Market Arbitrage & Import Parity (Gold & Copper) */}
            <div className="space-y-5 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 text-xs">
              <div>
                <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
                  TOOL 02 · CROSS-BORDER SPREAD &amp; IMPORT PARITY
                </div>
                <h2 className="font-serif-editorial mt-0.5 text-base font-bold text-[var(--ink-primary)]">
                  沪伦金内外盘溢价 &amp; 精炼铜进口盈亏速算器
                </h2>
                <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">
                  默认自动载入最新行情快照，剥离汇率变动后直观监测国内实物供需松紧与进口配额溢价。
                </p>
              </div>

              {/* Gold Spread Section */}
              <div className="border-t border-[var(--border-strong)] pt-3">
                <div className="mb-2 font-bold text-[var(--ink-primary)]">
                  A. 黄金内外盘溢价（SGE Au99.99 vs 伦敦金/COMEX）
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--ink-muted)]">
                      上金所 Au99.99 (元/克)
                    </span>
                    <input
                      type="number"
                      step={1}
                      value={sgeInputRmbG}
                      onChange={(e) => setSgeInputRmbG(Number(e.target.value) || 0)}
                      className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-1 font-mono-num font-bold outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--ink-muted)]">
                      国际现货金价 ($/oz)
                    </span>
                    <input
                      type="number"
                      step={5}
                      value={lbmaInputUsdOz}
                      onChange={(e) => setLbmaInputUsdOz(Number(e.target.value) || 0)}
                      className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-1 font-mono-num font-bold outline-none"
                    />
                  </label>
                </div>

                <div className="mt-3 flex items-center justify-between border border-[var(--border-hairline)] bg-[var(--bg-paper)] px-3.5 py-2.5">
                  <div>
                    <div className="text-[10.5px] text-[var(--ink-muted)]">
                      汇率平价折算理论沪金：¥{parityRmbG.toFixed(2)}/g
                    </div>
                    <div className="mt-0.5 font-mono-num text-sm font-bold text-[var(--ink-primary)]">
                      沪伦金内外盘价差：{' '}
                      <span
                        style={{
                          color: goldSpreadUsdOz >= 0 ? '#2F6655' : '#8F3A2F',
                        }}
                      >
                        {goldSpreadUsdOz >= 0 ? '+' : ''}
                        ${goldSpreadUsdOz.toFixed(1)}/oz ({goldSpreadRmbG >= 0 ? '+' : ''}
                        ¥{goldSpreadRmbG.toFixed(2)}/g)
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Copper Import Parity Section */}
              <div className="border-t border-[var(--border-strong)] pt-3">
                <div className="mb-2 font-bold text-[var(--ink-primary)]">
                  B. 电解铜沪伦比值与一般贸易进口盈亏 (含 13% 增值税)
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--ink-muted)]">
                      外盘铜价 ($/t)
                    </span>
                    <input
                      type="number"
                      step={50}
                      value={lmeCuUsdTon}
                      onChange={(e) => setLmeCuUsdTon(Number(e.target.value) || 0)}
                      className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-1 font-mono-num font-bold outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--ink-muted)]">
                      沪铜含税价 (¥/t)
                    </span>
                    <input
                      type="number"
                      step={200}
                      value={shfeCuRmbTon}
                      onChange={(e) => setShfeCuRmbTon(Number(e.target.value) || 0)}
                      className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-1 font-mono-num font-bold outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--ink-muted)]">
                      洋山铜溢价 ($/t)
                    </span>
                    <input
                      type="number"
                      step={5}
                      value={yangshanPremiumUsd}
                      onChange={(e) => setYangshanPremiumUsd(Number(e.target.value) || 0)}
                      className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-1 font-mono-num font-bold outline-none"
                    />
                  </label>
                </div>

                <div className="mt-3 flex items-center justify-between border border-[var(--border-hairline)] bg-[var(--bg-paper)] px-3.5 py-2.5">
                  <div>
                    <div className="text-[10.5px] text-[var(--ink-muted)]">
                      实时沪伦比值：<strong className="font-mono-num">{shfeLmeRatio.toFixed(2)}</strong> · 进口完税成本 ≈ ¥
                      {Math.round(cuLandedCostRmb).toLocaleString()}/t
                    </div>
                    <div className="mt-0.5 font-mono-num text-sm font-bold">
                      现货进口盈亏：{' '}
                      <span
                        style={{
                          color: cuImportPnLRmb >= 0 ? '#2F6655' : '#8F3A2F',
                        }}
                      >
                        {cuImportPnLRmb >= 0 ? '+盈利 ' : '亏损 '}¥
                        {Math.round(cuImportPnLRmb).toLocaleString()} /吨
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   Helper SVG Component 1: Quadrant Scatter Plot (AISC vs Implied Gold Price)
   ============================================================================ */
function ValuationQuadrantChart({
  rows,
  spotGoldUsdOz,
  hoveredCompany,
  onHoverCompany,
  onSelectCompany,
}: {
  rows: CompanyValuationRow[];
  spotGoldUsdOz: number;
  hoveredCompany: string | null;
  onHoverCompany: (grp: string | null) => void;
  onSelectCompany: (grp: string) => void;
}) {
  if (rows.length === 0) return null;

  const width = 1080;
  const height = 270;
  const padL = 56;
  const padR = 26;
  const padT = 22;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xMin = 500;
  const xMax = 1650;
  const maxImplied = Math.min(
    spotGoldUsdOz * 1.65,
    Math.max(...rows.map((r) => r.impliedGoldUsdOz), spotGoldUsdOz * 1.15)
  );
  const yMin = 1000;
  const yMax = Math.ceil(maxImplied / 500) * 500;

  const xScale = (aisc: number) =>
    padL + Math.min(1, Math.max(0, (aisc - xMin) / (xMax - xMin))) * plotW;
  const yScale = (price: number) =>
    padT +
    plotH -
    Math.min(1, Math.max(0, (price - yMin) / Math.max(1, yMax - yMin))) * plotH;

  const spotY = yScale(spotGoldUsdOz);
  const midX = xScale(1250);

  return (
    <div className="overflow-x-auto border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <span className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
            VALUATION QUADRANT · AISC COST vs. MARKET-IMPLIED GOLD PRICE
          </span>
          <h3 className="font-serif-editorial text-sm font-bold text-[var(--ink-primary)]">
            全球上市矿企「单位成本 vs 市值隐含长期金价」四象限分布图（点击圆点打开公司档案）
          </h3>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#9A742B]" />
            <span>A/H股中资上市</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#2F6655]" />
            <span>海外上市矿企</span>
          </span>
          <span className="text-[var(--ink-muted)]">圆点面积 = 年矿产金规模</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[740px]">
        {/* Optimal Quadrant Shading (Low AISC < $1250 & Implied Gold < Spot) */}
        <rect
          x={padL}
          y={spotY}
          width={Math.max(0, midX - padL)}
          height={Math.max(0, padT + plotH - spotY)}
          fill="#E2ECE8"
          fillOpacity="0.45"
        />
        <text
          x={padL + 10}
          y={padT + plotH - 10}
          fill="#2F6655"
          fontSize="10"
          fontWeight="700"
        >
          黄金配置象限：低成本 (&lt;$1,250) + 隐含金价低于现货基准
        </text>

        {/* Gridlines */}
        {[600, 800, 1000, 1200, 1400, 1600].map((xt) => {
          const x = xScale(xt);
          return (
            <g key={xt}>
              <line
                x1={x}
                x2={x}
                y1={padT}
                y2={padT + plotH}
                stroke="#DED7C9"
                strokeWidth="0.75"
                strokeDasharray="2 2"
              />
              <text
                x={x}
                y={height - 10}
                textAnchor="middle"
                fill="#7C786E"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                AISC ${xt}
              </text>
            </g>
          );
        })}

        {[1500, 2500, 3500, 4500, 5500]
          .filter((yt) => yt >= yMin && yt <= yMax)
          .map((yt) => {
            const y = yScale(yt);
            return (
              <g key={yt}>
                <line
                  x1={padL}
                  x2={width - padR}
                  y1={y}
                  y2={y}
                  stroke="#DED7C9"
                  strokeWidth="0.75"
                  strokeDasharray="2 2"
                />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  fill="#7C786E"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  ${yt}
                </text>
              </g>
            );
          })}

        {/* Spot Gold Reference Line */}
        <line
          x1={padL}
          x2={width - padR}
          y1={spotY}
          y2={spotY}
          stroke="#8F3A2F"
          strokeWidth="1.3"
          strokeDasharray="5 3"
        />
        <text
          x={width - padR - 4}
          y={spotY - 5}
          textAnchor="end"
          fill="#8F3A2F"
          fontSize="10"
          fontWeight="700"
          fontFamily="JetBrains Mono, monospace"
        >
          当前现货基准 ${spotGoldUsdOz.toLocaleString()}/oz
        </text>

        {/* Vertical Mid-Cost Divider */}
        <line
          x1={midX}
          x2={midX}
          y1={padT}
          y2={padT + plotH}
          stroke="#B9B0A0"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        {/* Company Points */}
        {rows.map((r) => {
          const cx = xScale(r.corpAiscUsdOz);
          const cy = yScale(r.impliedGoldUsdOz);
          const radius = Math.max(4.5, Math.min(16, Math.sqrt(r.corpMinedTonnes) * 1.15));
          const isCn = r.profile.marketCategory !== 'OVERSEAS';
          const isHov = hoveredCompany === r.profile.companyGroup;
          const showLabel = r.corpMinedTonnes >= 15 || isHov;

          return (
            <g
              key={r.profile.companyGroup}
              onMouseEnter={() => onHoverCompany(r.profile.companyGroup)}
              onMouseLeave={() => onHoverCompany(null)}
              onClick={() => onSelectCompany(r.profile.companyGroup)}
              className="cursor-pointer"
            >
              <circle
                cx={cx}
                cy={cy}
                r={isHov ? radius + 2.5 : radius}
                fill={isCn ? '#9A742B' : '#2F6655'}
                fillOpacity={isHov ? 1 : 0.78}
                stroke="#1A1A18"
                strokeWidth={isHov ? 1.8 : 0.9}
              />
              {showLabel && (
                <text
                  x={cx}
                  y={cy - radius - 4}
                  textAnchor="middle"
                  fill="#1A1A18"
                  fontSize={isHov ? '10.5' : '9.5'}
                  fontWeight={isHov ? '700' : '600'}
                >
                  {r.profile.companyGroup}
                  {isHov ? ` ($${r.impliedGoldUsdOz})` : ''}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ============================================================================
   Helper SVG Component 2: Dual Baseline vs Shocked Cumulative Cost Curve
   ============================================================================ */
function DynamicCurveSvg({
  result,
}: {
  result: ReturnType<typeof computeDynamicCostCurve>;
}) {
  const width = 760;
  const height = 240;
  const padL = 48;
  const padR = 16;
  const padT = 18;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const yMax = 2000;
  const totalT = Math.max(1, result.totalOutputTonnes);
  const xScale = (t: number) => padL + (t / totalT) * plotW;
  const yScale = (aisc: number) =>
    padT + plotH - (Math.min(yMax, Math.max(0, aisc)) / yMax) * plotH;

  const buildPath = (segs: { xStart: number; xEnd: number; aisc: number }[]) =>
    segs
      .map(
        (s, i) =>
          `${i === 0 ? 'M' : 'L'} ${xScale(s.xStart).toFixed(1)} ${yScale(s.aisc).toFixed(1)} L ${xScale(s.xEnd).toFixed(1)} ${yScale(s.aisc).toFixed(1)}`
      )
      .join(' ');

  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-[11px]">
        <span className="font-semibold text-[var(--ink-primary)]">
          全球在库样本累计产金成本曲线位移对比 (100% 口径 · 共 {Math.round(totalT)} 吨)
        </span>
        <div className="flex items-center gap-4 text-[10.5px]">
          <span className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]">
            <span className="inline-block w-4 border-t border-dashed border-[#4D4B45]" />
            <span>基准静态成本曲线</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--copper-green)]">
            <span className="inline-block h-0.5 w-4 bg-[#2F6655]" />
            <span>宏观冲击后动态成本曲线</span>
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full">
        {[0, 500, 1000, 1500, 2000].map((yt) => {
          const y = yScale(yt);
          return (
            <g key={yt}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="#DED7C9"
                strokeWidth="0.75"
                strokeDasharray={yt === 0 ? undefined : '2 2'}
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fill="#7C786E"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                ${yt}
              </text>
            </g>
          );
        })}

        {[0.25, 0.5, 0.75, 0.9].map((q) => {
          const x = xScale(totalT * q);
          return (
            <g key={q}>
              <line
                x1={x}
                x2={x}
                y1={padT}
                y2={padT + plotH}
                stroke={q === 0.9 ? '#9A742B' : '#DED7C9'}
                strokeWidth={q === 0.9 ? 1 : 0.75}
                strokeDasharray="3 2"
              />
              <text
                x={x}
                y={height - 8}
                textAnchor="middle"
                fill={q === 0.9 ? '#9A742B' : '#7C786E'}
                fontSize="9"
                fontWeight={q === 0.9 ? '700' : '400'}
                fontFamily="JetBrains Mono, monospace"
              >
                P{q * 100} ({Math.round(totalT * q)}t)
              </text>
            </g>
          );
        })}

        {/* Shocked area fill */}
        {result.shockSorted.map((seg) => {
          const x = xScale(seg.xStart);
          const w = Math.max(0.6, xScale(seg.xEnd) - x);
          const y = yScale(seg.aisc);
          return (
            <rect
              key={seg.mine.id}
              x={x}
              y={y}
              width={w}
              height={padT + plotH - y}
              fill="#2F6655"
              fillOpacity="0.16"
            />
          );
        })}

        {/* Baseline Dashed Step Path */}
        <path
          d={buildPath(result.baseSorted)}
          fill="none"
          stroke="#4D4B45"
          strokeWidth="1.3"
          strokeDasharray="4 3"
        />

        {/* Shocked Solid Step Path */}
        <path
          d={buildPath(result.shockSorted)}
          fill="none"
          stroke="#2F6655"
          strokeWidth="1.8"
        />
      </svg>
    </div>
  );
}
