import { useMemo, useState } from 'react';
import type { MarketSnapshot } from '../types/market';
import {
  computeAhGoldEarningsRows,
  TROY_OZ_GRAMS,
  type AhCompanyEarningsRow,
} from '../utils/ahGoldEarningsEngine';

interface AhGoldEarningsPageProps {
  snapshot: MarketSnapshot;
  embedded?: boolean;
  onOpenCompanyProfile: (companyGroup: string) => void;
  onFilterCompanyOnMap: (companyGroup: string) => void;
}

type ScreenerSubTab = 'preview' | 'unitMcap' | 'growth';
type MarketScope = 'ALL' | 'A_SHARE_ALL' | 'HK_ONLY';
type PreviewSortKey =
  | 'qNetDesc'
  | 'gramProfitDesc'
  | 'purePeAsc'
  | 'dynPeAsc'
  | 'yoyDesc'
  | 'mcapDesc';
type UnitSortKey =
  | 'mcapPerTonAsc'
  | 'mcapPerResAsc'
  | 'yieldUpliftDesc'
  | 'elasticityDesc'
  | 'gramProfitDesc';

export function AhGoldEarningsPage({
  snapshot,
  embedded = false,
  onOpenCompanyProfile,
  onFilterCompanyOnMap,
}: AhGoldEarningsPageProps) {
  const liveSgeRmbG = Math.round(snapshot.benchmarks.sgeAu9999RmbG || 786);
  const fxUsdCny = snapshot.fx.USDCNY || 6.68;

  const [subTab, setSubTab] = useState<ScreenerSubTab>('preview');
  const [marketScope, setMarketScope] = useState<MarketScope>('ALL');

  // --- Global Quarterly Macro & Industry Assumptions ---
  const [quarterGoldRmbG, setQuarterGoldRmbG] = useState<number>(liveSgeRmbG);
  const [benchmarkGoldRmbG, setBenchmarkGoldRmbG] = useState<number>(
    Math.max(450, liveSgeRmbG - 110)
  );
  const [quarterWeightPct, setQuarterWeightPct] = useState<number>(25);
  const [costInflationPct, setCostInflationPct] = useState<number>(3);
  const [nonGoldMultiplier, setNonGoldMultiplier] = useState<number>(1.0);
  const [use2025RunRate, setUse2025RunRate] = useState<boolean>(true);

  // --- Per-Company Custom Desk Overrides (Analyst Excel Mode) ---
  const [customOverrides, setCustomOverrides] = useState<
    Record<string, { annualConsolTonnes?: number; directCostRmbG?: number }>
  >({});

  const [selectedGroup, setSelectedGroup] = useState<string>('山金国际');
  const [previewSort, setPreviewSort] = useState<PreviewSortKey>('qNetDesc');
  const [unitSort, setUnitSort] = useState<UnitSortKey>('mcapPerTonAsc');
  const [scatterYMode, setScatterYMode] = useState<'gramProfit' | 'yieldBeta'>(
    'gramProfit'
  );
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);

  const allRows = useMemo(
    () =>
      computeAhGoldEarningsRows(
        snapshot,
        {
          quarterGoldRmbG,
          benchmarkGoldRmbG,
          quarterVolumeWeightPct: quarterWeightPct,
          costInflationPct,
          nonGoldMultiplier,
          use2025RunRate,
        },
        customOverrides
      ),
    [
      snapshot,
      quarterGoldRmbG,
      benchmarkGoldRmbG,
      quarterWeightPct,
      costInflationPct,
      nonGoldMultiplier,
      use2025RunRate,
      customOverrides,
    ]
  );

  const scopedRows = useMemo(() => {
    return allRows.filter((r) => {
      if (marketScope === 'A_SHARE_ALL') {
        return (
          r.profile.marketCategory === 'A_SHARE' ||
          r.profile.marketCategory === 'AH_DUAL'
        );
      }
      if (marketScope === 'HK_ONLY') {
        return r.profile.marketCategory === 'HK_SHARE';
      }
      return true;
    });
  }, [allRows, marketScope]);

  const sortedPreviewRows = useMemo(() => {
    return [...scopedRows].sort((a, b) => {
      switch (previewSort) {
        case 'qNetDesc':
          return b.quarterTotalNetRmbB - a.quarterTotalNetRmbB;
        case 'gramProfitDesc':
          return b.netProfitPerGramRmb - a.netProfitPerGramRmb;
        case 'purePeAsc':
          return (a.pureGoldPe ?? 999) - (b.pureGoldPe ?? 999);
        case 'dynPeAsc':
          return (a.dynamicPe ?? 999) - (b.dynamicPe ?? 999);
        case 'yoyDesc':
          return b.vsBenchmarkGrowthPct - a.vsBenchmarkGrowthPct;
        case 'mcapDesc':
          return (b.marketCapRmbB ?? -1) - (a.marketCapRmbB ?? -1);
      }
    });
  }, [scopedRows, previewSort]);

  const sortedUnitRows = useMemo(() => {
    return [...scopedRows].sort((a, b) => {
      switch (unitSort) {
        case 'mcapPerTonAsc':
          return (
            (a.goldMcapPerAttrOutputTonRmbB ?? Number.MAX_SAFE_INTEGER) -
            (b.goldMcapPerAttrOutputTonRmbB ?? Number.MAX_SAFE_INTEGER)
          );
        case 'mcapPerResAsc':
          return (
            (a.goldMcapPer100tReserveRmbB ?? Number.MAX_SAFE_INTEGER) -
            (b.goldMcapPer100tReserveRmbB ?? Number.MAX_SAFE_INTEGER)
          );
        case 'yieldUpliftDesc':
          return (
            (b.mcapYieldUpliftPer100RmbGPct ?? -1) -
            (a.mcapYieldUpliftPer100RmbGPct ?? -1)
          );
        case 'elasticityDesc':
          return (
            b.profitElasticityPer10RmbGPct - a.profitElasticityPer10RmbGPct
          );
        case 'gramProfitDesc':
          return b.netProfitPerGramRmb - a.netProfitPerGramRmb;
      }
    });
  }, [scopedRows, unitSort]);

  const growthRows = useMemo(() => {
    return [...scopedRows].sort(
      (a, b) => b.cagr2024To2027Pct - a.cagr2024To2027Pct
    );
  }, [scopedRows]);

  const activeCompanyRow = useMemo(() => {
    return (
      allRows.find((r) => r.profile.companyGroup === selectedGroup) ??
      sortedPreviewRows[0] ??
      allRows[0]
    );
  }, [allRows, sortedPreviewRows, selectedGroup]);

  // Sector Summary KPIs
  const sectorStats = useMemo(() => {
    const totalQNetB = scopedRows.reduce(
      (acc, r) => acc + r.quarterTotalNetRmbB,
      0
    );
    const totalQGoldNetB = scopedRows.reduce(
      (acc, r) => acc + r.quarterGoldNetRmbB,
      0
    );
    const totalAttrTonnes = scopedRows.reduce(
      (acc, r) => acc + r.annualAttrGoldTonnes,
      0
    );
    const weightedGramProfit =
      totalAttrTonnes > 0
        ? Math.round(
            scopedRows.reduce(
              (acc, r) => acc + r.netProfitPerGramRmb * r.annualAttrGoldTonnes,
              0
            ) / totalAttrTonnes
          )
        : 0;
    const totalPlus10B = scopedRows.reduce(
      (acc, r) => acc + r.deltaNetPer10RmbG_B,
      0
    );

    const aSharePes = allRows
      .filter(
        (r) =>
          (r.profile.marketCategory === 'A_SHARE' ||
            r.profile.marketCategory === 'AH_DUAL') &&
          r.pureGoldPe !== null &&
          r.pureGoldPe > 0 &&
          r.pureGoldPe < 120
      )
      .map((r) => r.pureGoldPe as number)
      .sort((a, b) => a - b);
    const hkSharePes = allRows
      .filter(
        (r) =>
          r.profile.marketCategory === 'HK_SHARE' &&
          r.pureGoldPe !== null &&
          r.pureGoldPe > 0 &&
          r.pureGoldPe < 120
      )
      .map((r) => r.pureGoldPe as number)
      .sort((a, b) => a - b);

    const medAPe = aSharePes[Math.floor(aSharePes.length / 2)] ?? 0;
    const medHkPe = hkSharePes[Math.floor(hkSharePes.length / 2)] ?? 0;

    return {
      totalQNetB,
      totalQGoldNetB,
      weightedGramProfit,
      totalPlus10B,
      medAPe,
      medHkPe,
    };
  }, [allRows, scopedRows]);

  const equivUsdOz = Math.round((quarterGoldRmbG * TROY_OZ_GRAMS) / fxUsdCny);

  const updateOverride = (
    group: string,
    patch: { annualConsolTonnes?: number; directCostRmbG?: number }
  ) => {
    setCustomOverrides((prev) => ({
      ...prev,
      [group]: { ...prev[group], ...patch },
    }));
  };

  const clearOverride = (group: string) => {
    setCustomOverrides((prev) => {
      const next = { ...prev };
      delete next[group];
      return next;
    });
  };

  const WrapperTag = embedded ? 'div' : 'main';

  return (
    <WrapperTag
      className={
        embedded
          ? 'pt-5 text-[var(--ink-primary)]'
          : 'min-h-[calc(100vh-88px)] bg-[var(--atlas-paper)] text-[var(--atlas-text)]'
      }
    >
      {/* Sub-Navigation & Live SGE Anchor Bar */}
      <div
        className={
          embedded
            ? 'border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5'
            : 'sticky top-0 z-20 border-b border-[var(--border-strong)] bg-[var(--bg-paper)]/95 px-6 py-2.5'
        }
      >
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5 text-xs">
              {(
                [
                  { key: 'preview', label: '01 · 季报业绩前瞻与克金拆解' },
                  { key: 'unitMcap', label: '02 · 单吨市值与金价弹性选股器' },
                  { key: 'growth', label: '03 · 2024–2027 扩产成长与远期PE' },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setSubTab(t.key)}
                  className={`px-3 py-1.5 font-semibold transition ${
                    subTab === t.key
                      ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* A-Share vs HK-Share Filter */}
            <div className="flex border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[11px]">
              {(
                [
                  { key: 'ALL', label: '全部中资 (20)' },
                  { key: 'A_SHARE_ALL', label: 'A股 / A+H (13)' },
                  { key: 'HK_ONLY', label: '纯港股 (7)' },
                ] as const
              ).map((m, idx) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMarketScope(m.key)}
                  className={`px-2.5 py-1 font-medium transition ${
                    idx > 0 ? 'border-l border-[var(--border-subtle)]' : ''
                  } ${
                    marketScope === m.key
                      ? 'bg-[var(--mineral-gold)] font-bold text-white'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="font-mono-num text-[11px] text-[var(--ink-muted)]">
            实盘上海金 Au99.99{' '}
            <strong className="text-[var(--mineral-gold)]">
              ¥{snapshot.benchmarks.sgeAu9999RmbG.toFixed(2)}/g
            </strong>{' '}
            · 汇率 USDCNY {fxUsdCny.toFixed(2)} · 市值统一折算为人民币亿元
          </div>
        </div>
      </div>

      <div
        className={
          embedded
            ? 'space-y-6 pt-5 pb-8'
            : 'mx-auto max-w-[1280px] space-y-6 px-6 py-6 pb-12'
        }
      >
        {/* ==================== GLOBAL QUARTERLY MACRO ASSUMPTION CONSOLE ==================== */}
        <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
            <div>
              <span className="font-mono-num text-[10px] font-bold tracking-wider text-[var(--mineral-gold)] uppercase">
                QUARTERLY EARNINGS DESK CONSOLE · 买方案头当季金价、产金节奏与税费参数总控台
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
              <span className="text-[var(--ink-muted)]">快捷情景：</span>
              <button
                type="button"
                onClick={() => {
                  setQuarterGoldRmbG(liveSgeRmbG);
                  setBenchmarkGoldRmbG(Math.max(450, liveSgeRmbG - 65));
                  setQuarterWeightPct(25);
                  setCostInflationPct(3);
                  setNonGoldMultiplier(1.0);
                }}
                className="border border-[var(--border-strong)] px-2 py-0.5 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
              >
                实盘现货基准 (环比上季)
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuarterGoldRmbG(liveSgeRmbG);
                  setBenchmarkGoldRmbG(565);
                  setQuarterWeightPct(25);
                }}
                className="border border-[var(--border-strong)] px-2 py-0.5 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
              >
                同比去年低基数 (¥565/g)
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuarterGoldRmbG(920);
                  setNonGoldMultiplier(1.2);
                }}
                className="border border-[var(--border-strong)] px-2 py-0.5 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
              >
                金铜锑共振牛市 (¥920/g)
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuarterGoldRmbG(660);
                  setCostInflationPct(6);
                  setNonGoldMultiplier(0.85);
                }}
                className="border border-[var(--border-strong)] px-2 py-0.5 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
              >
                回调压力测试 (¥660/g)
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {/* 1. Current Quarter Gold Price */}
            <div>
              <label className="flex justify-between text-[11px]">
                <span className="text-[var(--ink-secondary)]">
                  当季沪金均价假设
                </span>
                <strong className="font-mono-num text-[var(--mineral-gold)]">
                  ¥{quarterGoldRmbG}/g (≈${equivUsdOz})
                </strong>
              </label>
              <input
                type="range"
                min={480}
                max={1080}
                step={5}
                value={quarterGoldRmbG}
                onChange={(e) => setQuarterGoldRmbG(Number(e.target.value))}
                className="mt-2 w-full accent-[#9A742B]"
              />
            </div>

            {/* 2. Benchmark Quarter Gold Price */}
            <div>
              <label className="flex justify-between text-[11px]">
                <span className="text-[var(--ink-secondary)]">
                  对比基期金价(同比/环比)
                </span>
                <strong className="font-mono-num">¥{benchmarkGoldRmbG}/g</strong>
              </label>
              <input
                type="range"
                min={450}
                max={1000}
                step={5}
                value={benchmarkGoldRmbG}
                onChange={(e) => setBenchmarkGoldRmbG(Number(e.target.value))}
                className="mt-2 w-full accent-[#1A1A18]"
              />
            </div>

            {/* 3. Quarter Seasonality Volume Share */}
            <div>
              <label className="flex justify-between text-[11px]">
                <span className="text-[var(--ink-secondary)]">
                  单季产量占全年比重
                </span>
                <strong className="font-mono-num">{quarterWeightPct}%</strong>
              </label>
              <div className="mt-1.5 grid grid-cols-4 border border-[var(--border-subtle)] font-mono-num text-[10px]">
                {[
                  { label: 'Q1(22%)', val: 22 },
                  { label: 'Q2(25%)', val: 25 },
                  { label: 'Q3(26%)', val: 26 },
                  { label: 'Q4(27%)', val: 27 },
                ].map((q, i) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setQuarterWeightPct(q.val)}
                    className={`py-1 ${
                      i > 0 ? 'border-l border-[var(--border-subtle)]' : ''
                    } ${
                      quarterWeightPct === q.val
                        ? 'bg-[var(--ink-primary)] font-bold text-[var(--bg-surface)]'
                        : 'bg-[var(--bg-paper)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Cost Inflation & Non-Gold Multiplier */}
            <div>
              <label className="flex justify-between text-[11px]">
                <span className="text-[var(--ink-secondary)]">
                  克金直接成本变动
                </span>
                <strong className="font-mono-num text-[var(--iron-rust)]">
                  {costInflationPct >= 0
                    ? `+${costInflationPct}%`
                    : `${costInflationPct}%`}
                </strong>
              </label>
              <input
                type="range"
                min={-10}
                max={25}
                step={1}
                value={costInflationPct}
                onChange={(e) => setCostInflationPct(Number(e.target.value))}
                className="mt-2 w-full accent-[#8F3A2F]"
              />
            </div>

            {/* 5. Non-Gold Co-product & Output Basis */}
            <div className="flex flex-col justify-between">
              <label className="flex justify-between text-[11px]">
                <span className="text-[var(--ink-secondary)]">
                  非金(铜/锑)利润系数
                </span>
                <strong className="font-mono-num text-[var(--copper-green)]">
                  {nonGoldMultiplier.toFixed(2)}x
                </strong>
              </label>
              <input
                type="range"
                min={0.5}
                max={1.6}
                step={0.05}
                value={nonGoldMultiplier}
                onChange={(e) => setNonGoldMultiplier(Number(e.target.value))}
                className="mt-1 w-full accent-[#2F6655]"
              />
              <label className="mt-1 flex cursor-pointer items-center gap-1.5 text-[10.5px]">
                <input
                  type="checkbox"
                  checked={use2025RunRate}
                  onChange={(e) => setUse2025RunRate(e.target.checked)}
                  className="accent-[#9A742B]"
                />
                <span>采用 2025E 爬坡后年化产量指引</span>
              </label>
            </div>
          </div>
        </section>

        {/* Sector KPI Summary Strip */}
        <section className="grid grid-cols-2 divide-x divide-[var(--border-strong)] border border-[var(--border-strong)] bg-[var(--bg-surface)] sm:grid-cols-4">
          <div className="px-4 py-3">
            <div className="text-[10.5px] text-[var(--ink-muted)]">
              筛选板块单季预测归母净利合计
            </div>
            <div className="mt-0.5 font-mono-num text-2xl font-bold text-[var(--ink-primary)]">
              {sectorStats.totalQNetB.toFixed(1)}{' '}
              <span className="text-xs font-normal">亿元</span>
            </div>
            <div className="font-mono-num text-[10.5px] text-[var(--mineral-gold)]">
              其中纯自产金贡献 {sectorStats.totalQGoldNetB.toFixed(1)} 亿元/季
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[10.5px] text-[var(--ink-muted)]">
              行业产量加权克金归母净利
            </div>
            <div className="mt-0.5 font-mono-num text-2xl font-bold text-[var(--copper-green)]">
              ¥{sectorStats.weightedGramProfit}{' '}
              <span className="text-xs font-normal">/克</span>
            </div>
            <div className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
              已扣除精矿计价折扣、从价资源税、三费与所得税
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[10.5px] text-[var(--ink-muted)]">
              金价每涨 +10 元/克 年化净利增厚
            </div>
            <div className="mt-0.5 font-mono-num text-2xl font-bold text-[var(--mineral-gold)]">
              +{sectorStats.totalPlus10B.toFixed(2)}{' '}
              <span className="text-xs font-normal">亿元/年</span>
            </div>
            <div className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
              +100 元/克增厚板块净利 +{(sectorStats.totalPlus10B * 10).toFixed(0)} 亿元
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[10.5px] text-[var(--ink-muted)]">
              A 股 vs 港股黄金剥离动态 PE 中位数
            </div>
            <div className="mt-0.5 font-mono-num text-2xl font-bold">
              <span className="text-[var(--mineral-gold)]">
                {sectorStats.medAPe.toFixed(1)}x
              </span>{' '}
              <span className="text-xs font-normal text-[var(--ink-muted)]">
                vs
              </span>{' '}
              <span className="text-[var(--copper-green)]">
                {sectorStats.medHkPe.toFixed(1)}x
              </span>
            </div>
            <div className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
              直观捕捉港股纯矿金标的估值折价差
            </div>
          </div>
        </section>

        {/* ==================== VIEW 01: QUARTERLY EARNINGS PREVIEW & WATERFALL ==================== */}
        {subTab === 'preview' && (
          <div className="space-y-6">
            {/* Single-Company Interactive Unit Economics Waterfall Inspector */}
            <CompanyGramWaterfallCard
              row={activeCompanyRow}
              quarterGoldRmbG={quarterGoldRmbG}
              overrideDirectCostRmbG={
                customOverrides[activeCompanyRow.profile.companyGroup]
                  ?.directCostRmbG
              }
              hasOverride={Boolean(
                customOverrides[activeCompanyRow.profile.companyGroup]
              )}
              onUpdateOverride={(patch) =>
                updateOverride(activeCompanyRow.profile.companyGroup, patch)
              }
              onClearOverride={() =>
                clearOverride(activeCompanyRow.profile.companyGroup)
              }
              onOpenCompanyProfile={onOpenCompanyProfile}
              onFilterCompanyOnMap={onFilterCompanyOnMap}
            />

            {/* Master 20-Company Quarterly Earnings Preview Table */}
            <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif-editorial text-base font-bold">
                    20 家 A/H 股上市金企单季归母净利润前瞻与动态估值总表（点击任一行上方实时拆解克金瀑布）
                  </h2>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    核算严谨性说明：已按各公司真实子公司持股比例将「合并自产金」折算为「归母权益自产金」（如华钰塔铝 50%、集海宋家沟 75%、山金控股山金国际 28.9%），避免合并口径虚增归母净利。
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1 text-[11px]">
                  <span className="text-[var(--ink-muted)]">排序：</span>
                  {(
                    [
                      { key: 'qNetDesc', label: '单季归母净利' },
                      { key: 'gramProfitDesc', label: '克金净利最高' },
                      { key: 'purePeAsc', label: '黄金剥离PE最低' },
                      { key: 'dynPeAsc', label: '综合动态PE最低' },
                      { key: 'yoyDesc', label: '较基期增速最高' },
                    ] as const
                  ).map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => setPreviewSort(b.key)}
                      className={`border px-2 py-0.5 transition ${
                        previewSort === b.key
                          ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                          : 'border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:border-[var(--ink-primary)]'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-y border-[var(--border-strong)] bg-[var(--bg-subtle)] text-left text-[10.5px] text-[var(--ink-muted)]">
                      <th className="py-2 pr-2">金企 / 代码</th>
                      <th className="px-2 py-2 text-right">总市值(亿)</th>
                      <th className="px-2 py-2 text-right" title="年化合并产金 → 折算归母权益产金">
                        年化合并/权益(t)
                      </th>
                      <th className="px-2 py-2 text-right">当季权益(t)</th>
                      <th className="px-2 py-2 text-right" title="直接成本 + 从价资源税 + 克金三费利息">
                        克金税前全成本
                      </th>
                      <th className="px-2 py-2 text-right">克金净利(元/g)</th>
                      <th className="px-2 py-2 text-right">单季金净利(亿)</th>
                      <th className="px-2 py-2 text-right">单季非金(亿)</th>
                      <th className="px-2 py-2 text-right">预测单季归母(亿)</th>
                      <th className="px-2 py-2 text-right">较基期弹性</th>
                      <th className="py-2 pl-2 text-right" title="综合动态年化PE / SOTP剥离后纯金PE">
                        动态PE / 纯金PE
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {sortedPreviewRows.map((r) => {
                      const isSel =
                        r.profile.companyGroup ===
                        activeCompanyRow.profile.companyGroup;
                      const isHk = r.profile.marketCategory === 'HK_SHARE';
                      const edited = Boolean(
                        customOverrides[r.profile.companyGroup]
                      );
                      return (
                        <tr
                          key={r.profile.companyGroup}
                          onClick={() =>
                            setSelectedGroup(r.profile.companyGroup)
                          }
                          className={`cursor-pointer transition ${
                            isSel
                              ? 'bg-[var(--bg-active)]'
                              : 'hover:bg-[var(--bg-paper)]'
                          }`}
                        >
                          <td className="py-2 pr-2">
                            <span className="font-bold text-[var(--ink-primary)]">
                              {r.profile.companyGroup}
                            </span>
                            {edited && (
                              <span className="ml-1 font-mono-num text-[9.5px] font-bold text-[var(--iron-rust)]">
                                [已调]
                              </span>
                            )}
                            <span
                              className="ml-1.5 font-mono-num text-[10px]"
                              style={{ color: isHk ? '#2F6655' : '#9A742B' }}
                            >
                              {r.profile.primaryTicker}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num">
                            {r.marketCapRmbB !== null ? r.marketCapRmbB.toFixed(0) : '已隔离'}
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num text-[11px]">
                            {r.annualConsolGoldTonnes.toFixed(1)} /{' '}
                            <strong>{r.annualAttrGoldTonnes.toFixed(1)}</strong>
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num font-semibold">
                            {r.quarterAttrGoldTonnes.toFixed(2)}
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num text-[var(--ink-secondary)]">
                            ¥{r.allInPreTaxCostRmbG}
                          </td>
                          <td
                            className="px-2 py-2 text-right font-mono-num font-bold"
                            style={{
                              color:
                                r.netProfitPerGramRmb >= 330
                                  ? '#2F6655'
                                  : r.netProfitPerGramRmb >= 240
                                    ? '#9A742B'
                                    : '#8F3A2F',
                            }}
                          >
                            ¥{r.netProfitPerGramRmb}
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num font-semibold text-[var(--mineral-gold)]">
                            {r.quarterGoldNetRmbB.toFixed(2)}
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num text-[var(--ink-muted)]">
                            {r.quarterNonGoldNetRmbB.toFixed(2)}
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num font-bold text-[var(--ink-primary)]">
                            {r.quarterTotalNetRmbB.toFixed(2)}
                          </td>
                          <td
                            className="px-2 py-2 text-right font-mono-num font-semibold"
                            style={{
                              color:
                                r.vsBenchmarkGrowthPct >= 0
                                  ? '#2F6655'
                                  : '#8F3A2F',
                            }}
                          >
                            {r.vsBenchmarkGrowthPct >= 0 ? '+' : ''}
                            {r.vsBenchmarkGrowthPct.toFixed(1)}%
                          </td>
                          <td className="py-2 pl-2 text-right font-mono-num">
                            <span className="font-semibold">
                              {r.dynamicPe !== null ? `${r.dynamicPe}x` : '—'}
                            </span>
                            <span className="text-[var(--ink-muted)]"> / </span>
                            <strong className="text-[var(--copper-green)]">
                              {r.pureGoldPe !== null ? `${r.pureGoldPe}x` : '—'}
                            </strong>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* ==================== VIEW 02: PER-TONNE MARKET CAP & ELASTICITY SCREENER ==================== */}
        {subTab === 'unitMcap' && (
          <div className="space-y-6">
            {/* 2D Stock-Picking Quadrant SVG */}
            <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--mineral-gold)] uppercase">
                    BUY-SIDE RELATIVE VALUE MATRIX · 剥离非金市值后的「吨金市值 vs 盈利质量/弹性」选股坐标
                  </div>
                  <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
                    横轴：每吨权益自产金对应黄金市值（亿元/吨，越左越低估） · 气泡面积 = 权益黄金储量
                  </h2>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <div className="flex border border-[var(--border-strong)] bg-[var(--bg-paper)] text-[11px]">
                    <button
                      type="button"
                      onClick={() => setScatterYMode('gramProfit')}
                      className={`px-2.5 py-1 font-semibold ${
                        scatterYMode === 'gramProfit'
                          ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                          : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      纵轴：克金归母净利 (质量Alpha)
                    </button>
                    <button
                      type="button"
                      onClick={() => setScatterYMode('yieldBeta')}
                      className={`border-l border-[var(--border-strong)] px-2.5 py-1 font-semibold ${
                        scatterYMode === 'yieldBeta'
                          ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                          : 'text-[var(--ink-secondary)]'
                      }`}
                    >
                      纵轴：金价+100元市值收益率增厚 (进攻Beta)
                    </button>
                  </div>
                </div>
              </div>

              <UnitMcapScatterSvg
                rows={scopedRows}
                yMode={scatterYMode}
                hoveredGroup={hoveredGroup}
                onHover={setHoveredGroup}
                onSelect={onOpenCompanyProfile}
              />
            </section>

            {/* Per-Tonne Market Cap & Elasticity Ranking Table */}
            <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif-editorial text-base font-bold">
                  A/H 黄金股「单吨产金市值 / 百吨储量市值 / 金价 +10 元弹性」选股横评表
                </h2>
                <div className="flex flex-wrap gap-1 text-[11px]">
                  {(
                    [
                      { key: 'mcapPerTonAsc', label: '吨金市值最低' },
                      { key: 'mcapPerResAsc', label: '百吨储量市值最低' },
                      { key: 'yieldUpliftDesc', label: '+100元市值收益率最高' },
                      { key: 'elasticityDesc', label: '+10元利润弹性%最高' },
                      { key: 'gramProfitDesc', label: '克金净利最高' },
                    ] as const
                  ).map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => setUnitSort(b.key)}
                      className={`border px-2 py-0.5 transition ${
                        unitSort === b.key
                          ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                          : 'border-[var(--border-subtle)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-y border-[var(--border-strong)] bg-[var(--bg-subtle)] text-left text-[10.5px] text-[var(--ink-muted)]">
                      <th className="py-2 pr-2">金企 / 市场</th>
                      <th className="px-2 py-2 text-right">总市值(亿)</th>
                      <th className="px-2 py-2 text-right">黄金纯度</th>
                      <th className="px-2 py-2 text-right">剥离黄金市值(亿)</th>
                      <th className="px-2 py-2 text-right">吨权益金市值(亿/t)</th>
                      <th className="px-2 py-2 text-right">百吨储量市值(亿)</th>
                      <th className="px-2 py-2 text-right">克金净利</th>
                      <th className="px-2 py-2 text-right">
                        +10元/g年化增厚(亿)
                      </th>
                      <th className="px-2 py-2 text-right">+10元利润弹性</th>
                      <th className="py-2 pl-2 text-right">
                        +100元/g市值收益率增厚
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {sortedUnitRows.map((r, idx) => {
                      const isHk = r.profile.marketCategory === 'HK_SHARE';
                      return (
                        <tr
                          key={r.profile.companyGroup}
                          className="hover:bg-[var(--bg-paper)]"
                        >
                          <td className="py-2 pr-2">
                            <span className="mr-1.5 font-mono-num text-[10px] text-[var(--ink-faint)]">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenCompanyProfile(r.profile.companyGroup)
                              }
                              className="font-bold underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--mineral-gold)]"
                            >
                              {r.profile.companyGroup}
                            </button>
                            <span
                              className="ml-1.5 font-mono-num text-[10px]"
                              style={{ color: isHk ? '#2F6655' : '#9A742B' }}
                            >
                              {r.profile.primaryTicker}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num">
                            {r.marketCapRmbB !== null ? r.marketCapRmbB.toFixed(0) : '已隔离'}
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num">
                            {r.profile.grossProfitMix.minedGoldPct}%
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num font-semibold">
                            {r.goldMarketCapRmbB !== null ? r.goldMarketCapRmbB.toFixed(0) : '—'}
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num font-bold text-[var(--copper-green)]">
                            {r.goldMcapPerAttrOutputTonRmbB !== null
                              ? r.goldMcapPerAttrOutputTonRmbB.toFixed(1)
                              : '—'}
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num">
                            {r.goldMcapPer100tReserveRmbB !== null
                              ? r.goldMcapPer100tReserveRmbB.toFixed(1)
                              : '—'}
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num font-semibold">
                            ¥{r.netProfitPerGramRmb}/g
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num font-bold text-[var(--mineral-gold)]">
                            +{r.deltaNetPer10RmbG_B.toFixed(2)}亿
                          </td>
                          <td className="px-2 py-2 text-right font-mono-num">
                            +{r.profitElasticityPer10RmbGPct.toFixed(2)}%
                          </td>
                          <td className="py-2 pl-2 text-right font-mono-num font-bold text-[var(--copper-green)]">
                            {r.mcapYieldUpliftPer100RmbGPct !== null
                              ? `+${r.mcapYieldUpliftPer100RmbGPct.toFixed(2)}%`
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* ==================== VIEW 03: 2024->2027 VOLUME GROWTH & FORWARD PE ==================== */}
        {subTab === 'growth' && (
          <div className="space-y-6">
            <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
              <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--copper-green)] uppercase">
                ORGANIC VOLUME EXPANSION ALPHA · 高金价横盘期从「拼价格 Beta」转向「在建低成本矿山放量 Alpha」
              </div>
              <h2 className="font-serif-editorial mt-0.5 text-lg font-bold">
                20 家中资上市金企 2024A 存量自产金 vs 2027E 达产目标与三年复合增速（CAGR）排序
              </h2>

              <div className="mt-4 space-y-2 text-xs">
                {growthRows.map((r) => {
                  const base24 = r.profile.annualReportGold.corpMinedGoldTonnes;
                  const target27 = r.cal.target2027MinedTonnes;
                  const inc = Math.max(0, target27 - base24);
                  const maxScale = 108;
                  const pipeLabel = r.profile.pipeline
                    .map((p) => p.projectName.split(' ')[0])
                    .slice(0, 2)
                    .join(' + ');

                  return (
                    <div
                      key={r.profile.companyGroup}
                      className="grid grid-cols-12 items-center gap-3 border-b border-[var(--border-hairline)] py-1.5"
                    >
                      <div className="col-span-3 flex items-baseline justify-between pr-2">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenCompanyProfile(r.profile.companyGroup)
                          }
                          className="truncate font-bold hover:text-[var(--mineral-gold)]"
                        >
                          {r.profile.companyGroup}
                        </button>
                        <span className="font-mono-num text-[10.5px] font-bold text-[var(--copper-green)]">
                          CAGR +{r.cagr2024To2027Pct.toFixed(1)}%
                        </span>
                      </div>

                      <div className="col-span-5">
                        <div className="flex h-3.5 w-full overflow-hidden bg-[var(--bg-paper)]">
                          <div
                            style={{
                              width: `${(base24 / maxScale) * 100}%`,
                              backgroundColor: '#9A742B',
                            }}
                            title={`2024A 存量 ${base24}t`}
                          />
                          <div
                            style={{
                              width: `${(inc / maxScale) * 100}%`,
                              backgroundColor: '#2F6655',
                            }}
                            title={`2027E 新增 +${inc.toFixed(1)}t`}
                          />
                        </div>
                      </div>

                      <div className="col-span-4 flex items-center justify-between font-mono-num text-[11px]">
                        <span>
                          {base24.toFixed(1)}t →{' '}
                          <strong className="text-[var(--copper-green)]">
                            {target27.toFixed(1)}t
                          </strong>
                        </span>
                        <span className="truncate pl-2 font-sans text-[10.5px] text-[var(--ink-muted)]">
                          {pipeLabel}
                        </span>
                        <span className="font-bold text-[var(--ink-primary)]">
                          27E PE{' '}
                          {r.forward2027Pe !== null
                            ? `${r.forward2027Pe}x`
                            : '—'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 flex items-center gap-5 text-[11px] text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-3 bg-[#9A742B]" />
                  <span>2024A 年报存量自产金 (吨)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-3 bg-[#2F6655]" />
                  <span>2025–2027 核心在建/爬坡净增量 (吨)</span>
                </span>
              </div>
            </section>
          </div>
        )}
      </div>
    </WrapperTag>
  );
}

// ==================== Single-Company Per-Gram Waterfall & Desk Override Card ====================

function CompanyGramWaterfallCard({
  row,
  quarterGoldRmbG,
  overrideDirectCostRmbG,
  hasOverride,
  onUpdateOverride,
  onClearOverride,
  onOpenCompanyProfile,
  onFilterCompanyOnMap,
}: {
  row: AhCompanyEarningsRow;
  quarterGoldRmbG: number;
  overrideDirectCostRmbG?: number;
  hasOverride: boolean;
  onUpdateOverride: (patch: {
    annualConsolTonnes?: number;
    directCostRmbG?: number;
  }) => void;
  onClearOverride: () => void;
  onOpenCompanyProfile: (g: string) => void;
  onFilterCompanyOnMap: (g: string) => void;
}) {
  const payableDiscountRmbG = quarterGoldRmbG - row.realizedPriceRmbG;
  const taxRmbG = Math.max(0, row.preTaxProfitRmbG - row.netProfitPerGramRmb);

  const steps = [
    {
      label: '沪金基准价',
      val: quarterGoldRmbG,
      top: quarterGoldRmbG,
      bot: 0,
      color: '#1A1A18',
      isTotal: true,
    },
    {
      label: `精矿计价折扣(${(100 - row.cal.payableRealizationPct).toFixed(1)}%)`,
      val: -payableDiscountRmbG,
      top: quarterGoldRmbG,
      bot: row.realizedPriceRmbG,
      color: '#8F3A2F',
    },
    {
      label: '直接采选成本',
      val: -row.directCostRmbG,
      top: row.realizedPriceRmbG,
      bot: row.realizedPriceRmbG - row.directCostRmbG,
      color: '#8F3A2F',
    },
    {
      label: `从价资源税(${row.cal.resourceTaxRoyaltyPct}%)`,
      val: -row.resourceTaxRmbG,
      top: row.realizedPriceRmbG - row.directCostRmbG,
      bot:
        row.realizedPriceRmbG -
        row.directCostRmbG -
        row.resourceTaxRmbG,
      color: '#8F3A2F',
    },
    {
      label: '三费与债务利息',
      val: -row.cal.periodAdminFinanceRmbG,
      top:
        row.realizedPriceRmbG -
        row.directCostRmbG -
        row.resourceTaxRmbG,
      bot: row.preTaxProfitRmbG,
      color: '#8F3A2F',
    },
    {
      label: `所得税(${row.cal.effectiveTaxPct}%)`,
      val: -taxRmbG,
      top: row.preTaxProfitRmbG,
      bot: row.netProfitPerGramRmb,
      color: '#9A742B',
    },
    {
      label: '克金归母净利',
      val: row.netProfitPerGramRmb,
      top: row.netProfitPerGramRmb,
      bot: 0,
      color: '#2F6655',
      isTotal: true,
    },
  ];

  const W = 700;
  const H = 195;
  const padL = 44;
  const padR = 16;
  const padT = 22;
  const padB = 34;
  const pw = W - padL - padR;
  const ph = H - padT - padB;
  const maxV = Math.max(quarterGoldRmbG * 1.08, 600);
  const yOf = (v: number) =>
    padT + ph - (Math.max(0, v) / maxV) * ph;
  const colW = pw / steps.length;

  return (
    <section className="grid gap-5 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 lg:grid-cols-12">
      <div className="lg:col-span-7">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="font-mono-num text-[10px] font-bold tracking-wider text-[var(--mineral-gold)] uppercase">
              UNIT ECONOMICS WATERFALL · {row.profile.companyGroup} ({row.profile.primaryTicker}) 克金利润漏斗拆解
            </div>
            <h3 className="font-serif-editorial mt-0.5 text-base font-bold">
              从上海金 ¥{quarterGoldRmbG}/g 到克金归母净利{' '}
              <span className="font-mono-num text-[var(--copper-green)]">
                ¥{row.netProfitPerGramRmb}/g
              </span>{' '}
              (净利率{' '}
              {quarterGoldRmbG > 0
                ? ((row.netProfitPerGramRmb / quarterGoldRmbG) * 100).toFixed(1)
                : 0}
              %)
            </h3>
          </div>
          <div className="flex gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => onOpenCompanyProfile(row.profile.companyGroup)}
              className="border border-[var(--border-strong)] px-2 py-0.5 font-medium hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
            >
              企业档案 →
            </button>
            <button
              type="button"
              onClick={() => onFilterCompanyOnMap(row.profile.companyGroup)}
              className="border border-[var(--border-strong)] px-2 py-0.5 font-medium hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
            >
              旗下金矿图谱 →
            </button>
          </div>
        </div>

        <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full">
          {[0, 300, 600, 900]
            .filter((v) => v <= maxV)
            .map((yv) => (
              <g key={yv}>
                <line
                  x1={padL}
                  y1={yOf(yv)}
                  x2={padL + pw}
                  y2={yOf(yv)}
                  stroke="#E5DFD3"
                  strokeWidth="1"
                />
                <text
                  x={padL - 6}
                  y={yOf(yv) + 3}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="#6E6A61"
                >
                  ¥{yv}
                </text>
              </g>
            ))}

          {steps.map((s, i) => {
            const cx = padL + i * colW + colW / 2;
            const bw = Math.min(48, colW * 0.62);
            const yTop = yOf(Math.max(s.top, s.bot));
            const yBot = yOf(Math.min(s.top, s.bot));
            const bh = Math.max(2, yBot - yTop);
            return (
              <g key={s.label}>
                <rect
                  x={cx - bw / 2}
                  y={yTop}
                  width={bw}
                  height={bh}
                  fill={s.color}
                />
                <text
                  x={cx}
                  y={yTop - 5}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fill={s.color}
                >
                  {s.isTotal
                    ? `¥${Math.round(s.val)}`
                    : `${Math.round(s.val)}`}
                </text>
                <text
                  x={cx}
                  y={H - 12}
                  textAnchor="middle"
                  fontSize="8.8"
                  fill="#1A1A18"
                  fontWeight={s.isTotal ? '700' : '500'}
                >
                  {s.label}
                </text>
              </g>
            );
          })}
          <line
            x1={padL}
            y1={padT + ph}
            x2={padL + pw}
            y2={padT + ph}
            stroke="#1A1A18"
            strokeWidth="1.1"
          />
        </svg>
      </div>

      {/* Right 5 Cols: Quarterly Profit Synthesis + Analyst Override Desk */}
      <div className="flex flex-col justify-between border-t border-[var(--border-hairline)] pt-4 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
        <div>
          <div className="font-mono-num text-[10px] font-bold tracking-wider text-[var(--copper-green)] uppercase">
            SINGLE-QUARTER EARNINGS SYNTHESIS · 单季归母净利合成与手工微调
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2 font-mono-num text-xs">
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2.5">
              <div className="text-[10px] text-[var(--ink-muted)]">
                当季权益金净利
              </div>
              <div className="mt-0.5 text-base font-bold text-[var(--mineral-gold)]">
                {row.quarterGoldNetRmbB.toFixed(2)}亿
              </div>
              <div className="text-[9.5px] text-[var(--ink-muted)]">
                {row.quarterAttrGoldTonnes.toFixed(2)}t × ¥
                {row.netProfitPerGramRmb}/g
              </div>
            </div>

            <div className="border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-2.5">
              <div className="text-[10px] text-[var(--ink-muted)]">
                非金业务单季净利
              </div>
              <div className="mt-0.5 text-base font-bold text-[var(--ink-primary)]">
                {row.quarterNonGoldNetRmbB.toFixed(2)}亿
              </div>
              <div className="truncate font-sans text-[9.5px] text-[var(--ink-muted)]">
                {row.cal.nonGoldDriverNote}
              </div>
            </div>

            <div className="border border-[var(--ink-primary)] bg-[var(--bg-paper)] p-2.5">
              <div className="text-[10px] text-[var(--ink-muted)]">
                预测单季总归母
              </div>
              <div className="mt-0.5 text-base font-bold text-[var(--copper-green)]">
                {row.quarterTotalNetRmbB.toFixed(2)}亿
              </div>
              <div className="text-[9.5px] text-[var(--ink-muted)]">
                年化 {row.annualizedTotalNetRmbB.toFixed(1)}亿 (PE{' '}
                {row.dynamicPe ?? '—'}x)
              </div>
            </div>
          </div>
        </div>

        {/* Analyst Manual Override Inputs */}
        <div className="mt-3 border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[var(--ink-primary)]">
              案头精细微调（仅针对 {row.profile.companyGroup} · 归母权益比{' '}
              {row.cal.attributableSharePct}%）：
            </span>
            {hasOverride && (
              <button
                type="button"
                onClick={onClearOverride}
                className="text-[10.5px] font-semibold text-[var(--iron-rust)] underline"
              >
                恢复默认指引
              </button>
            )}
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[10.5px] text-[var(--ink-muted)]">
                年化合并自产金假设 (吨/年)
              </label>
              <input
                type="number"
                step={0.2}
                min={0.2}
                value={row.annualConsolGoldTonnes}
                onChange={(e) =>
                  onUpdateOverride({
                    annualConsolTonnes: Math.max(0.1, Number(e.target.value)),
                  })
                }
                className="mt-0.5 w-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono-num"
              />
            </div>
            <div>
              <label className="text-[10.5px] text-[var(--ink-muted)]">
                基础克金直接成本 (元/克)
              </label>
              <input
                type="number"
                step={5}
                min={80}
                value={overrideDirectCostRmbG ?? row.cal.baseDirectCostRmbG}
                onChange={(e) =>
                  onUpdateOverride({
                    directCostRmbG: Math.max(80, Number(e.target.value)),
                  })
                }
                className="mt-0.5 w-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 font-mono-num"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ==================== 2D Stock-Picking Quadrant Scatter SVG ====================

function UnitMcapScatterSvg({
  rows,
  yMode,
  hoveredGroup,
  onHover,
  onSelect,
}: {
  rows: AhCompanyEarningsRow[];
  yMode: 'gramProfit' | 'yieldBeta';
  hoveredGroup: string | null;
  onHover: (g: string | null) => void;
  onSelect: (g: string) => void;
}) {
  const W = 980;
  const H = 310;
  const padL = 62;
  const padR = 28;
  const padT = 22;
  const padB = 38;
  const pw = W - padL - padR;
  const ph = H - padT - padB;

  const chartRows = rows.filter(
    (r) =>
      r.goldMcapPerAttrOutputTonRmbB !== null &&
      (yMode === 'gramProfit' || r.mcapYieldUpliftPer100RmbGPct !== null)
  );
  const xVals = chartRows.map((r) => Math.min(130, r.goldMcapPerAttrOutputTonRmbB!));
  const maxX = Math.max(60, Math.ceil(Math.max(...xVals, 50) / 10) * 10);
  const minX = 0;

  const yVals = chartRows.map((r) =>
    yMode === 'gramProfit'
      ? r.netProfitPerGramRmb
      : (r.mcapYieldUpliftPer100RmbGPct ?? 0)
  );
  const minY = yMode === 'gramProfit' ? Math.min(120, ...yVals) - 20 : 0;
  const maxY =
    yMode === 'gramProfit'
      ? Math.max(450, ...yVals) + 25
      : Math.max(3.0, ...yVals) * 1.15;

  const xOf = (v: number) =>
    padL + ((Math.min(maxX, Math.max(minX, v)) - minX) / (maxX - minX)) * pw;
  const yOf = (v: number) =>
    padT +
    ph -
    ((Math.min(maxY, Math.max(minY, v)) - minY) / (maxY - minY)) * ph;

  const medX =
    [...xVals].sort((a, b) => a - b)[Math.floor(xVals.length / 2)] ?? 35;
  const medY =
    [...yVals].sort((a, b) => a - b)[Math.floor(yVals.length / 2)] ?? 260;

  return (
    <div className="mt-3 overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[700px]">
        {/* Top-Left Golden Alpha Quadrant */}
        <rect
          x={padL}
          y={padT}
          width={Math.max(0, xOf(medX) - padL)}
          height={Math.max(0, yOf(medY) - padT)}
          fill="#2F6655"
          fillOpacity="0.08"
        />
        <text
          x={padL + 8}
          y={padT + 16}
          fontSize="10"
          fontWeight="700"
          fill="#2F6655"
        >
          黄金性价比击球区：低吨金市值 +{' '}
          {yMode === 'gramProfit' ? '高克金归母净利' : '高市值收益率弹性'}
        </text>

        {/* Reference Crosshairs */}
        <line
          x1={xOf(medX)}
          y1={padT}
          x2={xOf(medX)}
          y2={padT + ph}
          stroke="#9E998E"
          strokeDasharray="4 3"
          strokeWidth="1"
        />
        <line
          x1={padL}
          y1={yOf(medY)}
          x2={padL + pw}
          y2={yOf(medY)}
          stroke="#9E998E"
          strokeDasharray="4 3"
          strokeWidth="1"
        />

        {[0, 0.25, 0.5, 0.75, 1.0].map((q) => {
          const xv = minX + (maxX - minX) * q;
          return (
            <g key={q}>
              <line
                x1={xOf(xv)}
                y1={padT}
                x2={xOf(xv)}
                y2={padT + ph}
                stroke="#EAE5DA"
                strokeWidth="0.8"
              />
              <text
                x={xOf(xv)}
                y={H - 12}
                textAnchor="middle"
                fontSize="10"
                fill="#6E6A61"
              >
                {Math.round(xv)}亿/t
              </text>
            </g>
          );
        })}

        {[0.2, 0.5, 0.8].map((q) => {
          const yv = minY + (maxY - minY) * q;
          return (
            <g key={q}>
              <line
                x1={padL}
                y1={yOf(yv)}
                x2={padL + pw}
                y2={yOf(yv)}
                stroke="#EAE5DA"
                strokeWidth="0.8"
              />
              <text
                x={padL - 8}
                y={yOf(yv) + 3}
                textAnchor="end"
                fontSize="10"
                fill="#6E6A61"
              >
                {yMode === 'gramProfit'
                  ? `¥${Math.round(yv)}`
                  : `+${yv.toFixed(1)}%`}
              </text>
            </g>
          );
        })}

        <rect
          x={padL}
          y={padT}
          width={pw}
          height={ph}
          fill="none"
          stroke="#1A1A18"
          strokeWidth="1"
        />

        {chartRows.map((r) => {
          const cx = xOf(r.goldMcapPerAttrOutputTonRmbB!);
          const cy = yOf(
            yMode === 'gramProfit'
              ? r.netProfitPerGramRmb
              : (r.mcapYieldUpliftPer100RmbGPct ?? 0)
          );
          const rad = Math.max(
            5,
            Math.min(15, 4 + Math.sqrt(r.attrReservesTonnes) * 0.34)
          );
          const isHk = r.profile.marketCategory === 'HK_SHARE';
          const isHov = hoveredGroup === r.profile.companyGroup;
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
                r={isHov ? rad + 2.5 : rad}
                fill={isHk ? '#2F6655' : '#9A742B'}
                fillOpacity={isHov ? 0.96 : 0.82}
                stroke="#1A1A18"
                strokeWidth={isHov ? 1.8 : 1}
              />
              <text
                x={cx}
                y={cy - rad - 3}
                textAnchor="middle"
                fontSize={isHov ? '11' : '9.5'}
                fontWeight={isHov ? '700' : '600'}
                fill="#1A1A18"
              >
                {r.profile.companyGroup}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
