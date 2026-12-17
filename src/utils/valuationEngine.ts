import type { CompanyProfile } from '../types/company';
import type { EquityQuoteSnapshot, MarketSnapshot } from '../types/market';
import type { GoldMine } from '../types/mine';
import { COMPANY_PROFILES } from '../data/companyProfiles';
import { GOLD_MINES, hasCostSample, isPositive, type CostSample } from '../data/goldMines';

export const OZ_PER_TONNE = 32.1507466; // thousand oz (koz) per metric tonne

export interface ValuationParams {
  spotGoldUsdOz: number;
  useJurisdictionTieredWacc: boolean;
  uniformWaccPct: number;
  effectiveTaxRatePct: number;
  corporateOverheadPct: number;
  onlyPureGoldMiners: boolean;
}

export interface CompanyValuationRow {
  profile: CompanyProfile;
  quote: EquityQuoteSnapshot | null;
  isListed: boolean;
  marketCapUsdM: number;
  netDebtUsdM: number;
  evTotalUsdM: number;
  goldPurityPct: number;
  evGoldUsdM: number;
  corpMinedTonnes: number;
  corpMinedKoz: number;
  corpReservesTonnes: number;
  corpReservesKoz: number;
  reserveLifeYears: number;
  appliedWaccPct: number;
  tier3SharePct: number | null;
  corpAiscUsdOz: number;
  evPerReserveOz: number;
  evPerOutputOz: number;
  impliedGoldUsdOz: number;
  discountToSpotPct: number;
}

export function computeCompanyValuationRows(
  snapshot: MarketSnapshot,
  params: ValuationParams
): CompanyValuationRow[] {
  const quoteMap = new Map<string, EquityQuoteSnapshot>(
    snapshot.equities.map((q) => [q.companyGroup, q])
  );

  const tax = Math.min(0.55, Math.max(0.05, params.effectiveTaxRatePct / 100));
  const ga = Math.min(0.25, Math.max(0, params.corporateOverheadPct / 100));

  const rows: CompanyValuationRow[] = [];

  for (const profile of COMPANY_PROFILES) {
    const goldPurityPct = profile.grossProfitMix.minedGoldPct;
    if (params.onlyPureGoldMiners && goldPurityPct < 70) {
      continue;
    }

    const quote = quoteMap.get(profile.companyGroup) ?? null;
    const isListed =
      profile.marketCategory !== 'STATE_UNLISTED' && quote !== null && quote.marketCapUsdM > 0;

    // Jurisdiction mix across tracked producing mines (does not require mine-level AISC)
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

    const appliedWaccPct = params.useJurisdictionTieredWacc && totalEqOut > 0
      ? Number((t1 * 8.0 + t2 * 10.0 + t3 * 13.0).toFixed(2))
      : params.uniformWaccPct;

    const r = appliedWaccPct / 100;
    const corpMinedTonnes = profile.annualReportGold.corpMinedGoldTonnes;
    const corpMinedKoz = corpMinedTonnes * OZ_PER_TONNE;
    const corpReservesTonnes = profile.annualReportGold.totalReservesTonnes;
    const corpReservesKoz = corpReservesTonnes * OZ_PER_TONNE;

    const rawLife = corpMinedTonnes > 0 ? corpReservesTonnes / corpMinedTonnes : 12;
    const reserveLifeYears = Math.min(25, Math.max(6, Math.round(rawLife)));
    const annuityFactor = r > 0 ? (1 - Math.pow(1 + r, -reserveLifeYears)) / r : reserveLifeYears;

    const marketCapUsdM = quote?.marketCapUsdM ?? 0;
    const netDebtUsdM = quote?.netDebtUsdM ?? 0;
    const evTotalUsdM = isListed ? Math.max(40, marketCapUsdM + netDebtUsdM) : 0;
    const evGoldUsdM = evTotalUsdM * (goldPurityPct / 100);

    const corpAiscUsdOz = profile.annualReportGold.corpAiscUsdOz;
    const evPerReserveOz =
      isListed && corpReservesKoz > 0 ? (evGoldUsdM * 1000) / corpReservesKoz : 0;
    const evPerOutputOz =
      isListed && corpMinedKoz > 0 ? (evGoldUsdM * 1000) / corpMinedKoz : 0;

    // Closed-form steady-state NPV inversion for Market-Implied Long-Term Gold Price ($/oz)
    let impliedGoldUsdOz = 0;
    if (isListed && corpMinedKoz > 0 && annuityFactor > 0) {
      const preTaxCashNeededPerOz =
        (evGoldUsdM * 1000) /
        ((1 - tax) * (1 - ga) * corpMinedKoz * annuityFactor);
      impliedGoldUsdOz = Math.round(corpAiscUsdOz / (1 - ga) + preTaxCashNeededPerOz);
    }

    const discountToSpotPct =
      isListed && params.spotGoldUsdOz > 0
        ? Number(
            (
              ((params.spotGoldUsdOz - impliedGoldUsdOz) / params.spotGoldUsdOz) *
              100
            ).toFixed(1)
          )
        : 0;

    rows.push({
      profile,
      quote,
      isListed,
      marketCapUsdM,
      netDebtUsdM,
      evTotalUsdM,
      goldPurityPct,
      evGoldUsdM,
      corpMinedTonnes,
      corpMinedKoz,
      corpReservesTonnes,
      corpReservesKoz,
      reserveLifeYears,
      appliedWaccPct,
      tier3SharePct: totalEqOut > 0 ? Math.round(t3 * 100) : null,
      corpAiscUsdOz,
      evPerReserveOz: Math.round(evPerReserveOz),
      evPerOutputOz: Math.round(evPerOutputOz),
      impliedGoldUsdOz,
      discountToSpotPct,
    });
  }

  return rows;
}

