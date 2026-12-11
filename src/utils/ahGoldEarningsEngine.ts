import type { CompanyProfile } from '../types/company';
import type { EquityQuoteSnapshot, MarketSnapshot } from '../types/market';
import { CHINA_COMPANY_PROFILES } from '../data/companiesChina';

export const TROY_OZ_GRAMS = 31.1034768;

export interface AhCompanyEarningsCalibration {
  companyGroup: string;
  /** Product realization ratio vs SGE Au99.99 (%): ~99% for doré/bullion, ~88–92% for concentrate sellers */
  payableRealizationPct: number;
  /** Direct mining & processing cash cost in RMB/g (2024A baseline) */
  baseDirectCostRmbG: number;
  /** Ad-valorem resource tax & overseas royalty rate (% of realized gold revenue) */
  resourceTaxRoyaltyPct: number;
  /** Corporate G&A, R&D, safety reserve & net debt interest expense allocated to gold (RMB/g) */
  periodAdminFinanceRmbG: number;
  /** Effective corporate income tax rate (%) */
  effectiveTaxPct: number;
  /** Attributable parent equity share of consolidated mined gold output (%) */
  attributableSharePct: number;
  /** Baseline quarterly attributable net profit from non-gold businesses (Cu/Sb/PbZn/Smelting) in RMB 亿元 */
  baseNonGoldQuarterlyNetRmbB: number;
  /** Non-gold primary driver tag */
  nonGoldDriverNote: string;
  /** 2025E annualized consolidated mined gold guidance/run-rate (tonnes) */
  runRate2025MinedTonnes: number;
  /** 2027E target consolidated mined gold including in-construction pipeline (tonnes) */
  target2027MinedTonnes: number;
}

