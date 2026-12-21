import { useCallback, useEffect, useState } from 'react';
import type { MacroAlphaPayload } from '../utils/kalmanGoldEngine';

export type MacroLoadStatus = 'loading' | 'ready' | 'error';

const EMPTY_PAYLOAD: MacroAlphaPayload = {
  updatedAtUtc: '',
  monthlyCount: 0,
  cftcWeeksCount: 0,
  latestCotPercentile: 50,
  sources: {
    macro: 'FRED (DFII10, DTWEXBGS, T10YIE)',
    prices: 'COMEX Gold Futures Proxy (GC=F) & Gold ETFs',
    cftc: 'U.S. CFTC Disaggregated COT (088691)',
    centralBanks: 'World Gold Council & SAFE (PBOC)',
  },
  royaltyPeers: [],
  centralBankEtfQuarterly: [],
  cftcWeeklyCot: [],
  monthlySeries: [],
};

export function useMacroAlpha(url = './data/macro_alpha.json') {
  const [macroData, setMacroData] = useState<MacroAlphaPayload>(EMPTY_PAYLOAD);
  const [status, setStatus] = useState<MacroLoadStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [nonce, setNonce] = useState<number>(0);

  const retry = useCallback(() => {
    setStatus('loading');
    setErrorMessage(null);
    setNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    fetch(url, { cache: 'no-store', signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`宏观数据文件请求失败 (HTTP ${res.status})`);
        return res.json() as Promise<MacroAlphaPayload>;
      })
      .then((json) => {
        if (cancelled) return;
        if (!json || typeof json !== 'object' || !Array.isArray(json.monthlySeries)) {
          throw new Error('宏观数据 JSON 结构无效');
        }
        setMacroData(json);
        setStatus('ready');
        setErrorMessage(null);
      })
      .catch((err) => {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setMacroData(EMPTY_PAYLOAD);
        setStatus('error');
        setErrorMessage(
          err instanceof Error ? err.message : '无法加载宏观与金属流数据文件'
        );
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [url, nonce]);

  return {
    macroData,
    loading: status === 'loading',
    status,
    errorMessage,
    retry,
  };
}
