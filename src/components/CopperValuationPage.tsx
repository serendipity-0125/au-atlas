import { useEffect, useMemo, useState } from 'react';
import type { MarketSnapshot } from '../types/market';
import type { NormalizedMarketSnapshot } from '../utils/marketQuality';
import { partitionByEligibility, translateQualityReason } from '../utils/marketQuality';
import { COPPER_MINES } from '../data/copperMines';
import { serializeCsvWithBom, triggerCsvDownload } from '../utils/assetAccounting';
import {
  computeCopperCompanyValuationRows,
  computeCopperSmelterEconomics,
  LB_PER_TONNE,
  simulateDynamicCopperCostCurve,
  type CopperCompanyValuationRow,
} from '../utils/copperValuationEngine';

interface CopperValuationPageProps {
  snapshot: MarketSnapshot | null;
  normalized?: NormalizedMarketSnapshot | null;
  isDemoMode?: boolean;
  snapshotError?: string | null;
  onRetrySnapshot?: () => void;
  onEnterDemoMode?: () => void;
  onOpenCompanyProfile: (companyGroup: string) => void;
  onFilterCompanyOnMap: (companyGroup: string) => void;
}

type SubTab = 'sotp' | 'curve' | 'smelter';
type SortKey =
  | 'impliedAsc'
  | 'discountDesc'
  | 'evResAsc'
  | 'evOutAsc'
  | 'mcapDesc'
  | 'minedDesc'
  | 'c1Asc';

