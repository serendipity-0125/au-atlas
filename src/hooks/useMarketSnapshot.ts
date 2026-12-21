import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MarketSnapshot, SnapshotLoadStatus } from '../types/market';
import {
  HISTORICAL_DEMO_SNAPSHOT_20261219,
  normalizeMarketSnapshot,
  validateMarketSnapshotShape,
  type NormalizedMarketSnapshot,
} from '../utils/marketQuality';

export interface UseMarketSnapshotResult {
  status: SnapshotLoadStatus;
  snapshot: MarketSnapshot | null;
  normalized: NormalizedMarketSnapshot | null;
  errorMessage: string | null;
  retry: () => void;
  isDemoMode: boolean;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
}

export function useMarketSnapshot(
  url = './data/market_snapshot.json'
): UseMarketSnapshotResult {
  const [liveSnapshot, setLiveSnapshot] = useState<MarketSnapshot | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [fetchNonce, setFetchNonce] = useState<number>(0);

  const retry = useCallback(() => {
    setIsDemoMode(false);
    setLoadState('loading');
    setErrorMessage(null);
    setFetchNonce((n) => n + 1);
  }, []);

  const enterDemoMode = useCallback(() => {
    setIsDemoMode(true);
  }, []);

  const exitDemoMode = useCallback(() => {
    setIsDemoMode(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function load() {
      try {
        const res = await fetch(url, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`行情文件请求失败 (HTTP ${res.status})`);
        }
        let parsed: unknown;
        try {
          parsed = await res.json();
        } catch {
          throw new Error('行情 JSON 格式损坏或截断，无法解析');
        }
        const check = validateMarketSnapshotShape(parsed);
        if (!check.valid) {
          throw new Error(`行情快照结构校验未通过：${check.error}`);
        }
        if (!cancelled) {
          setLiveSnapshot(parsed as MarketSnapshot);
          setLoadState('ready');
          setErrorMessage(null);
        }
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        const msg =
          err instanceof Error && err.message
            ? err.message
            : '无法读取行情快照文件，请检查网络连接或本地静态资源';
        setLoadState('error');
        setErrorMessage(msg);
      }
    }

    load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [url, fetchNonce]);

  const activeSnapshot = isDemoMode ? HISTORICAL_DEMO_SNAPSHOT_20261219 : liveSnapshot;

  const normalized = useMemo(() => {
    if (!activeSnapshot) return null;
    try {
      return normalizeMarketSnapshot(
        activeSnapshot,
        isDemoMode
          ? {
              asOfDate: activeSnapshot.snapshotDate,
              nowMs: Date.parse(activeSnapshot.snapshotAtUtc),
              isDemoMode: true,
            }
          : undefined
      );
    } catch {
      return null;
    }
  }, [activeSnapshot, isDemoMode]);

  const status: SnapshotLoadStatus = useMemo(() => {
    if (isDemoMode) return 'stale';
    if (loadState === 'loading') return 'loading';
    if (loadState === 'error' || !normalized) return 'error';
    return normalized.isStale ? 'stale' : 'ready';
  }, [isDemoMode, loadState, normalized]);

  return {
    status,
    snapshot: activeSnapshot,
    normalized,
    errorMessage,
    retry,
    isDemoMode,
    enterDemoMode,
    exitDemoMode,
  };
}
