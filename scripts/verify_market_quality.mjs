// Production market quality, anomaly-injection, PIT capital-structure & unit verification.
// Decoupled from mutable public/data/market_snapshot.json so valid live updates always pass CI!
// Run with: node scripts/verify_market_quality.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
});

try {
  const units = await server.ssrLoadModule('/src/utils/units.ts');
  const mq = await server.ssrLoadModule('/src/utils/marketQuality.ts');
  const cap = await server.ssrLoadModule('/src/data/capitalStructure.ts');
  const goldEng = await server.ssrLoadModule('/src/utils/valuationEngine.ts');
  const cuEng = await server.ssrLoadModule('/src/utils/copperValuationEngine.ts');

  const liveSnapshot = JSON.parse(
    readFileSync('public/data/market_snapshot.json', 'utf8')
  );
  const fixturePath = 'tests/fixtures/market_snapshot_20261217_legacy.json';
  const hasFrozenFixture = existsSync(fixturePath);
  const frozenLegacy20261217 = hasFrozenFixture
    ? JSON.parse(readFileSync(fixturePath, 'utf8'))
    : mq.HISTORICAL_DEMO_SNAPSHOT_20261219;

  // =========================================================================
  // A. Live Production Snapshot Universal Invariants (works for BOTH old & freshly updated snapshots!)
  // =========================================================================
  const liveShape = mq.validateMarketSnapshotShape(liveSnapshot);
  assert.equal(liveShape.valid, true, `Live snapshot shape invalid: ${liveShape.error}`);
  const liveNorm = mq.normalizeMarketSnapshot(liveSnapshot);
  assert.equal(liveNorm.benchmarks.goldFuturesProxy.sourceSymbol, 'GC=F');
  assert.equal(liveNorm.benchmarks.goldFuturesProxy.isIndependentSpot, false);
  assert.equal(liveNorm.benchmarks.copperFuturesProxyTon.sourceSymbol, 'HG=F');
  assert.equal(liveNorm.benchmarks.copperFuturesProxyTon.isIndependentSpot, false);

  // Round 3 Fix 1 & 2: Omitting benchmarkSource MUST default to 'snapshot' (never bypassing benchmark freshness!)
  const liveGoldRows = goldEng.computeCompanyValuationRows(liveNorm, {
    referenceGoldUsdOz: liveNorm.benchmarks.goldFuturesProxy.value ?? 3699.4,
    useJurisdictionTieredWacc: true,
    uniformWaccPct: 9,
    effectiveTaxRatePct: 28,
    corporateOverheadPct: 7,
    onlyPureGoldMiners: false,
  });
  const liveGoldPart = mq.partitionByEligibility(liveGoldRows);
  assert.equal(liveGoldPart.eligibleRows.some((r) => r.profile.companyGroup === '玉龙股份'), false);
  assert.equal(liveGoldPart.scenarioRows.some((r) => r.profile.companyGroup === '玉龙股份'), false);
  assert.equal(liveGoldPart.eligibleRows.some((r) => r.profile.companyGroup === 'NMMC (国有)'), false);
  if (!liveNorm.benchmarks.goldBenchmarkFresh) {
    assert.equal(
      liveGoldRows.filter((r) => r.deviationPct !== null).length,
      0,
      'Round 3 Fix 1: Gold engine default benchmarkSource must block deviation when GC=F is not fresh'
    );
  }
  for (const r of liveGoldPart.eligibleRows) {
    assert(r.marketCapUsdM !== null && r.marketCapUsdM > 0);
    assert(r.impliedGoldUsdOz !== null && Number.isFinite(r.impliedGoldUsdOz));
    assert(r.quality.observedAt !== null, `Live eligible row ${r.companyId} must have observedAt`);
  }

  const liveCuRows = cuEng.computeCopperCompanyValuationRows(liveNorm, {
    referenceCopperUsdTon: liveNorm.benchmarks.copperFuturesProxyTon.value ?? 11945,
    useJurisdictionTieredWacc: true,
    uniformWaccPct: 9.5,
    effectiveTaxRatePct: 28,
    corporateOverheadPct: 4,
    onlyHighPurityCopperMiners: false,
  });
  const liveCuPart = mq.partitionByEligibility(liveCuRows);
  assert.equal(liveCuPart.eligibleRows.some((r) => r.profile.companyGroup === 'Codelco (智利国铜)'), false);
  assert.equal(liveCuPart.scenarioRows.some((r) => r.profile.companyGroup === 'Codelco (智利国铜)'), false);
  if (!liveNorm.benchmarks.copperBenchmarkFresh) {
    assert.equal(
      liveCuRows.filter((r) => r.deviationPct !== null).length,
      0,
      'Round 3 Fix 2: Copper engine default benchmarkSource must block deviation when HG=F is not fresh'
    );
  }

  // =========================================================================
  // B. Frozen Legacy Fixture Regression (pinned to tests/fixtures/market_snapshot_20261217_legacy.json)
  // =========================================================================
  if (hasFrozenFixture) {
    const staleCheckNowMs = Date.parse('2026-12-21T12:00:00Z');
    const normFrozenLegacy = mq.normalizeMarketSnapshot(frozenLegacy20261217, {
      nowMs: staleCheckNowMs,
    });
    assert.equal(normFrozenLegacy.isStale, true, 'Fixture: 2026-12-17 snapshot must be stale at 2026-12-21');
    assert.equal(normFrozenLegacy.benchmarks.goldBenchmarkFresh, false, 'Fixture: legacy GC=F lacks observedAt');
    assert.equal(normFrozenLegacy.benchmarks.copperBenchmarkFresh, false, 'Fixture: legacy HG=F lacks observedAt');

    const legacyGoldRows = goldEng.computeCompanyValuationRows(normFrozenLegacy, {
      referenceGoldUsdOz: 3699.4,
      useJurisdictionTieredWacc: true,
      uniformWaccPct: 9,
      effectiveTaxRatePct: 28,
      corporateOverheadPct: 7,
      onlyPureGoldMiners: false,
    });
    const legacyGoldPart = mq.partitionByEligibility(legacyGoldRows);
    assert.equal(legacyGoldPart.eligibleRows.length, 0);
    assert.equal(legacyGoldPart.scenarioRows.length, 37);
    const chifengLegacy = legacyGoldPart.scenarioRows.find((r) => r.profile.companyGroup === '赤峰黄金');
    assert(chifengLegacy?.quality.reasons.includes('stale_share_count_vs_filing'));
    const zijinLegacy = legacyGoldPart.scenarioRows.find((r) => r.profile.companyGroup === '紫金矿业');
    assert(zijinLegacy?.impliedGoldUsdOz !== null && zijinLegacy.impliedGoldUsdOz > 3000);
    assert.equal(zijinLegacy?.deviationPct, null, 'Default benchmarkSource blocks stale GC=F deviation');

    const legacyCuRows = cuEng.computeCopperCompanyValuationRows(normFrozenLegacy, {
      referenceCopperUsdTon: 11945,
      useJurisdictionTieredWacc: true,
      uniformWaccPct: 9.5,
      effectiveTaxRatePct: 28,
      corporateOverheadPct: 4,
      onlyHighPurityCopperMiners: false,
    });
    const legacyCuPart = mq.partitionByEligibility(legacyCuRows);
    assert.equal(legacyCuPart.eligibleRows.length, 0);
    assert.equal(legacyCuPart.scenarioRows.length, 27);
    assert.equal(legacyCuRows.filter((r) => r.deviationPct !== null).length, 0, 'Default benchmarkSource blocks stale HG=F deviation');
  }

  // =========================================================================
  // C. Positive Control (Fresh Complete Evidence) + Partial FX/Benchmark Failure
  // =========================================================================
  const freshNowUtc = '2026-12-21T08:00:00Z';
  const freshCheckMs = Date.parse('2026-12-21T10:00:00Z');
  const freshSnap = {
    ...frozenLegacy20261217,
    snapshotAtUtc: freshNowUtc,
    snapshotDate: '2026-12-21',
    fx: { USD: 1.0, USDCNY: 7.0, USDHKD: 7.8 },
    fxMeta: {
      USD: { rate: 1.0, status: 'fixed_base', observedAtUtc: freshNowUtc, fetchedAtUtc: freshNowUtc, sourceId: 'numeraire_usd' },
      USDCNY: { rate: 7.0, status: 'observed', observedAtUtc: '2026-12-21T07:30:00Z', fetchedAtUtc: freshNowUtc, sourceId: 'yahoo_chart_v8:USDCNY=X' },
      USDHKD: { rate: 7.8, status: 'observed', observedAtUtc: '2026-12-21T07:30:00Z', fetchedAtUtc: freshNowUtc, sourceId: 'yahoo_chart_v8:USDHKD=X' },
    },
    benchmarks: {
      ...frozenLegacy20261217.benchmarks,
      spotGoldUsdOz: 3700.0,
      goldObservedAtUtc: '2026-12-21T07:45:00Z',
      goldStatus: 'observed',
      spotCopperUsdTon: 12000.0,
      copperObservedAtUtc: '2026-12-21T07:45:00Z',
      copperStatus: 'observed',
    },
    equities: [
      // 1) Multi-listed Cu-Au dual business (older FY2024 explicitly confirmed carried forward with traceable source)
      {
        companyGroup: '紫金矿业',
        companyId: 'zijin',
        yahooSymbol: '601899.SS',
        currency: 'CNY',
        sharePrice: 25.07,
        change1mPct: 1.5,
        sharesM: 26578,
        marketCapUsdM: Number(((25.07 * 26578) / 7.0).toFixed(2)),
        netDebtUsdM: 15800,
        evUsdM: Number(((25.07 * 26578) / 7.0 + 15800).toFixed(2)),
        quoteStatus: 'live',
        securityState: 'listed',
        observedAtUtc: '2026-12-21T07:00:00Z',
        sharesPeriod: 'FY2024 AR',
        sharesSource: '紫金矿业 2024 年报股本表（经后续季报复核延续有效）',
        sharesAvailableAt: '2025-03-21',
        sharesValidUntil: '2026-12-31',
        sharesReviewStatus: 'confirmed_carried_forward',
        netDebtPeriod: 'FY2024 AR',
        netDebtSource: '紫金矿业 2024 年报资产负债表（经复核延续有效）',
        netDebtAvailableAt: '2025-03-21',
        netDebtValidUntil: '2026-12-31',
        netDebtReviewStatus: 'confirmed_carried_forward',
      },
      // 2) Multi-listed Gold issuer (2026 Q3 verified filing with traceable source & availableAt)
      {
        companyGroup: '赤峰黄金',
        companyId: 'chifeng',
        yahooSymbol: '600988.SS',
        currency: 'CNY',
        sharePrice: 29.06,
        change1mPct: 0.4,
        sharesM: 1900.411178,
        marketCapUsdM: Number(((29.06 * 1900.411178) / 7.0).toFixed(2)),
        netDebtUsdM: 210,
        evUsdM: Number(((29.06 * 1900.411178) / 7.0 + 210).toFixed(2)),
        quoteStatus: 'live',
        securityState: 'listed',
        observedAtUtc: '2026-12-21T07:00:00Z',
        sharesPeriod: '2026 Q3 p.9',
        sharesSource: '赤峰黄金 2026 年第三季度报告第 9 页',
        sharesAvailableAt: '2026-10-24',
        sharesReviewStatus: 'verified_filing',
        netDebtPeriod: '2026 Q3 p.9',
        netDebtSource: '赤峰黄金 2026 年第三季度报告资产负债表（测试正向样例）',
        netDebtAvailableAt: '2026-10-24',
        netDebtReviewStatus: 'verified_filing',
      },
      // 3) USD issuer (immune to USDCNY degradation)
      {
        companyGroup: 'Newmont',
        companyId: 'newmont',
        yahooSymbol: 'NEM',
        currency: 'USD',
        sharePrice: 95.74,
        change1mPct: 2.1,
        sharesM: 1138,
        marketCapUsdM: Number((95.74 * 1138).toFixed(2)),
        netDebtUsdM: 5300,
        evUsdM: Number((95.74 * 1138 + 5300).toFixed(2)),
        quoteStatus: 'live',
        securityState: 'listed',
        observedAtUtc: '2026-12-21T07:00:00Z',
        sharesPeriod: '2026 Q3 10-Q',
        sharesSource: 'Newmont 2026 Q3 Form 10-Q',
        sharesAvailableAt: '2026-10-30',
        sharesReviewStatus: 'verified_filing',
        netDebtPeriod: '2026 Q3 10-Q',
        netDebtSource: 'Newmont 2026 Q3 Form 10-Q Balance Sheet',
        netDebtAvailableAt: '2026-10-30',
        netDebtReviewStatus: 'verified_filing',
      },
    ],
  };

  const freshNorm = mq.normalizeMarketSnapshot(freshSnap, { nowMs: freshCheckMs });
  assert.equal(freshNorm.isStale, false);
  assert.equal(freshNorm.benchmarks.goldBenchmarkFresh, true);
  assert.equal(freshNorm.benchmarks.copperBenchmarkFresh, true);
  assert.equal(freshNorm.equitiesByGroup.get('紫金矿业')?.quality.eligibility, 'rankable');
  assert.equal(freshNorm.equitiesByGroup.get('赤峰黄金')?.quality.eligibility, 'rankable');
  assert.equal(freshNorm.equitiesByGroup.get('Newmont')?.quality.eligibility, 'rankable');

  // Partial FX & Benchmark failure
  const partialFailSnap = structuredClone(freshSnap);
  partialFailSnap.fxMeta.USDCNY = {
    rate: 7.0,
    status: 'cached',
    observedAtUtc: null,
    fetchedAtUtc: freshNowUtc,
    sourceId: 'previous_snapshot_cache',
  };
  partialFailSnap.benchmarks.goldStatus = 'cached';
  partialFailSnap.benchmarks.goldObservedAtUtc = null;
  const partialNorm = mq.normalizeMarketSnapshot(partialFailSnap, { nowMs: freshCheckMs });
  assert.equal(partialNorm.benchmarks.goldBenchmarkFresh, false);
  assert.equal(partialNorm.equitiesByGroup.get('紫金矿业')?.quality.eligibility, 'scenarioOnly');
  assert(partialNorm.equitiesByGroup.get('紫金矿业')?.quality.reasons.includes('stale_or_unverified_fx'));
  assert.equal(partialNorm.equitiesByGroup.get('Newmont')?.quality.eligibility, 'rankable');
  const partialGoldRows = goldEng.computeCompanyValuationRows(partialNorm, {
    referenceGoldUsdOz: 3700,
    useJurisdictionTieredWacc: true,
    uniformWaccPct: 9,
    effectiveTaxRatePct: 28,
    corporateOverheadPct: 7,
    onlyPureGoldMiners: false,
  });
  const nemPartial = partialGoldRows.find((r) => r.profile.companyGroup === 'Newmont');
  assert(nemPartial?.impliedGoldUsdOz !== null);
  assert.equal(nemPartial?.deviationPct, null);

  // =========================================================================
  // D. D01-D02 + Round 1, Round 2 & Round 3 Audit Anomaly Injections
  // =========================================================================
  const fx = { USD: 1, USDCNY: 7.0, USDHKD: 7.8 };
  const fxMetaGood = {
    USD: { rate: 1, status: 'fixed_base', observedAtUtc: '2026-12-21T08:00:00Z', fetchedAtUtc: '2026-12-21T08:00:00Z', sourceId: 'numeraire_usd' },
    USDCNY: { rate: 7.0, status: 'observed', observedAtUtc: '2026-12-21T07:30:00Z', fetchedAtUtc: '2026-12-21T08:00:00Z', sourceId: 'yahoo' },
  };
  const validZijinMcap = (25 * 26578) / 7.0;
  const baseGoodZijin = {
    companyGroup: '紫金矿业',
    companyId: 'zijin',
    yahooSymbol: '601899.SS',
    currency: 'CNY',
    sharePrice: 25,
    change1mPct: 0,
    sharesM: 26578,
    marketCapUsdM: validZijinMcap,
    netDebtUsdM: 15800,
    evUsdM: validZijinMcap + 15800,
    quoteStatus: 'live',
    observedAtUtc: '2026-12-21T07:00:00Z',
    sharesPeriod: '2026 Q3',
    sharesSource: '紫金矿业 2026 Q3 季报',
    sharesAvailableAt: '2026-10-25',
    sharesReviewStatus: 'verified_filing',
    netDebtPeriod: '2026 Q3',
    netDebtSource: '紫金矿业 2026 Q3 资产负债表',
    netDebtAvailableAt: '2026-10-25',
    netDebtReviewStatus: 'verified_filing',
  };

  const anomalyCases = [
    { name: 'zero price', quote: { ...baseGoodZijin, sharePrice: 0 }, expectEligibility: 'excluded', expectReason: 'non_positive_price' },
    { name: 'negative price', quote: { ...baseGoodZijin, sharePrice: -5.2 }, expectEligibility: 'excluded', expectReason: 'non_positive_price' },
    { name: 'missing shares', quote: { ...baseGoodZijin, sharesM: 0 }, expectEligibility: 'excluded', expectReason: 'non_positive_shares' },
    { name: 'missing marketCap', quote: { ...baseGoodZijin, marketCapUsdM: null }, expectEligibility: 'excluded', expectReason: 'non_positive_mcap' },
    { name: 'non-positive fx', quote: baseGoodZijin, fxOverride: { USD: 1, USDCNY: 0 }, expectEligibility: 'excluded', expectReason: 'invalid_fx_rate' },
    { name: 'duplicate share class', quote: baseGoodZijin, isDuplicateClass: true, expectEligibility: 'excluded', expectReason: 'duplicate_security_class' },
    { name: 'baseline_filing placeholder', quote: { ...baseGoodZijin, companyGroup: 'Polyus', companyId: 'polyus', yahooSymbol: 'PLZL.ME', currency: 'RUB', sharePrice: 0, quoteStatus: 'baseline_filing' }, fxOverride: { USD: 1, USDRUB: 98 }, expectEligibility: 'excluded', expectReason: 'baseline_filing_placeholder' },
    { name: 'wrongTicker', quote: { ...baseGoodZijin, yahooSymbol: 'FAKE.US' }, expectEligibility: 'excluded', expectReason: 'symbol_mismatch_master' },
    { name: 'wrongCurrency', quote: { ...baseGoodZijin, currency: 'USD', marketCapUsdM: 25 * 26578 }, expectEligibility: 'excluded', expectReason: 'currency_mismatch_master' },
    { name: 'tiny mcap=1', quote: { ...baseGoodZijin, marketCapUsdM: 1 }, expectEligibility: 'excluded', expectReason: 'mcap_reconciliation_mismatch' },
    { name: 'huge mcap=99999999', quote: { ...baseGoodZijin, marketCapUsdM: 99999999 }, expectEligibility: 'excluded', expectReason: 'mcap_reconciliation_mismatch' },
    { name: 'unknown quoteStatus=error', quote: { ...baseGoodZijin, quoteStatus: 'error' }, expectEligibility: 'excluded', expectReason: 'unknown_quote_status' },
    { name: 'old 2010 observedAtUtc', quote: { ...baseGoodZijin, observedAtUtc: '2010-01-01T00:00:00Z' }, expectEligibility: 'scenarioOnly', expectReason: 'stale_observed_timestamp' },
    { name: 'missing observedAtUtc', quote: { ...baseGoodZijin, observedAtUtc: null }, expectEligibility: 'scenarioOnly', expectReason: 'missing_observed_timestamp' },
    { name: 'string sharePrice', quote: { ...baseGoodZijin, sharePrice: '25' }, expectEligibility: 'excluded', expectReason: 'non_positive_price' },
    { name: 'delisted Yulong spoofing listed+live', quote: { companyGroup: '玉龙股份', companyId: 'yulong', yahooSymbol: '601028.SS', currency: 'CNY', sharePrice: 12.5, change1mPct: 0, sharesM: 783, marketCapUsdM: (12.5 * 783) / 7, netDebtUsdM: 140, evUsdM: 1538, quoteStatus: 'live', securityState: 'listed', observedAtUtc: '2026-12-21T07:00:00Z', sharesPeriod: '2026 Q3', netDebtPeriod: '2026 Q3' }, expectEligibility: 'excluded', expectReason: 'delisted_security' },
    // Round 2 injections
    { name: 'R2 future observedAtUtc 2035', quote: { ...baseGoodZijin, observedAtUtc: '2035-01-01T00:00:00Z' }, expectEligibility: 'excluded', expectReason: 'future_observed_timestamp' },
    { name: 'R2 sharesPeriod=unknown', quote: { ...baseGoodZijin, sharesPeriod: 'unknown' }, expectEligibility: 'scenarioOnly', expectReason: 'unverified_shares_period' },
    { name: 'R2 sharesPeriod=FY1998', quote: { ...baseGoodZijin, sharesPeriod: 'FY1998' }, expectEligibility: 'scenarioOnly', expectReason: 'stale_shares_period' },
    { name: 'R2 netDebtPeriod=null', quote: { ...baseGoodZijin, netDebtPeriod: null }, expectEligibility: 'scenarioOnly', expectReason: 'unverified_net_debt_period' },
    { name: 'R2 netDebtPeriod pending update', quote: { ...baseGoodZijin, netDebtPeriod: 'FY2024 AR (pending Q3 update)' }, expectEligibility: 'scenarioOnly', expectReason: 'unverified_net_debt_period' },
    { name: 'R2 companyId conflict (chifeng on Zijin)', quote: { ...baseGoodZijin, companyId: 'chifeng' }, expectEligibility: 'excluded', expectReason: 'company_id_mismatch_master' },
    { name: 'R2 future financial filing availableAt', quote: { ...baseGoodZijin, sharesAvailableAt: '2027-03-01' }, expectEligibility: 'excluded', expectReason: 'future_financial_filing' },
    { name: 'R2 future FX timestamp', quote: baseGoodZijin, fxMetaOverride: { ...fxMetaGood, USDCNY: { rate: 7.0, status: 'observed', observedAtUtc: '2035-01-01T00:00:00Z', fetchedAtUtc: '2026-12-21T08:00:00Z', sourceId: 'yahoo' } }, expectEligibility: 'excluded', expectReason: 'future_fx_timestamp' },
    // Round 3 exact injections!
    { name: 'R3 missing sharesReviewStatus & netDebtReviewStatus (null)', quote: { ...baseGoodZijin, sharesReviewStatus: null, netDebtReviewStatus: null, sharesAvailableAt: null, netDebtAvailableAt: null }, expectEligibility: 'scenarioOnly', expectReason: 'missing_shares_review_status' },
    { name: 'R3 missing netDebtSource', quote: { ...baseGoodZijin, netDebtSource: null }, expectEligibility: 'scenarioOnly', expectReason: 'missing_net_debt_source' },
    { name: 'R3 obs 09:00 > snap 08:00 (checked at 10:00)', quote: { ...baseGoodZijin, observedAtUtc: '2026-12-21T09:00:00Z' }, expectEligibility: 'excluded', expectReason: 'observation_after_snapshot' },
    { name: 'R3 FX obs 09:00 > snap 08:00 (checked at 10:00)', quote: baseGoodZijin, fxMetaOverride: { ...fxMetaGood, USDCNY: { rate: 7.0, status: 'observed', observedAtUtc: '2026-12-21T09:00:00Z', fetchedAtUtc: '2026-12-21T08:00:00Z', sourceId: 'yahoo' } }, expectEligibility: 'excluded', expectReason: 'future_fx_timestamp' },
    // Round 4 Fix 1 exact injections: same-day intraday look-ahead, date-only conservative local EOD, invalid sources!
    { name: 'R4 same-day future netDebtAvailableAt 12:00Z > snap 08:00Z', quote: { ...baseGoodZijin, netDebtAvailableAt: '2026-12-21T12:00:00Z' }, expectEligibility: 'excluded', expectReason: 'future_financial_filing' },
    { name: 'R4 next-day netDebtAvailableAt 2026-12-22', quote: { ...baseGoodZijin, netDebtAvailableAt: '2026-12-22' }, expectEligibility: 'excluded', expectReason: 'future_financial_filing' },
    { name: 'R4 same-day date-only 2026-12-21 conservative Asia/Shanghai EOD (15:59:59Z > 08:00Z)', quote: { ...baseGoodZijin, netDebtAvailableAt: '2026-12-21' }, expectEligibility: 'excluded', expectReason: 'future_financial_filing' },
    { name: 'R4 cross-TZ 16:00:01+08:00 (> 08:00:00Z by 1 sec)', quote: { ...baseGoodZijin, netDebtAvailableAt: '2026-12-21T16:00:01+08:00' }, expectEligibility: 'excluded', expectReason: 'future_financial_filing' },
    { name: 'R4 naive datetime without timezone rejected', quote: { ...baseGoodZijin, netDebtAvailableAt: '2026-12-21T07:00:00' }, expectEligibility: 'scenarioOnly', expectReason: 'missing_net_debt_available_date' },
    { name: 'R4 invalid netDebtSource=unknown', quote: { ...baseGoodZijin, netDebtSource: 'unknown' }, expectEligibility: 'scenarioOnly', expectReason: 'missing_net_debt_source' },
    { name: 'R4 invalid netDebtSource=待核', quote: { ...baseGoodZijin, netDebtSource: '待核' }, expectEligibility: 'scenarioOnly', expectReason: 'missing_net_debt_source' },
    { name: 'R4 invalid netDebtSource=N/A', quote: { ...baseGoodZijin, netDebtSource: 'N/A' }, expectEligibility: 'scenarioOnly', expectReason: 'missing_net_debt_source' },
    { name: 'R4 vague unverified netDebtSource', quote: { ...baseGoodZijin, netDebtSource: '内部估计数字' }, expectEligibility: 'scenarioOnly', expectReason: 'missing_net_debt_source' },
    { name: 'R4 invalid sharesSource=unknown must NOT borrow fallback', quote: { ...baseGoodZijin, sharesSource: 'unknown' }, expectEligibility: 'scenarioOnly', expectReason: 'missing_shares_source' },
  ];

  for (const c of anomalyCases) {
    const res = mq.evaluateEquityQuality({
      companyGroup: c.quote.companyGroup,
      rawQuote: c.quote,
      fxPerUsd: c.fxOverride ?? fx,
      fxMeta: c.fxMetaOverride ?? fxMetaGood,
      snapshotAtUtc: '2026-12-21T08:00:00Z',
      asOfDate: '2026-12-21',
      nowMs: Date.parse('2026-12-21T14:00:00Z'),
      isDuplicateClass: Boolean(c.isDuplicateClass),
    });
    assert.equal(
      res.quality.eligibility,
      c.expectEligibility,
      `Anomaly (${c.name}) expected ${c.expectEligibility}, got ${res.quality.eligibility} (reasons=${res.quality.reasons.join(',')})`
    );
    assert(
      res.quality.reasons.includes(c.expectReason),
      `Anomaly (${c.name}) expected reason ${c.expectReason}, got ${res.quality.reasons.join(',')}`
    );
  }

  // Round 4 Fix 1 dedicated 5-class timestamp boundary matrix:
  // (1) same-day earlier, (2) same-day later, (3) cross-TZ same instant, (4) date-only, (5) day-rollover boundary (CN vs US)!
  const cfR4Base = {
    companyGroup: '赤峰黄金',
    companyId: 'chifeng',
    yahooSymbol: '600988.SS',
    currency: 'CNY',
    sharePrice: 29.06,
    change1mPct: 0.4,
    sharesM: 1900.411178,
    marketCapUsdM: Number(((29.06 * 1900.411178) / 7.0).toFixed(2)),
    netDebtUsdM: 210,
    evUsdM: Number(((29.06 * 1900.411178) / 7.0 + 210).toFixed(2)),
    quoteStatus: 'live',
    securityState: 'listed',
    observedAtUtc: '2026-12-21T07:00:00Z',
    sharesPeriod: '2026 Q3 p.9',
    sharesSource: '赤峰黄金 2026 Q3 报告第 9 页',
    sharesSourceId: 'sse:600988:2026-q3:p9',
    sharesAvailableAt: '2026-10-24',
    sharesReviewStatus: 'verified_filing',
    netDebtPeriod: '2026 Q3 p.9',
    netDebtSource: '赤峰黄金 2026 Q3 资产负债表',
    netDebtSourceId: 'sse:600988:2026-q3:bs',
    netDebtAvailableAt: '2026-10-24',
    netDebtReviewStatus: 'verified_filing',
  };
  const evalCfR4 = (patch, snapshotAtUtc = '2026-12-21T08:00:00Z', nowIso = '2026-12-21T14:00:00Z', asOfDate = undefined) =>
    mq.evaluateEquityQuality({
      companyGroup: '赤峰黄金',
      rawQuote: { ...cfR4Base, ...patch },
      fxPerUsd: fx,
      fxMeta: {
        ...fxMetaGood,
        USDCNY: { ...fxMetaGood.USDCNY, observedAtUtc: '2026-12-21T07:30:00Z' },
      },
      snapshotAtUtc,
      asOfDate,
      nowMs: Date.parse(nowIso),
    });

  // 1) Same-day earlier (06:00Z <= 08:00Z) -> rankable
  const r4Earlier = evalCfR4({ netDebtAvailableAt: '2026-12-21T06:00:00Z' });
  assert.equal(r4Earlier.quality.eligibility, 'rankable', `R4 same-day earlier must be rankable: ${r4Earlier.quality.reasons}`);
  assert.equal(r4Earlier.sharesEvidence?.verified, true);
  assert.equal(r4Earlier.netDebtEvidence?.verified, true);
  assert.notEqual(r4Earlier.sharesEvidence?.sourceId, r4Earlier.netDebtEvidence?.sourceId);

  // 2) Same-day later (12:00Z > 08:00Z, checked at 14:00Z) -> excluded
  const r4Later = evalCfR4({ netDebtAvailableAt: '2026-12-21T12:00:00Z' });
  assert.equal(r4Later.quality.eligibility, 'excluded');
  assert(r4Later.quality.reasons.includes('future_financial_filing'));

  // 3) Cross-timezone exact same instant (16:00:00+08:00 === 08:00:00Z) -> rankable; +1s -> excluded
  const r4SameInstant = evalCfR4({ netDebtAvailableAt: '2026-12-21T16:00:00+08:00' });
  assert.equal(r4SameInstant.quality.eligibility, 'rankable', `R4 cross-TZ same instant must pass: ${r4SameInstant.quality.reasons}`);
  const r4SameInstantPlus1s = evalCfR4({ netDebtAvailableAt: '2026-12-21T16:00:01+08:00' });
  assert.equal(r4SameInstantPlus1s.quality.eligibility, 'excluded');

  // 4) Date-only conservative local EOD + 5) Day-rollover boundary (Asia/Shanghai UTC+8: 15:59:59Z vs 16:00:00Z)
  const r4CnBeforeRollover = evalCfR4({ netDebtAvailableAt: '2026-12-21' }, '2026-12-21T15:59:59Z', '2026-12-21T18:00:00Z');
  assert.equal(r4CnBeforeRollover.quality.eligibility, 'excluded', 'Asia/Shanghai 2026-12-21 date-only must be excluded at 15:59:59Z (23:59:59+08)');
  const r4CnAfterRollover = evalCfR4({ netDebtAvailableAt: '2026-12-21' }, '2026-12-21T16:00:00Z', '2026-12-21T18:00:00Z');
  assert.equal(r4CnAfterRollover.quality.eligibility, 'rankable', 'Asia/Shanghai 2026-12-21 date-only passes once 2026-12-22 00:00+08 (16:00:00Z) arrives');

  // Day-rollover boundary for US market (Newmont NYSE -> America/New_York EST UTC-5 in Dec: 2026-12-22T04:59:59Z vs 05:00:00Z)
  const nemR4Base = {
    companyGroup: 'Newmont',
    companyId: 'newmont',
    yahooSymbol: 'NEM',
    currency: 'USD',
    sharePrice: 95.74,
    change1mPct: 1.0,
    sharesM: 1138,
    marketCapUsdM: Number((95.74 * 1138).toFixed(2)),
    netDebtUsdM: 5300,
    evUsdM: Number((95.74 * 1138 + 5300).toFixed(2)),
    quoteStatus: 'live',
    securityState: 'listed',
    observedAtUtc: '2026-12-21T15:00:00Z',
    sharesPeriod: '2026 Q3 10-Q',
    sharesSource: 'Newmont 2026 Q3 Form 10-Q',
    sharesAvailableAt: '2026-10-30',
    sharesReviewStatus: 'verified_filing',
    netDebtPeriod: '2026 Q3 10-Q',
    netDebtSource: 'Newmont 2026 Q3 Form 10-Q Balance Sheet',
    netDebtAvailableAt: '2026-12-21',
    netDebtReviewStatus: 'verified_filing',
  };
  const r4UsAtCnMidnight = mq.evaluateEquityQuality({
    companyGroup: 'Newmont',
    rawQuote: nemR4Base,
    fxPerUsd: fx,
    fxMeta: fxMetaGood,
    snapshotAtUtc: '2026-12-21T16:00:00Z',
    nowMs: Date.parse('2026-12-22T10:00:00Z'),
  });
  assert.equal(r4UsAtCnMidnight.quality.eligibility, 'excluded', 'NYSE 2026-12-21 date-only still intraday (11:00 EST) at 16:00Z');
  const r4UsBeforeRollover = mq.evaluateEquityQuality({
    companyGroup: 'Newmont',
    rawQuote: nemR4Base,
    fxPerUsd: fx,
    fxMeta: fxMetaGood,
    snapshotAtUtc: '2026-12-22T04:59:59Z',
    nowMs: Date.parse('2026-12-22T10:00:00Z'),
  });
  assert.equal(r4UsBeforeRollover.quality.eligibility, 'excluded', 'NYSE 2026-12-21 date-only still 23:59:59 EST at 04:59:59Z');
  const r4UsAfterRollover = mq.evaluateEquityQuality({
    companyGroup: 'Newmont',
    rawQuote: nemR4Base,
    fxPerUsd: fx,
    fxMeta: fxMetaGood,
    snapshotAtUtc: '2026-12-22T05:00:00Z',
    nowMs: Date.parse('2026-12-22T10:00:00Z'),
  });
  assert.equal(r4UsAfterRollover.quality.eligibility, 'rankable', 'NYSE 2026-12-21 date-only passes at 2026-12-22T05:00:00Z (00:00 EST)');

  // Historical asOfDate cutoff clamps earlier than snapshotAtUtc!
  const r4AsOfClamp = evalCfR4({ netDebtAvailableAt: '2026-12-21T07:30:00Z' }, '2026-12-21T08:00:00Z', '2026-12-21T14:00:00Z', '2026-12-21T07:00:00Z');
  assert.equal(r4AsOfClamp.quality.eligibility, 'excluded', 'Historical asOfDate 07:00Z must block 07:30Z disclosure');

  // Post-midnight Asia/Shanghai (16:45Z = 00:45+08 next day) snapshot with 16:15Z FX must NEVER falsely trigger future_fx_timestamp!
  const r4PostMidnightCn = mq.normalizeMarketSnapshot(
    {
      schemaVersion: '2.0',
      snapshotDate: '2026-12-21',
      snapshotAtUtc: '2026-12-21T16:45:00Z',
      liveQuoteCount: 1,
      totalTrackedListed: 1,
      fx: { USD: 1.0, USDCNY: 7.0 },
      fxMeta: {
        USD: { rate: 1.0, status: 'fixed_base', observedAtUtc: '2026-12-21T16:45:00Z', fetchedAtUtc: '2026-12-21T16:45:00Z', sourceId: 'numeraire_usd' },
        USDCNY: { rate: 7.0, status: 'observed', observedAtUtc: '2026-12-21T16:15:00Z', fetchedAtUtc: '2026-12-21T16:45:00Z', sourceId: 'yahoo:USDCNY=X' },
      },
      benchmarks: { spotGoldUsdOz: 3700, goldObservedAtUtc: '2026-12-21T16:15:00Z', goldStatus: 'observed' },
      equities: [{ ...cfR4Base, observedAtUtc: '2026-12-21T15:45:00Z' }],
    },
    { nowMs: Date.parse('2026-12-21T16:50:00Z') }
  );
  assert.equal(
    r4PostMidnightCn.equitiesByGroup.get('赤峰黄金')?.quality.eligibility,
    'rankable',
    `Post-midnight Asia/Shanghai snapshot must remain rankable: ${r4PostMidnightCn.equitiesByGroup.get('赤峰黄金')?.quality.reasons}`
  );

  // Independent shares vs netDebt: invalid sharesSource='unknown' on Chifeng must NOT silently borrow capitalRecord!
  const r4CfInvalidSharesSource = evalCfR4({ sharesSource: 'unknown', sharesSourceId: null });
  assert.equal(r4CfInvalidSharesSource.quality.eligibility, 'scenarioOnly');
  assert(r4CfInvalidSharesSource.quality.reasons.includes('missing_shares_source'));
  assert.equal(r4CfInvalidSharesSource.sharesEvidence?.verified, false);
  assert.equal(r4CfInvalidSharesSource.netDebtEvidence?.verified, true);

  // Snapshot shape validation
  assert.equal(mq.validateMarketSnapshotShape(null).valid, false);
  assert.equal(mq.validateMarketSnapshotShape([]).valid, false);
  assert.equal(mq.validateMarketSnapshotShape({ ...frozenLegacy20261217, snapshotAtUtc: 'bad' }).valid, false);
  assert.equal(mq.validateMarketSnapshotShape({ ...frozenLegacy20261217, equities: [null] }).valid, false);
  assert.equal(mq.validateMarketSnapshotShape({ ...frozenLegacy20261217, fx: { USDCNY: 0 } }).valid, false);
  assert.equal(mq.validateMarketSnapshotShape({ ...frozenLegacy20261217, benchmarks: null }).valid, false);
  const malformedNorm = mq.normalizeMarketSnapshot(
    { ...frozenLegacy20261217, equities: [null, 'bad', { companyGroup: 123 }] },
    { nowMs: Date.parse('2026-12-20T00:00:00Z') }
  );
  assert.equal(malformedNorm.malformedRows.length, 3);

  // =========================================================================
  // E. Round 3 Fix 2: Chifeng Gold Official HKEX 2025-04-09 Next Day Disclosure Return Timeline
  // =========================================================================
  const cfPreIpo = cap.resolveCapitalStructureAtDate('赤峰黄金', '2025-03-01');
  assert(cfPreIpo && Math.abs(cfPreIpo.sharesM - 1663.911378) < 1e-6);

  const cfMar10 = cap.resolveCapitalStructureAtDate('赤峰黄金', '2025-03-10');
  assert(cfMar10 && Math.abs(cfMar10.sharesM - 1869.563378) < 1e-6, '2025-03-10 base IPO only');
  assert.equal(cfMar10.filingDate, '2025-03-09');

  const cfApr08 = cap.resolveCapitalStructureAtDate('赤峰黄金', '2025-04-08');
  assert(cfApr08 && Math.abs(cfApr08.sharesM - 1869.563378) < 1e-6, '2025-04-08 pre-issuance base');
  assert(Math.abs((cfApr08.pendingAdditionalSharesM ?? 0) - 30.8478) < 1e-6);
  assert.equal(cfApr08.filingDate, '2025-04-06');

  // 2025-04-09 intraday BEFORE unverified announcement time -> MUST NOT leak 1,900,411,178 yet!
  const cfApr09Pre = cap.resolveCapitalStructureAtDate('赤峰黄金', '2025-04-09T06:00:00Z');
  assert(cfApr09Pre && Math.abs(cfApr09Pre.sharesM - 1869.563378) < 1e-6, '2025-04-09 intraday pre-announcement stays 1,869.563378M');
  assert.equal(cfApr09Pre.filingDate, '2025-04-06');

  // 2025-04-09 AFTER Next Day Disclosure Return submission -> 1,900,411,178!
  const cfApr09Post = cap.resolveCapitalStructureAtDate('赤峰黄金', '2025-04-09', { intradayPhase: 'post_announcement' });
  assert(cfApr09Post && Math.abs(cfApr09Post.sharesM - 1900.411178) < 1e-6, '2025-04-09 post-announcement is 1,900.411178M');
  assert.equal(cfApr09Post.filingDate, '2025-04-09');
  assert(cfApr09Post.sourceUrl?.includes('2025040900951.pdf'));

  // 2025-04-10 & 2025-05-19 -> 1,900,411,178 citing 2025-04-09 Next Day Disclosure Return!
  const cfApr10 = cap.resolveCapitalStructureAtDate('赤峰黄金', '2025-04-10');
  assert(cfApr10 && Math.abs(cfApr10.sharesM - 1900.411178) < 1e-6, '2025-04-10 must be 1,900.411178M');
  assert.equal(cfApr10.filingDate, '2025-04-09');

  const cfMay19 = cap.resolveCapitalStructureAtDate('赤峰黄金', '2025-05-19');
  assert(cfMay19 && Math.abs(cfMay19.sharesM - 1900.411178) < 1e-6, '2025-05-19 must be 1,900.411178M');
  assert.equal(cfMay19.filingDate, '2025-04-09');

  // 2025-05-20 -> 1,900,411,178 citing 2025-05-20 corroborating announcement
  const cfMay20 = cap.resolveCapitalStructureAtDate('赤峰黄金', '2025-05-20');
  assert(cfMay20 && Math.abs(cfMay20.sharesM - 1900.411178) < 1e-6);
  assert.equal(cfMay20.filingDate, '2025-05-20');

  // Zero look-ahead guard: querying 2025-04-10 with knownAsOfDate=2025-04-08 cannot see April 9 return
  const cfNoLeakApr = cap.resolveCapitalStructureAtDate('赤峰黄金', '2025-04-10', { knownAsOfDate: '2025-04-08' });
  assert.equal(cfNoLeakApr, null, 'PIT guard: 2025-04-09 filing must not be visible on 2025-04-08');

  const cf2026 = cap.resolveCapitalStructureAtDate('赤峰黄金', '2026-12-21');
  assert(cf2026 && Math.abs(cf2026.sharesM - 1900.411178) < 1e-6 && cf2026.filingDate === '2026-10-24');

  // =========================================================================
  // F. Historical Demo & Unit Conversions (zero ZIP dependency!)
  // =========================================================================
  const demo = mq.HISTORICAL_DEMO_SNAPSHOT_20261219;
  assert.equal(demo.equities.length, 62);
  assert.equal(demo.fx.USDCNY, 6.7025);
  assert.equal(demo.benchmarks.spotGoldUsdOz, 3675.1);

  const d04 = units.computeMultiClassMarketCapUsdM(
    [
      { classId: 'A', priceLocal: 10, sharesM: 100, currency: 'CNY' },
      { classId: 'H', priceLocal: 8, sharesM: 50, currency: 'HKD' },
    ],
    { USDCNY: 7, USDHKD: 8 }
  );
  assert.equal(d04.errors.length, 0);
  assert(Math.abs(d04.marketCapUsdM - 192.857142857) < 1e-4);
  assert(Math.abs(units.tonnesToKoz(1) - 32.1507466) < 1e-7);
  assert(Math.abs(units.tonnesToLb(1) - 2204.62262) < 1e-5);
  assert(Math.abs(units.tonnesTimesRmbPerGramToYi(1, 100) - 1.0) < 1e-12);

  console.log(
    `PASS verify_market_quality: live(gold=${liveGoldPart.eligibleRows.length}/${liveGoldPart.scenarioRows.length}, cu=${liveCuPart.eligibleRows.length}/${liveCuPart.scenarioRows.length}), frozen_fixture_ok, positive_control_ok, ${anomalyCases.length} anomaly injections blocked, Chifeng 2025-04-09 PIT timeline ok, ${demo.equities.length}-row frozen demo ok.`
  );
} finally {
  await server.close();
}
