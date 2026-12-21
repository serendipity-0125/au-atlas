import type { CompanyProfile } from '../types/company';
import type {
  EquityQuoteSnapshot,
  MarketSnapshot,
  Quality,
  SecurityState,
} from '../types/market';
import type { GoldMine } from '../types/mine';
import { COMPANY_PROFILES } from '../data/companyProfiles';
import { GOLD_MINES, hasCostSample, isPositive, type CostSample } from '../data/goldMines';
import type { AiscCorporateGaStatus, SecurityMasterRecord } from '../data/securityMaster';
import {
  evaluateEquityQuality,
  normalizeMarketSnapshot,
  type NormalizedMarketSnapshot,
} from './marketQuality';
import { KOZ_PER_TONNE, tonnesToKoz } from './units';

/** @deprecated Use KOZ_PER_TONNE (thousand troy oz per metric tonne = 32.1507466) */
export const OZ_PER_TONNE = KOZ_PER_TONNE;

export interface ValuationParams {
  /** Comparison reference gold price ($/oz). Changing this NEVER alters implied gold prices. */
  referenceGoldUsdOz: number;
  /** @deprecated Alias for referenceGoldUsdOz kept for backward compatibility */
  spotGoldUsdOz?: number;
  useJurisdictionTieredWacc: boolean;
  uniformWaccPct: number;
  effectiveTaxRatePct: number;
  corporateOverheadPct: number;
  onlyPureGoldMiners: boolean;
  /**
   * When true (default for formal baseline), companies whose disclosed AISC already includes
   * corporate G&A (per WGC guidance) apply 0% extra G&A to prevent double counting.
   * Set false explicitly for the named "旧版统一 7% 情景".
   */
  respectAiscGaIncluded?: boolean;
  /** Allow legacy 38-row replay behavior ONLY for historical migration verification */
  legacyReplayMode?: boolean;
  /**
   * 'snapshot' (DEFAULT): enforces snapshot GC=F freshness; blocks deviation/comparison when stale/unverified
   *                       while preserving independent impliedGoldUsdOz!
   * 'manual': explicit user scenario benchmark price.
   */
  benchmarkSource?: 'snapshot' | 'manual';
}

export interface ValueBridgeStep {
  stepId: 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6' | 'F7';
  label: string;
  formula: string;
  inputsSummary: string;
  value: number | null;
  displayValue: string;
  unit: string;
  asOf: string | null;
  sourceId: string | null;
  warning?: string;
}

export interface GaSensitivityCheck {
  /** Fixed 0% extra overhead implied price ($/oz, exact) */
  priceAt0Exact: number | null;
  /** Fixed 7% extra overhead implied price ($/oz, exact) */
  priceAt7Exact: number | null;
  priceAt0: number | null;
  priceAt7: number | null;
  /** Deviation vs benchmark at 0% G&A (%) */
  devAt0Pct: number | null;
  /** Deviation vs benchmark at 7% G&A (%) */
  devAt7Pct: number | null;
  /** Strictly opposite signs around benchmark: (p0 - ref) * (p7 - ref) < 0 */
  flipsDirection: boolean;
  /** Exactly hits benchmark at either 0% or 7% endpoint */
  touchesBenchmark: boolean;
}

export type WaccSourceType =
  | 'jurisdiction_tiered'
  | 'uniform_fallback_no_equity_output'
  | 'uniform_selected';

export interface CompanyValuationRow {
  companyId: string;
  issuerId: string;
  securityId: string | null;
  master: SecurityMasterRecord | null;
  profile: CompanyProfile;
  quote: EquityQuoteSnapshot | null;
  listingStatus: SecurityState;
  quality: Quality;
  canCalculate: boolean;
  canRank: boolean;
  /** @deprecated Prefer canRank / listingStatus */
  isListed: boolean;
  marketCapUsdM: number | null;
  netDebtUsdM: number | null;
  /** Raw simplified EV = MarketCap + NetDebt (USD M, NO artificial floor) */
  evTotalUsdM: number | null;
  goldPurityPct: number;
  /** Gross-profit-share allocated EV for gold business (USD M; explicitly NOT strict SOTP) */
  evGoldUsdM: number | null;
  corpMinedTonnes: number;
  corpMinedKoz: number;
  corpReservesTonnes: number;
  corpReservesKoz: number;
  rawReserveLifeYears: number | null;
  reserveLifeYears: number | null;
  isLifeCapped: boolean;
  appliedWaccPct: number;
  waccSource: WaccSourceType;
  waccExplanationCn: string;
  mineEquityOutputTonnes: number;
  mineOutputCoveragePct: number | null;
  tier3SharePct: number | null;
  corpAiscUsdOz: number;
  aiscCorporateGaStatus: AiscCorporateGaStatus;
  appliedOverheadPct: number;
  gaDoubleCountPrevented: boolean;
  evPerReserveOz: number | null;
  evPerOutputOz: number | null;
  /** Unrounded market-implied long-term gold price ($/oz) */
  impliedGoldUsdOzExact: number | null;
  /** Rounded display implied gold price ($/oz) */
  impliedGoldUsdOz: number | null;
  /**
   * Relative deviation vs reference benchmark = (impliedExact / reference - 1) * 100.
   * Positive = implied price ABOVE reference; Negative = implied price BELOW reference.
   */
  deviationPct: number | null;
  benchmarkReliable: boolean;
  benchmarkSourceApplied: 'snapshot' | 'manual';
  /** @deprecated Inverse sign legacy field kept only for temporary migration */
  discountToSpotPct: number | null;
  /** Forward DCF EV reconstruction from unrounded impliedGoldUsdOzExact */
  forwardCheckEvUsdM: number | null;
  forwardCheckRelError: number | null;
  gaSensitivity: GaSensitivityCheck;
  bridge: ValueBridgeStep[];
  calculationErrors: string[];
}

