export type Region =
  | 'North America'
  | 'Asia-Pacific'
  | 'Africa'
  | 'Latin America'
  | 'Eurasia'
  | 'Oceania';

export type MiningMethod = 'Open Pit' | 'Underground' | 'Combined' | 'Undisclosed';

export type MineStatus =
  | '在产'
  | '扩建中'
  | '复产爬坡'
  | '建设爬坡'
  | '规划/可研'
  | '勘探/探矿权'
  | '停产/维护'
  | '已闭矿/过期';

export type MineStatusFilter =
  | 'ALL'
  | 'GROUP_OPERATING'
  | 'GROUP_DEVELOPMENT'
  | 'GROUP_EXPLORATION'
  | 'GROUP_INACTIVE'
  | MineStatus;

export type CostTier = 'low' | 'mid' | 'high' | 'unknown';

export type MapMode = 'terrain' | 'satellite';

export type ThematicLayer = 'aisc' | 'risk' | 'segment' | 'disruption' | 'status';

export type ProjectionMode = 'globe' | 'mercator';

export type EventCategory = 'disruption' | 'expansion' | 'milestone';

export type MarketSegment = 'CN_LISTED' | 'GLOBAL_LISTED' | 'STATE_PRIVATE';

export type JurisdictionRisk = 'Tier-1' | 'Tier-2' | 'Tier-3';

export interface MineEvent {
  year: string;
  title: string;
  description: string;
  category: EventCategory;
}

export interface AnnualProductionPoint {
  year: number;
  tonnes: number;
}

export interface GoldMine {
  id: string;
  nameCn: string;
  nameEn: string;
  countryCn: string;
  countryEn: string;
  region: Region;
  coordinates: [number, number]; // [lng, lat]
  pitZoom: number;
  /** Primary listed parent or controlling group for filtering */
  companyGroup: string;
  /** Stock ticker(s) of the controlling / flagship listed company */
  ticker: string;
  marketSegment: MarketSegment;
  operator: string;
  ownership: string;
  /** Controlling company's equity stake percentage (0-100) */
  equityPct: number | null;
  status: MineStatus;
  isFlagship?: boolean;
  licenseNote?: string;
  /** Affiliated or entrusted assets outside the listed issuer's consolidation scope. */
  groupOnly?: boolean;
  resourcesTonnes?: number | null;
  /** Annual gold output in metric tonnes (100% basis) */
  outputTonnes: number | null;
  /** Annual gold output in thousand troy ounces (100% basis) */
  outputKoz: number | null;
  /** Proven & Probable gold reserves in metric tonnes (100% basis) */
  reservesTonnes: number | null;
  /** All-In Sustaining Cost in USD per troy ounce */
  aiscUsdPerOz: number | null;
  /** Average reserve/mill head grade in g/t Au */
  gradeGt: number | null;
  method: MiningMethod;
  /** Geological deposit style */
  depositType: string;
  jurisdictionRisk: JurisdictionRisk;
  byProducts: string[];
  estimatedLomYears: number | null;
  thesis: string;
  tags: string[];
  history: AnnualProductionPoint[];
  events: MineEvent[];
}
