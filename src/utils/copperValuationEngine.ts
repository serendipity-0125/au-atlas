import type { CopperCompanyProfile, CopperMine } from '../types/copper';
import type {
  EquityQuoteSnapshot,
  MarketSnapshot,
  Quality,
  SecurityState,
} from '../types/market';
import { COPPER_COMPANY_PROFILES } from '../data/copperCompanies';
import { COPPER_MINES } from '../data/copperMines';
import type { SecurityMasterRecord } from '../data/securityMaster';
import {
  evaluateEquityQuality,
  normalizeMarketSnapshot,
  type NormalizedMarketSnapshot,
} from './marketQuality';
import { LB_PER_TONNE } from './units';
import { computeAnnuityFactor, type ValueBridgeStep, type WaccSourceType } from './valuationEngine';

export { LB_PER_TONNE };

export interface CopperValuationParams {
  referenceCopperUsdTon: number;
  /** @deprecated Alias for referenceCopperUsdTon */
  spotCopperUsdTon?: number;
  useJurisdictionTieredWacc: boolean;
  uniformWaccPct: number;
  effectiveTaxRatePct: number;
  corporateOverheadPct: number;
  onlyHighPurityCopperMiners: boolean;
  /** 'snapshot' (DEFAULT) blocks benchmark-dependent deviation when HG=F is stale/unverified, preserving independent impliedCopperUsdTon */
  benchmarkSource?: 'snapshot' | 'manual';
}

export interface CopperCompanyValuationRow {
  companyId: string;
  issuerId: string;
  securityId: string | null;
  master: SecurityMasterRecord | null;
  profile: CopperCompanyProfile;
  quote: EquityQuoteSnapshot | null;
  listingStatus: SecurityState;
  quality: Quality;
  canCalculate: boolean;
  canRank: boolean;
  /** @deprecated Prefer canRank / listingStatus */
  isListed: boolean;
  marketCapUsdM: number | null;
  netDebtUsdM: number | null;
  evTotalUsdM: number | null;
  copperPurityPct: number;
  evCopperUsdM: number | null;
  corpMinedKt: number;
  corpReservesMt: number;
  rawReserveLifeYears: number | null;
  reserveLifeYears: number | null;
  appliedWaccPct: number;
  waccSource: WaccSourceType;
  waccExplanationCn: string;
  tier3SharePct: number | null;
  corpC1UsdLb: number;
  corpAiscUsdLb: number;
  corpAiscUsdTon: number;
  evPerReserveTon: number | null;
  evPerOutputTon: number | null;
  impliedCopperUsdTonExact: number | null;
  impliedCopperUsdTon: number | null;
  impliedCopperUsdLb: number | null;
  /** Relative deviation = (impliedExact / reference - 1) * 100 */
  deviationPct: number | null;
  benchmarkReliable: boolean;
  benchmarkSourceApplied: 'snapshot' | 'manual';
  /** @deprecated Legacy inverse sign field */
  discountToSpotPct: number | null;
  forwardCheckEvUsdM: number | null;
  forwardCheckRelError: number | null;
  bridge: ValueBridgeStep[];
  calculationErrors: string[];
}

export function solveImpliedCopperPriceExact(args: {
  corpAiscUsdTon: number;
  evCopperUsdM: number;
  corpMinedKt: number;
  annuityFactor: number;
  taxDecimal: number;
  gaDecimal: number;
}): number | null {
  const { corpAiscUsdTon, evCopperUsdM, corpMinedKt, annuityFactor, taxDecimal, gaDecimal } = args;
  if (
    !Number.isFinite(corpAiscUsdTon) ||
    !Number.isFinite(evCopperUsdM) ||
    evCopperUsdM <= 0 ||
    !Number.isFinite(corpMinedKt) ||
    corpMinedKt <= 0 ||
    !Number.isFinite(annuityFactor) ||
    annuityFactor <= 0 ||
    !Number.isFinite(taxDecimal) ||
    taxDecimal < 0 ||
    taxDecimal >= 1 ||
    !Number.isFinite(gaDecimal) ||
    gaDecimal < 0 ||
    gaDecimal >= 1
  ) {
    return null;
  }
  // Dimension check: (USD M * 1000 = USD k) / (kt) = USD/t
  const preTaxMarginNeededPerTon =
    (evCopperUsdM * 1000) / (corpMinedKt * annuityFactor * (1 - taxDecimal));
  const result = (corpAiscUsdTon + preTaxMarginNeededPerTon) / (1 - gaDecimal);
  return Number.isFinite(result) ? result : null;
}

