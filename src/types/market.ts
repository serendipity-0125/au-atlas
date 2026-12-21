export type SecurityState =
  | 'listed'
  | 'suspended'
  | 'delisted'
  | 'private'
  | 'unknown';

export type Origin = 'observed' | 'cached' | 'proxy' | 'manual' | 'missing';

export type Eligibility = 'rankable' | 'scenarioOnly' | 'excluded';

export interface Quality {
  eligibility: Eligibility;
  reasons: string[];
  advisories: string[];
  observedAt: string | null;
  fetchedAt: string | null;
  sourceId: string | null;
}

export interface Metric<T> {
  value: T | null;
  unit: string;
  currency?: string;
  origin: Origin;
  asOf: string | null;
  sourceId: string | null;
  note?: string;
}

export interface BenchmarkProxy {
  id: string;
  labelCn: string;
  instrument: string;
  sourceSymbol: string;
  value: number | null;
  unit: string;
  currency: string;
  origin: Origin;
  isIndependentSpot: boolean;
  observedAt: string | null;
  fetchedAt: string | null;
  sourceId: string | null;
  disclaimer: string;
}

export type FinancialReviewStatus =
  | 'verified_filing'
  | 'confirmed_carried_forward'
  | 'pending_review'
  | 'unverified';

export interface FxRateMeta {
  rate: number;
  status: 'observed' | 'cached' | 'missing' | 'fixed_base';
  observedAtUtc: string | null;
  fetchedAtUtc: string | null;
  sourceId: string | null;
}

export interface EquityQuoteSnapshot {
  companyGroup: string;
  companyId?: string;
  securityId?: string;
  yahooSymbol: string;
  currency: string;
  sharePrice: number | null;
  change1mPct: number | null;
  sharesM: number;
  marketCapUsdM: number | null;
  netDebtUsdM: number | null;
  evUsdM: number | null;
  quoteStatus: 'live' | 'cached' | 'baseline_filing' | 'missing' | 'delisted';
  observedAtUtc?: string | null;
  fetchedAtUtc?: string | null;
  sourceId?: string | null;
  sharesPeriod?: string | null;
  sharesSource?: string | null;
  sharesSourceId?: string | null;
  sharesAvailableAt?: string | null;
  sharesValidUntil?: string | null;
  sharesReviewStatus?: FinancialReviewStatus | null;
  netDebtPeriod?: string | null;
  netDebtSource?: string | null;
  netDebtSourceId?: string | null;
  netDebtAvailableAt?: string | null;
  netDebtValidUntil?: string | null;
  netDebtReviewStatus?: FinancialReviewStatus | null;
  securityState?: SecurityState;
}

export interface MarketBenchmarks {
  spotGoldUsdOz: number;
  spotSilverUsdOz: number;
  goldSilverRatio: number;
  spotCopperUsdLb: number;
  spotCopperUsdTon: number;
  copperGoldRatio: number;
  brentOilUsdBbl: number;
  sgeAu9999RmbG: number;
  parityGoldRmbG: number;
  sgeSpreadUsdOz: number;
  sgeSpreadRmbG: number;
  tips10yYieldPct: number;
  tips10yDate: string;
  breakeven10yPct: number;
  broadUsdIndex: number;
  macroDate: string;
  /** Optional rich benchmark timestamps/provenance emitted by updated scripts */
  goldObservedAtUtc?: string | null;
  goldStatus?: 'observed' | 'cached' | 'missing';
  copperObservedAtUtc?: string | null;
  copperStatus?: 'observed' | 'cached' | 'missing';
  sgeObservedAtUtc?: string | null;
  sgeStatus?: 'observed' | 'cached' | 'missing';
}

export interface MarketSnapshot {
  schemaVersion?: string;
  snapshotAtUtc: string;
  snapshotDate: string;
  liveQuoteCount: number;
  totalTrackedListed: number;
  fx: Record<string, number>;
  /** Optional per-currency FX provenance, status & observation timestamps */
  fxMeta?: Record<string, FxRateMeta>;
  benchmarks: MarketBenchmarks;
  equities: EquityQuoteSnapshot[];
}

export type SnapshotLoadStatus = 'loading' | 'ready' | 'stale' | 'error';
