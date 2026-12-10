export type Region =
  | 'North America'
  | 'Asia-Pacific'
  | 'Africa'
  | 'Latin America'
  | 'Eurasia'
  | 'Oceania';

export type MiningMethod = 'Open Pit' | 'Underground' | 'Combined';

export type CostTier = 'low' | 'mid' | 'high';

export type MapMode = 'terrain' | 'satellite';

export type ThematicLayer = 'aisc' | 'risk' | 'segment' | 'disruption';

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
  equityPct: number;
  status: '在产' | '复产爬坡' | '扩建中' | '建设爬坡';
  /** Annual gold output in metric tonnes (100% basis) */
  outputTonnes: number;
  /** Annual gold output in thousand troy ounces (100% basis) */
  outputKoz: number;
  /** Proven & Probable gold reserves in metric tonnes (100% basis) */
  reservesTonnes: number;
  /** All-In Sustaining Cost in USD per troy ounce */
  aiscUsdPerOz: number;
  /** Average reserve/mill head grade in g/t Au */
  gradeGt: number;
  method: MiningMethod;
  /** Geological deposit style */
  depositType: string;
  jurisdictionRisk: JurisdictionRisk;
  byProducts: string[];
  estimatedLomYears: number;
  thesis: string;
  tags: string[];
  history: AnnualProductionPoint[];
  events: MineEvent[];
}