/**
 * 20 家 A/H 股上市金企单季盈利模型校准参数表（严格 1:1 对应 CHINA_COMPANY_PROFILES）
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
    baseNonGoldQuarterlyNetRmbB: 66.0, // 百万吨级矿产铜+锌银贡献强劲非金底盘
    nonGoldDriverNote: '107万吨矿产铜+锌银巨额利润底盘',
    runRate2025MinedTonnes: 85.0,
    target2027MinedTonnes: 105.0,
  },
  山东黄金: {
    companyGroup: '山东黄金',
    payableRealizationPct: 99.2,
    baseDirectCostRmbG: 258,
    resourceTaxRoyaltyPct: 4.8,
    periodAdminFinanceRmbG: 62, // 含并购及深井基建财务费用与总部费用
    effectiveTaxPct: 26,
    attributableSharePct: 81, // 控股山金国际28.9%及部分合资矿权少数股东损益
    baseNonGoldQuarterlyNetRmbB: 1.6,
    nonGoldDriverNote: '控股山金国际并表铅锌银及少量精炼',
    runRate2025MinedTonnes: 53.5,
    target2027MinedTonnes: 68.0,
  },
  中金黄金: {
    companyGroup: '中金黄金',
    payableRealizationPct: 98.5,
    baseDirectCostRmbG: 246,
    resourceTaxRoyaltyPct: 4.5,
    periodAdminFinanceRmbG: 44,
    effectiveTaxPct: 24,
    attributableSharePct: 86,
    baseNonGoldQuarterlyNetRmbB: 4.8, // 乌山铜钼矿+三鑫铜+中原冶炼稳定贡献
    nonGoldDriverNote: '约8万吨矿产铜+钼及中原冶炼',
    runRate2025MinedTonnes: 19.2,
    target2027MinedTonnes: 29.0, // 纱岭金矿投产跃升
  },
  招金矿业: {
    companyGroup: '招金矿业',
    payableRealizationPct: 98.8,
    baseDirectCostRmbG: 238,
    resourceTaxRoyaltyPct: 4.8,
    periodAdminFinanceRmbG: 58, // 永续债/有息负债财务成本较高
    effectiveTaxPct: 25,
    attributableSharePct: 83, // 海域金矿持股70%
    baseNonGoldQuarterlyNetRmbB: 0.7,
    nonGoldDriverNote: '少量伴生铜银与冶炼加工',
    runRate2025MinedTonnes: 23.5,
    target2027MinedTonnes: 36.5, // 瑞海海域金矿达产核心增量
  },
  赤峰黄金: {
    companyGroup: '赤峰黄金',
    payableRealizationPct: 98.5,
    baseDirectCostRmbG: 268,
    resourceTaxRoyaltyPct: 6.2, // 老挝与加纳海外特许权使用费率略高于国内
    periodAdminFinanceRmbG: 42,
    effectiveTaxPct: 27,
    attributableSharePct: 83, // 塞班90% + 瓦萨62% + 国内100%加权
    baseNonGoldQuarterlyNetRmbB: 0.85,
    nonGoldDriverNote: '塞班电解铜/稀土及瀚丰铅锌钼',
    runRate2025MinedTonnes: 16.5,
    target2027MinedTonnes: 21.0,
  },
  山金国际: {
    companyGroup: '山金国际',
    payableRealizationPct: 99.0,
    baseDirectCostRmbG: 178, // 全A股最低克金直接成本标杆
    resourceTaxRoyaltyPct: 4.4,
    periodAdminFinanceRmbG: 26, // 账面净现金充裕，财务费用为负/极低
    effectiveTaxPct: 22,
    attributableSharePct: 92,
    baseNonGoldQuarterlyNetRmbB: 1.45, // 玉龙矿业高品位铅锌银
    nonGoldDriverNote: '玉龙矿业高毛利铅锌银精矿',
    runRate2025MinedTonnes: 8.6,
    target2027MinedTonnes: 13.8, // 纳米比亚 Twin Hills 投产跃迁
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
    nonGoldDriverNote: '灵宝火法冶炼综合回收银铜硫酸',
    runRate2025MinedTonnes: 8.8,
    target2027MinedTonnes: 11.5,
  },
  湖南黄金: {
    companyGroup: '湖南黄金',
    payableRealizationPct: 97.5,
    baseDirectCostRmbG: 240,
    resourceTaxRoyaltyPct: 4.2,
    periodAdminFinanceRmbG: 36, // 净现金无有息负债压力
    effectiveTaxPct: 20, // 高新技术企业优惠税率
    attributableSharePct: 96,
    baseNonGoldQuarterlyNetRmbB: 2.35, // 全球锑品牛市高额利润贡献！
    nonGoldDriverNote: '全球锑品龙头 (~3万吨锑品+仲钨酸铵)',
    runRate2025MinedTonnes: 5.5,
    target2027MinedTonnes: 7.8, // 甘肃加鑫投产
  },
  恒邦股份: {
    companyGroup: '恒邦股份',
    payableRealizationPct: 99.0,
    baseDirectCostRmbG: 255,
    resourceTaxRoyaltyPct: 4.2,
    periodAdminFinanceRmbG: 54,
    effectiveTaxPct: 23,
    attributableSharePct: 95,
    baseNonGoldQuarterlyNetRmbB: 1.35, // 多金属火法冶炼白银电解铜稀散金属回收
    nonGoldDriverNote: '百吨级冶炼副产白银/铜/硫酸/锑铋',
    runRate2025MinedTonnes: 2.9,
    target2027MinedTonnes: 5.8, // 辽上金矿扩建投产
  },
  中国黄金国际: {
    companyGroup: '中国黄金国际',
    payableRealizationPct: 95.5, // 长山壕合质金 + 甲玛含金铜精矿加权
    baseDirectCostRmbG: 252,
    resourceTaxRoyaltyPct: 4.6,
    periodAdminFinanceRmbG: 38,
    effectiveTaxPct: 22,
    attributableSharePct: 98,
    baseNonGoldQuarterlyNetRmbB: 3.1, // 西藏甲玛年产6–8万吨铜高盈利贡献！
    nonGoldDriverNote: '西藏甲玛矿产铜(5–8万吨/年)+钼银',
    runRate2025MinedTonnes: 6.2,
    target2027MinedTonnes: 7.8,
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
    nonGoldDriverNote: '百源丰高品位锰矿与电解金属锰',
    runRate2025MinedTonnes: 3.3,
    target2027MinedTonnes: 4.5,
  },
  四川黄金: {
    companyGroup: '四川黄金',
    payableRealizationPct: 90.5, // 主售浮选金精矿予下游冶炼厂，存在精矿计价系数折扣
    baseDirectCostRmbG: 196,
    resourceTaxRoyaltyPct: 4.2,
    periodAdminFinanceRmbG: 25, // 净现金极简单一矿山架构
    effectiveTaxPct: 15, // 西部大开发 15% 优惠所得税率
    attributableSharePct: 100,
    baseNonGoldQuarterlyNetRmbB: 0.0,
    nonGoldDriverNote: '100% 纯金精矿合质金零杂业',
    runRate2025MinedTonnes: 2.0,
    target2027MinedTonnes: 2.5,
  },
  '招金黄金(中润)': {
    companyGroup: '招金黄金(中润)',
    payableRealizationPct: 98.5,
    baseDirectCostRmbG: 325, // 斐济瓦图科拉老矿技改期成本偏高，高金价扭亏弹性大
    resourceTaxRoyaltyPct: 5.5,
    periodAdminFinanceRmbG: 65,
    effectiveTaxPct: 25,
    attributableSharePct: 92,
    baseNonGoldQuarterlyNetRmbB: 0.0,
    nonGoldDriverNote: '聚焦斐济瓦图科拉金矿技改复苏',
    runRate2025MinedTonnes: 1.5,
    target2027MinedTonnes: 2.8,
  },
  晓程科技: {
    companyGroup: '晓程科技',
    payableRealizationPct: 98.5,
    baseDirectCostRmbG: 286,
    resourceTaxRoyaltyPct: 6.0, // 加纳特许权税
    periodAdminFinanceRmbG: 48,
    effectiveTaxPct: 28,
    attributableSharePct: 90,
    baseNonGoldQuarterlyNetRmbB: 0.08,
    nonGoldDriverNote: '加纳光伏电站发电与电表芯片',
    runRate2025MinedTonnes: 0.95,
    target2027MinedTonnes: 1.4,
  },
  万国黄金集团: {
    companyGroup: '万国黄金集团',
    payableRealizationPct: 93.5, // 所罗门金锭 + 浮选金精矿加权
    baseDirectCostRmbG: 224,
    resourceTaxRoyaltyPct: 5.5,
    periodAdminFinanceRmbG: 32,
    effectiveTaxPct: 24,
    attributableSharePct: 74, // 金岭金矿持股 70% + 江西新庄 100% 加权
    baseNonGoldQuarterlyNetRmbB: 0.42,
    nonGoldDriverNote: '江西宜丰新庄铜铅锌多金属矿',
    runRate2025MinedTonnes: 4.2,
    target2027MinedTonnes: 8.5, // 紫金赋能金岭扩建高成长
  },
  潼关黄金: {
    companyGroup: '潼关黄金',
    payableRealizationPct: 93.0, // 高品位金精矿销售为主
    baseDirectCostRmbG: 218,
    resourceTaxRoyaltyPct: 4.3,
    periodAdminFinanceRmbG: 34,
    effectiveTaxPct: 22,
    attributableSharePct: 92,
    baseNonGoldQuarterlyNetRmbB: 0.02,
    nonGoldDriverNote: '纯高品位脉金采选',
    runRate2025MinedTonnes: 2.8,
    target2027MinedTonnes: 3.8,
  },
  集海资源: {
    companyGroup: '集海资源',
    payableRealizationPct: 92.5,
    baseDirectCostRmbG: 245,
    resourceTaxRoyaltyPct: 4.2,
    periodAdminFinanceRmbG: 28,
    effectiveTaxPct: 25,
    attributableSharePct: 75, // 烟台宋家沟金矿持股 75% (烟台国资 25%)
    baseNonGoldQuarterlyNetRmbB: 0.0,
    nonGoldDriverNote: '100% 胶东宋家沟纯金采选',
    runRate2025MinedTonnes: 1.2,
    target2027MinedTonnes: 1.6,
  },
  玉龙股份: {
    companyGroup: '玉龙股份',
    payableRealizationPct: 99.0, // 澳洲帕金戈直产合质金
    baseDirectCostRmbG: 256,
    resourceTaxRoyaltyPct: 5.0, // 昆士兰州矿产特许权税
    periodAdminFinanceRmbG: 40,
    effectiveTaxPct: 30, // 澳大利亚 30% 企业所得税率
    attributableSharePct: 100,
    baseNonGoldQuarterlyNetRmbB: 0.04,
    nonGoldDriverNote: '澳洲帕金戈高品位地下纯金矿',
    runRate2025MinedTonnes: 3.1,
    target2027MinedTonnes: 3.5,
  },
  鹏欣资源: {
    companyGroup: '鹏欣资源',
    payableRealizationPct: 98.5,
    baseDirectCostRmbG: 312, // 南非深井复产爬坡初期单位固定成本高
    resourceTaxRoyaltyPct: 4.5,
    periodAdminFinanceRmbG: 56,
    effectiveTaxPct: 27,
    attributableSharePct: 74, // 南非 CAPM 奥尼金矿持股 74%
    baseNonGoldQuarterlyNetRmbB: 0.25,
    nonGoldDriverNote: '刚果(金)希图鲁湿法阴极铜与硫酸',
    runRate2025MinedTonnes: 1.8,
    target2027MinedTonnes: 3.6,
  },
  华钰矿业: {
    companyGroup: '华钰矿业',
    payableRealizationPct: 89.5, // 金锑精矿及合质金综合计价
    baseDirectCostRmbG: 210,
    resourceTaxRoyaltyPct: 5.0,
    periodAdminFinanceRmbG: 35,
    effectiveTaxPct: 18, // 西藏 15% 优惠税率与塔吉克斯坦加权
    attributableSharePct: 55, // 主力产金矿塔铝金业持股 50%！极其关键的归母折算细节
    baseNonGoldQuarterlyNetRmbB: 0.95, // 塔铝伴生锑 + 西藏扎西康铅锌锑精矿高景气
    nonGoldDriverNote: '塔吉克斯坦与西藏高景气锑铅锌银精矿',
    runRate2025MinedTonnes: 2.2,
    target2027MinedTonnes: 4.2,
  },
};

export interface AhEarningsGlobalInputs {
  /** Current quarter average SGE Au99.99 gold price (RMB/g) */
  quarterGoldRmbG: number;
  /** Comparison benchmark gold price (last quarter or YoY quarter, RMB/g) */
  benchmarkGoldRmbG: number;
  /** Share of full-year mined gold output produced in this quarter (%, default 25%) */
  quarterVolumeWeightPct: number;
  /** Direct mining cost inflation adjustment vs 2024A baseline (%) */
  costInflationPct: number;
  /** Non-gold co-product (copper / antimony / silver / lead-zinc) profit multiplier (e.g. 1.0) */
  nonGoldMultiplier: number;
  /** Use 2025E run-rate output instead of 2024A historical output */
  use2025RunRate: boolean;
}

