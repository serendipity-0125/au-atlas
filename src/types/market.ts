export interface EquityQuoteSnapshot {
  companyGroup: string;
  yahooSymbol: string;
  currency: string;
  sharePrice: number;
  change1mPct: number;
  sharesM: number;
  marketCapUsdM: number;
  netDebtUsdM: number;
  evUsdM: number;
  quoteStatus: 'live' | 'cached' | 'baseline_filing';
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
}

export interface MarketSnapshot {
  snapshotAtUtc: string;
  snapshotDate: string;
  liveQuoteCount: number;
  totalTrackedListed: number;
  fx: Record<string, number>;
  benchmarks: MarketBenchmarks;
  equities: EquityQuoteSnapshot[];
}
