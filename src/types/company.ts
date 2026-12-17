export type MarketCategory =
  | 'A_SHARE'
  | 'AH_DUAL'
  | 'HK_SHARE'
  | 'OVERSEAS'
  | 'STATE_UNLISTED';

export type OwnershipType =
  | '央企控股'
  | '地方国企'
  | '民营上市'
  | '海外公众公司'
  | '主权国有';

export type BusinessModelType =
  | '纯矿产金'
  | '金铜多金属'
  | '金锑多金属'
  | '采冶一体化';

export type ReserveStandard =
  | '中国国标 GB'
  | 'JORC'
  | 'NI 43-101'
  | 'SEC S-K 1300'
  | '国标 GB / JORC'
  | '国标 GB / NI 43-101';

export interface PipelineProject {
  projectName: string;
  country: string;
  equityPct: number;
  stage: '试车爬坡' | '在建工程' | '扩建技改' | '可研审批';
  expectedYear: string;
  /** Expected steady-state annual gold output or incremental addition (100% basis, tonnes) */
  targetTonnesPerYear: number;
  note: string;
}

export interface CompanyProfile {
  /** Must match GoldMine.companyGroup 1:1 */
  companyGroup: string;
  fullNameCn: string;
  fullNameEn: string;
  primaryTicker: string;
  listings: string[];
  marketCategory: MarketCategory;
  ownershipType: OwnershipType;
  businessModel: BusinessModelType;
  headquarters: string;
  /** Gross profit composition (%) — sum = 100, critical for separating mining vs low-margin smelting */
  grossProfitMix: {
    minedGoldPct: number;
    otherMineralsPct: number;
    smeltingPct: number;
    otherMineralsNote: string;
  };
  /** Corporate-level annual report gold fundamentals */
  annualReportGold: {
    reportPeriod: string;
    /** Total gold resources (Measured + Indicated + Inferred, tonnes) */
    totalResourcesTonnes: number;
    /** Total gold reserves (Proven + Probable, tonnes) */
    totalReservesTonnes: number;
    standard: ReserveStandard;
    /** Total corporate mined gold production (tonnes) */
    corpMinedGoldTonnes: number;
    /** Caveat when the original corporate baseline cannot be reconciled to mine disclosures. */
    minedGoldNote?: string;
    /** External concentrate / doré smelting & refining gold output (tonnes, 0 if pure miner) */
    corpSmeltedGoldTonnes: number;
    /** Corporate average gold AISC or equivalent AISC in USD/oz */
    corpAiscUsdOz: number;
    /** Reported domestic unit cost in RMB/gram for CN miners (optional) */
    domesticCostRmbG?: number;
  };
  overview: string;
  pipeline: PipelineProject[];
  filingSource: string;
}