export function CopperValuationPage({
  snapshot,
  normalized,
  isDemoMode = false,
  snapshotError = null,
  onRetrySnapshot,
  onEnterDemoMode,
  onOpenCompanyProfile,
  onFilterCompanyOnMap,
}: CopperValuationPageProps) {
  const [subTab, setSubTab] = useState<SubTab>('sotp');

  // --- Tab 1: Implied Copper Price State (Round 3 Fix 2: default 'snapshot' benchmark gating!) ---
  const [spotCopperUsdTon, setSpotCopperUsdTon] = useState<number>(
    normalized?.benchmarks.copperFuturesProxyTon.value ??
      snapshot?.benchmarks.spotCopperUsdTon ??
      11945
  );
  const [benchmarkMode, setBenchmarkMode] = useState<'snapshot' | 'manual'>('snapshot');
  const [useTieredWacc, setUseTieredWacc] = useState<boolean>(true);
  const [uniformWaccPct, setUniformWaccPct] = useState<number>(9.5);
  const [taxRatePct, setTaxRatePct] = useState<number>(28);
  const [gaPct, setGaPct] = useState<number>(4);
  const [onlyHighPurity, setOnlyHighPurity] = useState<boolean>(false);
  const [includeScenarioSamples, setIncludeScenarioSamples] = useState<boolean>(false);
  const [sortKey, setSortKey] = useState<SortKey>('impliedAsc');
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);

  useEffect(() => {
    const liveCu = normalized?.benchmarks.copperFuturesProxyTon.value;
    if (liveCu && liveCu > 0 && benchmarkMode === 'snapshot') {
      setSpotCopperUsdTon(liveCu);
    }
  }, [normalized?.benchmarks.copperFuturesProxyTon.value, benchmarkMode]);

  const copperBenchmarkReliable =
    benchmarkMode === 'manual' || Boolean(normalized?.benchmarks.copperBenchmarkFresh);

  useEffect(() => {
    if (!copperBenchmarkReliable && sortKey === 'discountDesc') {
      setSortKey('impliedAsc');
    }
  }, [copperBenchmarkReliable, sortKey]);

  const valuationPartition = useMemo(() => {
    const source = normalized ?? snapshot;
    if (!source) {
      return { eligibleRows: [] as CopperCompanyValuationRow[], scenarioRows: [] as CopperCompanyValuationRow[], excludedRows: [] as CopperCompanyValuationRow[], reasonCounts: {} as Record<string, number> };
    }
    const raw = computeCopperCompanyValuationRows(source, {
      referenceCopperUsdTon: spotCopperUsdTon,
      useJurisdictionTieredWacc: useTieredWacc,
      uniformWaccPct,
      effectiveTaxRatePct: taxRatePct,
      corporateOverheadPct: gaPct,
      onlyHighPurityCopperMiners: onlyHighPurity,
      benchmarkSource: benchmarkMode,
    });
    return partitionByEligibility(raw);
  }, [
    normalized,
    snapshot,
    spotCopperUsdTon,
    benchmarkMode,
    useTieredWacc,
    uniformWaccPct,
    taxRatePct,
    gaPct,
    onlyHighPurity,
  ]);

  const activePoolRows = useMemo(
    () =>
      includeScenarioSamples
        ? [...valuationPartition.eligibleRows, ...valuationPartition.scenarioRows]
        : valuationPartition.eligibleRows,
    [valuationPartition, includeScenarioSamples]
  );

  const valuationRows = useMemo(() => {
    const listed = [...activePoolRows];
    listed.sort((a, b) => {
      switch (sortKey) {
        case 'impliedAsc':
          return (a.impliedCopperUsdTonExact ?? 9e9) - (b.impliedCopperUsdTonExact ?? 9e9);
        case 'discountDesc':
          return (a.deviationPct ?? 9e9) - (b.deviationPct ?? 9e9);
        case 'evResAsc':
          return (a.evPerReserveTon ?? 9e9) - (b.evPerReserveTon ?? 9e9);
        case 'evOutAsc':
          return (a.evPerOutputTon ?? 9e9) - (b.evPerOutputTon ?? 9e9);
        case 'mcapDesc':
          return (b.marketCapUsdM ?? -1) - (a.marketCapUsdM ?? -1);
        case 'minedDesc':
          return b.corpMinedKt - a.corpMinedKt;
        case 'c1Asc':
          return a.corpC1UsdLb - b.corpC1UsdLb;
      }
    });
    return listed;
  }, [activePoolRows, sortKey]);

  const listedRows = activePoolRows;

  const handleExportCopperCsv = () => {
    const headers = [
      '公司名称',
      '代码',
      '准入分层',
      '总市值(百万美元)',
      '矿铜纯度(%)',
      '分配至铜EV(百万美元)',
      '自产铜(万吨)',
      '净C1(USD/lb)',
      'WACC(%)',
      '隐含长期铜价(USD/t)',
      '基准来源模式',
      '比较基准铜价(USD/t)',
      '相对基准偏离(%)',
      '快照时点(UTC)',
      '降级或隔离原因',
    ];
    const rowsData = valuationRows.map((r) => [
      r.profile.companyGroup,
      r.profile.primaryTicker,
      r.quality.eligibility,
      r.marketCapUsdM !== null ? Number(r.marketCapUsdM.toFixed(1)) : null,
      r.copperPurityPct,
      r.evCopperUsdM !== null ? Number(r.evCopperUsdM.toFixed(1)) : null,
      Number((r.corpMinedKt / 10).toFixed(2)),
      r.corpC1UsdLb,
      r.appliedWaccPct,
      r.impliedCopperUsdTon,
      benchmarkMode === 'manual'
        ? '手动情景基准'
        : copperBenchmarkReliable
          ? '快照基准(已核)'
          : '快照基准(未核已暂停)',
      copperBenchmarkReliable ? spotCopperUsdTon : null,
      r.deviationPct,
      normalized?.snapshotAtUtc ?? snapshot?.snapshotAtUtc ?? '',
      r.quality.reasons.map(translateQualityReason).join('；'),
    ]);
    triggerCsvDownload(
      `cu-atlas-comparable-${normalized?.snapshotDate ?? 'snapshot'}.csv`,
      serializeCsvWithBom(headers, rowsData)
    );
  };

  const medianImpliedTon = useMemo(() => {
    const vals = listedRows
      .map((r) => r.impliedCopperUsdTon)
      .filter((v): v is number => v !== null)
      .sort((a, b) => a - b);
    if (vals.length === 0) return 0;
    return vals[Math.floor(vals.length / 2)];
  }, [listedRows]);

  // --- Tab 2: Dynamic Copper C1 Curve State ---
  const [powerShockPct, setPowerShockPct] = useState<number>(0);
  const [fxShockPct, setFxShockPct] = useState<number>(0);
  const [byProductShockPct, setByProductShockPct] = useState<number>(0);
  const [tcRcDeltaDmt, setTcRcDeltaDmt] = useState<number>(0);

  const curveSim = useMemo(
    () =>
      simulateDynamicCopperCostCurve(COPPER_MINES, {
        powerEnergyChangePct: powerShockPct,
        producerFxChangePct: fxShockPct,
        byProductPriceChangePct: byProductShockPct,
        tcRcDeltaUsdDmt: tcRcDeltaDmt,
      }),
    [powerShockPct, fxShockPct, byProductShockPct, tcRcDeltaDmt]
  );

  // --- Tab 3: Unit-Verified Smelter TC/RC Sandbox + Decoupled Import Scenario ---
  const fxUsdCny = snapshot?.fx.USDCNY || 6.71;
  const [spotTcUsdDmt, setSpotTcUsdDmt] = useState<number>(6);
  const [acidRmbTon, setAcidRmbTon] = useState<number>(480);
  const [freeMetalRmb, setFreeMetalRmb] = useState<number>(1180);
  const [smeltOpCostRmb, setSmeltOpCostRmb] = useState<number>(2520);

  const smelterEcon = computeCopperSmelterEconomics({
    tcUsdPerDmt: spotTcUsdDmt,
    rcCentsPerLb: spotTcUsdDmt / 10,
    concentrateGradePct: 26,
    payableRecoveryPct: 96.5,
    sulfuricAcidRmbPerTon: acidRmbTon,
    acidYieldTonPerTonCu: 3.5,
    freeMetalRmbPerTonCu: freeMetalRmb,
    smeltOpCostRmbPerTonCu: smeltOpCostRmb,
    cnyPerUsd: fxUsdCny,
  });
  const tcRcRevRmb = Math.round(smelterEcon?.tcRcTotalRmbPerTonCu ?? 0);
  const acidRevRmb = Math.round(smelterEcon?.acidRevenueRmbPerTonCu ?? 0);
  const netSmelterMarginRmb = Math.round(smelterEcon?.netCashMarginRmbPerTonCu ?? 0);

  // Strictly Decoupled Copper Import Scenario (NO auto-fabricating SHFE from COMEX * FX * 1.13!)
  const [lmeCopperUsd, setLmeCopperUsd] = useState<number>(spotCopperUsdTon);
  const [yangshanPremiumUsd, setYangshanPremiumUsd] = useState<number>(58);
  const [shfeCopperInputStr, setShfeCopperInputStr] = useState<string>('');
  const [customFxCny, setCustomFxCny] = useState<number>(
    Number(fxUsdCny.toFixed(2))
  );
  const importLandedCostRmb = Math.round(
    (lmeCopperUsd + yangshanPremiumUsd) * customFxCny * 1.13 + 150
  );
  const hasUserShfeCopper =
    shfeCopperInputStr.trim() !== '' && Number(shfeCopperInputStr) > 0;
  const importArbRmb = hasUserShfeCopper
    ? Number(shfeCopperInputStr) - importLandedCostRmb
    : null;

  // Domestic RMB/t Cu -> International WoodMac C1 & AISC ($/lb) Bridge
  const [domDirectCostRmbTon, setDomDirectCostRmbTon] = useState<number>(22800);
  const [domTcRcFreightRmbTon, setDomTcRcFreightRmbTon] = useState<number>(3600);
  const [domByProductCreditRmbTon, setDomByProductCreditRmbTon] =
    useState<number>(5800);
  const [domRoyaltyAdminRmbTon, setDomRoyaltyAdminRmbTon] =
    useState<number>(2900);
  const [domSustainingCapexRmbTon, setDomSustainingCapexRmbTon] =
    useState<number>(3400);

  const bridgedC1RmbTon =
    domDirectCostRmbTon + domTcRcFreightRmbTon - domByProductCreditRmbTon;
  const bridgedAiscRmbTon =
    bridgedC1RmbTon + domRoyaltyAdminRmbTon + domSustainingCapexRmbTon;
  const bridgedC1UsdLb = bridgedC1RmbTon / customFxCny / LB_PER_TONNE;
  const bridgedAiscUsdLb = bridgedAiscRmbTon / customFxCny / LB_PER_TONNE;

  return (
    <main className="min-h-[calc(100vh-54px)] bg-[var(--atlas-paper)] text-[var(--atlas-text)]">
      {/* Sub-Navigation Bar */}
      <div className="border-b border-[var(--atlas-line)] bg-[var(--atlas-paper)] px-[clamp(16px,4vw,64px)] py-2.5">
        <div className="mx-auto flex max-w-[1540px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 border border-[var(--atlas-line)] bg-white p-0.5 text-xs">
            {(
              [
                { key: 'sotp', label: '铜企公司比较（毛利分摊反推）' },
                { key: 'curve', label: '铜矿动态 C1 成本曲线' },
                { key: 'smelter', label: '冶炼 TC/RC 与铜进口成本情景' },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setSubTab(t.key)}
                className={`px-3 py-1.5 font-semibold transition ${
                  subTab === t.key
                    ? 'bg-[var(--atlas-ink)] text-white'
                    : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="font-mono-num text-[11px] text-[var(--atlas-muted)]">
            {isDemoMode ? '历史样例 2026.12.19 UTC · ' : `快照 ${snapshot?.snapshotDate ?? '未就绪'} · `}
            COMEX 铜代理 HG=F{' '}
            <strong className="text-[var(--copper-green)]">
              ${spotCopperUsdTon.toLocaleString()}/t ($
              {(spotCopperUsdTon / LB_PER_TONNE).toFixed(2)}/lb)
            </strong>{' '}
            · 正式可排名 {valuationPartition.eligibleRows.length} 家
            {valuationPartition.scenarioRows.length > 0 &&
              ` · 研究样本层 ${valuationPartition.scenarioRows.length} 家`}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1540px] px-[clamp(16px,4vw,64px)] py-6">
        {snapshot &&
          subTab === 'sotp' &&
          valuationPartition.eligibleRows.length === 0 &&
          valuationPartition.scenarioRows.length > 0 &&
          !includeScenarioSamples && (
            <div
              role="status"
              className="mb-5 border-l-2 border-[var(--atlas-exception)] bg-[#efe8dc] p-4 text-xs text-[#76402e]"
            >
              <div className="font-bold">
                正式已核可排名铜企：0 家（共 {valuationPartition.scenarioRows.length} 家因缺少单股观测时间 / 快照超期 / 股本报告期未核降入研究样本层）
              </div>
              <button
                type="button"
                onClick={() => setIncludeScenarioSamples(true)}
                className="mt-2 border border-[#76402e] bg-[#76402e] px-3 py-1 font-semibold text-white hover:opacity-90"
              >
                展开研究样本层（{valuationPartition.scenarioRows.length} 家，非正式排名）
              </button>
            </div>
          )}

        {snapshot && subTab === 'sotp' && includeScenarioSamples && valuationPartition.scenarioRows.length > 0 && (
          <div className="mb-4 flex items-center justify-between gap-2 border-l-2 border-[var(--atlas-exception)] bg-[#efe8dc] px-3.5 py-2 text-xs text-[#76402e]">
            <span>
              当前视图包含 <strong>{valuationPartition.scenarioRows.length} 家研究样本层铜企</strong>（非正式已核排名）。
            </span>
            <button
              type="button"
              onClick={() => setIncludeScenarioSamples(false)}
              className="font-semibold underline"
            >
              仅看正式已核 ({valuationPartition.eligibleRows.length})
            </button>
          </div>
        )}
        {!snapshot && subTab === 'sotp' && (
          <div role="alert" className="mb-6 border-y-2 border-[var(--atlas-ink)] bg-white p-5">
            <div className="font-mono-num text-xs font-semibold text-[var(--atlas-exception)]">
              行情快照加载失败 · 已停止展示当期铜企排名
            </div>
            <p className="mt-1.5 text-xs text-[var(--atlas-muted)]">
              {snapshotError ?? '未能读取行情快照，系统不提供虚构行情回退。'}
            </p>
            <div className="mt-3 flex gap-2">
              {onRetrySnapshot && (
                <button
                  type="button"
                  onClick={onRetrySnapshot}
                  className="border border-[var(--atlas-ink)] bg-[var(--atlas-ink)] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  重试加载
                </button>
              )}
              {onEnterDemoMode && (
                <button
                  type="button"
                  onClick={onEnterDemoMode}
                  className="border border-[#bbc7c3] px-3 py-1.5 text-xs font-semibold"
                >
                  查看历史样例
                </button>
              )}
            </div>
          </div>
        )}
        {/* ==================== SUB-TAB 1: SOTP IMPLIED COPPER MATRIX ==================== */}
        {subTab === 'sotp' && (
          <div className="space-y-6">
            <header className="border-b-2 border-[var(--atlas-ink)] pb-4">
              <div className="font-mono-num text-[11px] font-semibold tracking-wider text-[var(--copper-green)]">
                铜企估值比较 · 自产矿铜毛利占比分摊估算（非严格分部 NAV SOTP）
              </div>
              <h1 className="font-serif-editorial mt-1 text-2xl font-bold">
                铜企股价隐含了多高的长期铜价？
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[var(--atlas-muted)]">
                按各公司分部毛利中的「自产矿山铜纯度」分摊估算矿铜业务企业价值，结合矿山所在国法域风险分层 WACC（8/10/13%）与储采寿命反推长期隐含铜价。若铜金矿已在铜成本抵扣副产金，合并估值时不得重复计入同一金收入。
              </p>
            </header>

            {/* Round 3 Fix 2: Honest Copper Benchmark Freshness Gate */}
            {!copperBenchmarkReliable ? (
              <div
                role="status"
                data-testid="copper-benchmark-blocked-banner"
                className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-[var(--atlas-focus)] bg-[#eef3f8] px-3.5 py-2 text-xs text-[var(--atlas-ink)]"
              >
                <span>
                  比较基准 <strong>HG=F</strong> 缺少当期观测时间，已暂停计算相对基准偏离、基准排序、对比线及导出偏离；各铜企独立隐含铜价仍保留。
                </span>
                <button
                  type="button"
                  onClick={() => setBenchmarkMode('manual')}
                  className="font-semibold text-[var(--atlas-focus)] underline"
                >
                  按当前参考价 (${spotCopperUsdTon.toLocaleString()}/t) 设为手动情景基准
                </button>
              </div>
            ) : benchmarkMode === 'manual' ? (
              <div
                data-testid="copper-benchmark-manual-banner"
                className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-[var(--atlas-ink)] bg-[#f4f2ec] px-3.5 py-2 text-xs text-[var(--atlas-text)]"
              >
                <span>
                  当前使用<strong>手动情景铜价基准 ${spotCopperUsdTon.toLocaleString()}/t</strong>（非快照实盘基准）。
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setBenchmarkMode('snapshot');
                    if (normalized?.benchmarks.copperFuturesProxyTon.value) {
                      setSpotCopperUsdTon(normalized.benchmarks.copperFuturesProxyTon.value);
                    }
                  }}
                  className="font-semibold text-[var(--atlas-focus)] underline"
                >
                  恢复快照基准校验
                </button>
              </div>
            ) : null}

            {/* Controls Bar */}
            <section className="grid gap-4 border border-[var(--atlas-line)] bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="flex justify-between text-[11px] text-[var(--atlas-muted)]">
                  <span>
                    {benchmarkMode === 'manual'
                      ? '手动情景铜价基准 ($/t)'
                      : '比较基准铜价 (HG=F 代理, $/t)'}
                  </span>
                  <strong className="font-mono-num text-[var(--copper-green)]">
                    ${spotCopperUsdTon.toLocaleString()}/t
                  </strong>
                </label>
                <input
                  type="range"
                  min={7500}
                  max={16500}
                  step={100}
                  value={spotCopperUsdTon}
                  onChange={(e) => {
                    setBenchmarkMode('manual');
                    setSpotCopperUsdTon(Number(e.target.value));
                  }}
                  className="mt-2 w-full accent-[#2F6655]"
                />
              </div>

              <div>
                <label className="flex justify-between text-[11px] text-[var(--ink-muted)]">
                  <span>有效所得税率</span>
                  <strong className="font-mono-num">{taxRatePct}%</strong>
                </label>
                <input
                  type="range"
                  min={15}
                  max={42}
                  step={1}
                  value={taxRatePct}
                  onChange={(e) => setTaxRatePct(Number(e.target.value))}
                  className="mt-2 w-full accent-[#1A1A18]"
                />
              </div>

              <div>
                <label className="flex justify-between text-[11px] text-[var(--ink-muted)]">
                  <span>总部管理与财务费率</span>
                  <strong className="font-mono-num">{gaPct}%</strong>
                </label>
                <input
                  type="range"
                  min={1}
                  max={12}
                  step={0.5}
                  value={gaPct}
                  onChange={(e) => setGaPct(Number(e.target.value))}
                  className="mt-2 w-full accent-[#1A1A18]"
                />
              </div>

              <div className="flex flex-col justify-center gap-1.5 text-xs">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={useTieredWacc}
                    onChange={(e) => setUseTieredWacc(e.target.checked)}
                    className="accent-[#2F6655]"
                  />
                  <span className="font-semibold">
                    法域风险分层 WACC (8/10/13%)
                  </span>
                </label>
                {!useTieredWacc && (
                  <div className="flex items-center gap-2 text-[11px]">
                    <span>统一WACC:</span>
                    <input
                      type="number"
                      min={6}
                      max={16}
                      step={0.5}
                      value={uniformWaccPct}
                      onChange={(e) => setUniformWaccPct(Number(e.target.value))}
                      className="w-14 border border-[var(--border-strong)] px-1.5 py-0.5 font-mono-num"
                    />
                    <span>%</span>
                  </div>
                )}
              </div>

              <div className="flex flex-col justify-center gap-1.5 text-xs">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={onlyHighPurity}
                    onChange={(e) => setOnlyHighPurity(e.target.checked)}
                    className="accent-[#9A742B]"
                  />
                  <span>仅看矿铜毛利纯度 ≥ 50%</span>
                </label>
                <div className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                  行业中位隐含铜价:{' '}
                  <strong className="text-[var(--ink-primary)]">
                    ${medianImpliedTon.toLocaleString()}/t
                  </strong>
                </div>
              </div>
            </section>

            {/* 4-Quadrant Scatter SVG: C1 Cash Cost vs Implied Copper Price */}
            <section className="border border-[var(--atlas-line)] bg-white p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <div className="font-mono-num text-[10.5px] font-semibold tracking-wider text-[var(--copper-green)]">
                    成本竞争力 vs 隐含铜价相对基准偏离（悬停可查看全部公司标签）
                  </div>
                  <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
                    横轴：企业合并净 C1 成本 ($/lb) · 纵轴：市场隐含长期铜价 ($/t) · 圆点大小按年产铜规模分档示意
                  </h2>
                </div>
                <div className="flex items-center gap-4 text-[11px]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#9A742B]" />
                    <span>中资 A/H 股铜企</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#2F6655]" />
                    <span>海外上市铜巨头</span>
                  </span>
                </div>
              </div>

              <CopperQuadrantScatter
                rows={listedRows}
                spotCopperUsdTon={spotCopperUsdTon}
                benchmarkReliable={copperBenchmarkReliable}
                hoveredGroup={hoveredGroup}
                onHover={setHoveredGroup}
                onSelect={onOpenCompanyProfile}
              />
            </section>

            {/* Sortable Institutional Valuation Table */}
            <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif-editorial text-base font-bold">
                  全球上市铜企估值对比主表（点击企业名查阅基本面档案）
                </h2>
                <div className="flex flex-wrap items-center gap-1 text-[11px]">
                  <span className="text-[var(--ink-muted)]">排序：</span>
                  {(
                    [
                      { key: 'discountDesc', label: '相对基准偏离' },
                      { key: 'impliedAsc', label: '隐含铜价最低' },
                      { key: 'evResAsc', label: 'EV_Cu/储量最低' },
                      { key: 'evOutAsc', label: 'EV_Cu/年产最低' },
                      { key: 'minedDesc', label: '自产铜规模' },
                      { key: 'c1Asc', label: 'C1成本最低' },
                    ] as const
                  ).map((btn) => {
                    const disabled = btn.key === 'discountDesc' && !copperBenchmarkReliable;
                    return (
                      <button
                        key={btn.key}
                        type="button"
                        disabled={disabled}
                        onClick={() => !disabled && setSortKey(btn.key)}
                        title={disabled ? '基准铜价未核，暂不支持按偏离排序' : undefined}
                        className={`border px-2 py-0.5 transition ${
                          disabled
                            ? 'cursor-not-allowed border-[var(--border-subtle)] text-[var(--ink-muted)] opacity-45'
                            : sortKey === btn.key
                              ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                              : 'border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--ink-primary)]'
                        }`}
                      >
                        {btn.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={handleExportCopperCsv}
                    className="ml-2 border border-[var(--atlas-ink)] bg-[var(--atlas-ink)] px-2.5 py-0.5 font-semibold text-white hover:bg-[var(--atlas-focus)]"
                  >
                    导出 CSV
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-y border-[var(--border-strong)] bg-[var(--bg-subtle)] text-left text-[10.5px] text-[var(--ink-muted)]">
                      <th className="py-2 pr-2">铜企 / 代码</th>
                      <th className="px-2 py-2 text-right">总市值($M)</th>
                      <th className="px-2 py-2 text-right">矿铜纯度</th>
                      <th className="px-2 py-2 text-right">剥离铜EV($M)</th>
                      <th className="px-2 py-2 text-right">自产铜(万t)</th>
                      <th className="px-2 py-2 text-right">净C1($/lb)</th>
                      <th className="px-2 py-2 text-right">WACC</th>
                      <th className="px-2 py-2 text-right">EV_Cu/储量($/t)</th>
                      <th className="px-2 py-2 text-right">隐含铜价($/t)</th>
                      <th className="py-2 pl-2 text-right">相对基准偏离</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {valuationRows.map((row) => {
                      const isCn =
                        row.profile.marketCategory === 'A_SHARE' ||
                        row.profile.marketCategory === 'AH_DUAL' ||
                        row.profile.marketCategory === 'HK_SHARE';
                      return (
                        <tr
                          key={row.profile.companyGroup}
                          onMouseEnter={() =>
                            setHoveredGroup(row.profile.companyGroup)
                          }
                          onMouseLeave={() => setHoveredGroup(null)}
                          className="hover:bg-[var(--bg-paper)]"
                        >
                          <td className="py-2 pr-2">
                            <button
                              type="button"
                              onClick={() =>
                                onOpenCompanyProfile(row.profile.companyGroup)
                              }
                              className="text-left font-bold text-[var(--ink-primary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--copper-green)]"
                            >
                              {row.profile.companyGroup}
                            </button>
                            <span
                              className="ml-1.5 font-mono-num text-[10px]"
                              style={{ color: isCn ? '#9A742B' : '#2F6655' }}
                            >
                              {row.profile.primaryTicker}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num">
                            {row.canCalculate && row.marketCapUsdM !== null
                              ? `$${Math.round(row.marketCapUsdM).toLocaleString()}`
                              : row.listingStatus === 'private'
                                ? '国有非上市'
                                : row.quality.reasons.map(translateQualityReason)[0] ?? '已隔离'}
                            {row.quality.eligibility === 'scenarioOnly' && (
                              <span className="ml-1 border border-[var(--atlas-exception)] px-1 text-[9.5px] text-[var(--atlas-exception)]">
                                样本
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num">
                            {row.copperPurityPct}%
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num font-semibold">
                            {row.canCalculate && row.evCopperUsdM !== null
                              ? `$${Math.round(row.evCopperUsdM).toLocaleString()}`
                              : '—'}
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num font-bold">
                            {(row.corpMinedKt / 10).toFixed(1)}
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num text-[var(--copper-green)]">
                            ${row.corpC1UsdLb.toFixed(2)}
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num text-[11px]">
                            {row.appliedWaccPct.toFixed(1)}%
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num">
                            {row.canCalculate && row.evPerReserveTon !== null
                              ? `$${row.evPerReserveTon.toLocaleString()}`
                              : '—'}
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num font-bold">
                            {row.canCalculate && row.impliedCopperUsdTon !== null ? (
                              <span>
                                ${row.impliedCopperUsdTon.toLocaleString()}
                                <span className="ml-1 text-[10px] font-normal text-[var(--ink-muted)]">
                                  (${row.impliedCopperUsdLb}/lb)
                                </span>
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-2 pl-2 text-right font-mono-num font-bold">
                            {row.canCalculate && row.deviationPct !== null ? (
                              <span
                                style={{
                                  color:
                                    row.deviationPct > 0 ? '#9f4327' : '#17499a',
                                }}
                              >
                                {row.deviationPct > 0 ? '+' : ''}
                                {row.deviationPct.toFixed(1)}%
                              </span>
                            ) : (
                              <span className="text-[var(--ink-muted)]">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {valuationPartition.excludedRows.length > 0 && (
                <details className="mt-4 border-t border-[var(--border-hairline)] pt-3 text-xs">
                  <summary className="cursor-pointer font-semibold text-[var(--ink-secondary)]">
                    已隔离 / 非上市铜企档案（{valuationPartition.excludedRows.length} 家，不进入估值排名）
                  </summary>
                  <div className="mt-2 divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] bg-[var(--bg-paper)]">
                    {valuationPartition.excludedRows.map((row) => (
                      <div
                        key={row.profile.companyGroup}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() => onOpenCompanyProfile(row.profile.companyGroup)}
                            className="font-semibold text-[var(--ink-primary)] underline"
                          >
                            {row.profile.companyGroup}
                          </button>
                          <span className="ml-2 font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                            {row.listingStatus === 'private'
                              ? '国有非上市'
                              : row.quality.reasons.map(translateQualityReason).join('、') || '已隔离'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onFilterCompanyOnMap(row.profile.companyGroup)}
                          className="text-[11px] text-[var(--ink-muted)] underline"
                        >
                          查看矿山
                        </button>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </section>
          </div>
        )}

        {/* ==================== SUB-TAB 2: DYNAMIC COPPER C1 COST CURVE ==================== */}
        {subTab === 'curve' && (
          <div className="space-y-6">
            <header className="border-b-2 border-[var(--ink-primary)] pb-4">
              <div className="font-mono-num text-[10.5px] font-semibold tracking-widest text-[var(--copper-green)] uppercase">
                MULTI-FACTOR COPPER C1 CASH COST CURVE GENERATOR
              </div>
              <h1 className="font-serif-editorial mt-1 text-2xl font-bold">
                全球主力在产铜矿动态净现金成本（C1）曲线与四因子冲击模拟器
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                基于图谱收录在产铜矿（合计年产能{' '}
                <strong>{(curveSim.totalOutputKt / 10).toFixed(0)} 万吨</strong>
                ，占全球矿产铜逾半壁江山）构建真实累计产量成本分位曲线。精确区分湿法 SX-EW 矿（高电耗、零 TC/RC）与火法浮选精矿矿山（暴露于海运 TC/RC 波动），并量化伴生金/钼/钴/银价格周期对全球 P90 边际成本支撑线的影响。
              </p>
            </header>

            {/* Scenario Presets & 4 Sliders */}
            <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                <span className="text-xs font-bold">典型产业宏观情景预设：</span>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setPowerShockPct(0);
                      setFxShockPct(0);
                      setByProductShockPct(0);
                      setTcRcDeltaDmt(0);
                    }}
                    className="border border-[var(--border-strong)] px-2.5 py-1 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
                  >
                    重置基准现状
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPowerShockPct(35);
                      setFxShockPct(10);
                      setByProductShockPct(0);
                      setTcRcDeltaDmt(0);
                    }}
                    className="border border-[var(--border-strong)] px-2.5 py-1 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
                  >
                    非洲/智利缺电涨价 + 资源国汇率升值
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPowerShockPct(5);
                      setFxShockPct(0);
                      setByProductShockPct(30);
                      setTcRcDeltaDmt(-45);
                    }}
                    className="border border-[var(--border-strong)] px-2.5 py-1 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
                  >
                    金银副产大牛市 + 极度缺矿负 TC/RC
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPowerShockPct(-10);
                      setFxShockPct(-8);
                      setByProductShockPct(-35);
                      setTcRcDeltaDmt(55);
                    }}
                    className="border border-[var(--border-strong)] px-2.5 py-1 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
                  >
                    伴生钴钼暴跌 + 冶炼紧缺高 TC/RC ($80+)
                  </button>
                </div>
              </div>

              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="flex justify-between text-xs">
                    <span>电力与海水淡化成本</span>
                    <strong className="font-mono-num text-[var(--iron-rust)]">
                      {powerShockPct >= 0 ? `+${powerShockPct}%` : `${powerShockPct}%`}
                    </strong>
                  </label>
                  <input
                    type="range"
                    min={-30}
                    max={60}
                    step={5}
                    value={powerShockPct}
                    onChange={(e) => setPowerShockPct(Number(e.target.value))}
                    className="mt-2 w-full accent-[#8F3A2F]"
                  />
                  <div className="mt-1 text-[10.5px] text-[var(--ink-muted)]">
                    对湿法电积 SX-EW 与智利高扬程淡化矿山权重最高
                  </div>
                </div>

                <div>
                  <label className="flex justify-between text-xs">
                    <span>主产国本币兑美元变动</span>
                    <strong className="font-mono-num">
                      {fxShockPct >= 0 ? `+${fxShockPct}%` : `${fxShockPct}%`}
                    </strong>
                  </label>
                  <input
                    type="range"
                    min={-25}
                    max={25}
                    step={1}
                    value={fxShockPct}
                    onChange={(e) => setFxShockPct(Number(e.target.value))}
                    className="mt-2 w-full accent-[#1A1A18]"
                  />
                  <div className="mt-1 text-[10.5px] text-[var(--ink-muted)]">
                    正值=智利比索/秘鲁索尔/人民币升值抬升美元成本
                  </div>
                </div>

                <div>
                  <label className="flex justify-between text-xs">
                    <span>伴生金/钼/钴/银价格冲击</span>
                    <strong className="font-mono-num text-[var(--mineral-gold)]">
                      {byProductShockPct >= 0
                        ? `+${byProductShockPct}%`
                        : `${byProductShockPct}%`}
                    </strong>
                  </label>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    step={5}
                    value={byProductShockPct}
                    onChange={(e) => setByProductShockPct(Number(e.target.value))}
                    className="mt-2 w-full accent-[#9A742B]"
                  />
                  <div className="mt-1 text-[10.5px] text-[var(--ink-muted)]">
                    副产涨价直接抵减 Grasberg/Timok/KGHM 净 C1
                  </div>
                </div>

                <div>
                  <label className="flex justify-between text-xs">
                    <span>精矿 TC 基准位移 ($/dmt)</span>
                    <strong className="font-mono-num text-[var(--copper-green)]">
                      {tcRcDeltaDmt >= 0 ? `+$${tcRcDeltaDmt}` : `-$${Math.abs(tcRcDeltaDmt)}`}
                    </strong>
                  </label>
                  <input
                    type="range"
                    min={-50}
                    max={70}
                    step={5}
                    value={tcRcDeltaDmt}
                    onChange={(e) => setTcRcDeltaDmt(Number(e.target.value))}
                    className="mt-2 w-full accent-[#2F6655]"
                  />
                  <div className="mt-1 text-[10.5px] text-[var(--ink-muted)]">
                    仅影响火法浮选铜精矿矿山，湿法 SX-EW 完全免疫
                  </div>
                </div>
              </div>
            </section>

            {/* Key Percentiles Strip */}
            <div className="grid grid-cols-3 divide-x divide-[var(--border-strong)] border border-[var(--border-strong)] bg-[var(--bg-surface)]">
              {[
                {
                  title: 'P50 全球中位 C1 现金成本',
                  baseLb: curveSim.baseP50Lb,
                  shockLb: curveSim.shockedP50Lb,
                },
                {
                  title: 'P75 第三四分位现金成本',
                  baseLb: curveSim.baseP75Lb,
                  shockLb: curveSim.shockedP75Lb,
                },
                {
                  title: 'P90 边际成本强支撑线 (90th Floor)',
                  baseLb: curveSim.baseP90Lb,
                  shockLb: curveSim.shockedP90Lb,
                },
              ].map((item) => {
                const deltaLb = item.shockLb - item.baseLb;
                const shockTon = Math.round(item.shockLb * LB_PER_TONNE);
                return (
                  <div key={item.title} className="px-4 py-3">
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      {item.title}
                    </div>
                    <div className="mt-1 flex items-baseline gap-2 font-mono-num">
                      <span className="text-2xl font-bold text-[var(--ink-primary)]">
                        ${item.shockLb.toFixed(2)}/lb
                      </span>
                      <span className="text-xs text-[var(--ink-secondary)]">
                        (≈${shockTon.toLocaleString()}/t)
                      </span>
                    </div>
                    <div
                      className="mt-0.5 font-mono-num text-[11px]"
                      style={{
                        color:
                          Math.abs(deltaLb) < 0.01
                            ? 'var(--ink-muted)'
                            : deltaLb > 0
                              ? '#8F3A2F'
                              : '#2F6655',
                      }}
                    >
                      基准 ${item.baseLb.toFixed(2)}/lb · 位移{' '}
                      {deltaLb >= 0 ? '+' : ''}
                      {deltaLb.toFixed(2)} $/lb (
                      {deltaLb >= 0 ? '+' : ''}
                      {Math.round(deltaLb * LB_PER_TONNE)} $/t)
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Dual Step Cumulative Curve SVG */}
            <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-serif-editorial font-bold">
                  全球主力铜矿累计产量 C1 成本分位图（横轴：累计年产铜 万吨 · 纵轴：净 C1 成本 $/lb）
                </span>
                <div className="flex items-center gap-4 text-[11px]">
                  <span>- - - 冲击前基准曲线</span>
                  <span className="font-bold text-[var(--copper-green)]">
                    ─── 冲击后重排曲线
                  </span>
                </div>
              </div>

              <DynamicCopperCurveSvg sim={curveSim} />
            </section>
          </div>
        )}

        {/* ==================== SUB-TAB 3: SMELTER TC/RC & IMPORT PARITY ==================== */}
        {subTab === 'smelter' && (
          <div className="space-y-6">
            <header className="border-b-2 border-[var(--ink-primary)] pb-4">
              <div className="font-mono-num text-[10.5px] font-semibold tracking-widest text-[var(--copper-green)] uppercase">
                CHINESE COPPER SMELTER TC/RC SANDBOX, SHFE/LME IMPORT PARITY & COST BRIDGE
              </div>
              <h1 className="font-serif-editorial mt-1 text-2xl font-bold">
                中国火法铜冶炼厂现金利润沙盘、洋山铜进口盈亏与国内外成本准则桥接器
              </h1>
            </header>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left 6 Cols: Smelter TC/RC + Sulfuric Acid Sandbox */}
              <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 lg:col-span-6">
                <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--copper-green)] uppercase">
                  SMELTER SINGLE-TONNE CASH MARGIN · 1 吨阴极铜 ≈ 消耗 3.85 干吨铜精矿 + 副产 3.5 吨硫酸
                </div>
                <h2 className="font-serif-editorial mt-0.5 text-lg font-bold">
                  火法铜冶炼厂单吨阴极铜现金盈亏测算器
                </h2>

                <div className="mt-3 flex flex-wrap gap-1.5 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => {
                      setSpotTcUsdDmt(88);
                      setAcidRmbTon(240);
                      setFreeMetalRmb(980);
                      setSmeltOpCostRmb(2550);
                    }}
                    className="border border-[var(--border-strong)] px-2 py-0.5 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
                  >
                    2023 宽松长单 ($88/t)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSpotTcUsdDmt(6);
                      setAcidRmbTon(480);
                      setFreeMetalRmb(1180);
                      setSmeltOpCostRmb(2520);
                    }}
                    className="border border-[var(--border-strong)] px-2 py-0.5 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
                  >
                    当前：近零 TC + 高硫酸护盘
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSpotTcUsdDmt(-15);
                      setAcidRmbTon(180);
                      setFreeMetalRmb(1050);
                      setSmeltOpCostRmb(2600);
                    }}
                    className="border border-[var(--border-strong)] px-2 py-0.5 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
                  >
                    极端压力：负 TC + 酸价回落 (减产线)
                  </button>
                </div>

                <div className="mt-4 space-y-3.5 text-xs">
                  <div>
                    <div className="flex justify-between">
                      <span>铜精矿现货粗炼费 Spot TC ($/干吨)</span>
                      <strong className="font-mono-num text-[var(--copper-green)]">
                        ${spotTcUsdDmt}/dmt (+ {(spotTcUsdDmt / 10).toFixed(1)}¢/lb RC)
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={-25}
                      max={105}
                      step={1}
                      value={spotTcUsdDmt}
                      onChange={(e) => setSpotTcUsdDmt(Number(e.target.value))}
                      className="mt-1.5 w-full accent-[#2F6655]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between">
                      <span>98% 冶炼副产硫酸出厂价 (元/吨酸 · 吨铜产3.5t酸)</span>
                      <strong className="font-mono-num text-[var(--mineral-gold)]">
                        ¥{acidRmbTon}/t
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={850}
                      step={10}
                      value={acidRmbTon}
                      onChange={(e) => setAcidRmbTon(Number(e.target.value))}
                      className="mt-1.5 w-full accent-[#9A742B]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between">
                      <span>冶炼超额回收游离铜 + 阳极泥稀贵金属溢价 (元/吨铜)</span>
                      <strong className="font-mono-num">¥{freeMetalRmb}/t</strong>
                    </div>
                    <input
                      type="range"
                      min={400}
                      max={2200}
                      step={50}
                      value={freeMetalRmb}
                      onChange={(e) => setFreeMetalRmb(Number(e.target.value))}
                      className="mt-1.5 w-full accent-[#1A1A18]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between">
                      <span>火法双闪/吹炼+电解全流程现金加工成本 (元/吨铜)</span>
                      <strong className="font-mono-num text-[var(--iron-rust)]">
                        ¥{smeltOpCostRmb}/t
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={1900}
                      max={3400}
                      step={50}
                      value={smeltOpCostRmb}
                      onChange={(e) => setSmeltOpCostRmb(Number(e.target.value))}
                      className="mt-1.5 w-full accent-[#8F3A2F]"
                    />
                  </div>
                </div>

                {/* Result Breakdown */}
                <div className="mt-5 border-t-2 border-[var(--ink-primary)] pt-4">
                  <div className="grid grid-cols-3 gap-2 text-center font-mono-num text-xs">
                    <div className="border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2">
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        TC/RC 折合收入
                      </div>
                      <div className="mt-0.5 font-bold">¥{tcRcRevRmb}/t</div>
                    </div>
                    <div className="border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2">
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        硫酸副产收入(×3.5)
                      </div>
                      <div className="mt-0.5 font-bold text-[var(--mineral-gold)]">
                        ¥{acidRevRmb}/t
                      </div>
                    </div>
                    <div className="border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2">
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        游离铜与稀贵副产
                      </div>
                      <div className="mt-0.5 font-bold">¥{freeMetalRmb}/t</div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-baseline justify-between border border-[var(--border-strong)] bg-[var(--bg-paper)] px-4 py-3">
                    <span className="text-xs font-bold">
                      冶炼厂单吨阴极铜净现金毛利：
                    </span>
                    <span
                      className="font-mono-num text-2xl font-bold"
                      style={{
                        color: netSmelterMarginRmb >= 0 ? '#2F6655' : '#8F3A2F',
                      }}
                    >
                      {netSmelterMarginRmb >= 0 ? '+' : ''}¥
                      {netSmelterMarginRmb.toLocaleString()} / 吨铜
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] text-[var(--ink-secondary)]">
                    注：解释了为何现货 TC 跌破 $10/t 后中国头部冶炼厂仍未大规模停产——高铜价放大 1%–1.5% 游离铜收益，叠加磷肥化工景气推升硫酸至 450+ 元/吨，完全对冲了加工费塌陷；唯有当<strong>硫酸跌破 200 元/吨且无长单保护</strong>时才会触发硬性减产。
                  </p>
                </div>
              </section>

              {/* Right 6 Cols: SHFE/LME Import Parity + Cost Accounting Bridge */}
              <div className="space-y-6 lg:col-span-6">
                {/* SHFE vs LME Import Arbitrage */}
                <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
                  <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--mineral-gold)] uppercase">
                    COPPER IMPORT SCENARIO · 铜进口成本情景（外盘代理 HG=F 与境内价分腿）
                  </div>
                  <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
                    铜进口成本情景{hasUserShfeCopper ? '（用户情景）' : '（缺境内独立报价）'}
                  </h2>

                  <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="text-[10.5px] text-[var(--ink-muted)]">
                        外盘代理 HG=F 折吨 ($/t，非 LME 官方现货)
                      </label>
                      <input
                        type="number"
                        value={lmeCopperUsd}
                        onChange={(e) => setLmeCopperUsd(Number(e.target.value))}
                        className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-1 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10.5px] text-[var(--ink-muted)]">
                        溢价示例参数 ($/t，默认 $58 可编辑)
                      </label>
                      <input
                        type="number"
                        value={yangshanPremiumUsd}
                        onChange={(e) =>
                          setYangshanPremiumUsd(Number(e.target.value))
                        }
                        className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-1 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10.5px] text-[var(--ink-muted)]">
                        境内沪铜独立报价 (元/吨，选填)
                      </label>
                      <input
                        type="text"
                        placeholder="未接入独立沪铜，可手填试算"
                        value={shfeCopperInputStr}
                        onChange={(e) => setShfeCopperInputStr(e.target.value)}
                        className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-1 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[10.5px] text-[var(--ink-muted)]">
                        汇率 USDCNY (元/美元)
                      </label>
                      <input
                        type="number"
                        step={0.01}
                        value={customFxCny}
                        onChange={(e) => setCustomFxCny(Number(e.target.value))}
                        className="mt-1 w-full border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-1 font-mono-num"
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3.5 py-2.5 text-xs">
                    <div>
                      <div className="text-[10.5px] text-[var(--ink-muted)]">
                        含 13% 增值税 + ¥150 港杂（示例参数）到岸成本：
                        <strong className="ml-1 font-mono-num text-[var(--ink-primary)]">
                          ¥{importLandedCostRmb.toLocaleString()}/t
                        </strong>
                      </div>
                    </div>
                    <div className="font-mono-num font-bold">
                      {importArbRmb !== null ? (
                        <span style={{ color: importArbRmb >= 0 ? '#17499a' : '#9f4327' }}>
                          用户情景：{importArbRmb >= 0 ? '+' : ''}¥{Math.round(importArbRmb).toLocaleString()}/t
                        </span>
                      ) : (
                        <span className="text-[var(--ink-muted)]">盈亏为空（待手填沪铜价）</span>
                      )}
                    </div>
                  </div>
                </section>

                {/* Domestic RMB/t -> WoodMac C1 & AISC ($/lb) Bridge */}
                <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--copper-green)] uppercase">
                        COST ACCOUNTING BRIDGE · 国内吨铜成本 (元/t) ↔ 国际 C1/AISC ($/lb)
                      </div>
                      <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
                        A 股年报矿产铜营业成本向国际 WoodMac 口径桥接器
                      </h2>
                    </div>
                    <div className="flex gap-1 text-[10px]">
                      <button
                        type="button"
                        onClick={() => {
                          setDomDirectCostRmbTon(21500);
                          setDomTcRcFreightRmbTon(3200);
                          setDomByProductCreditRmbTon(4600);
                          setDomRoyaltyAdminRmbTon(2600);
                          setDomSustainingCapexRmbTon(3100);
                        }}
                        className="border border-[var(--border-subtle)] px-1.5 py-0.5 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
                      >
                        西藏巨龙/玉龙预设
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDomDirectCostRmbTon(24600);
                          setDomTcRcFreightRmbTon(2900);
                          setDomByProductCreditRmbTon(5200);
                          setDomRoyaltyAdminRmbTon(2800);
                          setDomSustainingCapexRmbTon(3300);
                        }}
                        className="border border-[var(--border-subtle)] px-1.5 py-0.5 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
                      >
                        江铜德兴预设
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2.5 text-[11px] sm:grid-cols-3">
                    <div>
                      <label className="text-[var(--ink-muted)]">
                        采选直接成本(元/t)
                      </label>
                      <input
                        type="number"
                        step={500}
                        value={domDirectCostRmbTon}
                        onChange={(e) =>
                          setDomDirectCostRmbTon(Number(e.target.value))
                        }
                        className="mt-0.5 w-full border border-[var(--border-subtle)] px-2 py-1 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[var(--ink-muted)]">
                        + 运杂与外部扣减冶炼费
                      </label>
                      <input
                        type="number"
                        step={200}
                        value={domTcRcFreightRmbTon}
                        onChange={(e) =>
                          setDomTcRcFreightRmbTon(Number(e.target.value))
                        }
                        className="mt-0.5 w-full border border-[var(--border-subtle)] px-2 py-1 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[var(--ink-muted)]">
                        - 伴生金银钼副产抵扣
                      </label>
                      <input
                        type="number"
                        step={300}
                        value={domByProductCreditRmbTon}
                        onChange={(e) =>
                          setDomByProductCreditRmbTon(Number(e.target.value))
                        }
                        className="mt-0.5 w-full border border-[var(--border-subtle)] px-2 py-1 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[var(--ink-muted)]">
                        + 资源税/权益金与矿山管理
                      </label>
                      <input
                        type="number"
                        step={200}
                        value={domRoyaltyAdminRmbTon}
                        onChange={(e) =>
                          setDomRoyaltyAdminRmbTon(Number(e.target.value))
                        }
                        className="mt-0.5 w-full border border-[var(--border-subtle)] px-2 py-1 font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="text-[var(--ink-muted)]">
                        + 维持性资本开支(CapEx)
                      </label>
                      <input
                        type="number"
                        step={200}
                        value={domSustainingCapexRmbTon}
                        onChange={(e) =>
                          setDomSustainingCapexRmbTon(Number(e.target.value))
                        }
                        className="mt-0.5 w-full border border-[var(--border-subtle)] px-2 py-1 font-mono-num"
                      />
                    </div>
                    <div className="flex flex-col justify-end border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-1 font-mono-num">
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        国际可比 C1 / AISC
                      </div>
                      <div className="font-bold text-[var(--copper-green)]">
                        C1 ${bridgedC1UsdLb.toFixed(2)}/lb · AISC $
                        {bridgedAiscUsdLb.toFixed(2)}/lb
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

// ==================== Helper SVG Components ====================

function CopperQuadrantScatter({
  rows,
  spotCopperUsdTon,
  benchmarkReliable = true,
  hoveredGroup,
  onHover,
  onSelect,
}: {
  rows: CopperCompanyValuationRow[];
  spotCopperUsdTon: number;
  benchmarkReliable?: boolean;
  hoveredGroup: string | null;
  onHover: (g: string | null) => void;
  onSelect: (g: string) => void;
}) {
  const W = 960;
  const H = 320;
  const padL = 62;
  const padR = 28;
  const padT = 22;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const minX = 0.9;
  const maxX = 2.4;
  const validRows = rows.filter((r) => r.impliedCopperUsdTon !== null);
  const maxImplied = Math.max(
    spotCopperUsdTon * 1.25,
    ...validRows.map((r) => Math.min(26000, r.impliedCopperUsdTon!))
  );
  const minY = 3500;
  const maxY = Math.ceil(maxImplied / 1000) * 1000;

  const xOf = (c1: number) =>
    padL +
    ((Math.min(maxX, Math.max(minX, c1)) - minX) / (maxX - minX)) * plotW;
  const yOf = (imp: number) =>
    padT +
    plotH -
    ((Math.min(maxY, Math.max(minY, imp)) - minY) / (maxY - minY)) * plotH;

  const spotY = yOf(spotCopperUsdTon);
  const midX = xOf(1.6);

  return (
    <div className="mt-3 overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[680px]">
        {benchmarkReliable && (
          <>
            <rect
              x={padL}
              y={spotY}
              width={Math.max(0, midX - padL)}
              height={Math.max(0, padT + plotH - spotY)}
              fill="#2F6655"
              fillOpacity="0.07"
            />
            <text
              x={padL + 8}
              y={padT + plotH - 8}
              fontSize="10"
              fill="#2F6655"
              fontWeight="700"
            >
              参考象限：低 C1 成本 + 隐含铜价低于比较基准
            </text>
          </>
        )}

        {/* Gridlines */}
        {[1.0, 1.3, 1.6, 1.9, 2.2].map((xv) => (
          <g key={xv}>
            <line
              x1={xOf(xv)}
              y1={padT}
              x2={xOf(xv)}
              y2={padT + plotH}
              stroke="#E3DDD1"
              strokeWidth="1"
            />
            <text
              x={xOf(xv)}
              y={H - 12}
              textAnchor="middle"
              fontSize="10"
              fill="#6E6A61"
            >
              ${xv.toFixed(2)}/lb
            </text>
          </g>
        ))}

        {[5000, 8000, 11000, 14000, 17000, 20000]
          .filter((yv) => yv <= maxY)
          .map((yv) => (
            <g key={yv}>
              <line
                x1={padL}
                y1={yOf(yv)}
                x2={padL + plotW}
                y2={yOf(yv)}
                stroke="#E3DDD1"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={yOf(yv) + 3}
                textAnchor="end"
                fontSize="10"
                fill="#6E6A61"
              >
                ${(yv / 1000).toFixed(0)}k
              </text>
            </g>
          ))}

        {/* Spot Reference Line (hidden when benchmark is unverified!) */}
        {benchmarkReliable && (
          <>
            <line
              x1={padL}
              y1={spotY}
              x2={padL + plotW}
              y2={spotY}
              stroke="#8F3A2F"
              strokeWidth="1.3"
              strokeDasharray="4 3"
            />
            <text
              x={padL + plotW - 6}
              y={spotY - 5}
              textAnchor="end"
              fontSize="10"
              fontWeight="700"
              fill="#8F3A2F"
            >
              比较基准铜价 (HG=F 代理) ${spotCopperUsdTon.toLocaleString()}/t
            </text>
          </>
        )}

        <line
          x1={midX}
          y1={padT}
          x2={midX}
          y2={padT + plotH}
          stroke="#9E998E"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        <rect
          x={padL}
          y={padT}
          width={plotW}
          height={plotH}
          fill="none"
          stroke="#1A1A18"
          strokeWidth="1"
        />

        {/* Company Points */}
        {validRows.map((r) => {
          const cx = xOf(r.corpC1UsdLb);
          const cy = yOf(r.impliedCopperUsdTon!);
          const rad = Math.max(
            4.5,
            Math.min(14, 3.8 + Math.sqrt(r.corpMinedKt) * 0.23)
          );
          const isCn =
            r.profile.marketCategory === 'A_SHARE' ||
            r.profile.marketCategory === 'AH_DUAL' ||
            r.profile.marketCategory === 'HK_SHARE';
          const isHovered = hoveredGroup === r.profile.companyGroup;
          return (
            <g
              key={r.profile.companyGroup}
              className="cursor-pointer"
              onMouseEnter={() => onHover(r.profile.companyGroup)}
              onMouseLeave={() => onHover(null)}
              onClick={() => onSelect(r.profile.companyGroup)}
            >
              <circle
                cx={cx}
                cy={cy}
                r={isHovered ? rad + 2.5 : rad}
                fill={isCn ? '#9A742B' : '#2F6655'}
                fillOpacity={isHovered ? 0.98 : 0.82}
                stroke="#1A1A18"
                strokeWidth={isHovered ? 1.8 : 0.9}
              />
              {(r.corpMinedKt >= 160 || isHovered) && (
                <text
                  x={cx}
                  y={cy - rad - 3}
                  textAnchor="middle"
                  fontSize={isHovered ? '11' : '9.5'}
                  fontWeight={isHovered ? '700' : '600'}
                  fill="#1A1A18"
                >
                  {r.profile.companyGroup}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function DynamicCopperCurveSvg({
  sim,
}: {
  sim: ReturnType<typeof simulateDynamicCopperCostCurve>;
}) {
  const W = 960;
  const H = 290;
  const padL = 56;
  const padR = 24;
  const padT = 18;
  const padB = 36;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const minY = 0;
  const maxY = 3.0;
  const totalKt = Math.max(1, sim.totalOutputKt);

  const xOf = (kt: number) => padL + (kt / totalKt) * plotW;
  const yOf = (c1: number) =>
    padT +
    plotH -
    ((Math.min(maxY, Math.max(minY, c1)) - minY) / (maxY - minY)) * plotH;

  const buildStepPath = (
    pts: typeof sim.baseCurve,
    useShocked: boolean
  ): string => {
    const cmds: string[] = [];
    pts.forEach((pt, idx) => {
      const y = yOf(useShocked ? pt.shockedC1Lb : pt.baseC1Lb);
      const x1 = xOf(pt.cumStartKt);
      const x2 = xOf(pt.cumEndKt);
      if (idx === 0) cmds.push(`M ${x1.toFixed(1)} ${y.toFixed(1)}`);
      else cmds.push(`L ${x1.toFixed(1)} ${y.toFixed(1)}`);
      cmds.push(`L ${x2.toFixed(1)} ${y.toFixed(1)}`);
    });
    return cmds.join(' ');
  };

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[680px]">
        {[0.5, 1.0, 1.5, 2.0, 2.5].map((yv) => (
          <g key={yv}>
            <line
              x1={padL}
              y1={yOf(yv)}
              x2={padL + plotW}
              y2={yOf(yv)}
              stroke="#E3DDD1"
              strokeWidth="1"
            />
            <text
              x={padL - 8}
              y={yOf(yv) + 3}
              textAnchor="end"
              fontSize="10"
              fill="#6E6A61"
            >
              ${yv.toFixed(2)}
            </text>
          </g>
        ))}

        {[0, 0.25, 0.5, 0.75, 0.9, 1.0].map((q) => {
          const kt = totalKt * q;
          return (
            <g key={q}>
              <line
                x1={xOf(kt)}
                y1={padT}
                x2={xOf(kt)}
                y2={padT + plotH}
                stroke={q === 0.9 ? '#8F3A2F' : '#EAE5DA'}
                strokeDasharray={q === 0.9 ? '4 3' : undefined}
                strokeWidth="1"
              />
              <text
                x={xOf(kt)}
                y={H - 11}
                textAnchor="middle"
                fontSize="10"
                fill={q === 0.9 ? '#8F3A2F' : '#6E6A61'}
                fontWeight={q === 0.9 ? '700' : '400'}
              >
                {Math.round(q * 100)}% ({Math.round(kt / 10)}万t)
              </text>
            </g>
          );
        })}

        {/* Baseline Dashed Curve */}
        <path
          d={buildStepPath(sim.baseCurve, false)}
          fill="none"
          stroke="#8C877B"
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />

        {/* Shocked Solid Curve */}
        <path
          d={buildStepPath(sim.shockedCurve, true)}
          fill="none"
          stroke="#2F6655"
          strokeWidth="2.2"
        />

        <rect
          x={padL}
          y={padT}
          width={plotW}
          height={plotH}
          fill="none"
          stroke="#1A1A18"
          strokeWidth="1"
        />
      </svg>
    </div>
  );
}
