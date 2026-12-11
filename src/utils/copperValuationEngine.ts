import type { CopperCompanyProfile, CopperMine } from '../types/copper';
import type { EquityQuoteSnapshot, MarketSnapshot } from '../types/market';
import { COPPER_COMPANY_PROFILES } from '../data/copperCompanies';
import { COPPER_MINES } from '../data/copperMines';

export const LB_PER_TONNE = 2204.62262;

export interface CopperValuationParams {
  spotCopperUsdTon: number;
  useJurisdictionTieredWacc: boolean;
  uniformWaccPct: number;
  effectiveTaxRatePct: number;
  corporateOverheadPct: number;
  onlyHighPurityCopperMiners: boolean;
}

export interface CopperCompanyValuationRow {
  profile: CopperCompanyProfile;
  quote: EquityQuoteSnapshot | null;
  isListed: boolean;
  marketCapUsdM: number;
  netDebtUsdM: number;
  evTotalUsdM: number;
  copperPurityPct: number;
  evCopperUsdM: number;
  corpMinedKt: number;
  corpReservesMt: number;
  reserveLifeYears: number;
  appliedWaccPct: number;
  tier3SharePct: number;
  corpC1UsdLb: number;
  corpAiscUsdLb: number;
  corpAiscUsdTon: number;
  /** EV_Cu per metric tonne of P&P copper reserve ($/t Cu) */
  evPerReserveTon: number;
  /** EV_Cu per metric tonne of annual mined copper output ($/t Cu/yr) */
  evPerOutputTon: number;
  impliedCopperUsdTon: number;
  impliedCopperUsdLb: number;
  discountToSpotPct: number;
}

export function computeCopperCompanyValuationRows(
  snapshot: MarketSnapshot,
  params: CopperValuationParams
): CopperCompanyValuationRow[] {
  const quoteMap = new Map<string, EquityQuoteSnapshot>(
    snapshot.equities.map((q) => [q.companyGroup, q])
  );

  const tax = Math.min(0.55, Math.max(0.05, params.effectiveTaxRatePct / 100));
  const ga = Math.min(0.25, Math.max(0, params.corporateOverheadPct / 100));

  const rows: CopperCompanyValuationRow[] = [];

  for (const profile of COPPER_COMPANY_PROFILES) {
    const copperPurityPct = profile.grossProfitMix.minedCopperPct;
    if (params.onlyHighPurityCopperMiners && copperPurityPct < 50) {
      continue;
    }

    const quote = quoteMap.get(profile.companyGroup) ?? null;
    const isListed =
      profile.marketCategory !== 'STATE_UNLISTED' &&
      quote !== null &&
      quote.marketCapUsdM > 0;

    const mines = COPPER_MINES.filter(
      (m) =>
        m.companyGroup === profile.companyGroup ||
        (profile.companyGroup === 'Ivanhoe Mines' && m.id === 'cu-kamoa-kakula')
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
    } else {
      t2 = 1;
    }

    const appliedWaccPct = params.useJurisdictionTieredWacc
      ? Number((t1 * 8.0 + t2 * 10.0 + t3 * 13.0).toFixed(2))
      : params.uniformWaccPct;

    const r = appliedWaccPct / 100;
    const corpMinedKt = profile.annualReportCopper.corpMinedCopperKt;
    const corpReservesMt = profile.annualReportCopper.totalReservesMt;

    // Porphyry copper giants typically run 15–30+ year mine lives
    const rawLife = corpMinedKt > 0 ? (corpReservesMt * 1000) / corpMinedKt : 18;
    const reserveLifeYears = Math.min(30, Math.max(8, Math.round(rawLife)));
    const annuityFactor =
      r > 0 ? (1 - Math.pow(1 + r, -reserveLifeYears)) / r : reserveLifeYears;

    const marketCapUsdM = quote?.marketCapUsdM ?? 0;
    const netDebtUsdM = quote?.netDebtUsdM ?? 0;
    const evTotalUsdM = isListed ? Math.max(50, marketCapUsdM + netDebtUsdM) : 0;
    const evCopperUsdM = evTotalUsdM * (copperPurityPct / 100);

    const corpC1UsdLb = profile.annualReportCopper.corpC1UsdLb;
    const corpAiscUsdLb = profile.annualReportCopper.corpAiscUsdLb;
    const corpAiscUsdTon = Math.round(corpAiscUsdLb * LB_PER_TONNE);

    const evPerReserveTon =
      isListed && corpReservesMt > 0 ? Math.round(evCopperUsdM / corpReservesMt) : 0;
    const evPerOutputTon =
      isListed && corpMinedKt > 0
        ? Math.round((evCopperUsdM * 1000) / corpMinedKt)
        : 0;

    let impliedCopperUsdTon = 0;
    if (isListed && corpMinedKt > 0 && annuityFactor > 0) {
      const preTaxCashNeededPerTon =
        (evCopperUsdM * 1000) /
        ((1 - tax) * (1 - ga) * corpMinedKt * annuityFactor);
      impliedCopperUsdTon = Math.round(
        corpAiscUsdTon / (1 - ga) + preTaxCashNeededPerTon
      );
    }
    const impliedCopperUsdLb = Number(
      (impliedCopperUsdTon / LB_PER_TONNE).toFixed(2)
    );

    const discountToSpotPct =
      isListed && params.spotCopperUsdTon > 0
        ? Number(
            (
              ((params.spotCopperUsdTon - impliedCopperUsdTon) /
                params.spotCopperUsdTon) *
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
      copperPurityPct,
      evCopperUsdM,
      corpMinedKt,
      corpReservesMt,
      reserveLifeYears,
      appliedWaccPct,
      tier3SharePct: Math.round(t3 * 100),
      corpC1UsdLb,
      corpAiscUsdLb,
      corpAiscUsdTon,
      evPerReserveTon,
      evPerOutputTon,
      impliedCopperUsdTon,
      impliedCopperUsdLb,
      discountToSpotPct,
    });
  }

  return rows;
}