export function forwardReconstructCopperEvUsdM(args: {
  impliedCopperUsdTonExact: number;
  corpAiscUsdTon: number;
  corpMinedKt: number;
  annuityFactor: number;
  taxDecimal: number;
  gaDecimal: number;
}): number | null {
  const { impliedCopperUsdTonExact, corpAiscUsdTon, corpMinedKt, annuityFactor, taxDecimal, gaDecimal } = args;
  const afterTaxFcfPerTon = (impliedCopperUsdTonExact * (1 - gaDecimal) - corpAiscUsdTon) * (1 - taxDecimal);
  const evUsdM = (afterTaxFcfPerTon * corpMinedKt * annuityFactor) / 1000;
  return Number.isFinite(evUsdM) ? evUsdM : null;
}

export function computeCopperCompanyValuationRows(
  snapshotOrNormalized: MarketSnapshot | NormalizedMarketSnapshot,
  params: CopperValuationParams
): CopperCompanyValuationRow[] {
  const normalized: NormalizedMarketSnapshot =
    'equitiesByGroup' in snapshotOrNormalized
      ? snapshotOrNormalized
      : normalizeMarketSnapshot(snapshotOrNormalized);

  const referenceCopperUsdTon =
    params.referenceCopperUsdTon ?? params.spotCopperUsdTon ?? 0;
  const benchmarkSourceApplied: 'snapshot' | 'manual' =
    params.benchmarkSource ?? 'snapshot';
  const benchmarkAllowed =
    benchmarkSourceApplied === 'manual' || normalized.benchmarks.copperBenchmarkFresh;
  const effectiveRefCu = benchmarkAllowed ? referenceCopperUsdTon : 0;

  const taxDecimal = params.effectiveTaxRatePct / 100;
  const gaDecimal = params.corporateOverheadPct / 100;
  const taxValid = Number.isFinite(taxDecimal) && taxDecimal >= 0 && taxDecimal < 1;
  const gaValid = Number.isFinite(gaDecimal) && gaDecimal >= 0 && gaDecimal < 1;

  const rows: CopperCompanyValuationRow[] = [];

  for (const profile of COPPER_COMPANY_PROFILES) {
    const copperPurityPct = profile.grossProfitMix.minedCopperPct;
    if (params.onlyHighPurityCopperMiners && copperPurityPct < 50) {
      continue;
    }

    const evaluated =
      normalized.equitiesByGroup.get(profile.companyGroup) ??
      evaluateEquityQuality({
        companyGroup: profile.companyGroup,
        rawQuote: null,
        fxPerUsd: normalized.fx,
        snapshotAtUtc: normalized.snapshotAtUtc,
        asOfDate: normalized.snapshotDate,
      });

    const mines = COPPER_MINES.filter(
      (m) =>
        (m.companyGroup === profile.companyGroup ||
          (profile.companyGroup === 'Ivanhoe Mines' && m.id === 'cu-kamoa-kakula')) &&
        m.outputKt > 0 &&
        m.equityPct > 0
    );
    const totalEqOut = mines.reduce(
      (acc, m) => acc + (m.outputKt * m.equityPct) / 100,
      0
    );

    let t1 = 0;
    let t2 = 0;
    let t3 = 0;
    if (totalEqOut > 0) {
      for (const m of mines) {
        const w = (m.outputKt * m.equityPct) / 100 / totalEqOut;
        if (m.jurisdictionRisk === 'Tier-1') t1 += w;
        else if (m.jurisdictionRisk === 'Tier-2') t2 += w;
        else t3 += w;
      }
    }

    let waccSource: WaccSourceType;
    let appliedWaccPct: number;
    let waccExplanationCn: string;
    if (!params.useJurisdictionTieredWacc) {
      waccSource = 'uniform_selected';
      appliedWaccPct = params.uniformWaccPct;
      waccExplanationCn = `用户选用统一折现率 ${params.uniformWaccPct.toFixed(2)}%`;
    } else if (totalEqOut > 0) {
      waccSource = 'jurisdiction_tiered';
      appliedWaccPct = Number((t1 * 8.0 + t2 * 10.0 + t3 * 13.0).toFixed(2));
      waccExplanationCn = `按已追踪铜矿权益产量加权（T1 ${(t1 * 100).toFixed(0)}% / T2 ${(t2 * 100).toFixed(0)}% / T3 ${(t3 * 100).toFixed(0)}%）`;
    } else {
      waccSource = 'uniform_fallback_no_equity_output';
      appliedWaccPct = params.uniformWaccPct;
      waccExplanationCn = `缺少可加权的铜矿权益产量，示例采用统一 ${params.uniformWaccPct.toFixed(1)}%`;
    }

    const corpMinedKt = profile.annualReportCopper.corpMinedCopperKt;
    const corpReservesMt = profile.annualReportCopper.totalReservesMt;

    // NO silent 18-year fallback when output or reserves missing!
    const rawReserveLifeYears =
      corpMinedKt > 0 && corpReservesMt > 0
        ? (corpReservesMt * 1000) / corpMinedKt
        : null;
    const reserveLifeYears =
      rawReserveLifeYears !== null
        ? Math.min(30, Math.max(8, Math.round(rawReserveLifeYears)))
        : null;

    const r = appliedWaccPct / 100;
    const annuityFactor =
      reserveLifeYears !== null ? computeAnnuityFactor(r, reserveLifeYears) : null;

    const calcErrors: string[] = [];
    const marketCapUsdM = evaluated.marketCapUsdM;
    const netDebtUsdM = evaluated.netDebtUsdM;
    if (marketCapUsdM !== null && netDebtUsdM === null) {
      calcErrors.push('missing_net_debt');
    }
    // NO artificial $50M EV floor!
    const evTotalUsdM =
      marketCapUsdM !== null && netDebtUsdM !== null
        ? marketCapUsdM + netDebtUsdM
        : null;
    if (evTotalUsdM !== null && evTotalUsdM <= 0) {
      calcErrors.push('non_positive_ev');
    }

    const purityValid =
      Number.isFinite(copperPurityPct) && copperPurityPct > 0 && copperPurityPct <= 100;
    if (!purityValid) calcErrors.push('invalid_purity');

    const evCopperUsdM =
      evTotalUsdM !== null && evTotalUsdM > 0 && purityValid
        ? evTotalUsdM * (copperPurityPct / 100)
        : null;

    if (corpMinedKt <= 0 || corpReservesMt <= 0) {
      calcErrors.push('missing_output_or_reserves');
    }
    if (!taxValid || !gaValid) {
      calcErrors.push('invalid_tax_or_overhead');
    }

    const corpC1UsdLb = profile.annualReportCopper.corpC1UsdLb;
    const corpAiscUsdLb = profile.annualReportCopper.corpAiscUsdLb;
    const corpAiscUsdTon = corpAiscUsdLb * LB_PER_TONNE;

    const quoteUsable =
      evaluated.quality.eligibility === 'rankable' ||
      evaluated.quality.eligibility === 'scenarioOnly';

    const canCalculate =
      quoteUsable &&
      calcErrors.length === 0 &&
      evCopperUsdM !== null &&
      evCopperUsdM > 0 &&
      corpMinedKt > 0 &&
      annuityFactor !== null &&
      annuityFactor > 0;

    const impliedCopperUsdTonExact = canCalculate
      ? solveImpliedCopperPriceExact({
          corpAiscUsdTon,
          evCopperUsdM: evCopperUsdM!,
          corpMinedKt,
          annuityFactor: annuityFactor!,
          taxDecimal,
          gaDecimal,
        })
      : null;

    const impliedCopperUsdTon =
      impliedCopperUsdTonExact !== null ? Math.round(impliedCopperUsdTonExact) : null;
    const impliedCopperUsdLb =
      impliedCopperUsdTonExact !== null
        ? Number((impliedCopperUsdTonExact / LB_PER_TONNE).toFixed(2))
        : null;

    const deviationPct =
      impliedCopperUsdTonExact !== null && effectiveRefCu > 0
        ? Number(((impliedCopperUsdTonExact / effectiveRefCu - 1) * 100).toFixed(1))
        : null;

    const discountToSpotPct =
      impliedCopperUsdTon !== null && effectiveRefCu > 0
        ? Number(
            (((effectiveRefCu - impliedCopperUsdTon) / effectiveRefCu) * 100).toFixed(1)
          )
        : null;

    const forwardCheckEvUsdM =
      impliedCopperUsdTonExact !== null && annuityFactor !== null
        ? forwardReconstructCopperEvUsdM({
            impliedCopperUsdTonExact,
            corpAiscUsdTon,
            corpMinedKt,
            annuityFactor,
            taxDecimal,
            gaDecimal,
          })
        : null;

    const forwardCheckRelError =
      forwardCheckEvUsdM !== null && evCopperUsdM !== null && evCopperUsdM > 0
        ? Math.abs(forwardCheckEvUsdM - evCopperUsdM) / evCopperUsdM
        : null;

    const evPerReserveTon =
      canCalculate && evCopperUsdM !== null && corpReservesMt > 0
        ? Math.round(evCopperUsdM / corpReservesMt)
        : null;
    const evPerOutputTon =
      canCalculate && evCopperUsdM !== null && corpMinedKt > 0
        ? Math.round((evCopperUsdM * 1000) / corpMinedKt)
        : null;

    const finalEligibility =
      calcErrors.length > 0 ? 'excluded' : evaluated.quality.eligibility;
    const finalQuality: Quality = {
      ...evaluated.quality,
      eligibility: finalEligibility,
      reasons: [...new Set([...evaluated.quality.reasons, ...calcErrors])],
    };
    const canRank = canCalculate && finalQuality.eligibility === 'rankable';

    const bridge: ValueBridgeStep[] = [
      {
        stepId: 'F1',
        label: '简化企业价值 (EV)',
        formula: '市值 + 净债务',
        inputsSummary:
          marketCapUsdM !== null && netDebtUsdM !== null
            ? `${marketCapUsdM.toLocaleString('en-US', { maximumFractionDigits: 1 })} + (${netDebtUsdM.toLocaleString('en-US', { maximumFractionDigits: 1 })})`
            : '缺失',
        value: evTotalUsdM,
        displayValue: evTotalUsdM !== null ? Math.round(evTotalUsdM).toLocaleString('en-US') : '待核',
        unit: '百万美元',
        asOf: evaluated.quality.observedAt ?? evaluated.quality.fetchedAt,
        sourceId: evaluated.quality.sourceId,
      },
      {
        stepId: 'F2',
        label: '分配至矿铜业务的 EV',
        formula: '简化 EV × 自产矿铜毛利占比（毛利占比分摊估算）',
        inputsSummary: evTotalUsdM !== null ? `${Math.round(evTotalUsdM)} × ${copperPurityPct}%` : '—',
        value: evCopperUsdM,
        displayValue: evCopperUsdM !== null ? Math.round(evCopperUsdM).toLocaleString('en-US') : '—',
        unit: '百万美元',
        asOf: 'FY2024 年报口径',
        sourceId: profile.filingSource,
        warning: '毛利占比分摊估算（非严格分部 NAV SOTP）；若铜金矿已在铜成本抵扣副产金，请勿在合并估值中重复计入该金收入',
      },
      {
        stepId: 'F3',
        label: '年矿产铜产量',
        formula: '年报自产矿铜千吨 (kt)',
        inputsSummary: `${corpMinedKt.toFixed(1)} kt`,
        value: corpMinedKt,
        displayValue: `${corpMinedKt.toFixed(1)} kt`,
        unit: '千吨',
        asOf: '2024 年度披露口径',
        sourceId: profile.filingSource,
      },
      {
        stepId: 'F4',
        label: '储采比 → 模型年限',
        formula: '(P&P 储量 Mt × 1000) ÷ 年产量 kt（区间 8–30 年）',
        inputsSummary:
          rawReserveLifeYears !== null
            ? `${corpReservesMt} Mt ÷ ${corpMinedKt} kt = ${rawReserveLifeYears.toFixed(1)} 年`
            : '缺失',
        value: reserveLifeYears,
        displayValue:
          rawReserveLifeYears !== null && reserveLifeYears !== null
            ? `${rawReserveLifeYears.toFixed(1)} → ${reserveLifeYears} 年`
            : '缺失',
        unit: '年',
        asOf: '2024 年报储量口径',
        sourceId: profile.filingSource,
      },
      {
        stepId: 'F5',
        label: '折现率与年金因子 (AF)',
        formula: r === 0 ? 'AF = n (r = 0)' : 'AF = [1 − (1 + r)^(−n)] / r',
        inputsSummary: `r = ${appliedWaccPct.toFixed(2)}%, n = ${reserveLifeYears ?? '—'}`,
        value: annuityFactor,
        displayValue: annuityFactor !== null ? `${appliedWaccPct.toFixed(2)}% (AF ${annuityFactor.toFixed(3)})` : '—',
        unit: '% / 倍',
        asOf: '模型研究假设',
        sourceId: 'jurisdiction_wacc_model',
        warning: waccExplanationCn,
      },
      {
        stepId: 'F6',
        label: '反推隐含长期铜价',
        formula: '[AISC($/t) + 矿铜EV×1000 / (年产kt × AF × (1−税率))] / (1−额外费率)',
        inputsSummary: `AISC $${Math.round(corpAiscUsdTon)}/t (C1 $${corpC1UsdLb.toFixed(2)}/lb), 税率 ${params.effectiveTaxRatePct}%, 额外费率 ${params.corporateOverheadPct}%`,
        value: impliedCopperUsdTonExact,
        displayValue: impliedCopperUsdTon !== null ? `$${impliedCopperUsdTon.toLocaleString('en-US')}/t` : '不适用',
        unit: '美元/吨',
        asOf: evaluated.quality.observedAt ?? evaluated.quality.fetchedAt,
        sourceId: 'copper_valuation_engine_v2',
      },
      {
        stepId: 'F7',
        label: '相对比较基准偏离',
        formula: '隐含铜价(未舍入) ÷ 比较基准 − 1',
        inputsSummary:
          impliedCopperUsdTonExact !== null && referenceCopperUsdTon > 0
            ? `${impliedCopperUsdTonExact.toFixed(1)} ÷ ${referenceCopperUsdTon.toFixed(0)} − 1`
            : '—',
        value: deviationPct,
        displayValue: deviationPct !== null ? `${deviationPct > 0 ? '+' : ''}${deviationPct.toFixed(1)}%` : '—',
        unit: '%',
        asOf: normalized.snapshotAtUtc,
        sourceId: normalized.benchmarks.copperFuturesProxyTon.sourceId,
      },
    ];

    rows.push({
      companyId: evaluated.companyId,
      issuerId: evaluated.master?.issuerId ?? `issuer:${evaluated.companyId}`,
      securityId: evaluated.securityId,
      master: evaluated.master,
      profile,
      quote: evaluated.rawQuote,
      listingStatus: evaluated.listingState,
      quality: finalQuality,
      canCalculate,
      canRank,
      isListed: canRank,
      marketCapUsdM,
      netDebtUsdM,
      evTotalUsdM,
      copperPurityPct,
      evCopperUsdM,
      corpMinedKt,
      corpReservesMt,
      rawReserveLifeYears,
      reserveLifeYears,
      appliedWaccPct,
      waccSource,
      waccExplanationCn,
      tier3SharePct: totalEqOut > 0 ? Math.round(t3 * 100) : null,
      corpC1UsdLb,
      corpAiscUsdLb,
      corpAiscUsdTon: Math.round(corpAiscUsdTon),
      evPerReserveTon,
      evPerOutputTon,
      impliedCopperUsdTonExact,
      impliedCopperUsdTon,
      impliedCopperUsdLb,
      deviationPct,
      benchmarkReliable: benchmarkAllowed && effectiveRefCu > 0,
      benchmarkSourceApplied,
      discountToSpotPct,
      forwardCheckEvUsdM,
      forwardCheckRelError,
      bridge,
      calculationErrors: calcErrors,
    });
  }

  return rows;
}