export function computeAnnuityFactor(rateDecimal: number, years: number): number | null {
  if (!Number.isFinite(rateDecimal) || !Number.isFinite(years) || years <= 0 || rateDecimal < 0) {
    return null;
  }
  if (rateDecimal === 0) return years;
  return (1 - Math.pow(1 + rateDecimal, -years)) / rateDecimal;
}

export function solveImpliedGoldPriceExact(args: {
  corpAiscUsdOz: number;
  evGoldUsdM: number;
  corpMinedKoz: number;
  annuityFactor: number;
  taxDecimal: number;
  gaDecimal: number;
}): number | null {
  const { corpAiscUsdOz, evGoldUsdM, corpMinedKoz, annuityFactor, taxDecimal, gaDecimal } = args;
  if (
    !Number.isFinite(corpAiscUsdOz) ||
    !Number.isFinite(evGoldUsdM) ||
    evGoldUsdM <= 0 ||
    !Number.isFinite(corpMinedKoz) ||
    corpMinedKoz <= 0 ||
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
  const preTaxMarginNeededPerOz =
    (evGoldUsdM * 1000) / (corpMinedKoz * annuityFactor * (1 - taxDecimal));
  const result = (corpAiscUsdOz + preTaxMarginNeededPerOz) / (1 - gaDecimal);
  return Number.isFinite(result) ? result : null;
}

/**
 * Forward check: substitute unrounded implied price back into steady-state cash flow NPV
 * to verify exact EV reconstruction within floating-point tolerance (< 1e-6).
 */
export function forwardReconstructGoldEvUsdM(args: {
  impliedGoldUsdOzExact: number;
  corpAiscUsdOz: number;
  corpMinedKoz: number;
  annuityFactor: number;
  taxDecimal: number;
  gaDecimal: number;
}): number | null {
  const { impliedGoldUsdOzExact, corpAiscUsdOz, corpMinedKoz, annuityFactor, taxDecimal, gaDecimal } = args;
  const netPriceAfterGa = impliedGoldUsdOzExact * (1 - gaDecimal);
  const preTaxMarginPerOz = netPriceAfterGa - corpAiscUsdOz;
  const afterTaxFcfPerOz = preTaxMarginPerOz * (1 - taxDecimal);
  const evUsdM = (afterTaxFcfPerOz * corpMinedKoz * annuityFactor) / 1000;
  return Number.isFinite(evUsdM) ? evUsdM : null;
}

export interface RequiredOutputSolverResult {
  valid: boolean;
  requiredTonnesPerYear: number | null;
  currentTonnesPerYear: number;
  deltaTonnesPerYear: number | null;
  deltaPct: number | null;
  afterTaxMarginPerOz: number | null;
  reason: string | null;
  disclosure: string;
}

/**
 * Buy-side reverse solver (M5.A.2):
 * Holding long-term gold price, AISC, overhead, tax rate, WACC, and FIXED mine life n constant,
 * solves the annual mined gold output (tonnes/yr) required to justify current gold-allocated EV.
 */
export function solveRequiredAnnualOutputTonnes(args: {
  targetGoldUsdOz: number;
  corpAiscUsdOz: number;
  evGoldUsdM: number | null;
  reserveLifeYears: number | null;
  appliedWaccPct: number;
  effectiveTaxRatePct: number;
  corporateOverheadPct: number;
  currentTonnesPerYear: number;
}): RequiredOutputSolverResult {
  const disclosure =
    '固定模型寿命 n 不变（未将寿命同步重设为“储量÷待求产量”），且未计入新增产能所需资本开支。';
  const tax = args.effectiveTaxRatePct / 100;
  const ga = args.corporateOverheadPct / 100;
  const r = args.appliedWaccPct / 100;

  if (args.evGoldUsdM === null || !Number.isFinite(args.evGoldUsdM) || args.evGoldUsdM <= 0) {
    return {
      valid: false,
      requiredTonnesPerYear: null,
      currentTonnesPerYear: args.currentTonnesPerYear,
      deltaTonnesPerYear: null,
      deltaPct: null,
      afterTaxMarginPerOz: null,
      reason: '黄金业务 EV 缺失或非正，无法反推所需产量。',
      disclosure,
    };
  }
  if (args.reserveLifeYears === null || args.reserveLifeYears <= 0) {
    return {
      valid: false,
      requiredTonnesPerYear: null,
      currentTonnesPerYear: args.currentTonnesPerYear,
      deltaTonnesPerYear: null,
      deltaPct: null,
      afterTaxMarginPerOz: null,
      reason: '缺少有效模型年限，无法构建年金因子。',
      disclosure,
    };
  }
  if (!Number.isFinite(tax) || tax < 0 || tax >= 1 || !Number.isFinite(ga) || ga < 0 || ga >= 1) {
    return {
      valid: false,
      requiredTonnesPerYear: null,
      currentTonnesPerYear: args.currentTonnesPerYear,
      deltaTonnesPerYear: null,
      deltaPct: null,
      afterTaxMarginPerOz: null,
      reason: '税率或额外费用率超出 [0%, 100%) 有效区间。',
      disclosure,
    };
  }
  if (!Number.isFinite(args.targetGoldUsdOz) || args.targetGoldUsdOz <= 0) {
    return {
      valid: false,
      requiredTonnesPerYear: null,
      currentTonnesPerYear: args.currentTonnesPerYear,
      deltaTonnesPerYear: null,
      deltaPct: null,
      afterTaxMarginPerOz: null,
      reason: '目标长期金价必须大于 0。',
      disclosure,
    };
  }

  const af = computeAnnuityFactor(r, args.reserveLifeYears);
  if (af === null || af <= 0) {
    return {
      valid: false,
      requiredTonnesPerYear: null,
      currentTonnesPerYear: args.currentTonnesPerYear,
      deltaTonnesPerYear: null,
      deltaPct: null,
      afterTaxMarginPerOz: null,
      reason: '折现率参数无效，无法计算年金因子。',
      disclosure,
    };
  }

  const preTaxMargin = args.targetGoldUsdOz * (1 - ga) - args.corpAiscUsdOz;
  if (preTaxMargin <= 0) {
    return {
      valid: false,
      requiredTonnesPerYear: null,
      currentTonnesPerYear: args.currentTonnesPerYear,
      deltaTonnesPerYear: null,
      deltaPct: null,
      afterTaxMarginPerOz: preTaxMargin * (1 - tax),
      reason: '在当前金价与费用率下单位税前利润为负或零，无有效正产量解。',
      disclosure,
    };
  }

  const afterTaxMargin = preTaxMargin * (1 - tax);
  const reqKoz = (args.evGoldUsdM * 1000) / (afterTaxMargin * af);
  const reqTonnes = reqKoz / KOZ_PER_TONNE;
  const deltaTonnes = reqTonnes - args.currentTonnesPerYear;
  const deltaPct =
    args.currentTonnesPerYear > 0 ? (deltaTonnes / args.currentTonnesPerYear) * 100 : null;

  return {
    valid: true,
    requiredTonnesPerYear: reqTonnes,
    currentTonnesPerYear: args.currentTonnesPerYear,
    deltaTonnesPerYear: deltaTonnes,
    deltaPct,
    afterTaxMarginPerOz: afterTaxMargin,
    reason: null,
    disclosure,
  };
}

export interface SequentialAttributionResult {
  orderLabel: string;
  basePriceUsdOz: number;
  targetPriceUsdOz: number;
  totalDeltaUsdOz: number;
  steps: {
    id: string;
    label: string;
    fromValue: string;
    toValue: string;
    deltaUsdOz: number;
    runningPriceUsdOz: number;
  }[];
  /** Standalone sum vs sequential sum difference (cross-term interaction) */
  interactionResidualUsdOz: number;
}

/**
 * Buy-side sequential attribution (M5.A.1): "为什么有差异"
 * Switches assumptions sequentially in fixed documented order:
 *   Step 1: WACC -> targetWaccPct
 *   Step 2: Corporate G&A -> targetGaPct
 *   Step 3: Model Life -> targetLifeYears
 * Reports exact step deltas and standalone-vs-sequential interaction residual.
 */
export function computeSequentialAttribution(args: {
  row: CompanyValuationRow;
  targetWaccPct: number;
  targetGaPct: number;
  targetLifeYears: number;
  effectiveTaxRatePct: number;
}): SequentialAttributionResult | null {
  const { row, targetWaccPct, targetGaPct, targetLifeYears, effectiveTaxRatePct } = args;
  if (
    !row.canCalculate ||
    row.evGoldUsdM === null ||
    row.reserveLifeYears === null ||
    row.impliedGoldUsdOzExact === null
  ) {
    return null;
  }
  const tax = effectiveTaxRatePct / 100;
  const evalAt = (waccPct: number, gaPct: number, lifeY: number): number | null => {
    const af = computeAnnuityFactor(waccPct / 100, lifeY);
    if (af === null) return null;
    return solveImpliedGoldPriceExact({
      corpAiscUsdOz: row.corpAiscUsdOz,
      evGoldUsdM: row.evGoldUsdM!,
      corpMinedKoz: row.corpMinedKoz,
      annuityFactor: af,
      taxDecimal: tax,
      gaDecimal: gaPct / 100,
    });
  };

  const p0 = evalAt(row.appliedWaccPct, row.appliedOverheadPct, row.reserveLifeYears);
  const p1 = evalAt(targetWaccPct, row.appliedOverheadPct, row.reserveLifeYears);
  const p2 = evalAt(targetWaccPct, targetGaPct, row.reserveLifeYears);
  const p3 = evalAt(targetWaccPct, targetGaPct, targetLifeYears);
  if (p0 === null || p1 === null || p2 === null || p3 === null) return null;

  // Standalone single-factor deltas for interaction residual disclosure
  const soloWacc = (evalAt(targetWaccPct, row.appliedOverheadPct, row.reserveLifeYears) ?? p0) - p0;
  const soloGa = (evalAt(row.appliedWaccPct, targetGaPct, row.reserveLifeYears) ?? p0) - p0;
  const soloLife = (evalAt(row.appliedWaccPct, row.appliedOverheadPct, targetLifeYears) ?? p0) - p0;
  const totalDelta = p3 - p0;
  const interactionResidual = totalDelta - (soloWacc + soloGa + soloLife);

  return {
    orderLabel: '顺序归因路径：1) 折现率 WACC → 2) 额外总部费率 → 3) 模型年限',
    basePriceUsdOz: p0,
    targetPriceUsdOz: p3,
    totalDeltaUsdOz: totalDelta,
    steps: [
      {
        id: 'wacc',
        label: '切换折现率 WACC',
        fromValue: `${row.appliedWaccPct.toFixed(2)}%`,
        toValue: `${targetWaccPct.toFixed(2)}%`,
        deltaUsdOz: p1 - p0,
        runningPriceUsdOz: p1,
      },
      {
        id: 'ga',
        label: '切换额外总部费率',
        fromValue: `${row.appliedOverheadPct.toFixed(1)}%`,
        toValue: `${targetGaPct.toFixed(1)}%`,
        deltaUsdOz: p2 - p1,
        runningPriceUsdOz: p2,
      },
      {
        id: 'life',
        label: '切换模型年限',
        fromValue: `${row.reserveLifeYears} 年`,
        toValue: `${targetLifeYears} 年`,
        deltaUsdOz: p3 - p2,
        runningPriceUsdOz: p3,
      },
    ],
    interactionResidualUsdOz: interactionResidual,
  };
}

export function computeCompanyValuationRows(
  snapshotOrNormalized: MarketSnapshot | NormalizedMarketSnapshot,
  params: ValuationParams
): CompanyValuationRow[] {
  const normalized: NormalizedMarketSnapshot =
    'equitiesByGroup' in snapshotOrNormalized
      ? snapshotOrNormalized
      : normalizeMarketSnapshot(snapshotOrNormalized);

  const referenceGoldUsdOz =
    params.referenceGoldUsdOz ?? params.spotGoldUsdOz ?? 0;
  const benchmarkSourceApplied: 'snapshot' | 'manual' =
    params.benchmarkSource ?? 'snapshot';
  const benchmarkAllowed =
    benchmarkSourceApplied === 'manual' || normalized.benchmarks.goldBenchmarkFresh;
  const effectiveRefForDeviation = benchmarkAllowed ? referenceGoldUsdOz : 0;

  const taxDecimal = params.effectiveTaxRatePct / 100;
  const requestedGaDecimal = params.corporateOverheadPct / 100;
  const taxValid = Number.isFinite(taxDecimal) && taxDecimal >= 0 && taxDecimal < 1;
  const gaValid =
    Number.isFinite(requestedGaDecimal) && requestedGaDecimal >= 0 && requestedGaDecimal < 1;

  const rows: CompanyValuationRow[] = [];

  for (const profile of COMPANY_PROFILES) {
    const goldPurityPct = profile.grossProfitMix.minedGoldPct;
    if (params.onlyPureGoldMiners && goldPurityPct < 70) {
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

    const master = evaluated.master;
    const aiscCorporateGaStatus: AiscCorporateGaStatus =
      master?.aiscCorporateGaStatus ?? 'unknown';

    // Jurisdiction mix across tracked producing mines with positive equity output
    const mines = GOLD_MINES.filter(
      (m): m is GoldMine & { outputTonnes: number; equityPct: number } =>
        m.companyGroup === profile.companyGroup &&
        !m.groupOnly &&
        isPositive(m.outputTonnes) &&
        isPositive(m.equityPct)
    );
    const totalEqOut = mines.reduce(
      (acc, m) => acc + (m.outputTonnes * m.equityPct) / 100,
      0
    );

    let t1 = 0;
    let t2 = 0;
    let t3 = 0;
    if (totalEqOut > 0) {
      for (const m of mines) {
        const w = (m.outputTonnes * m.equityPct) / 100 / totalEqOut;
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
      waccExplanationCn = `按已披露矿山权益产量加权（Tier-1 ${(t1 * 100).toFixed(0)}% × 8% + Tier-2 ${(t2 * 100).toFixed(0)}% × 10% + Tier-3 ${(t3 * 100).toFixed(0)}% × 13%）`;
    } else {
      waccSource = 'uniform_fallback_no_equity_output';
      appliedWaccPct = params.uniformWaccPct;
      waccExplanationCn = `缺少可加权的权益产量，示例采用统一 ${params.uniformWaccPct.toFixed(0)}%`;
    }

    const corpMinedTonnes = profile.annualReportGold.corpMinedGoldTonnes;
    const corpMinedKoz = tonnesToKoz(corpMinedTonnes);
    const corpReservesTonnes = profile.annualReportGold.totalReservesTonnes;
    const corpReservesKoz = tonnesToKoz(corpReservesTonnes);
    const corpAiscUsdOz = profile.annualReportGold.corpAiscUsdOz;

    const mineOutputCoveragePct =
      !profile.annualReportGold.minedGoldNote && corpMinedTonnes > 0 && totalEqOut > 0
        ? Math.min(100, Number(((totalEqOut / corpMinedTonnes) * 100).toFixed(1)))
        : null;

    // Step 4: Reserve life — NO silent 12-year fallback when output or reserves missing!
    const rawReserveLifeYears =
      corpMinedTonnes > 0 && corpReservesTonnes > 0
        ? corpReservesTonnes / corpMinedTonnes
        : null;
    const reserveLifeYears =
      rawReserveLifeYears !== null
        ? Math.min(25, Math.max(6, Math.round(rawReserveLifeYears)))
        : null;
    const isLifeCapped =
      rawReserveLifeYears !== null &&
      reserveLifeYears !== null &&
      (rawReserveLifeYears < 6 || rawReserveLifeYears > 25);

    const r = appliedWaccPct / 100;
    const annuityFactor =
      reserveLifeYears !== null ? computeAnnuityFactor(r, reserveLifeYears) : null;

    const calcErrors: string[] = [];
    const qualityReasons = [...evaluated.quality.reasons];

    // Step 1: Simplified EV = MarketCap + NetDebt (NO artificial $40M floor)
    const marketCapUsdM = evaluated.marketCapUsdM;
    const netDebtUsdM = evaluated.netDebtUsdM;
    if (marketCapUsdM !== null && netDebtUsdM === null) {
      calcErrors.push('missing_net_debt');
    }
    const evTotalUsdM =
      marketCapUsdM !== null && netDebtUsdM !== null
        ? marketCapUsdM + netDebtUsdM
        : null;
    if (evTotalUsdM !== null && evTotalUsdM <= 0) {
      calcErrors.push('non_positive_ev');
    }

    // Step 2: Gross-profit-share allocated gold EV (NOT strict SOTP)
    const purityValid =
      Number.isFinite(goldPurityPct) && goldPurityPct > 0 && goldPurityPct <= 100;
    if (!purityValid) {
      calcErrors.push('invalid_purity');
    }
    const evGoldUsdM =
      evTotalUsdM !== null && evTotalUsdM > 0 && purityValid
        ? evTotalUsdM * (goldPurityPct / 100)
        : null;

    if (corpMinedTonnes <= 0 || corpReservesTonnes <= 0) {
      calcErrors.push('missing_output_or_reserves');
    }
    if (!taxValid || !gaValid) {
      calcErrors.push('invalid_tax_or_overhead');
    }

    const respectGa = params.respectAiscGaIncluded ?? true;
    const gaDoubleCountPrevented =
      respectGa && aiscCorporateGaStatus === 'included';
    const appliedOverheadPct = gaDoubleCountPrevented ? 0 : params.corporateOverheadPct;
    const appliedGaDecimal = appliedOverheadPct / 100;

    // Determine whether we can legally invert implied gold price
    const quoteUsable =
      evaluated.quality.eligibility === 'rankable' ||
      evaluated.quality.eligibility === 'scenarioOnly';

    const canCalculate =
      quoteUsable &&
      calcErrors.length === 0 &&
      evGoldUsdM !== null &&
      evGoldUsdM > 0 &&
      corpMinedKoz > 0 &&
      annuityFactor !== null &&
      annuityFactor > 0;

    const impliedGoldUsdOzExact = canCalculate
      ? solveImpliedGoldPriceExact({
          corpAiscUsdOz,
          evGoldUsdM: evGoldUsdM!,
          corpMinedKoz,
          annuityFactor: annuityFactor!,
          taxDecimal,
          gaDecimal: appliedGaDecimal,
        })
      : null;

    const impliedGoldUsdOz =
      impliedGoldUsdOzExact !== null ? Math.round(impliedGoldUsdOzExact) : null;

    // Deviation = implied / reference - 1 (computed on UNROUNDED exact price first!)
    // Blocked cleanly when relying on stale/unverified snapshot benchmark (independent impliedGoldUsdOz stays intact!)
    const deviationPct =
      impliedGoldUsdOzExact !== null && effectiveRefForDeviation > 0
        ? Number(((impliedGoldUsdOzExact / effectiveRefForDeviation - 1) * 100).toFixed(1))
        : null;

    const discountToSpotPct =
      impliedGoldUsdOz !== null && effectiveRefForDeviation > 0
        ? Number((((effectiveRefForDeviation - impliedGoldUsdOz) / effectiveRefForDeviation) * 100).toFixed(1))
        : null;

    // Forward check reconstruction
    const forwardCheckEvUsdM =
      impliedGoldUsdOzExact !== null && annuityFactor !== null
        ? forwardReconstructGoldEvUsdM({
            impliedGoldUsdOzExact,
            corpAiscUsdOz,
            corpMinedKoz,
            annuityFactor,
            taxDecimal,
            gaDecimal: appliedGaDecimal,
          })
        : null;

    const forwardCheckRelError =
      forwardCheckEvUsdM !== null && evGoldUsdM !== null && evGoldUsdM > 0
        ? Math.abs(forwardCheckEvUsdM - evGoldUsdM) / evGoldUsdM
        : null;

    // Fixed 0% ↔ 7% G&A sensitivity endpoints (independent of G&A slider position!)
    const priceAt0Exact =
      canCalculate && annuityFactor !== null
        ? solveImpliedGoldPriceExact({
            corpAiscUsdOz,
            evGoldUsdM: evGoldUsdM!,
            corpMinedKoz,
            annuityFactor,
            taxDecimal,
            gaDecimal: 0,
          })
        : null;
    const priceAt7Exact =
      canCalculate && annuityFactor !== null
        ? solveImpliedGoldPriceExact({
            corpAiscUsdOz,
            evGoldUsdM: evGoldUsdM!,
            corpMinedKoz,
            annuityFactor,
            taxDecimal,
            gaDecimal: 0.07,
          })
        : null;

    const priceAt0 = priceAt0Exact !== null ? Math.round(priceAt0Exact) : null;
    const priceAt7 = priceAt7Exact !== null ? Math.round(priceAt7Exact) : null;
    const devAt0Pct =
      priceAt0Exact !== null && effectiveRefForDeviation > 0
        ? Number(((priceAt0Exact / effectiveRefForDeviation - 1) * 100).toFixed(1))
        : null;
    const devAt7Pct =
      priceAt7Exact !== null && effectiveRefForDeviation > 0
        ? Number(((priceAt7Exact / effectiveRefForDeviation - 1) * 100).toFixed(1))
        : null;

    const diff0 =
      priceAt0Exact !== null && effectiveRefForDeviation > 0
        ? priceAt0Exact - effectiveRefForDeviation
        : null;
    const diff7 =
      priceAt7Exact !== null && effectiveRefForDeviation > 0
        ? priceAt7Exact - effectiveRefForDeviation
        : null;
    const flipsDirection = diff0 !== null && diff7 !== null && diff0 * diff7 < 0;
    const touchesBenchmark =
      diff0 !== null &&
      diff7 !== null &&
      (Math.abs(diff0) < 1e-9 || Math.abs(diff7) < 1e-9);

    const evPerReserveOz =
      canCalculate && evGoldUsdM !== null && corpReservesKoz > 0
        ? Math.round((evGoldUsdM * 1000) / corpReservesKoz)
        : null;
    const evPerOutputOz =
      canCalculate && evGoldUsdM !== null && corpMinedKoz > 0
        ? Math.round((evGoldUsdM * 1000) / corpMinedKoz)
        : null;

    const mergedReasons = [...new Set([...qualityReasons, ...calcErrors])];
    const finalEligibility =
      calcErrors.length > 0
        ? 'excluded'
        : evaluated.quality.eligibility;

    const finalQuality: Quality = {
      ...evaluated.quality,
      eligibility: finalEligibility,
      reasons: mergedReasons,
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
            : '缺少有效市值或净债务',
        value: evTotalUsdM,
        displayValue:
          evTotalUsdM !== null
            ? Math.round(evTotalUsdM).toLocaleString('en-US')
            : '待核',
        unit: '百万美元',
        asOf: evaluated.quality.observedAt ?? evaluated.quality.fetchedAt,
        sourceId: evaluated.quality.sourceId,
        warning:
          evTotalUsdM !== null && evTotalUsdM <= 0
            ? '企业价值非正（净现金高于市值），不适用反推隐含金价'
            : master?.marketCapBasisCn,
      },
      {
        stepId: 'F2',
        label: '分配至黄金业务的 EV',
        formula: '简化 EV × 自产金毛利占比（毛利占比分摊估算）',
        inputsSummary:
          evTotalUsdM !== null
            ? `${Math.round(evTotalUsdM).toLocaleString('en-US')} × ${goldPurityPct}%`
            : '—',
        value: evGoldUsdM,
        displayValue:
          evGoldUsdM !== null
            ? Math.round(evGoldUsdM).toLocaleString('en-US')
            : '—',
        unit: '百万美元',
        asOf: 'FY2024 年报分部口径',
        sourceId: profile.filingSource,
        warning:
          goldPurityPct < 70
            ? '毛利占比分摊估算（非严格分部 NAV SOTP），多金属或冶炼业务占比较高'
            : '按自产金毛利占比分摊估算',
      },
      {
        stepId: 'F3',
        label: '年矿产金产量',
        formula: '年产吨数 × 32.1507466 千盎司/吨',
        inputsSummary: `${corpMinedTonnes.toFixed(3)} 吨 × 32.1507466`,
        value: corpMinedKoz,
        displayValue: `${corpMinedTonnes.toFixed(3)} 吨 (${Math.round(corpMinedKoz).toLocaleString('en-US')} koz)`,
        unit: '吨 / 千盎司',
        asOf: '2024 年度披露口径',
        sourceId: profile.filingSource,
        warning: profile.annualReportGold.minedGoldNote ?? undefined,
      },
      {
        stepId: 'F4',
        label: '储采比 → 模型年限',
        formula: 'P&P 储量 ÷ 年产量（匀速开采代理，区间 6–25 年）',
        inputsSummary:
          rawReserveLifeYears !== null
            ? `${corpReservesTonnes.toLocaleString('en-US')} 吨 ÷ ${corpMinedTonnes.toFixed(3)} 吨 = ${rawReserveLifeYears.toFixed(1)} 年`
            : '储量或产量缺失',
        value: reserveLifeYears,
        displayValue:
          rawReserveLifeYears !== null && reserveLifeYears !== null
            ? `${rawReserveLifeYears.toFixed(1)} → ${reserveLifeYears} 年`
            : '缺失',
        unit: '年',
        asOf: '2024 年报储量口径',
        sourceId: profile.filingSource,
        warning: isLifeCapped
          ? rawReserveLifeYears! > 25
            ? '原始储采比超过 25 年，模型截断至 25 年上限'
            : '原始储采比不足 6 年，模型下限设 6 年'
          : undefined,
      },
      {
        stepId: 'F5',
        label: '折现率与年金因子 (AF)',
        formula: r === 0 ? 'AF = n (r = 0)' : 'AF = [1 − (1 + r)^(−n)] / r',
        inputsSummary: `r = ${appliedWaccPct.toFixed(2)}%, n = ${reserveLifeYears ?? '—'}`,
        value: annuityFactor,
        displayValue:
          annuityFactor !== null
            ? `${appliedWaccPct.toFixed(2)}% (AF ${annuityFactor.toFixed(3)})`
            : '—',
        unit: '% / 倍',
        asOf: '模型研究假设',
        sourceId: 'jurisdiction_wacc_model',
        warning: waccExplanationCn,
      },
      {
        stepId: 'F6',
        label: '反推隐含长期金价',
        formula: '[AISC + 黄金EV×1000 / (年产千盎司 × AF × (1−税率))] / (1−额外费率)',
        inputsSummary: `AISC $${corpAiscUsdOz}/oz, 税率 ${params.effectiveTaxRatePct}%, 额外费率 ${appliedOverheadPct.toFixed(1)}%`,
        value: impliedGoldUsdOzExact,
        displayValue:
          impliedGoldUsdOz !== null
            ? `$${impliedGoldUsdOz.toLocaleString('en-US')}`
            : '不适用',
        unit: '美元/盎司',
        asOf: evaluated.quality.observedAt ?? evaluated.quality.fetchedAt,
        sourceId: 'valuation_engine_v2',
        warning: gaDoubleCountPrevented
          ? '公司 AISC 已按 WGC 含总部费，已避免重复扣减'
          : aiscCorporateGaStatus === 'unknown'
            ? '公司 AISC 是否含总部费待核，请对照 0%↔7% 敏感性区间'
            : undefined,
      },
      {
        stepId: 'F7',
        label: '相对比较基准偏离',
        formula: '隐含价(未舍入) ÷ 比较基准 − 1',
        inputsSummary:
          impliedGoldUsdOzExact !== null && referenceGoldUsdOz > 0
            ? `${impliedGoldUsdOzExact.toFixed(2)} ÷ ${referenceGoldUsdOz.toFixed(1)} − 1`
            : '无有效基准或隐含价',
        value: deviationPct,
        displayValue:
          deviationPct !== null
            ? `${deviationPct > 0 ? '+' : ''}${deviationPct.toFixed(1)}%`
            : '—',
        unit: '%',
        asOf: normalized.snapshotAtUtc,
        sourceId: normalized.benchmarks.goldFuturesProxy.sourceId,
        warning:
          '该差异同时受产量、成本、矿山寿命与业务分摊影响，不能直接换算成股票上涨空间。',
      },
    ];

    rows.push({
      companyId: evaluated.companyId,
      issuerId: master?.issuerId ?? `issuer:${evaluated.companyId}`,
      securityId: evaluated.securityId,
      master,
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
      goldPurityPct,
      evGoldUsdM,
      corpMinedTonnes,
      corpMinedKoz,
      corpReservesTonnes,
      corpReservesKoz,
      rawReserveLifeYears,
      reserveLifeYears,
      isLifeCapped,
      appliedWaccPct,
      waccSource,
      waccExplanationCn,
      mineEquityOutputTonnes: Number(totalEqOut.toFixed(3)),
      mineOutputCoveragePct,
      tier3SharePct: totalEqOut > 0 ? Math.round(t3 * 100) : null,
      corpAiscUsdOz,
      aiscCorporateGaStatus,
      appliedOverheadPct,
      gaDoubleCountPrevented,
      evPerReserveOz,
      evPerOutputOz,
      impliedGoldUsdOzExact,
      impliedGoldUsdOz,
      deviationPct,
      benchmarkReliable: benchmarkAllowed && effectiveRefForDeviation > 0,
      benchmarkSourceApplied,
      discountToSpotPct,
      forwardCheckEvUsdM,
      forwardCheckRelError,
      gaSensitivity: {
        priceAt0Exact,
        priceAt7Exact,
        priceAt0,
        priceAt7,
        devAt0Pct,
        devAt7Pct,
        flipsDirection,
        touchesBenchmark,
      },
      bridge,
      calculationErrors: calcErrors,
    });
  }

  return rows;
}

/* ============================================================================
   Parameterized Multi-Factor Global Dynamic Cost Curve Engine (Preserved for R02)
   ============================================================================ */

export interface MacroCostShockParams {
  energyShockPct: number;
  localCurrencyDeprecPct: number;
  copperPriceShockPct: number;
  minorByProductShockPct: number;
  royaltyHikePct: number;
  spotGoldUsdOz: number;
}

export interface DynamicCurvePoint {
  mine: CostSample;
  baseAisc: number;
  dynamicAisc: number;
  deltaAisc: number;
}

export interface DynamicCostCurveResult {
  baseSorted: { mine: GoldMine; xStart: number; xEnd: number; aisc: number }[];
  shockSorted: { mine: GoldMine; xStart: number; xEnd: number; aisc: number; delta: number }[];
  totalOutputTonnes: number;
  baseP50: number;
  shockP50: number;
  baseP90: number;
  shockP90: number;
  biggestDrops: DynamicCurvePoint[];
  biggestHikes: DynamicCurvePoint[];
}

function getLocalCurrencyExposure(countryCn: string): number {
  if (['澳大利亚', '加拿大', '俄罗斯', '中国', '南非'].includes(countryCn)) {
    return 0.65;
  }
  if (['巴西', '墨西哥', '智利', '哥伦比亚', '土耳其', '乌兹别克斯坦'].includes(countryCn)) {
    return 0.5;
  }
  if (['美国', '厄瓜多尔'].includes(countryCn)) {
    return 0.0;
  }
  return 0.32;
}

export function computeDynamicCostCurve(
  mines: GoldMine[],
  shock: MacroCostShockParams
): DynamicCostCurveResult {
  const valid = mines.filter(hasCostSample);
  const totalOutputTonnes = valid.reduce((acc, m) => acc + m.outputTonnes, 0);

  const points: DynamicCurvePoint[] = valid.map((mine) => {
    const base = mine.aiscUsdPerOz;
    const fxShare = getLocalCurrencyExposure(mine.countryCn);
    const fxFactor = 1 / (1 + shock.localCurrencyDeprecPct / 100) - 1;
    const fxDelta = base * fxShare * fxFactor;

    const isHydroLowEnergy =
      mine.thesis.includes('水电') ||
      mine.thesis.includes('风光储') ||
      mine.countryCn === '加拿大';
    const energyWeight = isHydroLowEnergy
      ? 0.08
      : mine.method === 'Open Pit'
        ? 0.22
        : mine.method === 'Combined'
          ? 0.16
          : 0.12;
    const energyDelta = base * energyWeight * (shock.energyShockPct / 100);

    const hasMajorCopper = mine.byProducts.some((b) => b.includes('铜'));
    const isCopperDominant =
      mine.id === 'grasberg' || mine.id === 'cadia' || mine.id === 'jiama-cgg';
    const copperCreditBase = isCopperDominant ? 620 : hasMajorCopper ? 210 : 0;
    const copperDelta = -copperCreditBase * (shock.copperPriceShockPct / 100);

    const hasAntimonyOrSilver = mine.byProducts.some(
      (b) => b.includes('锑') || b.includes('白银') || b.includes('银')
    );
    const isHeavySbAg =
      mine.id === 'hunan-woxi' ||
      mine.id === 'konchoch-huayu' ||
      mine.id === 'penasquito' ||
      mine.id === 'olimpiada';
    const minorCreditBase = isHeavySbAg ? 280 : hasAntimonyOrSilver ? 65 : 0;
    const minorDelta = -minorCreditBase * (shock.minorByProductShockPct / 100);

    const royaltyExposure =
      mine.jurisdictionRisk === 'Tier-3'
        ? 1.0
        : mine.jurisdictionRisk === 'Tier-2'
          ? 0.6
          : 0.0;
    const royaltyDelta =
      royaltyExposure * (shock.royaltyHikePct / 100) * shock.spotGoldUsdOz;

    const dynamicAisc = Math.max(
      120,
      Math.round(base + fxDelta + energyDelta + copperDelta + minorDelta + royaltyDelta)
    );

    return {
      mine,
      baseAisc: base,
      dynamicAisc,
      deltaAisc: dynamicAisc - base,
    };
  });

  let cBase = 0;
  const baseSorted = [...points]
    .sort((a, b) => a.baseAisc - b.baseAisc)
    .map((p) => {
      const xStart = cBase;
      cBase += p.mine.outputTonnes;
      return { mine: p.mine, xStart, xEnd: cBase, aisc: p.baseAisc };
    });

  let cShock = 0;
  const shockSorted = [...points]
    .sort((a, b) => a.dynamicAisc - b.dynamicAisc)
    .map((p) => {
      const xStart = cShock;
      cShock += p.mine.outputTonnes;
      return {
        mine: p.mine,
        xStart,
        xEnd: cShock,
        aisc: p.dynamicAisc,
        delta: p.deltaAisc,
      };
    });

  const findPercentile = (
    arr: { xEnd: number; aisc: number }[],
    q: number
  ): number => {
    const target = totalOutputTonnes * q;
    const hit = arr.find((s) => s.xEnd >= target) ?? arr[arr.length - 1];
    return hit ? hit.aisc : 0;
  };

  const sortedByDelta = [...points].sort((a, b) => a.deltaAisc - b.deltaAisc);

  return {
    baseSorted,
    shockSorted,
    totalOutputTonnes,
    baseP50: findPercentile(baseSorted, 0.5),
    shockP50: findPercentile(shockSorted, 0.5),
    baseP90: findPercentile(baseSorted, 0.9),
    shockP90: findPercentile(shockSorted, 0.9),
    biggestDrops: sortedByDelta.slice(0, 4),
    biggestHikes: [...sortedByDelta].reverse().slice(0, 4),
  };
}
