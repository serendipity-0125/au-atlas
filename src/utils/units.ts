/**
 * Centralized physical and currency unit conversions for AU·ATLAS / CU·ATLAS.
 *
 * Conventions:
 * - All FX rates are quoted as "units of local currency per 1 USD" (e.g. cnyPerUsd = 7.0, hkdPerUsd = 7.8).
 * - Troy ounce mass: 1 troy oz = 31.1034768 g.
 * - 1 metric tonne = 1,000,000 g = 32,150.7465686 troy oz = 32.1507466 thousand troy oz (koz).
 * - 1 metric tonne = 2,204.62262 avoirdupois pounds (lb).
 * - 1 亿元 RMB = 100,000,000 RMB = 1e8 RMB.
 *   Since 1 metric tonne = 1e6 g, (tonnes * rmbPerGram) / 100 = RMB 亿元.
 */

export const GRAMS_PER_TROY_OZ = 31.1034768;

/** Thousand troy ounces (koz) per metric tonne. Replaces ambiguous legacy OZ_PER_TONNE. */
export const KOZ_PER_TONNE = 32.1507466;

/** Exact troy ounces (oz) per metric tonne (1,000,000 / 31.1034768). */
export const TROY_OZ_PER_TONNE = 1_000_000 / GRAMS_PER_TROY_OZ;

/** Avoirdupois pounds (lb) per metric tonne. */
export const LB_PER_TONNE = 2204.62262;

/** Convert metric tonnes of gold/silver to thousand troy ounces (koz). */
export function tonnesToKoz(tonnes: number): number {
  return tonnes * KOZ_PER_TONNE;
}

/** Convert thousand troy ounces (koz) to metric tonnes. */
export function kozToTonnes(koz: number): number {
  return koz / KOZ_PER_TONNE;
}

/** Convert metric tonnes to pounds (lb). */
export function tonnesToLb(tonnes: number): number {
  return tonnes * LB_PER_TONNE;
}

/** Convert pounds (lb) to metric tonnes. */
export function lbToTonnes(lb: number): number {
  return lb / LB_PER_TONNE;
}

/**
 * Convert domestic RMB/gram gold quote into USD/troy oz.
 * Formula: rmbPerGram * 31.1034768 / cnyPerUsd
 */
export function rmbPerGramToUsdPerOz(
  rmbPerGram: number,
  cnyPerUsd: number
): number | null {
  if (!Number.isFinite(rmbPerGram) || !Number.isFinite(cnyPerUsd) || cnyPerUsd <= 0) {
    return null;
  }
  return (rmbPerGram * GRAMS_PER_TROY_OZ) / cnyPerUsd;
}

/**
 * Convert USD/troy oz gold quote into RMB/gram parity.
 * Formula: usdPerOz * cnyPerUsd / 31.1034768
 */
export function usdPerOzToRmbPerGram(
  usdPerOz: number,
  cnyPerUsd: number
): number | null {
  if (!Number.isFinite(usdPerOz) || !Number.isFinite(cnyPerUsd) || cnyPerUsd <= 0) {
    return null;
  }
  return (usdPerOz * cnyPerUsd) / GRAMS_PER_TROY_OZ;
}

/**
 * Convert (metric tonnes * RMB/gram) to RMB 亿元 (100M RMB).
 * Example: 1 tonne * 100 RMB/g = 1.0 亿元.
 */
export function tonnesTimesRmbPerGramToYi(
  tonnes: number,
  rmbPerGram: number
): number {
  return (tonnes * rmbPerGram) / 100;
}

/**
 * Convert USD millions ($M) to RMB 亿元 (100M RMB).
 * Formula: (usdMillions * cnyPerUsd) / 100
 */
export function usdMillionsToRmbYi(
  usdMillions: number,
  cnyPerUsd: number
): number | null {
  if (!Number.isFinite(usdMillions) || !Number.isFinite(cnyPerUsd) || cnyPerUsd <= 0) {
    return null;
  }
  return (usdMillions * cnyPerUsd) / 100;
}

export interface ShareClassLeg {
  /** Unique class identifier within the issuer (e.g. 'A', 'H', 'COMMON', 'ADR') */
  classId: string;
  /** Local trading price per share/unit (e.g. RMB/share, HKD/share, GBp/share) */
  priceLocal: number;
  /** Issued shares in this class (millions of shares/units) */
  sharesM: number;
  /** Local currency code (e.g. 'CNY', 'HKD', 'USD', 'GBp', 'GBP') */
  currency: string;
  /**
   * Economic shares per traded unit (default 1.0).
   * For ADRs representing N ordinary shares, pass ordinary-share count OR adjust sharesM accordingly.
   * For GBp (British pence), pass currency 'GBp' with fxPerUsd['USDGBp'] = fxPerUsd['USDGBP'] * 100,
   * or priceSubunitDivisor = 100 against GBP.
   */
  unitRatio?: number;
}