export interface AhCompanyEarningsRow {
  profile: CompanyProfile;
  cal: AhCompanyEarningsCalibration;
  quote: EquityQuoteSnapshot | null;
  fxUsdCny: number;
  /** Total equity market cap in RMB 亿元 */
  marketCapRmbB: number;
  /** Gold-segment stripped market cap in RMB 亿元 (MarketCap * minedGoldPct) */
  goldMarketCapRmbB: number;
  /** Annual consolidated mined gold (tonnes) */
  annualConsolGoldTonnes: number;
  /** Annual attributable parent mined gold (tonnes) */
  annualAttrGoldTonnes: number;
  /** Attributable gold reserves (tonnes) */
  attrReservesTonnes: number;
  /** Current quarter attributable mined gold (tonnes) */
  quarterAttrGoldTonnes: number;
  /** Realized gold selling price after concentrate payable factor (RMB/g) */
  realizedPriceRmbG: number;
  /** Inflated direct production cost (RMB/g) */
  directCostRmbG: number;
  /** Ad-valorem resource tax & royalty per gram (RMB/g) */
  resourceTaxRmbG: number;
  /** All-in pre-tax deduction per gram (direct + resource tax + admin/finance, RMB/g) */
  allInPreTaxCostRmbG: number;
  /** Pre-tax profit per gram (RMB/g) */
  preTaxProfitRmbG: number;
  /** After-tax net profit per gram of attributable gold (克金归母净利, RMB/g) */
  netProfitPerGramRmb: number;
  /** Current quarter attributable gold net profit (RMB 亿元) */
  quarterGoldNetRmbB: number;
  /** Current quarter non-gold attributable net profit (RMB 亿元) */
  quarterNonGoldNetRmbB: number;
  /** Current quarter TOTAL attributable net profit (预测单季归母净利, RMB 亿元) */
  quarterTotalNetRmbB: number;
  /** Benchmark quarter total attributable net profit at benchmarkGoldRmbG (RMB 亿元) */
  benchmarkQuarterNetRmbB: number;
  /** Quarter profit growth vs benchmark gold price (%) */
  vsBenchmarkGrowthPct: number;
  /** Annualized total attributable net profit at current quarter gold price (RMB 亿元) */
  annualizedTotalNetRmbB: number;
  /** Annualized pure gold attributable net profit (RMB 亿元) */
  annualizedGoldNetRmbB: number;
  /** Dynamic annualized PE (Total Market Cap / Annualized Total Net Profit) */
  dynamicPe: number | null;
  /** Pure Gold Stripped PE (Gold Market Cap / Annualized Gold Net Profit) */
  pureGoldPe: number | null;
  /** Gold Market Cap per tonne of annual attributable mined gold (亿元 / 吨金) */
  goldMcapPerAttrOutputTonRmbB: number;
  /** Gold Market Cap per 100 tonnes of attributable gold reserves (亿元 / 百吨储量) */
  goldMcapPer100tReserveRmbB: number;
  /** Annualized attributable net profit increment for every +10 RMB/g gold price rise (亿元) */
  deltaNetPer10RmbG_B: number;
  /** Earnings elasticity (% annualized net profit uplift) per +10 RMB/g gold rise */
  profitElasticityPer10RmbGPct: number;
  /** Earnings yield uplift (% of total market cap) per +100 RMB/g gold rise */
  mcapYieldUpliftPer100RmbGPct: number;
  /** 2024A -> 2027E 3-year consolidated mined gold CAGR (%) */
  cagr2024To2027Pct: number;
  /** 2027E forward annualized PE assuming target2027MinedTonnes at current gold price */
  forward2027Pe: number | null;
}