// ==================== Dynamic Copper C1 Cost Curve Shock Engine ====================

export interface CopperCostCurveShockParams {
  /** Power, diesel & desalination electricity cost shock (%) */
  powerEnergyChangePct: number;
  /** Producer currency change vs USD (+ means CLP/PEN/CNY/ZMW appreciates, raising USD C1) */
  producerFxChangePct: number;
  /** By-product (Au, Mo, Co, Ag, Zn) price shock (%) */
  byProductPriceChangePct: number;
  /** Change in global benchmark/spot TC ($/dmt concentrate, e.g. -30 to +60) */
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

    // 1. Power & desalination weight (SX-EW electrowinning & arid Chilean desalination have highest power intensity)
    const isSxEwHeavy = mine.processType === '湿法阴极铜 (SX-EW)';
    const isChileDesal = mine.countryCn === '智利';
    const powerWeight = isSxEwHeavy ? 0.28 : isChileDesal ? 0.24 : 0.19;
    const powerDeltaLb =
      baseGrossBeforeCreditLb * powerWeight * (shock.powerEnergyChangePct / 100);

    // 2. Local currency operating cost exposure
    const fxShare = mine.countryCn === '美国' ? 0.0 : 0.46;
    const fxDeltaLb =
      baseGrossBeforeCreditLb * fxShare * (shock.producerFxChangePct / 100);

    // 3. By-product credit delta ($/lb)
    let estimatedCreditLb = 0.08;
    const bpText = mine.byProducts.join(' ');
    if (mine.id === 'cu-grasberg') {
      estimatedCreditLb = 1.65; // Massive ~58t/yr gold credit
    } else if (mine.id === 'cu-cukaru-peki' || mine.id === 'cu-olympic-dam') {
      estimatedCreditLb = 0.85;
    } else if (mine.id === 'cu-kghm-lubin') {
      estimatedCreditLb = 0.72; // 1,300t silver credit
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

    // 4. Concentrate TC/RC shift ($10/dmt TC + 1.0c/lb RC ≈ $0.0274/lb Cu for 26% concentrate; 0 for pure SX-EW!)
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