export interface MarketCapCalculationResult {
  marketCapUsdM: number | null;
  basisLabel: string;
  errors: string[];
  legBreakdown: {
    classId: string;
    currency: string;
    priceLocal: number;
    sharesM: number;
    fxLocalPerUsd: number;
    legMarketCapUsdM: number;
  }[];
}

const CCY_TO_FX_KEY: Record<string, string> = {
  USD: 'USD',
  CNY: 'USDCNY',
  RMB: 'USDCNY',
  HKD: 'USDHKD',
  CAD: 'USDCAD',
  AUD: 'USDAUD',
  ZAR: 'USDZAR',
  GBP: 'USDGBP',
  GBp: 'USDGBp',
  PLN: 'USDPLN',
  RUB: 'USDRUB',
};

export function resolveFxLocalPerUsd(
  currency: string,
  fxPerUsd: Record<string, number>
): number | null {
  if (currency === 'USD') return 1;
  const directKey = CCY_TO_FX_KEY[currency] ?? `USD${currency}`;
  const directVal = fxPerUsd[directKey] ?? fxPerUsd[currency];
  if (typeof directVal === 'number' && Number.isFinite(directVal) && directVal > 0) {
    return directVal;
  }
  // Support GBp derived from USDGBP if USDGBp is omitted
  if (currency === 'GBp') {
    const gbp = fxPerUsd.USDGBP ?? fxPerUsd.GBP;
    if (typeof gbp === 'number' && Number.isFinite(gbp) && gbp > 0) {
      return gbp * 100;
    }
  }
  return null;
}

/**
 * Computes issuer market capitalization (USD millions) across one or more share classes,
 * preventing duplicate counting of the same economic class and validating positive prices,
 * share counts, and FX rates (units of local currency per 1 USD).
 */
export function computeMultiClassMarketCapUsdM(
  legs: ShareClassLeg[],
  fxPerUsd: Record<string, number>
): MarketCapCalculationResult {
  const errors: string[] = [];
  if (!legs.length) {
    return {
      marketCapUsdM: null,
      basisLabel: '缺失股本明细',
      errors: ['missing_share_classes'],
      legBreakdown: [],
    };
  }

  const seenClasses = new Set<string>();
  const legBreakdown: MarketCapCalculationResult['legBreakdown'] = [];
  let totalUsdM = 0;

  for (const leg of legs) {
    const normClass = leg.classId.trim().toUpperCase();
    if (seenClasses.has(normClass)) {
      errors.push(`duplicate_share_class:${leg.classId}`);
      continue;
    }
    seenClasses.add(normClass);

    if (!Number.isFinite(leg.priceLocal) || leg.priceLocal <= 0) {
      errors.push(`non_positive_price:${leg.classId}`);
      continue;
    }
    if (!Number.isFinite(leg.sharesM) || leg.sharesM <= 0) {
      errors.push(`non_positive_shares:${leg.classId}`);
      continue;
    }
    const ratio = leg.unitRatio ?? 1;
    if (!Number.isFinite(ratio) || ratio <= 0) {
      errors.push(`invalid_unit_ratio:${leg.classId}`);
      continue;
    }

    const fxRate = resolveFxLocalPerUsd(leg.currency, fxPerUsd);
    if (fxRate === null || !Number.isFinite(fxRate) || fxRate <= 0) {
      errors.push(`invalid_fx:${leg.currency}`);
      continue;
    }

    const legUsdM = (leg.priceLocal * leg.sharesM * ratio) / fxRate;
    if (!Number.isFinite(legUsdM) || legUsdM <= 0) {
      errors.push(`non_finite_mcap:${leg.classId}`);
      continue;
    }

    totalUsdM += legUsdM;
    legBreakdown.push({
      classId: leg.classId,
      currency: leg.currency,
      priceLocal: leg.priceLocal,
      sharesM: leg.sharesM,
      fxLocalPerUsd: fxRate,
      legMarketCapUsdM: legUsdM,
    });
  }

  if (errors.length > 0 || legBreakdown.length === 0) {
    return {
      marketCapUsdM: null,
      basisLabel: '股本或汇率校验未通过',
      errors,
      legBreakdown,
    };
  }

  const basisLabel =
    legBreakdown.length > 1
      ? `多类别合计（${legBreakdown.map((l) => l.classId).join(' + ')}）`
      : legBreakdown[0].classId === 'A_EQUIV'
        ? 'A 股等价估值（A 股价 × 总股本）'
        : `单一类别（${legBreakdown[0].classId}）`;

  return {
    marketCapUsdM: totalUsdM,
    basisLabel,
    errors: [],
    legBreakdown,
  };
}
