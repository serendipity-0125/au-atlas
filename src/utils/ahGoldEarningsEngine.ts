import type { CompanyProfile } from '../types/company';
import type {
  EquityQuoteSnapshot,
  MarketSnapshot,
  Quality,
  SecurityState,
} from '../types/market';
import { CHINA_COMPANY_PROFILES } from '../data/companiesChina';
import {
  evaluateEquityQuality,
  normalizeMarketSnapshot,
  type NormalizedMarketSnapshot,
} from './marketQuality';
import {
  GRAMS_PER_TROY_OZ,
  tonnesTimesRmbPerGramToYi,
  usdMillionsToRmbYi,
} from './units';

export const TROY_OZ_GRAMS = GRAMS_PER_TROY_OZ;

export interface AhCompanyEarningsCalibration {
  companyGroup: string;
  payableRealizationPct: number;
  baseDirectCostRmbG: number;
  resourceTaxRoyaltyPct: number;
  periodAdminFinanceRmbG: number;
  effectiveTaxPct: number;
  attributableSharePct: number;
  baseNonGoldQuarterlyNetRmbB: number;
  nonGoldDriverNote: string;
  runRate2025MinedTonnes: number;
  target2027MinedTonnes: number;
  calibrationNote: string;
}

/**
 * 20 家中资 A/H 金企历史校准模型参数（2024 基线 / 2025E 运行率 / 2027E 目标）。
 * 属历史模型研究假设，未接实时季报实绩，不可将模型输出视为已披露财务结果。
 */