/* ============================================================================
   Copper Smelter TC/RC & By-Product Unit-Verified Economics (M3.2)
   ============================================================================ */

export interface CopperSmelterInputs {
  /** Treatment charge in USD per dry metric tonne (dmt) of concentrate */
  tcUsdPerDmt: number;
  /** Refining charge in US cents per payable pound of copper (c/lb). Typical 10:1 with TC (e.g. TC 6 -> RC 0.6 c/lb) */
  rcCentsPerLb: number;
  /** Copper concentrate grade (%, typically 25–26%) */
  concentrateGradePct: number;
  /** Payable recovery rate (%, typically 96.5%) */
  payableRecoveryPct: number;
  /** Sulfuric acid realized price (RMB/t acid) */
  sulfuricAcidRmbPerTon: number;
  /** Acid yield per tonne of cathode copper (tonnes acid / tonne Cu, typically 3.5) */
  acidYieldTonPerTonCu: number;
  /** Free-metal & precious-metal recovery margin (RMB/t Cu) */
  freeMetalRmbPerTonCu: number;
  /** Smelting & refining cash operating cost (RMB/t Cu) */
  smeltOpCostRmbPerTonCu: number;
  /** FX rate: CNY per 1 USD */
  cnyPerUsd: number;
}

export interface CopperSmelterBreakdown {
  dmtConcPerTonCu: number;
  tcRevenueUsdPerTonCu: number;
  rcRevenueUsdPerTonCu: number;
  tcRcTotalRmbPerTonCu: number;
  acidRevenueRmbPerTonCu: number;
  freeMetalRevenueRmbPerTonCu: number;
  totalRevenueRmbPerTonCu: number;
  netCashMarginRmbPerTonCu: number;
}