export function computeAhGoldEarningsRows(
  snapshot: MarketSnapshot,
  inputs: AhEarningsGlobalInputs,
  customOverrides?: Record<
    string,
    { annualConsolTonnes?: number; directCostRmbG?: number }
  >
): AhCompanyEarningsRow[] {
  const fxUsdCny = snapshot.fx.USDCNY || 6.68;
  const quoteMap = new Map<string, EquityQuoteSnapshot>(
    snapshot.equities.map((q) => [q.companyGroup, q])
  );

  return CHINA_COMPANY_PROFILES.map((profile) => {
    const cal = AH_GOLD_CALIBRATIONS[profile.companyGroup];
    const quote = quoteMap.get(profile.companyGroup) ?? null;
    const override = customOverrides?.[profile.companyGroup];

    // Convert USD Market Cap ($M) -> RMB 亿元 (1 $M * USDCNY = USDCNY 百万元 = USDCNY / 100 亿元)
    const marketCapUsdM = quote?.marketCapUsdM ?? 1500;
    const marketCapRmbB = Number(((marketCapUsdM * fxUsdCny) / 100).toFixed(2));
    const goldPurity = profile.grossProfitMix.minedGoldPct / 100;
    const goldMarketCapRmbB = Number((marketCapRmbB * goldPurity).toFixed(2));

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
      // 1 tonne = 1,000,000 grams; 1 亿元 = 100,000,000 RMB -> Tonnes * (RMB/g) / 100 = 亿元!
      const qGoldNetB = (quarterAttrGoldTonnes * netPerG) / 100;
      const annGoldNetB = (annualAttrGoldTonnes * netPerG) / 100;
      return {
        realized,
        resTax,
        allInCost,
        preTaxG,
        netPerG,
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
      annualizedTotalNetRmbB > 0.2
        ? Number((marketCapRmbB / annualizedTotalNetRmbB).toFixed(1))
        : null;
    const pureGoldPe =
      annualizedGoldNetRmbB > 0.1
        ? Number((goldMarketCapRmbB / annualizedGoldNetRmbB).toFixed(1))
        : null;

    const goldMcapPerAttrOutputTonRmbB =
      annualAttrGoldTonnes > 0
        ? Number((goldMarketCapRmbB / annualAttrGoldTonnes).toFixed(1))
        : 0;
    const goldMcapPer100tReserveRmbB =
      attrReservesTonnes > 0
        ? Number((goldMarketCapRmbB / (attrReservesTonnes / 100)).toFixed(1))
        : 0;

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
      marketCapRmbB > 0
        ? Number((((deltaNetPer10RmbG_B * 10) / marketCapRmbB) * 100).toFixed(2))
        : 0;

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
      (attr2027Tonnes * cur.netPerG) / 100 + quarterNonGoldNetRmbB * 4;
    const forward2027Pe =
      ann2027TotalNetB > 0.2
        ? Number((marketCapRmbB / ann2027TotalNetB).toFixed(1))
        : null;

    return {
      profile,
      cal,
      quote,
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
    };
  });
}