export const AH_GOLD_CALIBRATIONS: Record<string, AhCompanyEarningsCalibration> = {
  紫金矿业: {
    companyGroup: '紫金矿业',
    payableRealizationPct: 97.5,
    baseDirectCostRmbG: 232,
    resourceTaxRoyaltyPct: 5.5,
    periodAdminFinanceRmbG: 34,
    effectiveTaxPct: 23,
    attributableSharePct: 84,
    baseNonGoldQuarterlyNetRmbB: 66.0,
    nonGoldDriverNote: '矿产铜与锌银等非金板块季度归母利润假设底盘',
    runRate2025MinedTonnes: 85.0,
    target2027MinedTonnes: 105.0,
    calibrationNote: '历史模型：2024 年报 72.938t 基线；2025E/2027E 为公开规划情景假设',
  },
  山东黄金: {
    companyGroup: '山东黄金',
    payableRealizationPct: 99.2,
    baseDirectCostRmbG: 258,
    resourceTaxRoyaltyPct: 4.8,
    periodAdminFinanceRmbG: 62,
    effectiveTaxPct: 26,
    attributableSharePct: 81,
    baseNonGoldQuarterlyNetRmbB: 1.6,
    nonGoldDriverNote: '控股山金国际并表铅锌银及少量精炼',
    runRate2025MinedTonnes: 53.5,
    target2027MinedTonnes: 68.0,
    calibrationNote: '历史模型：含并购财务费用与少数股东权益折算假设',
  },
  中金黄金: {
    companyGroup: '中金黄金',
    payableRealizationPct: 98.5,
    baseDirectCostRmbG: 246,
    resourceTaxRoyaltyPct: 4.5,
    periodAdminFinanceRmbG: 44,
    effectiveTaxPct: 24,
    attributableSharePct: 86,
    baseNonGoldQuarterlyNetRmbB: 4.8,
    nonGoldDriverNote: '乌山铜钼、三鑫铜及中原冶炼非金板块',
    runRate2025MinedTonnes: 19.2,
    target2027MinedTonnes: 29.0,
    calibrationNote: '历史模型：2027E 含纱岭金矿爬坡情景（未接实际投产实绩）',
  },
  招金矿业: {
    companyGroup: '招金矿业',
    payableRealizationPct: 98.8,
    baseDirectCostRmbG: 238,
    resourceTaxRoyaltyPct: 4.8,
    periodAdminFinanceRmbG: 58,
    effectiveTaxPct: 25,
    attributableSharePct: 83,
    baseNonGoldQuarterlyNetRmbB: 0.7,
    nonGoldDriverNote: '伴生铜银与冶炼加工',
    runRate2025MinedTonnes: 23.5,
    target2027MinedTonnes: 36.5,
    calibrationNote: '历史模型：海域/瑞海金矿持股 70%，达产进度待公告核验',
  },
  赤峰黄金: {
    companyGroup: '赤峰黄金',
    payableRealizationPct: 98.5,
    baseDirectCostRmbG: 268,
    resourceTaxRoyaltyPct: 6.2,
    periodAdminFinanceRmbG: 42,
    effectiveTaxPct: 27,
    attributableSharePct: 83,
    baseNonGoldQuarterlyNetRmbB: 0.85,
    nonGoldDriverNote: '塞班电解铜/稀土及瀚丰铅锌钼',
    runRate2025MinedTonnes: 16.5,
    target2027MinedTonnes: 21.0,
    calibrationNote: '历史模型：海外特许权税与少数股东加权估算',
  },
  山金国际: {
    companyGroup: '山金国际',
    payableRealizationPct: 99.0,
    baseDirectCostRmbG: 178,
    resourceTaxRoyaltyPct: 4.4,
    periodAdminFinanceRmbG: 26,
    effectiveTaxPct: 22,
    attributableSharePct: 92,
    baseNonGoldQuarterlyNetRmbB: 1.45,
    nonGoldDriverNote: '玉龙矿业铅锌银精矿',
    runRate2025MinedTonnes: 8.6,
    target2027MinedTonnes: 13.8,
    calibrationNote: '历史模型：2027E 含 Twin Hills 建设投产假设',
  },
  灵宝黄金: {
    companyGroup: '灵宝黄金',
    payableRealizationPct: 98.5,
    baseDirectCostRmbG: 252,
    resourceTaxRoyaltyPct: 4.6,
    periodAdminFinanceRmbG: 48,
    effectiveTaxPct: 25,
    attributableSharePct: 93,
    baseNonGoldQuarterlyNetRmbB: 0.35,
    nonGoldDriverNote: '灵宝冶炼综合回收银铜硫酸',
    runRate2025MinedTonnes: 8.8,
    target2027MinedTonnes: 11.5,
    calibrationNote: '历史模型：未纳入未经交割确认的新增并购并表产量',
  },
  湖南黄金: {
    companyGroup: '湖南黄金',
    payableRealizationPct: 97.5,
    baseDirectCostRmbG: 240,
    resourceTaxRoyaltyPct: 4.2,
    periodAdminFinanceRmbG: 36,
    effectiveTaxPct: 20,
    attributableSharePct: 96,
    baseNonGoldQuarterlyNetRmbB: 2.35,
    nonGoldDriverNote: '锑品与仲钨酸铵业务',
    runRate2025MinedTonnes: 5.5,
    target2027MinedTonnes: 7.8,
    calibrationNote: '历史模型：含锑业务周期波动敏感性',
  },
  恒邦股份: {
    companyGroup: '恒邦股份',
    payableRealizationPct: 99.0,
    baseDirectCostRmbG: 255,
    resourceTaxRoyaltyPct: 4.2,
    periodAdminFinanceRmbG: 54,
    effectiveTaxPct: 23,
    attributableSharePct: 95,
    baseNonGoldQuarterlyNetRmbB: 1.35,
    nonGoldDriverNote: '冶炼副产白银、铜、硫酸及稀散金属',
    runRate2025MinedTonnes: 2.9,
    target2027MinedTonnes: 5.8,
    calibrationNote: '历史模型：冶炼加工与套保敞口未在单表全额反映',
  },
  中国黄金国际: {
    companyGroup: '中国黄金国际',
    payableRealizationPct: 95.5,
    baseDirectCostRmbG: 252,
    resourceTaxRoyaltyPct: 4.6,
    periodAdminFinanceRmbG: 38,
    effectiveTaxPct: 22,
    attributableSharePct: 98,
    baseNonGoldQuarterlyNetRmbB: 3.1,
    nonGoldDriverNote: '西藏甲玛矿产铜及钼银',
    runRate2025MinedTonnes: 6.2,
    target2027MinedTonnes: 7.8,
    calibrationNote: '历史模型：甲玛二期复产节奏以公告为准',
  },
  西部黄金: {
    companyGroup: '西部黄金',
    payableRealizationPct: 98.2,
    baseDirectCostRmbG: 278,
    resourceTaxRoyaltyPct: 4.5,
    periodAdminFinanceRmbG: 52,
    effectiveTaxPct: 23,
    attributableSharePct: 96,
    baseNonGoldQuarterlyNetRmbB: 0.45,
    nonGoldDriverNote: '百源丰锰矿与电解金属锰',
    runRate2025MinedTonnes: 3.3,
    target2027MinedTonnes: 4.5,
    calibrationNote: '历史模型',
  },
  四川黄金: {
    companyGroup: '四川黄金',
    payableRealizationPct: 90.5,
    baseDirectCostRmbG: 196,
    resourceTaxRoyaltyPct: 4.2,
    periodAdminFinanceRmbG: 25,
    effectiveTaxPct: 15,
    attributableSharePct: 100,
    baseNonGoldQuarterlyNetRmbB: 0.0,
    nonGoldDriverNote: '纯金精矿及合质金采选',
    runRate2025MinedTonnes: 2.0,
    target2027MinedTonnes: 2.5,
    calibrationNote: '历史模型：按浮选精矿计价系数折算',
  },
  '招金黄金(中润)': {
    companyGroup: '招金黄金(中润)',
    payableRealizationPct: 98.5,
    baseDirectCostRmbG: 325,
    resourceTaxRoyaltyPct: 5.5,
    periodAdminFinanceRmbG: 65,
    effectiveTaxPct: 25,
    attributableSharePct: 92,
    baseNonGoldQuarterlyNetRmbB: 0.0,
    nonGoldDriverNote: '斐济瓦图科拉金矿技改爬坡',
    runRate2025MinedTonnes: 1.5,
    target2027MinedTonnes: 2.8,
    calibrationNote: '历史模型：老矿技改期单位成本波动较大',
  },
  晓程科技: {
    companyGroup: '晓程科技',
    payableRealizationPct: 98.5,
    baseDirectCostRmbG: 286,
    resourceTaxRoyaltyPct: 6.0,
    periodAdminFinanceRmbG: 48,
    effectiveTaxPct: 28,
    attributableSharePct: 90,
    baseNonGoldQuarterlyNetRmbB: 0.08,
    nonGoldDriverNote: '加纳光伏发电与电表芯片',
    runRate2025MinedTonnes: 0.95,
    target2027MinedTonnes: 1.4,
    calibrationNote: '历史模型',
  },
  万国黄金集团: {
    companyGroup: '万国黄金集团',
    payableRealizationPct: 93.5,
    baseDirectCostRmbG: 224,
    resourceTaxRoyaltyPct: 5.5,
    periodAdminFinanceRmbG: 32,
    effectiveTaxPct: 24,
    attributableSharePct: 74,
    baseNonGoldQuarterlyNetRmbB: 0.42,
    nonGoldDriverNote: '江西宜丰新庄铜铅锌多金属矿',
    runRate2025MinedTonnes: 4.2,
    target2027MinedTonnes: 8.5,
    calibrationNote: '历史模型：金岭矿 70% 权益加权',
  },
  潼关黄金: {
    companyGroup: '潼关黄金',
    payableRealizationPct: 93.0,
    baseDirectCostRmbG: 218,
    resourceTaxRoyaltyPct: 4.3,
    periodAdminFinanceRmbG: 34,
    effectiveTaxPct: 22,
    attributableSharePct: 92,
    baseNonGoldQuarterlyNetRmbB: 0.02,
    nonGoldDriverNote: '脉金采选',
    runRate2025MinedTonnes: 2.8,
    target2027MinedTonnes: 3.8,
    calibrationNote: '历史模型',
  },
  集海资源: {
    companyGroup: '集海资源',
    payableRealizationPct: 92.5,
    baseDirectCostRmbG: 245,
    resourceTaxRoyaltyPct: 4.2,
    periodAdminFinanceRmbG: 28,
    effectiveTaxPct: 25,
    attributableSharePct: 75,
    baseNonGoldQuarterlyNetRmbB: 0.0,
    nonGoldDriverNote: '烟台宋家沟金矿（75% 权益）',
    runRate2025MinedTonnes: 1.2,
    target2027MinedTonnes: 1.6,
    calibrationNote: '历史模型',
  },
  玉龙股份: {
    companyGroup: '玉龙股份',
    payableRealizationPct: 99.0,
    baseDirectCostRmbG: 256,
    resourceTaxRoyaltyPct: 5.0,
    periodAdminFinanceRmbG: 40,
    effectiveTaxPct: 30,
    attributableSharePct: 100,
    baseNonGoldQuarterlyNetRmbB: 0.04,
    nonGoldDriverNote: '澳洲帕金戈金矿（历史资产档案）',
    runRate2025MinedTonnes: 3.1,
    target2027MinedTonnes: 3.5,
    calibrationNote: '已公告终止上市：仅保留历史资产盈利敏感性测算，禁止输出当期市值与 PE 估值',
  },
  鹏欣资源: {
    companyGroup: '鹏欣资源',
    payableRealizationPct: 98.5,
    baseDirectCostRmbG: 312,
    resourceTaxRoyaltyPct: 4.5,
    periodAdminFinanceRmbG: 56,
    effectiveTaxPct: 27,
    attributableSharePct: 74,
    baseNonGoldQuarterlyNetRmbB: 0.25,
    nonGoldDriverNote: '刚果(金)希图鲁湿法阴极铜与硫酸',
    runRate2025MinedTonnes: 1.8,
    target2027MinedTonnes: 3.6,
    calibrationNote: '历史模型',
  },
  华钰矿业: {
    companyGroup: '华钰矿业',
    payableRealizationPct: 89.5,
    baseDirectCostRmbG: 210,
    resourceTaxRoyaltyPct: 5.0,
    periodAdminFinanceRmbG: 35,
    effectiveTaxPct: 18,
    attributableSharePct: 55,
    baseNonGoldQuarterlyNetRmbB: 0.95,
    nonGoldDriverNote: '塔吉克斯坦与西藏锑铅锌银精矿',
    runRate2025MinedTonnes: 2.2,
    target2027MinedTonnes: 4.2,
    calibrationNote: '历史模型：塔铝金业持股 50% 归母折算',
  },
};