/* ============================================================================
   Parameterized Multi-Factor Global Dynamic Cost Curve Engine
   ============================================================================ */

export interface MacroCostShockParams {
  /** Brent crude / diesel energy price change (-30% to +50%) */
  energyShockPct: number;
  /** Resource-country local currency depreciation (+) or appreciation (-) vs USD (-20% to +25%) */
  localCurrencyDeprecPct: number;
  /** Copper price change (-30% to +50%) impacting Cu-Au porphyry mines */
  copperPriceShockPct: number;
  /** Antimony / Silver by-product price change (-30% to +60%) */
  minorByProductShockPct: number;
  /** Incremental sliding-scale royalty hike in Tier-2/Tier-3 jurisdictions (0% to +5% of spot gold) */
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
  // Share of local-currency denominated operating costs (labor, power, local contractors)
  if (['澳大利亚', '加拿大', '俄罗斯', '中国', '南非'].includes(countryCn)) {
    return 0.65;
  }
  if (['巴西', '墨西哥', '智利', '哥伦比亚', '土耳其', '乌兹别克斯坦'].includes(countryCn)) {
    return 0.5;
  }
  if (['美国', '厄瓜多尔'].includes(countryCn)) {
    return 0.0; // USD-denominated cost base
  }
  return 0.32; // Semi-dollarized developing mining jurisdictions
}

export function computeDynamicCostCurve(
  mines: GoldMine[],
  shock: MacroCostShockParams
): DynamicCostCurveResult {
  const valid = mines.filter(hasCostSample);
  const totalOutputTonnes = valid.reduce((acc, m) => acc + m.outputTonnes, 0);

  const points: DynamicCurvePoint[] = valid.map((mine) => {
    const base = mine.aiscUsdPerOz;

    // 1. Local currency FX impact: local currency depreciation vs USD lowers USD-denominated cost
    const fxShare = getLocalCurrencyExposure(mine.countryCn);
    const fxFactor = 1 / (1 + shock.localCurrencyDeprecPct / 100) - 1;
    const fxDelta = base * fxShare * fxFactor;

    // 2. Energy / diesel sensitivity: open-pit high-haulage mines ~22%, combined ~16%, underground/hydro ~11%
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

    // 3. By-product credit elasticity (Copper, Antimony, Silver)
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

    // 4. Sliding-scale resource nationalism royalty hike (applies to Tier-2 / Tier-3 emerging jurisdictions)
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

  // Build baseline cumulative step curve
  let cBase = 0;
  const baseSorted = [...points]
    .sort((a, b) => a.baseAisc - b.baseAisc)
    .map((p) => {
      const xStart = cBase;
      cBase += p.mine.outputTonnes;
      return { mine: p.mine, xStart, xEnd: cBase, aisc: p.baseAisc };
    });

  // Build shocked cumulative step curve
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