/**
 * Unit-consistent copper smelter cash margin calculator:
 * - TC is strictly quoted in $/dmt concentrate -> multiplied by dmt concentrate required per tonne payable Cu.
 * - RC is strictly quoted in cents/lb payable Cu -> converted via (rcCents/100) * 2204.62262 USD/t Cu.
 * - Sulfuric acid & free metal are itemized separately in RMB/t Cu.
 */
export function computeCopperSmelterEconomics(
  inputs: CopperSmelterInputs
): CopperSmelterBreakdown | null {
  const grade = inputs.concentrateGradePct / 100;
  const recovery = inputs.payableRecoveryPct / 100;
  if (grade <= 0 || recovery <= 0 || inputs.cnyPerUsd <= 0) return null;

  const dmtConcPerTonCu = 1 / (grade * recovery);
  const tcRevenueUsdPerTonCu = inputs.tcUsdPerDmt * dmtConcPerTonCu;
  const rcRevenueUsdPerTonCu = (inputs.rcCentsPerLb / 100) * LB_PER_TONNE;
  const tcRcTotalRmbPerTonCu = (tcRevenueUsdPerTonCu + rcRevenueUsdPerTonCu) * inputs.cnyPerUsd;
  const acidRevenueRmbPerTonCu = inputs.sulfuricAcidRmbPerTon * inputs.acidYieldTonPerTonCu;
  const freeMetalRevenueRmbPerTonCu = inputs.freeMetalRmbPerTonCu;
  const totalRevenueRmbPerTonCu =
    tcRcTotalRmbPerTonCu + acidRevenueRmbPerTonCu + freeMetalRevenueRmbPerTonCu;
  const netCashMarginRmbPerTonCu = totalRevenueRmbPerTonCu - inputs.smeltOpCostRmbPerTonCu;

  return {
    dmtConcPerTonCu,
    tcRevenueUsdPerTonCu,
    rcRevenueUsdPerTonCu,
    tcRcTotalRmbPerTonCu,
    acidRevenueRmbPerTonCu,
    freeMetalRevenueRmbPerTonCu,
    totalRevenueRmbPerTonCu,
    netCashMarginRmbPerTonCu,
  };
}

