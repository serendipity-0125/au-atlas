import type { EventCategory, JurisdictionRisk } from './mine';
import type { MarketCategory } from './company';

export type CopperMiningMethod = 'Open Pit' | 'Underground' | 'OP + UG';

export type CopperProcessType =
  | '浮选铜精矿'
  | '湿法阴极铜 (SX-EW)'
  | '精矿 + 湿法联合';

export type CopperRegion =
  | '拉美安第斯'
  | '中非铜钴带'
  | '北美与亚太'
  | '中国本土'
  | '欧亚与非洲其他';

export type CopperMarketSegment = 'CN_LISTED' | 'GLOBAL_MAJOR' | 'STATE_GIANT';

export type CopperCostTier = 'low' | 'mid' | 'high';

export type CopperThematicLayer = 'c1' | 'risk' | 'segment' | 'disruption';

export interface CopperYearlyOutput {
  year: number;
  /** Thousand metric tonnes of copper metal (kt) */
  outputKt: number;
}

export interface CopperMineEvent {
  year: string;
  title: string;
  description: string;
  category: EventCategory;
}

export interface CopperMine {
  id: string;
  nameCn: string;
  nameEn: string;
  countryCn: string;
  countryEn: string;
  region: CopperRegion;
  /** [longitude, latitude] */
  coordinates: [number, number];
  pitZoom: number;
  companyGroup: string;
  ticker: string;
  marketSegment: CopperMarketSegment;
  isChineseBacked: boolean;
  operator: string;
  ownership: string;
  equityPct: number;
  status: '在产' | '扩建爬坡' | '新建在建' | '违宪停产封存';
  /** Annual copper metal production (100% basis, kt; 10 kt = 1 万吨) */
  outputKt: number;
  /** Proven & Probable copper metal reserves (100% basis, million tonnes Mt) */
  reservesMt: number;
  /** Average copper head grade (% Cu) */
  gradePct: number;
  /** Net C1 cash cost in USD/lb Cu (after by-product credits) */
  c1UsdPerLb: number;
  /** All-in Sustaining Cost in USD/lb Cu (C1 + royalties + sustaining CapEx) */
  aiscUsdPerLb: number;
  method: CopperMiningMethod;
  processType: CopperProcessType;
  depositType: string;
  jurisdictionRisk: JurisdictionRisk;
  byProducts: string[];
  estimatedLomYears: number;
  summary: string;
  keyRiskOrCatalyst: string;
  history: CopperYearlyOutput[];
  events: CopperMineEvent[];
}

export interface CopperBelt {
  id: string;
  nameCn: string;
  nameEn: string;
  depositStyle: string;
  globalShareNote: string;
  summary: string;
  representativeMines: string[];
  polygon: [number, number][];
}

export type CopperBusinessModelType =
  | '纯矿产铜高弹性龙头'
  | '铜金/铜钴多金属巨头'
  | '采选冶加工一体化巨头'
  | '主权国家铜业巨头';

export interface CopperGrossProfitMix {
  /** Self-mined copper concentrate & SX-EW cathode gross profit share (%) */
  minedCopperPct: number;
  /** Co-product / other mined metals (Au, Mo, Co, Zn, Fe, U) share (%) */
  otherMinedMetalsPct: number;
  /** Custom copper smelting, refining & downstream rod/foil fabrication share (%) */
  smeltingFabricationPct: number;
  mixNote: string;
}

export interface CopperExpansionProject {
  projectName: string;
  country: string;
  expectedYear: string;
  stage: '建设投产' | '扩产爬坡' | '可研/环评' | '技改复产';
  /** Incremental annual copper output (kt; 100 kt = 10 万吨) */
  incrementalCopperKt: number;
  capexNote: string;
}

export interface CopperCompanyAnnualMetrics {
  reportPeriod: string;
  /** Corporate attributable / consolidated mined copper production (kt) */
  corpMinedCopperKt: number;
  /** Refined cathode copper output including custom smelting (kt, 0 if pure concentrate seller) */
  refinedCathodeKt: number;
  /** Corporate weighted net C1 cash cost (USD/lb) */
  corpC1UsdLb: number;
  /** Corporate weighted AISC (USD/lb) */
  corpAiscUsdLb: number;
  /** Total M&I+I copper metal resources (Mt) */
  totalResourcesMt: number;
  /** Total P&P copper metal reserves (Mt) */
  totalReservesMt: number;
  reserveStandard: 'JORC' | 'NI 43-101' | 'SAMREC' | 'GB/T 17766' | 'SEC S-K 1300';
}

export interface CopperCompanyProfile {
  companyGroup: string;
  fullNameCn: string;
  fullNameEn: string;
  marketCategory: MarketCategory;
  listings: string[];
  primaryTicker: string;
  headquarters: string;
  ownershipType: string;
  businessModel: CopperBusinessModelType;
  grossProfitMix: CopperGrossProfitMix;
  annualReportCopper: CopperCompanyAnnualMetrics;
  pipeline: CopperExpansionProject[];
  investmentThesis: string;
  keyRisks: string;
  filingSource: string;
}

export type CopperDisruptionDriver =
  | 'MEGA_GREENFIELD_RAMPUP'
  | 'BROWNFIELD_UNDERGROUND'
  | 'CONSTITUTIONAL_RESOURCE_NATIONALISM'
  | 'HYDRO_POWER_WATER_DROUGHT'
  | 'COMMUNITY_LABOR_LOGISTICS'
  | 'AGING_GRADE_GEOTECHNICAL';

export interface CopperSupplyShockEvent {
  id: string;
  /** Strict 1:1 foreign key to CopperMine.id */
  mineId: string;
  mineNameCn: string;
  countryCn: string;
  companyGroup: string;
  ticker: string;
  driver: CopperDisruptionDriver;
  period: string;
  status: '持续发酵' | '爬坡兑现中' | '在建待投产' | '风险观察';
  /** Annualized marginal copper supply delta in kt (+ for additions, - for losses) */
  annualDeltaKt: number;
  defaultActive: boolean;
  headline: string;
  sourceNote: string;
}