export interface AhEarningsGlobalInputs {
  quarterGoldRmbG: number;
  benchmarkGoldRmbG: number;
  quarterVolumeWeightPct: number;
  costInflationPct: number;
  nonGoldMultiplier: number;
  use2025RunRate: boolean;
}

export interface AhProfitBridgeReconciliation {
  consolidatedGoldPreTaxRmbB: number;
  incomeTaxRmbB: number;
  minorityInterestRmbB: number;
  attributableGoldNetRmbB: number;
  nonGoldNetRmbB: number;
  hedgingAdjustmentNote: string;
  oneOffUnmodeledNote: string;
}

export interface AhCompanyEarningsRow {
  companyId: string;
  profile: CompanyProfile;
  cal: AhCompanyEarningsCalibration;
  quote: EquityQuoteSnapshot | null;
  listingStatus: SecurityState;
  quality: Quality;
  /** True only when live/valid market cap permits PE & per-tonne-cap valuation */
  canValue: boolean;
  /** True even when delisted/unquoted so asset-level earnings sensitivity stays inspectable */
  canForecastEarnings: boolean;
  modelScopeLabel: string;
  forecastGeneratedAt: string;
  fxUsdCny: number | null;
  /** Total equity market cap in RMB 亿元 (null when excluded/unquoted — NO 1,500M fallback!) */
  marketCapRmbB: number | null;
  goldMarketCapRmbB: number | null;
  annualConsolGoldTonnes: number;
  annualAttrGoldTonnes: number;
  attrReservesTonnes: number;
  quarterAttrGoldTonnes: number;
  realizedPriceRmbG: number;
  directCostRmbG: number;
  resourceTaxRmbG: number;
  allInPreTaxCostRmbG: number;
  preTaxProfitRmbG: number;
  netProfitPerGramRmb: number;
  quarterGoldNetRmbB: number;
  quarterNonGoldNetRmbB: number;
  quarterTotalNetRmbB: number;
  benchmarkQuarterNetRmbB: number;
  vsBenchmarkGrowthPct: number;
  annualizedTotalNetRmbB: number;
  annualizedGoldNetRmbB: number;
  dynamicPe: number | null;
  pureGoldPe: number | null;
  goldMcapPerAttrOutputTonRmbB: number | null;
  goldMcapPer100tReserveRmbB: number | null;
  deltaNetPer10RmbG_B: number;
  profitElasticityPer10RmbGPct: number;
  mcapYieldUpliftPer100RmbGPct: number | null;
  cagr2024To2027Pct: number;
  forward2027Pe: number | null;
  reconciliation: AhProfitBridgeReconciliation;
}

