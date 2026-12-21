import { useEffect, useMemo, useRef, useState } from 'react';
import type { GoldMine } from '../types/mine';
import type { MarketSnapshot } from '../types/market';
import type { NormalizedMarketSnapshot } from '../utils/marketQuality';
import { partitionByEligibility, translateQualityReason } from '../utils/marketQuality';
import type { RoyaltyPeerQuote } from '../utils/kalmanGoldEngine';
import { GOLD_MINES } from '../data/goldMines';
import {
  computeCompanyValuationRows,
  computeDynamicCostCurve,
  type CompanyValuationRow,
} from '../utils/valuationEngine';
import {
  serializeCsvWithBom,
  triggerCsvDownload,
} from '../utils/assetAccounting';
import {
  GRAMS_PER_TROY_OZ,
  rmbPerGramToUsdPerOz,
  usdPerOzToRmbPerGram,
} from '../utils/units';
import type { GaPolicyParam, RefModeParam, WaccModeParam } from '../utils/hashRouter';
import { AhGoldEarningsPage } from './AhGoldEarningsPage';
import {
  CutoffGradeAndGeologyPanel,
  ReserveCliffAndRoyaltyPanel,
} from './GoldMiningAlphaPanels';
import {
  ResearchToolbar,
  type ComparisonSortKey,
  type MarketScopeFilter,
  type ViewMode,
} from './valuation/ResearchToolbar';
import { CompanyComparison } from './valuation/CompanyComparison';
import { ValueBridge } from './valuation/ValueBridge';
import { QualityDrawer } from './valuation/QualityDrawer';
import { ValuationScatter } from './valuation/ValuationScatter';
import {
  SourceDrawer,
  type SourceDrawerPayload,
} from './research/SourceDrawer';

export type ValuationSubTab =
  | 'valuation'
  | 'ahScreener'
  | 'costCurve'
  | 'maRoyalty'
  | 'calculators';

interface ValuationToolkitPageProps {
  snapshot: MarketSnapshot | null;
  normalized: NormalizedMarketSnapshot | null;
  isDemoMode: boolean;
  snapshotError: string | null;
  royaltyPeers: RoyaltyPeerQuote[];
  macroStatus?: 'loading' | 'ready' | 'error';
  macroError?: string | null;
  onRetryMacro?: () => void;
  initialSubTab?: ValuationSubTab;
  initialIssuer?: string | null;
  initialMode?: WaccModeParam | null;
  initialGa?: number | null;
  initialGaPolicy?: GaPolicyParam | null;
  initialRef?: number | null;
  initialRefMode?: RefModeParam | null;
  initialView?: ViewMode | null;
  initialIncludeSamples?: boolean | null;
  requestedMissingSnap?: string | null;
  routeSyncNonce?: number;
  onSyncRouteParams?: (params: {
    subtab?: string | null;
    issuer?: string | null;
    mode?: WaccModeParam | null;
    ga?: number | null;
    gaPolicy?: GaPolicyParam | null;
    ref?: number | null;
    refMode?: RefModeParam | null;
    view?: ViewMode | null;
    samples?: boolean | null;
    pushHistory?: boolean;
  }) => void;
  onRetrySnapshot: () => void;
  onEnterDemoMode: () => void;
  onExitDemoMode: () => void;
  onOpenCompanyProfile: (companyGroup: string) => void;
  onFilterCompanyOnMap: (companyGroup: string) => void;
  onSelectMineOnMap: (mine: GoldMine) => void;
}

const STRATA_PATHS = Array.from({ length: 24 }, (_, j) => ({
  d: `M0 ${74 + j * 3} Q94 ${106 + j * 2} 160 ${52 + j * 2} T300 ${26 + j * 3} T430 ${4 + j * 3}`,
  stroke: j % 7 === 0 ? '#8f6040' : '#b5b59e',
  width: j % 7 === 0 ? 1.4 : 0.65,
}));

