import { useEffect, useState } from 'react';
import type { MacroAlphaPayload } from '../utils/kalmanGoldEngine';

const EMPTY_PAYLOAD: MacroAlphaPayload = {
  updatedAtUtc: '',
  monthlyCount: 0,
  cftcWeeksCount: 0,
  latestCotPercentile: 50,
  sources: {
    macro: 'FRED (DFII10, DTWEXBGS, T10YIE)',
    prices: 'COMEX Gold (GC=F) & Gold ETFs',
    cftc: 'U.S. CFTC Disaggregated COT (088691)',
    centralBanks: 'World Gold Council & SAFE (PBOC)',
  },
  royaltyPeers: [],
  centralBankEtfQuarterly: [],
  cftcWeeklyCot: [],
  monthlySeries: [],
};

export function useMacroAlpha() {
  const [macroData, setMacroData] = useState<MacroAlphaPayload>(EMPTY_PAYLOAD);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;
    fetch('./data/macro_alpha.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<MacroAlphaPayload>;
      })
      .then((json) => {
        if (!cancelled && json && Array.isArray(json.monthlySeries)) {
          setMacroData(json);
        }
      })
      .catch(() => {
        // Keep clean fallback
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { macroData, loading };
}