// ==================== Dynamic Copper C1 Cost Curve Shock Engine ====================

export interface CopperCostCurveShockParams {
  powerEnergyChangePct: number;
  producerFxChangePct: number;
  byProductPriceChangePct: number;
  tcRcDeltaUsdDmt: number;
}

export interface CopperCostCurvePoint {
  mine: CopperMine;
  baseC1Lb: number;
  shockedC1Lb: number;
  outputKt: number;
  cumStartKt: number;
  cumEndKt: number;
}

export interface CopperCostCurveSimulation {
  baseCurve: CopperCostCurvePoint[];
  shockedCurve: CopperCostCurvePoint[];
  totalOutputKt: number;
  baseP50Lb: number;
  shockedP50Lb: number;
  baseP75Lb: number;
  shockedP75Lb: number;
  baseP90Lb: number;
  shockedP90Lb: number;
}

function getCuPercentile(
  curve: CopperCostCurvePoint[],
  totalKt: number,
  q: number,
  useShocked: boolean
): number {
  const target = totalKt * q;
  for (const pt of curve) {
    if (pt.cumEndKt >= target) {
      return useShocked ? pt.shockedC1Lb : pt.baseC1Lb;
    }
  }
  const last = curve[curve.length - 1];
  if (!last) return 0;
  return useShocked ? last.shockedC1Lb : last.baseC1Lb;
}