export function computeAhGoldEarningsRows(
  snapshotOrNormalized: MarketSnapshot | NormalizedMarketSnapshot,
  inputs: AhEarningsGlobalInputs,
  customOverrides?: Record<
    string,
    { annualConsolTonnes?: number; directCostRmbG?: number }
  >
): AhCompanyEarningsRow[] {
  const normalized: NormalizedMarketSnapshot =
    'equitiesByGroup' in snapshotOrNormalized
      ? snapshotOrNormalized
      : normalizeMarketSnapshot(snapshotOrNormalized);

  const fxUsdCny =
    typeof normalized.fx.USDCNY === 'number' && normalized.fx.USDCNY > 0
      ? normalized.fx.USDCNY
      : null;

  const forecastGeneratedAt = normalized.snapshotAtUtc;
  const modelScopeLabel = inputs.use2025RunRate
    ? '历史模型（2025E 运行率情景，未接实时季报）'
    : '历史模型（2024 年报基线，未接实时季报）';

  return CHINA_COMPANY_PROFILES.map((profile) => {
    const cal = AH_GOLD_CALIBRATIONS[profile.companyGroup];
    const evaluated =
      normalized.equitiesByGroup.get(profile.companyGroup) ??
      evaluateEquityQuality({
        companyGroup: profile.companyGroup,
        rawQuote: null,
        fxPerUsd: normalized.fx,
        snapshotAtUtc: normalized.snapshotAtUtc,
        asOfDate: normalized.snapshotDate,
      });
    const override = customOverrides?.[profile.companyGroup];

    // STRICT M1/M2: Never substitute a fake 1,500M USD market cap when quote is excluded/missing!
    const canValue =
      evaluated.quality.eligibility === 'rankable' &&
      evaluated.marketCapUsdM !== null &&
      fxUsdCny !== null;

    const marketCapRmbBRaw =
      canValue && evaluated.marketCapUsdM !== null && fxUsdCny !== null
        ? usdMillionsToRmbYi(evaluated.marketCapUsdM, fxUsdCny)
        : null;
    const marketCapRmbB =
      marketCapRmbBRaw !== null ? Number(marketCapRmbBRaw.toFixed(2)) : null;

    const goldPurity = profile.grossProfitMix.minedGoldPct / 100;
    const goldMarketCapRmbB =
      marketCapRmbB !== null ? Number((marketCapRmbB * goldPurity).toFixed(2)) : null;

    const defaultAnnualTonnes = inputs.use2025RunRate
      ? cal.runRate2025MinedTonnes
      : profile.annualReportGold.corpMinedGoldTonnes;
    const annualConsolGoldTonnes =
      override?.annualConsolTonnes ?? defaultAnnualTonnes;

    const attrRatio = cal.attributableSharePct / 100;
    const annualAttrGoldTonnes = Number(
      (annualConsolGoldTonnes * attrRatio).toFixed(2)
    );
    const attrReservesTonnes = Number(
      (profile.annualReportGold.totalReservesTonnes * attrRatio).toFixed(1)
    );
    const quarterConsolGoldTonnes =
      annualConsolGoldTonnes * (inputs.quarterVolumeWeightPct / 100);
    const quarterAttrGoldTonnes = Number(
      (annualAttrGoldTonnes * (inputs.quarterVolumeWeightPct / 100)).toFixed(3)
    );

    const baseCost = override?.directCostRmbG ?? cal.baseDirectCostRmbG;
    const directCostRmbG = Math.round(
      baseCost * (1 + inputs.costInflationPct / 100)
    );

    const calcAtGoldPrice = (goldRmbG: number) => {
      const realized = goldRmbG * (cal.payableRealizationPct / 100);
      const resTax = realized * (cal.resourceTaxRoyaltyPct / 100);
      const allInCost = directCostRmbG + resTax + cal.periodAdminFinanceRmbG;
      const preTaxG = realized - allInCost;
      const taxRate = cal.effectiveTaxPct / 100;
      const netPerG = preTaxG > 0 ? preTaxG * (1 - taxRate) : preTaxG;
      const qConsolPreTaxB = tonnesTimesRmbPerGramToYi(quarterConsolGoldTonnes, preTaxG);
      const qConsolTaxB = preTaxG > 0 ? qConsolPreTaxB * taxRate : 0;
      const qConsolNetB = qConsolPreTaxB - qConsolTaxB;
      const qGoldNetB = tonnesTimesRmbPerGramToYi(quarterAttrGoldTonnes, netPerG);
      const qMinorityB = qConsolNetB - qGoldNetB;
      const annGoldNetB = tonnesTimesRmbPerGramToYi(annualAttrGoldTonnes, netPerG);
      return {
        realized,
        resTax,
        allInCost,
        preTaxG,
        netPerG,
        qConsolPreTaxB,
        qConsolTaxB,
        qMinorityB,
        qGoldNetB,
        annGoldNetB,
      };
    };

    const cur = calcAtGoldPrice(inputs.quarterGoldRmbG);
    const bench = calcAtGoldPrice(inputs.benchmarkGoldRmbG);
    const plus10 = calcAtGoldPrice(inputs.quarterGoldRmbG + 10);

    const quarterNonGoldNetRmbB = Number(
      (cal.baseNonGoldQuarterlyNetRmbB * inputs.nonGoldMultiplier).toFixed(2)
    );
    const quarterTotalNetRmbB = Number(
      (cur.qGoldNetB + quarterNonGoldNetRmbB).toFixed(2)
    );
    const benchmarkQuarterNetRmbB = Number(
      (bench.qGoldNetB + quarterNonGoldNetRmbB).toFixed(2)
    );

    const vsBenchmarkGrowthPct =
      benchmarkQuarterNetRmbB > 0.05
        ? Number(
            (
              ((quarterTotalNetRmbB - benchmarkQuarterNetRmbB) /
                benchmarkQuarterNetRmbB) *
              100
            ).toFixed(1)
          )
        : 0;

    const annualizedGoldNetRmbB = Number(cur.annGoldNetB.toFixed(2));
    const annualizedTotalNetRmbB = Number(
      (cur.annGoldNetB + quarterNonGoldNetRmbB * 4).toFixed(2)
    );

    const dynamicPe =
      marketCapRmbB !== null && annualizedTotalNetRmbB > 0.2
        ? Number((marketCapRmbB / annualizedTotalNetRmbB).toFixed(1))
        : null;
    const pureGoldPe =
      goldMarketCapRmbB !== null && annualizedGoldNetRmbB > 0.1
        ? Number((goldMarketCapRmbB / annualizedGoldNetRmbB).toFixed(1))
        : null;

    const goldMcapPerAttrOutputTonRmbB =
      goldMarketCapRmbB !== null && annualAttrGoldTonnes > 0
        ? Number((goldMarketCapRmbB / annualAttrGoldTonnes).toFixed(1))
        : null;
    const goldMcapPer100tReserveRmbB =
      goldMarketCapRmbB !== null && attrReservesTonnes > 0
        ? Number((goldMarketCapRmbB / (attrReservesTonnes / 100)).toFixed(1))
        : null;

    const deltaNetPer10RmbG_B = Number(
      (plus10.annGoldNetB - cur.annGoldNetB).toFixed(2)
    );
    const profitElasticityPer10RmbGPct =
      annualizedTotalNetRmbB > 0.2
        ? Number(
            ((deltaNetPer10RmbG_B / annualizedTotalNetRmbB) * 100).toFixed(2)
          )
        : 0;
    const mcapYieldUpliftPer100RmbGPct =
      marketCapRmbB !== null && marketCapRmbB > 0
        ? Number((((deltaNetPer10RmbG_B * 10) / marketCapRmbB) * 100).toFixed(2))
        : null;

    const base2024 = profile.annualReportGold.corpMinedGoldTonnes;
    const cagr2024To2027Pct =
      base2024 > 0
        ? Number(
            (
              (Math.pow(cal.target2027MinedTonnes / base2024, 1 / 3) - 1) *
              100
            ).toFixed(1)
          )
        : 0;

    const attr2027Tonnes = cal.target2027MinedTonnes * attrRatio;
    const ann2027TotalNetB =
      tonnesTimesRmbPerGramToYi(attr2027Tonnes, cur.netPerG) + quarterNonGoldNetRmbB * 4;
    const forward2027Pe =
      marketCapRmbB !== null && ann2027TotalNetB > 0.2
        ? Number((marketCapRmbB / ann2027TotalNetB).toFixed(1))
        : null;

    return {
      companyId: evaluated.companyId,
      profile,
      cal,
      quote: evaluated.rawQuote,
      listingStatus: evaluated.listingState,
      quality: evaluated.quality,
      canValue,
      canForecastEarnings: true,
      modelScopeLabel,
      forecastGeneratedAt,
      fxUsdCny,
      marketCapRmbB,
      goldMarketCapRmbB,
      annualConsolGoldTonnes,
      annualAttrGoldTonnes,
      attrReservesTonnes,
      quarterAttrGoldTonnes,
      realizedPriceRmbG: Math.round(cur.realized),
      directCostRmbG,
      resourceTaxRmbG: Math.round(cur.resTax),
      allInPreTaxCostRmbG: Math.round(cur.allInCost),
      preTaxProfitRmbG: Math.round(cur.preTaxG),
      netProfitPerGramRmb: Math.round(cur.netPerG),
      quarterGoldNetRmbB: Number(cur.qGoldNetB.toFixed(2)),
      quarterNonGoldNetRmbB,
      quarterTotalNetRmbB,
      benchmarkQuarterNetRmbB,
      vsBenchmarkGrowthPct,
      annualizedTotalNetRmbB,
      annualizedGoldNetRmbB,
      dynamicPe,
      pureGoldPe,
      goldMcapPerAttrOutputTonRmbB,
      goldMcapPer100tReserveRmbB,
      deltaNetPer10RmbG_B,
      profitElasticityPer10RmbGPct,
      mcapYieldUpliftPer100RmbGPct,
      cagr2024To2027Pct,
      forward2027Pe,
      reconciliation: {
        consolidatedGoldPreTaxRmbB: Number(cur.qConsolPreTaxB.toFixed(2)),
        incomeTaxRmbB: Number(cur.qConsolTaxB.toFixed(2)),
        minorityInterestRmbB: Number(cur.qMinorityB.toFixed(2)),
        attributableGoldNetRmbB: Number(cur.qGoldNetB.toFixed(2)),
        nonGoldNetRmbB: quarterNonGoldNetRmbB,
        hedgingAdjustmentNote: '套期保值公允价值变动未纳入线性克金测算（待核季报附注）',
        oneOffUnmodeledNote: '减值、汇兑损益与一次性非经常性项目未纳入（单列待核）',
      },
    };
  });
}