export function ValuationToolkitPage({
  snapshot,
  normalized,
  isDemoMode,
  snapshotError,
  royaltyPeers,
  macroStatus = 'ready',
  macroError = null,
  onRetryMacro,
  initialSubTab = 'valuation',
  initialIssuer = null,
  initialMode = null,
  initialGa = null,
  initialGaPolicy = null,
  initialRef = null,
  initialRefMode = null,
  initialView = null,
  initialIncludeSamples = null,
  requestedMissingSnap = null,
  routeSyncNonce = 0,
  onSyncRouteParams,
  onRetrySnapshot,
  onEnterDemoMode,
  onExitDemoMode,
  onOpenCompanyProfile,
  onFilterCompanyOnMap,
  onSelectMineOnMap,
}: ValuationToolkitPageProps) {
  const [activeTab, setActiveTab] = useState<ValuationSubTab>(initialSubTab);

  // --- Core Valuation Parameters (Round 3 Fix 1: explicit refMode separation!) ---
  // Only enter manual benchmark mode when URL explicitly declares refMode=manual + valid ref.
  // Legacy URLs carrying bare ?ref=3699.4 without refMode=manual stay in 'snapshot' mode with pending confirmation!
  const initialIsConfirmedManual = initialRefMode === 'manual' && initialRef !== null;
  const userEditedRef = useRef(initialIsConfirmedManual);
  const defaultGoldRef =
    (initialIsConfirmedManual ? initialRef : null) ??
    normalized?.benchmarks.goldFuturesProxy.value ??
    3675.1;

  const [referenceGoldUsdOz, setReferenceGoldUsdOz] =
    useState<number>(defaultGoldRef);
  const [benchmarkMode, setBenchmarkMode] = useState<'snapshot' | 'manual'>(
    initialIsConfirmedManual ? 'manual' : 'snapshot'
  );
  const [pendingLegacyRef, setPendingLegacyRef] = useState<number | null>(
    initialRef !== null && initialRefMode !== 'manual' ? initialRef : null
  );
  const pushNextRouteRef = useRef<boolean>(false);
  const [corporateOverheadPct, setCorporateOverheadPct] = useState<number>(
    initialGa ?? 7.0
  );
  const [waccMode, setWaccMode] = useState<WaccModeParam>(
    initialMode ?? 'tiered'
  );
  // P0-3: Formal baseline defaults to respectAiscGaIncluded = true (dedup WGC corporate G&A)
  const [respectAiscGaIncluded, setRespectAiscGaIncluded] = useState<boolean>(
    initialGaPolicy !== 'uniform'
  );
  const [effectiveTaxRatePct] = useState<number>(28);

  // Filters & view state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [marketScope, setMarketScope] = useState<MarketScopeFilter>('ALL');
  const [onlyPureGold, setOnlyPureGold] = useState<boolean>(false);
  const [onlyFlips, setOnlyFlips] = useState<boolean>(false);
  const [sortKey, setSortKey] = useState<ComparisonSortKey>('raw');
  const [viewMode, setViewMode] = useState<ViewMode>(initialView ?? 'table');
  const [includeScenarioSamples, setIncludeScenarioSamples] =
    useState<boolean>(Boolean(initialIncludeSamples));

  // Selection, pinned peers, mobile detail view, source drawer
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(
    initialIssuer ?? 'zijin'
  );
  const [pinnedCompanyIds, setPinnedCompanyIds] = useState<string[]>([]);
  const [mobileDetailOpen, setMobileDetailOpen] = useState<boolean>(false);
  const [sourcePayload, setSourcePayload] =
    useState<SourceDrawerPayload | null>(null);
  const [linkCopied, setLinkCopied] = useState<boolean>(false);
  const tableScrollYRef = useRef<number>(0);

  // Sync default benchmark from live snapshot ONLY while in 'snapshot' mode
  useEffect(() => {
    const liveRef = normalized?.benchmarks.goldFuturesProxy.value;
    if (liveRef && liveRef > 0 && benchmarkMode === 'snapshot') {
      setReferenceGoldUsdOz(liveRef);
    }
  }, [normalized?.benchmarks.goldFuturesProxy.value, benchmarkMode]);

  // Sync full valuation state when browser Back / Forward triggers hashchange (routeSyncNonce)
  useEffect(() => {
    if (routeSyncNonce === 0) return;
    setActiveTab(initialSubTab);
    if (initialIssuer) setSelectedCompanyId(initialIssuer);
    if (initialMode) setWaccMode(initialMode);
    if (initialGa !== null) setCorporateOverheadPct(initialGa);
    if (initialGaPolicy) setRespectAiscGaIncluded(initialGaPolicy !== 'uniform');
    if (initialView) setViewMode(initialView);
    setIncludeScenarioSamples(Boolean(initialIncludeSamples));

    const confirmedManual = initialRefMode === 'manual' && initialRef !== null;
    userEditedRef.current = confirmedManual;
    setBenchmarkMode(confirmedManual ? 'manual' : 'snapshot');
    setPendingLegacyRef(
      initialRef !== null && initialRefMode !== 'manual' ? initialRef : null
    );
    if (confirmedManual && initialRef !== null) {
      setReferenceGoldUsdOz(initialRef);
    } else if (normalized?.benchmarks.goldFuturesProxy.value) {
      setReferenceGoldUsdOz(normalized.benchmarks.goldFuturesProxy.value);
    }
  }, [
    routeSyncNonce,
    initialSubTab,
    initialIssuer,
    initialMode,
    initialGa,
    initialGaPolicy,
    initialRef,
    initialRefMode,
    initialView,
    initialIncludeSamples,
    normalized?.benchmarks.goldFuturesProxy.value,
  ]);

  // Sync URL hash parameters cleanly (ONLY write ref when benchmarkMode === 'manual'!)
  useEffect(() => {
    const pushHistory = pushNextRouteRef.current;
    pushNextRouteRef.current = false;
    onSyncRouteParams?.({
      subtab: activeTab === 'valuation' ? null : activeTab,
      issuer: selectedCompanyId,
      mode: waccMode,
      ga: corporateOverheadPct,
      gaPolicy: respectAiscGaIncluded ? 'dedup' : 'uniform',
      refMode: benchmarkMode,
      ref: benchmarkMode === 'manual' ? referenceGoldUsdOz : null,
      view: viewMode,
      samples: includeScenarioSamples,
      pushHistory,
    });
  }, [
    activeTab,
    selectedCompanyId,
    waccMode,
    corporateOverheadPct,
    respectAiscGaIncluded,
    benchmarkMode,
    referenceGoldUsdOz,
    viewMode,
    includeScenarioSamples,
    onSyncRouteParams,
  ]);

  const goldBenchmarkReliable =
    benchmarkMode === 'manual' || Boolean(normalized?.benchmarks.goldBenchmarkFresh);

  // When benchmark becomes unreliable, reset benchmark-dependent sort/filter cleanly
  useEffect(() => {
    if (!goldBenchmarkReliable) {
      if (sortKey === 'deviationAsc') setSortKey('raw');
      if (onlyFlips) setOnlyFlips(false);
    }
  }, [goldBenchmarkReliable, sortKey, onlyFlips]);

  // --- Compute all gold rows once via M1/M2 engine ---
  const allValuationRows = useMemo(() => {
    if (!normalized) return [];
    return computeCompanyValuationRows(normalized, {
      referenceGoldUsdOz,
      useJurisdictionTieredWacc: waccMode === 'tiered',
      uniformWaccPct: waccMode === 'uniform11' ? 11 : 9,
      effectiveTaxRatePct,
      corporateOverheadPct,
      onlyPureGoldMiners: false,
      respectAiscGaIncluded,
      benchmarkSource: benchmarkMode,
    });
  }, [
    normalized,
    referenceGoldUsdOz,
    waccMode,
    effectiveTaxRatePct,
    corporateOverheadPct,
    respectAiscGaIncluded,
    benchmarkMode,
  ]);

  const partition = useMemo(
    () => partitionByEligibility(allValuationRows),
    [allValuationRows]
  );

  // Base pool: strictly rankable companies (plus optional scenario-only cached samples if toggled)
  const workingPool = useMemo(() => {
    return includeScenarioSamples
      ? [...partition.eligibleRows, ...partition.scenarioRows]
      : partition.eligibleRows;
  }, [partition, includeScenarioSamples]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = workingPool.filter((r) => {
      if (marketScope === 'CN') {
        if (
          r.profile.marketCategory !== 'A_SHARE' &&
          r.profile.marketCategory !== 'AH_DUAL' &&
          r.profile.marketCategory !== 'HK_SHARE'
        ) {
          return false;
        }
      } else if (marketScope === 'GLOBAL') {
        if (r.profile.marketCategory !== 'OVERSEAS') return false;
      }
      if (onlyPureGold && r.goldPurityPct < 70) return false;
      if (onlyFlips && !r.gaSensitivity.flipsDirection) return false;
      if (q) {
        const hay = `${r.profile.companyGroup} ${r.profile.fullNameCn} ${r.profile.fullNameEn} ${r.profile.primaryTicker} ${r.securityId ?? ''} ${r.companyId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortKey === 'raw') return list;

    return [...list].sort((a, b) => {
      const numCmp = (
        va: number | null,
        vb: number | null,
        asc: boolean
      ): number => {
        if (va === null && vb === null) return a.companyId.localeCompare(b.companyId);
        if (va === null) return 1; // missing always last
        if (vb === null) return -1;
        if (va === vb) return a.companyId.localeCompare(b.companyId);
        return asc ? va - vb : vb - va;
      };
      if (sortKey === 'impliedAsc')
        return numCmp(a.impliedGoldUsdOzExact, b.impliedGoldUsdOzExact, true);
      if (sortKey === 'impliedDesc')
        return numCmp(a.impliedGoldUsdOzExact, b.impliedGoldUsdOzExact, false);
      if (sortKey === 'deviationAsc')
        return numCmp(a.deviationPct, b.deviationPct, true);
      if (sortKey === 'aiscAsc')
        return numCmp(a.corpAiscUsdOz, b.corpAiscUsdOz, true);
      return numCmp(a.marketCapUsdM, b.marketCapUsdM, false);
    });
  }, [workingPool, searchQuery, marketScope, onlyPureGold, onlyFlips, sortKey]);

  // Keep selectedCompanyId valid against filteredRows; never silently substitute excluded entities
  const selectedRow: CompanyValuationRow | null = useMemo(() => {
    if (filteredRows.length === 0) return null;
    const hit = filteredRows.find(
      (r) =>
        r.companyId === selectedCompanyId ||
        r.profile.companyGroup === selectedCompanyId
    );
    return hit ?? filteredRows[0];
  }, [filteredRows, selectedCompanyId]);

  useEffect(() => {
    if (selectedRow && selectedRow.companyId !== selectedCompanyId) {
      setSelectedCompanyId(selectedRow.companyId);
    } else if (filteredRows.length === 0 && selectedCompanyId !== null) {
      setSelectedCompanyId(null);
    }
  }, [selectedRow, filteredRows.length, selectedCompanyId]);

  // Pinned peers comparison (uniform 9% / 0% G&A baseline computed side by side)
  const uniformComparisonMap = useMemo(() => {
    if (!normalized || pinnedCompanyIds.length === 0) return new Map<string, CompanyValuationRow>();
    const uniformRows = computeCompanyValuationRows(normalized, {
      referenceGoldUsdOz,
      useJurisdictionTieredWacc: false,
      uniformWaccPct: 9,
      effectiveTaxRatePct,
      corporateOverheadPct: 0,
      onlyPureGoldMiners: false,
    });
    return new Map(uniformRows.map((r) => [r.companyId, r]));
  }, [normalized, pinnedCompanyIds.length, referenceGoldUsdOz, effectiveTaxRatePct]);

  const pinnedRows = useMemo(
    () =>
      pinnedCompanyIds
        .map((id) => workingPool.find((r) => r.companyId === id))
        .filter((r): r is CompanyValuationRow => Boolean(r)),
    [pinnedCompanyIds, workingPool]
  );

  // --- Sub-module: Dynamic Cost Curve State ---
  const [energyShockPct, setEnergyShockPct] = useState<number>(0);
  const [fxDeprecPct, setFxDeprecPct] = useState<number>(0);
  const [copperShockPct, setCopperShockPct] = useState<number>(0);
  const [minorShockPct, setMinorShockPct] = useState<number>(0);
  const [royaltyHikePct, setRoyaltyHikePct] = useState<number>(0);

  const dynamicCurve = useMemo(() => {
    return computeDynamicCostCurve(GOLD_MINES, {
      energyShockPct,
      localCurrencyDeprecPct: fxDeprecPct,
      copperPriceShockPct: copperShockPct,
      minorByProductShockPct: minorShockPct,
      royaltyHikePct,
      spotGoldUsdOz: referenceGoldUsdOz,
    });
  }, [
    energyShockPct,
    fxDeprecPct,
    copperShockPct,
    minorShockPct,
    royaltyHikePct,
    referenceGoldUsdOz,
  ]);

  // --- Sub-module: Desk Calculators (strictly decoupled legs per M1.2 #4-5!) ---
  const [fxUsdCnyInput, setFxUsdCnyInput] = useState<string>(
    normalized?.fx.USDCNY ? normalized.fx.USDCNY.toFixed(4) : '6.7097'
  );
  const [sgeInputStr, setSgeInputStr] = useState<string>(
    normalized?.benchmarks.sgeAu9999.value
      ? normalized.benchmarks.sgeAu9999.value.toFixed(2)
      : ''
  );
  const [extGoldInputStr, setExtGoldInputStr] = useState<string>(
    normalized?.benchmarks.goldFuturesProxy.value
      ? normalized.benchmarks.goldFuturesProxy.value.toFixed(2)
      : ''
  );
  const [extCuUsdTonStr, setExtCuUsdTonStr] = useState<string>(
    normalized?.benchmarks.copperFuturesProxyTon.value
      ? String(Math.round(normalized.benchmarks.copperFuturesProxyTon.value))
      : ''
  );
  // STRICT M1.2 #4: NEVER auto-fabricate SHFE copper price from COMEX * FX * 1.13! Starts empty!
  const [shfeCuUserStr, setShfeCuUserStr] = useState<string>('');
  const [cuVatFactorStr, setCuVatFactorStr] = useState<string>('1.13');
  const [cuPortFeeStr, setCuPortFeeStr] = useState<string>('150');
  const [yangshanPremStr, setYangshanPremStr] = useState<string>('58');

  // Cost bridge calculator
  const [cnUnitCostRmbG, setCnUnitCostRmbG] = useState<number>(238);
  const [ddaDeductRmbG, setDdaDeductRmbG] = useState<number>(36);
  const [sustainingCapexRmbG, setSustainingCapexRmbG] = useState<number>(52);
  const [corpGaRmbG, setCorpGaRmbG] = useState<number>(18);
  const [reclamationTaxRmbG, setReclamationTaxRmbG] = useState<number>(14);

  const fxNum = Number(fxUsdCnyInput);
  const sgeNum = Number(sgeInputStr);
  const extGoldNum = Number(extGoldInputStr);
  const sgeEquivUsd =
    sgeInputStr.trim() !== '' && fxNum > 0
      ? rmbPerGramToUsdPerOz(sgeNum, fxNum)
      : null;
  const goldParityRmb =
    extGoldInputStr.trim() !== '' && fxNum > 0
      ? usdPerOzToRmbPerGram(extGoldNum, fxNum)
      : null;
  const goldProxySpreadUsd =
    sgeEquivUsd !== null && extGoldNum > 0 ? sgeEquivUsd - extGoldNum : null;
  const goldProxySpreadRmb =
    sgeInputStr.trim() !== '' && goldParityRmb !== null
      ? sgeNum - goldParityRmb
      : null;

  const extCuNum = Number(extCuUsdTonStr);
  const vatNum = Number(cuVatFactorStr);
  const portFeeNum = Number(cuPortFeeStr);
  const premNum = Number(yangshanPremStr);
  const cuLandedCostRmb =
    extCuNum > 0 && fxNum > 0 && vatNum > 0
      ? (extCuNum + (Number.isFinite(premNum) ? premNum : 0)) * fxNum * vatNum +
        (Number.isFinite(portFeeNum) ? portFeeNum : 0)
      : null;
  const hasUserShfe = shfeCuUserStr.trim() !== '' && Number(shfeCuUserStr) > 0;
  const cuUserPnlRmb =
    hasUserShfe && cuLandedCostRmb !== null
      ? Number(shfeCuUserStr) - cuLandedCostRmb
      : null;

  const c1EquivRmbG = Math.max(0, cnUnitCostRmbG - ddaDeductRmbG + reclamationTaxRmbG);
  const aiscEquivRmbG = c1EquivRmbG + sustainingCapexRmbG + corpGaRmbG;
  const c1EquivUsdOz = fxNum > 0 ? (c1EquivRmbG * GRAMS_PER_TROY_OZ) / fxNum : null;
  const aiscEquivUsdOz = fxNum > 0 ? (aiscEquivRmbG * GRAMS_PER_TROY_OZ) / fxNum : null;

  // --- Handlers ---
  const handleSelectCompany = (row: CompanyValuationRow) => {
    setSelectedCompanyId(row.companyId);
    if (typeof window !== 'undefined' && window.innerWidth < 900) {
      tableScrollYRef.current = window.scrollY;
      setMobileDetailOpen(true);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  };

  const handleCloseMobileDetail = () => {
    setMobileDetailOpen(false);
    setTimeout(() => {
      window.scrollTo({ top: tableScrollYRef.current, behavior: 'instant' as ScrollBehavior });
    }, 0);
  };

  const handleTogglePinPeer = (companyId: string) => {
    setPinnedCompanyIds((prev) => {
      if (prev.includes(companyId)) return prev.filter((id) => id !== companyId);
      const maxPins = typeof window !== 'undefined' && window.innerWidth < 900 ? 2 : 3;
      return [...prev.slice(-(maxPins - 1)), companyId];
    });
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setMarketScope('ALL');
    setOnlyPureGold(false);
    setOnlyFlips(false);
    setSortKey('raw');
  };

  const handleResetAll = () => {
    userEditedRef.current = false;
    pushNextRouteRef.current = true;
    setBenchmarkMode('snapshot');
    setPendingLegacyRef(null);
    setSearchQuery('');
    setMarketScope('ALL');
    setOnlyPureGold(false);
    setOnlyFlips(false);
    setSortKey('raw');
    setIncludeScenarioSamples(false);
    setWaccMode('tiered');
    setCorporateOverheadPct(7.0);
    setRespectAiscGaIncluded(true);
    if (normalized?.benchmarks.goldFuturesProxy.value) {
      setReferenceGoldUsdOz(normalized.benchmarks.goldFuturesProxy.value);
    }
    setSelectedCompanyId('zijin');
  };

  const handleExportCsv = () => {
    const headers = [
      '公司ID',
      '公司名称',
      '证券标识',
      '证券状态',
      '准入分层',
      '总部费政策',
      'AISC总部费披露口径',
      '原币种',
      '市值(百万美元)',
      '净债务(百万美元)',
      '简化EV(百万美元)',
      '自产金毛利占比(%)',
      '分配至黄金EV(百万美元)',
      '年矿产金(吨)',
      '储量(吨)',
      '模型年限(年)',
      'AISC(USD/oz)',
      '折现率(%)',
      '实际适用额外费率(%)',
      '隐含长期金价(USD/oz)',
      '基准来源模式',
      '比较基准(USD/oz)',
      '相对基准偏离(%)',
      '0%费率隐含价(USD/oz)',
      '7%费率隐含价(USD/oz)',
      '费用方向翻转',
      '快照时点(UTC)',
      '数据来源',
      '隔离或降级原因',
    ];
    // Strictly export ONLY current filtered rows (explicitly tagged rankable vs scenarioOnly!)
    const rowsData = filteredRows.map((r) => [
      r.companyId,
      r.profile.companyGroup,
      r.securityId ?? r.profile.primaryTicker,
      r.listingStatus,
      r.quality.eligibility,
      respectAiscGaIncluded ? '正式防重复扣费基准' : '旧版统一费率情景',
      r.aiscCorporateGaStatus,
      r.quote?.currency ?? r.master?.currency ?? 'USD',
      r.marketCapUsdM !== null ? Number(r.marketCapUsdM.toFixed(1)) : null,
      r.netDebtUsdM !== null ? Number(r.netDebtUsdM.toFixed(1)) : null,
      r.evTotalUsdM !== null ? Number(r.evTotalUsdM.toFixed(1)) : null,
      r.goldPurityPct,
      r.evGoldUsdM !== null ? Number(r.evGoldUsdM.toFixed(1)) : null,
      r.corpMinedTonnes,
      r.corpReservesTonnes,
      r.reserveLifeYears,
      r.corpAiscUsdOz,
      r.appliedWaccPct,
      r.appliedOverheadPct,
      r.impliedGoldUsdOz,
      benchmarkMode === 'manual'
        ? '手动情景基准'
        : goldBenchmarkReliable
          ? '快照基准(已核)'
          : '快照基准(未核已暂停)',
      goldBenchmarkReliable ? referenceGoldUsdOz : null,
      r.deviationPct,
      r.gaSensitivity.priceAt0,
      r.gaSensitivity.priceAt7,
      r.gaSensitivity.flipsDirection ? '是' : '否',
      normalized?.snapshotAtUtc ?? '',
      r.quality.sourceId ?? r.profile.filingSource,
      r.quality.reasons.map(translateQualityReason).join('；'),
    ]);
    const csv = serializeCsvWithBom(headers, rowsData);
    triggerCsvDownload(
      `au-atlas-comparable-${normalized?.snapshotDate ?? 'snapshot'}.csv`,
      csv
    );
  };

  const handleCopyDeepLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      setLinkCopied(false);
    }
  };

  const referenceSourceLabel = isDemoMode
    ? '2026.12.19 历史样例 GC=F 期货代理'
    : 'GC=F 期货代理';

  const privateCount = partition.excludedRows.filter(
    (r) => r.listingStatus === 'private'
  ).length;
  const isolatedListedCount = partition.excludedRows.length - privateCount;

  return (
    <div className="min-h-[calc(100vh-54px)] bg-[var(--atlas-paper)] text-[var(--atlas-text)]">
      <div className="mx-auto max-w-[1540px] px-[clamp(16px,4vw,64px)] pb-12">
        {/* Missing requested historical snapshot notice (U05) */}
        {requestedMissingSnap &&
          normalized &&
          requestedMissingSnap !== normalized.snapshotDate && (
            <div
              role="alert"
              className="mt-3 border-l-2 border-[var(--atlas-exception)] bg-[#efe8dc] px-3.5 py-2 text-xs text-[#76402e]"
            >
              链接指定的历史快照版本 <strong className="font-mono-num">{requestedMissingSnap}</strong> 当前不可用（未在本地存档），系统不会冒充该日结果；下方展示的是{' '}
              <strong className="font-mono-num">{normalized.snapshotDate}</strong> 截面。
            </div>
          )}

        {/* Secondary Navigation Strip */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[var(--atlas-line)] py-2.5 text-[12.5px]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {(
              [
                { key: 'valuation', label: '公司比较' },
                { key: 'ahScreener', label: 'A/H 季报前瞻' },
                { key: 'costCurve', label: '成本曲线与品位' },
                { key: 'maRoyalty', label: '按当前产量可开采年数与金属流' },
                { key: 'calculators', label: '进口与价差测算' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`min-h-[30px] pb-0.5 transition ${
                  activeTab === tab.key
                    ? 'border-b-2 border-[var(--atlas-ink)] font-bold text-[var(--atlas-ink)]'
                    : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-ink)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="font-mono-num text-[11.5px] text-[var(--atlas-muted)]">
            {isDemoMode
              ? '历史样例模式 · 2026.12.19 UTC（非当期行情）'
              : normalized
                ? `COMEX 代理 $${normalized.benchmarks.goldFuturesProxy.value?.toLocaleString('en-US') ?? '—'}/oz · 抓取 ${normalized.snapshotDate}`
                : '行情未加载'}
          </div>
        </div>

        {/* ==================== SUB-TAB: COMPANY COMPARISON (DEFAULT) ==================== */}
        {activeTab === 'valuation' && (
          <div>
            {/* Editorial Section Header + Decorative Strata SVG (hidden on mobile, <=30% width, aria-hidden) */}
            <section className="relative overflow-hidden py-3.5">
              <svg
                viewBox="0 0 430 125"
                aria-hidden="true"
                className="pointer-events-none absolute top-1 right-0 hidden h-[118px] w-[30%] max-w-[380px] opacity-85 lg:block"
              >
                {STRATA_PATHS.map((p, idx) => (
                  <path
                    key={idx}
                    d={p.d}
                    stroke={p.stroke}
                    strokeWidth={p.width}
                    fill="none"
                  />
                ))}
              </svg>

              <div className="relative max-w-[70%]">
                <div className="font-mono-num text-[12px] text-[var(--atlas-muted)]">
                  {normalized
                    ? `${partition.eligibleRows.length} 家可演算　·　${isolatedListedCount} 家隔离　·　${privateCount} 家非上市${partition.scenarioRows.length > 0 ? `　·　${partition.scenarioRows.length} 家缓存样本` : ''}`
                    : '行情快照未就绪'}
                </div>
                <h1 className="font-serif-editorial mt-1 text-[28px] leading-tight font-bold tracking-tight text-[var(--atlas-text)] sm:text-[32px]">
                  矿企股价隐含了多高的长期金价？
                </h1>
                <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[var(--atlas-muted)]">
                  选一家公司，拆开估值假设。相对基准偏离同时受产量、成本、寿命与业务分摊影响，不能直接推导股价涨幅。
                </p>
              </div>
            </section>

            {/* Missing / Failed Market Data State (M1.1: NEVER fabricate live quotes!) */}
            {!normalized && (
              <div
                role="alert"
                className="border-y-2 border-[var(--atlas-ink)] bg-white p-6"
              >
                <div className="font-mono-num text-xs font-semibold text-[var(--atlas-exception)]">
                  行情快照加载失败 · 已停止展示当期估值排名
                </div>
                <h2 className="font-serif-editorial mt-1 text-xl font-bold">
                  当前无法获取有效行情文件
                </h2>
                <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-[var(--atlas-muted)]">
                  {snapshotError ?? '行情快照请求失败或 JSON 结构不完整。'}
                  系统已阻断虚构默认行情，您可以重试加载、查阅离线矿山图谱与公司档案，或显式打开 2026-12-19 历史样例进行模型演练。
                </p>
                <div className="mt-4 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={onRetrySnapshot}
                    className="min-h-[38px] border border-[var(--atlas-ink)] bg-[var(--atlas-ink)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--atlas-focus)]"
                  >
                    重试加载行情
                  </button>
                  <button
                    type="button"
                    onClick={onEnterDemoMode}
                    className="min-h-[38px] border border-[#bbc7c3] bg-transparent px-4 py-1.5 text-xs font-semibold text-[var(--atlas-text)] hover:border-[var(--atlas-ink)]"
                  >
                    查看历史样例 (2026.12.19 UTC)
                  </button>
                </div>
              </div>
            )}

            {/* Demo Mode Banner */}
            {isDemoMode && normalized && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-l-2 border-[var(--atlas-exception)] bg-[#efe8dc] px-3.5 py-2 text-xs text-[#76402e]">
                <span>
                  当前处于<strong>历史样例模式（2026-12-19 UTC 冻结快照）</strong>，仅用于模型诊断演示，不代表当期行情。
                </span>
                <button
                  type="button"
                  onClick={onExitDemoMode}
                  className="border border-[#76402e] px-2.5 py-0.5 text-xs font-semibold hover:bg-[#76402e] hover:text-white"
                >
                  退出历史样例
                </button>
              </div>
            )}

            {/* Main 2-Column Institutional Comparison Desk */}
            {normalized && (
              <div className="grid grid-cols-1 gap-7 border-t-2 border-[var(--atlas-ink)] lg:grid-cols-[minmax(0,1fr)_355px]">
                {/* LEFT COLUMN: Toolbar + Table or Scatter + Pinned Peer Compare + QualityDrawer */}
                <div className={mobileDetailOpen ? 'hidden lg:block' : 'block'}>
                  <ResearchToolbar
                    searchQuery={searchQuery}
                    marketScope={marketScope}
                    onlyPureGold={onlyPureGold}
                    onlyFlips={onlyFlips}
                    sortKey={sortKey}
                    viewMode={viewMode}
                    includeScenarioSamples={includeScenarioSamples}
                    scenarioSampleCount={partition.scenarioRows.length}
                    onSearchChange={setSearchQuery}
                    onMarketScopeChange={setMarketScope}
                    onTogglePureGold={() => setOnlyPureGold((v) => !v)}
                    onToggleFlips={() => setOnlyFlips((v) => !v)}
                    onSortChange={setSortKey}
                    onViewModeChange={setViewMode}
                    onToggleScenarioSamples={() =>
                      setIncludeScenarioSamples((v) => !v)
                    }
                    onResetAll={handleResetAll}
                    onExportCsv={handleExportCsv}
                    onCopyLink={handleCopyDeepLink}
                    onPrintReport={() => window.print()}
                    linkCopied={linkCopied}
                  />

                  {/* P0-1 Honest Empty Formal Table Gate: NEVER silently promote unverified scenario rows into formal ranking! */}
                  {partition.eligibleRows.length === 0 &&
                    partition.scenarioRows.length > 0 &&
                    !includeScenarioSamples && (
                      <div
                        role="status"
                        className="mb-3 border-l-2 border-[var(--atlas-exception)] bg-[#efe8dc] p-4 text-[13px] text-[#76402e]"
                      >
                        <div className="font-bold">
                          正式已核可排名：0 家（共 {partition.scenarioRows.length} 家降入研究样本层）
                        </div>
                        <p className="mt-1 text-xs leading-relaxed">
                          当前截面快照因缺少单股成交观测时间、快照超过时效阈值或股本报告期未核验，系统已按发布准入规则清空正式排名池，不将未核时效行情冒充当日正式排名。
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setIncludeScenarioSamples(true)}
                            className="min-h-[34px] border border-[#76402e] bg-[#76402e] px-3 py-1 text-xs font-semibold text-white hover:opacity-90"
                          >
                            展开研究样本层（{partition.scenarioRows.length} 家，非正式排名）
                          </button>
                        </div>
                      </div>
                    )}

                  {pendingLegacyRef !== null && benchmarkMode === 'snapshot' && (
                    <div
                      role="status"
                      className="mb-2 flex flex-wrap items-center justify-between gap-2 border-l-2 border-[var(--atlas-exception)] bg-[#efe8dc] px-3 py-1.5 text-xs text-[#76402e]"
                    >
                      <span>
                        链接携带未确认来源的外部参考价 <strong>${pendingLegacyRef.toFixed(1)}/oz</strong>（缺少 <code>refMode=manual</code> 标记），系统未自动升级为手动基准。
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            userEditedRef.current = true;
                            pushNextRouteRef.current = true;
                            setReferenceGoldUsdOz(pendingLegacyRef);
                            setBenchmarkMode('manual');
                            setPendingLegacyRef(null);
                          }}
                          className="font-semibold underline"
                        >
                          确认采用链接参考价为手动情景基准
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingLegacyRef(null)}
                          className="underline opacity-75"
                        >
                          忽略
                        </button>
                      </div>
                    </div>
                  )}

                  {!goldBenchmarkReliable && (
                    <div
                      role="status"
                      data-testid="gold-benchmark-blocked-banner"
                      className="mb-2 flex flex-wrap items-center justify-between gap-2 border-l-2 border-[var(--atlas-focus)] bg-[#eef3f8] px-3 py-1.5 text-xs text-[var(--atlas-ink)]"
                    >
                      <span>
                        比较基准 <strong>GC=F</strong> 缺少当期观测时间，已暂停计算相对偏离、基准排序、图线与导出偏离；各公司独立隐含金价仍保留。
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          userEditedRef.current = true;
                          pushNextRouteRef.current = true;
                          setBenchmarkMode('manual');
                          setPendingLegacyRef(null);
                        }}
                        className="font-semibold text-[var(--atlas-focus)] underline"
                      >
                        按当前参考价 (${referenceGoldUsdOz.toFixed(1)}) 设为手动情景基准
                      </button>
                    </div>
                  )}

                  {benchmarkMode === 'manual' && (
                    <div
                      data-testid="gold-benchmark-manual-banner"
                      className="mb-2 flex flex-wrap items-center justify-between gap-2 border-l-2 border-[var(--atlas-ink)] bg-[#f4f2ec] px-3 py-1.5 text-xs text-[var(--atlas-text)]"
                    >
                      <span>
                        当前使用<strong>手动情景基准 ${referenceGoldUsdOz.toFixed(1)}/oz</strong>（非快照实盘基准）。
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          userEditedRef.current = false;
                          pushNextRouteRef.current = true;
                          setBenchmarkMode('snapshot');
                          if (normalized?.benchmarks.goldFuturesProxy.value) {
                            setReferenceGoldUsdOz(normalized.benchmarks.goldFuturesProxy.value);
                          }
                        }}
                        className="font-semibold text-[var(--atlas-focus)] underline"
                      >
                        恢复快照基准校验
                      </button>
                    </div>
                  )}

                  {includeScenarioSamples && partition.scenarioRows.length > 0 && (
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-l-2 border-[var(--atlas-exception)] bg-[#efe8dc] px-3 py-1.5 text-xs text-[#76402e]">
                      <span>
                        当前包含 <strong>{partition.scenarioRows.length} 家研究样本层</strong>（缺单股观测时间 / 时效超期 / 股本待核），不可视为已核正式排名。
                      </span>
                      <button
                        type="button"
                        onClick={() => setIncludeScenarioSamples(false)}
                        className="underline font-semibold"
                      >
                        仅看正式已核 ({partition.eligibleRows.length})
                      </button>
                    </div>
                  )}

                  {viewMode === 'table' ? (
                    <CompanyComparison
                      rows={filteredRows}
                      totalValidCount={workingPool.length}
                      selectedCompanyId={selectedRow?.companyId ?? null}
                      pinnedCompanyIds={pinnedCompanyIds}
                      sortKey={sortKey}
                      onSelectCompany={handleSelectCompany}
                      onTogglePinPeer={handleTogglePinPeer}
                      onSortChange={(nextSort) => {
                        if (nextSort === 'deviationAsc' && !goldBenchmarkReliable) return;
                        setSortKey(nextSort);
                      }}
                      onResetFilters={handleResetFilters}
                    />
                  ) : (
                    <ValuationScatter
                      rows={filteredRows}
                      referenceGoldUsdOz={referenceGoldUsdOz}
                      benchmarkReliable={goldBenchmarkReliable}
                      selectedCompanyId={selectedRow?.companyId ?? null}
                      pinnedCompanyIds={pinnedCompanyIds}
                      onSelectCompany={handleSelectCompany}
                    />
                  )}

                  {/* Pinned Peer Side-by-Side Comparison (2-3 peers desktop, max 2 narrow) */}
                  {pinnedRows.length > 0 && (
                    <div className="my-4 border border-[var(--atlas-line)] bg-white p-3.5">
                      <div className="flex items-center justify-between gap-2 border-b border-[var(--atlas-line)] pb-2">
                        <h3 className="text-[13.5px] font-bold text-[var(--atlas-text)]">
                          固定同业对比：当前假设 vs 统一口径（9% WACC / 0% 额外费）
                        </h3>
                        <button
                          type="button"
                          onClick={() => setPinnedCompanyIds([])}
                          className="text-xs text-[var(--atlas-muted)] underline hover:text-[var(--atlas-ink)]"
                        >
                          清空对比
                        </button>
                      </div>
                      <div className="mt-2 overflow-x-auto">
                        <table className="w-full border-collapse text-right text-[12.5px]">
                          <thead>
                            <tr className="border-b border-[var(--atlas-line)] text-[11.5px] text-[var(--atlas-muted)]">
                              <th className="py-1.5 text-left">公司</th>
                              <th className="py-1.5">AISC</th>
                              <th className="py-1.5">当前假设隐含价</th>
                              <th className="py-1.5">统一 9%/0% 隐含价</th>
                              <th className="py-1.5">差额</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--atlas-line)] font-mono-num">
                            {pinnedRows.map((pr) => {
                              const uni = uniformComparisonMap.get(pr.companyId);
                              const diff =
                                pr.impliedGoldUsdOz !== null &&
                                uni?.impliedGoldUsdOz !== null &&
                                uni?.impliedGoldUsdOz !== undefined
                                  ? pr.impliedGoldUsdOz - uni.impliedGoldUsdOz
                                  : null;
                              return (
                                <tr key={pr.companyId}>
                                  <td className="py-1.5 text-left font-sans font-semibold">
                                    {pr.profile.companyGroup}
                                  </td>
                                  <td className="py-1.5">${pr.corpAiscUsdOz}</td>
                                  <td className="py-1.5 font-bold">
                                    ${pr.impliedGoldUsdOz?.toLocaleString('en-US') ?? '—'}
                                  </td>
                                  <td className="py-1.5">
                                    ${uni?.impliedGoldUsdOz?.toLocaleString('en-US') ?? '—'}
                                  </td>
                                  <td className="py-1.5 text-[var(--atlas-muted)]">
                                    {diff !== null ? `${diff > 0 ? '+' : ''}${diff}` : '—'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Excluded & Scenario Quality Drawer */}
                  <QualityDrawer
                    excludedRows={partition.excludedRows}
                    scenarioRows={partition.scenarioRows}
                    reasonCounts={partition.reasonCounts}
                    onInspectSource={setSourcePayload}
                    onOpenCompanyProfile={onOpenCompanyProfile}
                  />

                  {/* Methodology & Scope Disclosure */}
                  <details className="border-t border-[var(--atlas-line)] py-3 text-[12.5px] text-[var(--atlas-muted)]">
                    <summary className="cursor-pointer font-semibold text-[var(--atlas-text)]">
                      数据界限与计算方法
                    </summary>
                    <p className="mt-2 leading-relaxed">
                      隐含金价 = [AISC + 黄金业务 EV × 1000 ÷ (年产千盎司 × 年金因子 × (1 − 税率))] ÷ (1 − 额外费率)。其中黄金业务 EV 为按自产金毛利占比分摊估算（非严格分部 NAV SOTP），单位为百万美元；年产千盎司 = 年产吨数 × 32.1507466。折现率默认按已追踪在产矿山权益产量加权（Tier-1 8% / Tier-2 10% / Tier-3 13%），缺少可加权权益产量时回退统一 9% 并以 * 标注。寿命按储采比取整限制在 6–25 年，缺失储量或产量时返回空值不补默认年限。价差条以 0 为中心截于 ±100%，超界以 ↗ / ↙ 标示真实值。
                    </p>
                  </details>
                </div>

                {/* RIGHT COLUMN: ValueBridge & AssumptionControls (mobile: full panel when row tapped) */}
                <div className={mobileDetailOpen ? 'block' : 'hidden lg:block'}>
                  <ValueBridge
                    row={selectedRow}
                    referenceGoldUsdOz={referenceGoldUsdOz}
                    corporateOverheadPct={corporateOverheadPct}
                    waccMode={waccMode}
                    effectiveTaxRatePct={effectiveTaxRatePct}
                    respectAiscGaIncluded={respectAiscGaIncluded}
                    snapshotDate={normalized.snapshotDate}
                    referenceSourceLabel={referenceSourceLabel}
                    onReferenceChange={(v) => {
                      userEditedRef.current = true;
                      if (benchmarkMode !== 'manual') {
                        pushNextRouteRef.current = true;
                      }
                      setBenchmarkMode('manual');
                      setPendingLegacyRef(null);
                      setReferenceGoldUsdOz(v);
                    }}
                    onOverheadChange={setCorporateOverheadPct}
                    onWaccModeChange={setWaccMode}
                    onToggleRespectAiscGa={() =>
                      setRespectAiscGaIncluded((v) => !v)
                    }
                    onInspectSource={setSourcePayload}
                    onOpenCompanyProfile={onOpenCompanyProfile}
                    onFilterCompanyOnMap={onFilterCompanyOnMap}
                    onBackToTable={handleCloseMobileDetail}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== SUB-TAB: A/H EARNINGS PREVIEW ==================== */}
        {activeTab === 'ahScreener' && snapshot && (
          <div className="pt-4">
            <AhGoldEarningsPage
              embedded
              snapshot={snapshot}
              onOpenCompanyProfile={onOpenCompanyProfile}
              onFilterCompanyOnMap={onFilterCompanyOnMap}
            />
          </div>
        )}

        {/* ==================== SUB-TAB: DYNAMIC COST CURVE & CUTOFF GRADE ==================== */}
        {activeTab === 'costCurve' && (
          <div className="space-y-6 pt-5">
            <header className="border-b-2 border-[var(--atlas-ink)] pb-3">
              <h2 className="font-serif-editorial text-2xl font-bold">
                全球矿山动态 AISC 成本曲线与边界品位情景
              </h2>
              <p className="mt-1 text-xs text-[var(--atlas-muted)]">
                样本覆盖 {dynamicCurve.baseSorted.length} 座具备有效产量与成本披露的矿山（总产量 {dynamicCurve.totalOutputTonnes.toFixed(1)} 吨，其余缺失成本样本不入曲线）。
              </p>
            </header>

            <div className="grid gap-4 border border-[var(--atlas-line)] bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
              {[
                { label: '能源/柴油冲击', val: energyShockPct, min: -30, max: 50, step: 5, set: setEnergyShockPct, suffix: '%' },
                { label: '产金国本币贬值', val: fxDeprecPct, min: -20, max: 25, step: 5, set: setFxDeprecPct, suffix: '%' },
                { label: '副产铜价变化', val: copperShockPct, min: -30, max: 50, step: 5, set: setCopperShockPct, suffix: '%' },
                { label: '副产锑/银变化', val: minorShockPct, min: -30, max: 60, step: 5, set: setMinorShockPct, suffix: '%' },
                { label: '新兴法域税费上调', val: royaltyHikePct, min: 0, max: 5, step: 0.5, set: setRoyaltyHikePct, suffix: '%' },
              ].map((ctrl) => (
                <div key={ctrl.label}>
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--atlas-muted)]">{ctrl.label}</span>
                    <strong className="font-mono-num">
                      {ctrl.val > 0 ? `+${ctrl.val}` : ctrl.val}
                      {ctrl.suffix}
                    </strong>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    value={ctrl.val}
                    onChange={(e) => ctrl.set(Number(e.target.value))}
                    className="atlas-range mt-2 w-full"
                  />
                </div>
              ))}
            </div>

            <div className="grid gap-4 border border-[var(--atlas-line)] bg-white p-4 sm:grid-cols-4 font-mono-num text-xs">
              <div>
                <div className="text-[var(--atlas-muted)]">基准 P50 分位成本</div>
                <div className="mt-1 text-lg font-bold">${dynamicCurve.baseP50}/oz</div>
              </div>
              <div>
                <div className="text-[var(--atlas-muted)]">情景后 P50 成本</div>
                <div className="mt-1 text-lg font-bold text-[var(--atlas-focus)]">
                  ${dynamicCurve.shockP50}/oz
                </div>
              </div>
              <div>
                <div className="text-[var(--atlas-muted)]">基准 P90 边际成本</div>
                <div className="mt-1 text-lg font-bold">${dynamicCurve.baseP90}/oz</div>
              </div>
              <div>
                <div className="text-[var(--atlas-muted)]">情景后 P90 成本</div>
                <div className="mt-1 text-lg font-bold text-[var(--atlas-exception)]">
                  ${dynamicCurve.shockP90}/oz
                </div>
              </div>
            </div>

            <CutoffGradeAndGeologyPanel
              spotGoldUsdOz={referenceGoldUsdOz}
              onSelectMineOnMap={onSelectMineOnMap}
            />
          </div>
        )}

        {/* ==================== SUB-TAB: MINE LIFE & ROYALTY STREAMING ==================== */}
        {activeTab === 'maRoyalty' && snapshot && (
          <div className="pt-5">
            <ReserveCliffAndRoyaltyPanel
              snapshot={snapshot}
              royaltyPeers={royaltyPeers}
              macroStatus={macroStatus}
              macroError={macroError}
              onRetryMacro={onRetryMacro}
              onOpenCompanyProfile={onOpenCompanyProfile}
              onSelectMineOnMap={onSelectMineOnMap}
            />
          </div>
        )}

        {/* ==================== SUB-TAB: IMPORT PARITY & COST BRIDGE CALCULATORS ==================== */}
        {activeTab === 'calculators' && (
          <div className="space-y-6 pt-5">
            <header className="border-b-2 border-[var(--atlas-ink)] pb-3">
              <h2 className="font-serif-editorial text-2xl font-bold">
                黄金/铜跨市场代理价差与成本口径转换情景
              </h2>
              <p className="mt-1 text-xs text-[var(--atlas-muted)]">
                外盘初值取 COMEX 期货代理（GC=F / HG=F），非伦敦现货或 LME 官方价；境内沪铜未接入独立报价时不自动反推填充，手填后记为“用户情景”。
              </p>
            </header>

            <div className="grid gap-6 lg:grid-cols-3">
              {/* 1. Gold SGE vs COMEX Proxy Spread */}
              <div className="space-y-3 border border-[var(--atlas-line)] bg-white p-4 text-[13px]">
                <h3 className="border-b border-[var(--atlas-line)] pb-2 font-bold">
                  沪金与 COMEX 代理价差
                </h3>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="calc-fx" className="text-xs text-[var(--atlas-muted)]">
                    人民币汇率 (CNY / USD)
                  </label>
                  <input
                    id="calc-fx"
                    type="text"
                    value={fxUsdCnyInput}
                    onChange={(e) => setFxUsdCnyInput(e.target.value)}
                    className="w-24 border border-[#bbc7c3] px-2 py-1 text-right font-mono-num text-xs"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="calc-sge" className="text-xs text-[var(--atlas-muted)]">
                    上金所 Au99.99 (元/克)
                  </label>
                  <input
                    id="calc-sge"
                    type="text"
                    value={sgeInputStr}
                    onChange={(e) => setSgeInputStr(e.target.value)}
                    className="w-24 border border-[#bbc7c3] px-2 py-1 text-right font-mono-num text-xs"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="calc-gcf" className="text-xs text-[var(--atlas-muted)]">
                    COMEX 期货代理 GC=F (USD/oz)
                  </label>
                  <input
                    id="calc-gcf"
                    type="text"
                    value={extGoldInputStr}
                    onChange={(e) => setExtGoldInputStr(e.target.value)}
                    className="w-24 border border-[#bbc7c3] px-2 py-1 text-right font-mono-num text-xs"
                  />
                </div>
                <div className="space-y-1 border-t border-[var(--atlas-line)] pt-2.5 font-mono-num text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--atlas-muted)]">Au99.99 折美元/盎司</span>
                    <strong>{sgeEquivUsd !== null ? `$${sgeEquivUsd.toFixed(2)}/oz` : '—'}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--atlas-muted)]">沪金与 COMEX 代理价差</span>
                    <strong>
                      {goldProxySpreadUsd !== null
                        ? `${goldProxySpreadUsd > 0 ? '+' : ''}$${goldProxySpreadUsd.toFixed(2)}/oz (${goldProxySpreadRmb !== null ? `${goldProxySpreadRmb > 0 ? '+' : ''}¥${goldProxySpreadRmb.toFixed(2)}/g` : '—'})`
                        : '无数据'}
                    </strong>
                  </div>
                </div>
                <p className="text-[11px] text-[var(--atlas-muted)]">
                  公式：Au99.99 × 31.1034768 ÷ USDCNY。因未接入独立伦敦现货 (LBMA) 同日定盘价，本栏严格标注为“沪金与 COMEX 代理价差”。
                </p>
              </div>

              {/* 2. Copper Import Cost Scenario (Strictly Decoupled Legs!) */}
              <div className="space-y-3 border border-[var(--atlas-line)] bg-white p-4 text-[13px]">
                <div className="flex items-baseline justify-between border-b border-[var(--atlas-line)] pb-2">
                  <h3 className="font-bold">铜进口成本情景</h3>
                  <span className="font-mono-num text-[11px] text-[var(--atlas-muted)]">
                    {hasUserShfe ? '用户情景' : '仅测算到岸成本'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="calc-cu-ext" className="text-xs text-[var(--atlas-muted)]">
                    外盘代理 HG=F 折吨 (USD/t)
                  </label>
                  <input
                    id="calc-cu-ext"
                    type="text"
                    value={extCuUsdTonStr}
                    onChange={(e) => setExtCuUsdTonStr(e.target.value)}
                    className="w-24 border border-[#bbc7c3] px-2 py-1 text-right font-mono-num text-xs"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="calc-cu-shfe" className="text-xs text-[var(--atlas-muted)]">
                    境内沪铜独立价 (元/吨，选填)
                  </label>
                  <input
                    id="calc-cu-shfe"
                    type="text"
                    placeholder="待手填"
                    value={shfeCuUserStr}
                    onChange={(e) => setShfeCuUserStr(e.target.value)}
                    className="w-24 border border-[#bbc7c3] px-2 py-1 text-right font-mono-num text-xs"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <label className="block">
                    <span className="text-[var(--atlas-muted)]">增值税系数</span>
                    <input
                      type="text"
                      value={cuVatFactorStr}
                      onChange={(e) => setCuVatFactorStr(e.target.value)}
                      className="mt-0.5 w-full border border-[#bbc7c3] px-1.5 py-1 text-right font-mono-num"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[var(--atlas-muted)]">溢价(USD/t)</span>
                    <input
                      type="text"
                      value={yangshanPremStr}
                      onChange={(e) => setYangshanPremStr(e.target.value)}
                      className="mt-0.5 w-full border border-[#bbc7c3] px-1.5 py-1 text-right font-mono-num"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[var(--atlas-muted)]">港杂(元/t)</span>
                    <input
                      type="text"
                      value={cuPortFeeStr}
                      onChange={(e) => setCuPortFeeStr(e.target.value)}
                      className="mt-0.5 w-full border border-[#bbc7c3] px-1.5 py-1 text-right font-mono-num"
                    />
                  </label>
                </div>
                <div className="space-y-1 border-t border-[var(--atlas-line)] pt-2.5 font-mono-num text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--atlas-muted)]">情景进口到岸成本</span>
                    <strong>
                      {cuLandedCostRmb !== null
                        ? `¥${Math.round(cuLandedCostRmb).toLocaleString('en-US')}/t`
                        : '—'}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--atlas-muted)]">进口盈亏（用户情景）</span>
                    <strong>
                      {cuUserPnlRmb !== null
                        ? `${cuUserPnlRmb > 0 ? '+' : ''}¥${Math.round(cuUserPnlRmb).toLocaleString('en-US')}/t`
                        : '空（未输入境内独立沪铜价）'}
                    </strong>
                  </div>
                </div>
                <p className="text-[11px] text-[var(--atlas-muted)]">
                  1.13 增值税、58 美元/吨溢价、150 元/吨港杂均为可编辑示例参数；未接入独立 LME/SHFE 同日实盘报价，不标示为实测进口利润。
                </p>
              </div>

              {/* 3. Domestic RMB/g -> WGC AISC USD/oz Bridge */}
              <div className="space-y-2.5 border border-[var(--atlas-line)] bg-white p-4 text-[13px]">
                <h3 className="border-b border-[var(--atlas-line)] pb-2 font-bold">
                  中资克金成本 → WGC AISC 换算桥
                </h3>
                {[
                  { label: '账面单位销售成本 (元/克)', val: cnUnitCostRmbG, set: setCnUnitCostRmbG },
                  { label: '剔除折旧摊销 D&A (元/克)', val: ddaDeductRmbG, set: setDdaDeductRmbG },
                  { label: '加回维持资本开支 (元/克)', val: sustainingCapexRmbG, set: setSustainingCapexRmbG },
                  { label: '加回总部管理费 G&A (元/克)', val: corpGaRmbG, set: setCorpGaRmbG },
                  { label: '加回复垦与资源税 (元/克)', val: reclamationTaxRmbG, set: setReclamationTaxRmbG },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--atlas-muted)]">{item.label}</span>
                    <input
                      type="number"
                      value={item.val}
                      onChange={(e) => item.set(Number(e.target.value) || 0)}
                      className="w-20 border border-[#bbc7c3] px-2 py-0.5 text-right font-mono-num"
                    />
                  </div>
                ))}
                <div className="space-y-1 border-t border-[var(--atlas-line)] pt-2 font-mono-num text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--atlas-muted)]">等效现金成本 C1</span>
                    <strong>
                      ¥{c1EquivRmbG}/g ({c1EquivUsdOz !== null ? `$${Math.round(c1EquivUsdOz)}/oz` : '—'})
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--atlas-muted)]">等效全维持成本 AISC</span>
                    <strong className="text-[var(--atlas-focus)]">
                      ¥{aiscEquivRmbG}/g ({aiscEquivUsdOz !== null ? `$${Math.round(aiscEquivUsdOz)}/oz` : '—'})
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Provenance & Formula Source Drawer */}
      <SourceDrawer
        payload={sourcePayload}
        onClose={() => setSourcePayload(null)}
      />
    </div>
  );
}