export function simulateDynamicCopperCostCurve(
  mines: CopperMine[],
  shock: CopperCostCurveShockParams
): CopperCostCurveSimulation {
  const activeMines = mines.filter(
    (m) => m.outputKt > 0 && m.status !== '违宪停产封存'
  );

  const shockedList = activeMines.map((mine) => {
    const baseGrossBeforeCreditLb = Math.max(1.35, mine.c1UsdPerLb + 0.35);

    const isSxEwHeavy = mine.processType === '湿法阴极铜 (SX-EW)';
    const isChileDesal = mine.countryCn === '智利';
    const powerWeight = isSxEwHeavy ? 0.28 : isChileDesal ? 0.24 : 0.19;
    const powerDeltaLb =
      baseGrossBeforeCreditLb * powerWeight * (shock.powerEnergyChangePct / 100);

    const fxShare = mine.countryCn === '美国' ? 0.0 : 0.46;
    const fxDeltaLb =
      baseGrossBeforeCreditLb * fxShare * (shock.producerFxChangePct / 100);

    let estimatedCreditLb = 0.08;
    const bpText = mine.byProducts.join(' ');
    if (mine.id === 'cu-grasberg') {
      estimatedCreditLb = 1.65;
    } else if (mine.id === 'cu-cukaru-peki' || mine.id === 'cu-olympic-dam') {
      estimatedCreditLb = 0.85;
    } else if (mine.id === 'cu-kghm-lubin') {
      estimatedCreditLb = 0.72;
    } else if (
      bpText.includes('金') ||
      bpText.includes('钼') ||
      bpText.includes('钴') ||
      bpText.includes('锌')
    ) {
      estimatedCreditLb = 0.38;
    }
    const byProductDeltaLb =
      -estimatedCreditLb * (shock.byProductPriceChangePct / 100);

    const concRatio =
      mine.processType === '浮选铜精矿'
        ? 1.0
        : mine.processType === '精矿 + 湿法联合'
          ? 0.65
          : 0.0;
    const tcRcDeltaLb = concRatio * (shock.tcRcDeltaUsdDmt / 10) * 0.0274;

    const shockedC1Lb = Number(
      Math.max(
        -0.35,
        mine.c1UsdPerLb + powerDeltaLb + fxDeltaLb + byProductDeltaLb + tcRcDeltaLb
      ).toFixed(2)
    );

    return {
      mine,
      baseC1Lb: mine.c1UsdPerLb,
      shockedC1Lb,
    };
  });

  const baseSorted = [...shockedList].sort((a, b) => a.baseC1Lb - b.baseC1Lb);
  let cumBase = 0;
  const baseCurve: CopperCostCurvePoint[] = baseSorted.map((item) => {
    const start = cumBase;
    cumBase += item.mine.outputKt;
    return {
      mine: item.mine,
      baseC1Lb: item.baseC1Lb,
      shockedC1Lb: item.shockedC1Lb,
      outputKt: item.mine.outputKt,
      cumStartKt: start,
      cumEndKt: cumBase,
    };
  });

  const shockedSorted = [...shockedList].sort(
    (a, b) => a.shockedC1Lb - b.shockedC1Lb
  );
  let cumShock = 0;
  const shockedCurve: CopperCostCurvePoint[] = shockedSorted.map((item) => {
    const start = cumShock;
    cumShock += item.mine.outputKt;
    return {
      mine: item.mine,
      baseC1Lb: item.baseC1Lb,
      shockedC1Lb: item.shockedC1Lb,
      outputKt: item.mine.outputKt,
      cumStartKt: start,
      cumEndKt: cumShock,
    };
  });

  const totalOutputKt = cumBase;
  return {
    baseCurve,
    shockedCurve,
    totalOutputKt,
    baseP50Lb: getCuPercentile(baseCurve, totalOutputKt, 0.5, false),
    shockedP50Lb: getCuPercentile(shockedCurve, totalOutputKt, 0.5, true),
    baseP75Lb: getCuPercentile(baseCurve, totalOutputKt, 0.75, false),
    shockedP75Lb: getCuPercentile(shockedCurve, totalOutputKt, 0.75, true),
    baseP90Lb: getCuPercentile(baseCurve, totalOutputKt, 0.9, false),
    shockedP90Lb: getCuPercentile(shockedCurve, totalOutputKt, 0.9, true),
  };
}
