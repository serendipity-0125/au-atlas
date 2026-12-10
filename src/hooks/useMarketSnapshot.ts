import { useEffect, useState } from 'react';
import type { MarketSnapshot } from '../types/market';

const FALLBACK_SNAPSHOT: MarketSnapshot = {
  snapshotAtUtc: '2026-12-10T00:00:00Z',
  snapshotDate: '2026-12-10',
  liveQuoteCount: 0,
  totalTrackedListed: 38,
  fx: {
    USD: 1,
    USDCNY: 6.6712,
    USDHKD: 7.78,
    USDCAD: 1.38,
    USDAUD: 1.52,
    USDZAR: 18.1,
    USDRUB: 98.0,
  },
  benchmarks: {
    spotGoldUsdOz: 3800.1,
    spotSilverUsdOz: 42.5,
    goldSilverRatio: 89.4,
    spotCopperUsdLb: 5.6395,
    spotCopperUsdTon: 12433,
    copperGoldRatio: 3.27,
    brentOilUsdBbl: 89.96,
    sgeAu9999RmbG: 811.01,
    parityGoldRmbG: 815.05,
    sgeSpreadUsdOz: -18.8,
    sgeSpreadRmbG: -4.04,
    tips10yYieldPct: 2.88,
    tips10yDate: '2026-12-08',
    breakeven10yPct: 2.34,
    broadUsdIndex: 123.5,
    macroDate: '2026-12-08',
  },
  equities: [],
};

let cachedSnapshot: MarketSnapshot | null = null;

export function useMarketSnapshot(): {
  snapshot: MarketSnapshot;
  loaded: boolean;
} {
  const [snapshot, setSnapshot] = useState<MarketSnapshot>(
    cachedSnapshot ?? FALLBACK_SNAPSHOT
  );
  const [loaded, setLoaded] = useState<boolean>(cachedSnapshot !== null);

  useEffect(() => {
    if (cachedSnapshot) return;
    let cancelled = false;
    fetch('./data/market_snapshot.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<MarketSnapshot>;
      })
      .then((data) => {
        cachedSnapshot = data;
        if (!cancelled) {
          setSnapshot(data);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { snapshot, loaded };
}
