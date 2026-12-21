// Production valuation engine & asset accounting verification (V01-V06, A01-A04, U06 CSV + P0-2/P0-3).
// Run with: node scripts/verify_valuation.mjs
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
});

try {
  const val = await server.ssrLoadModule('/src/utils/valuationEngine.ts');
  const cu = await server.ssrLoadModule('/src/utils/copperValuationEngine.ts');
  const ah = await server.ssrLoadModule('/src/utils/ahGoldEarningsEngine.ts');
  const mq = await server.ssrLoadModule('/src/utils/marketQuality.ts');
  const acc = await server.ssrLoadModule('/src/utils/assetAccounting.ts');
  const enrich = await server.ssrLoadModule('/src/utils/mineEnrichment.ts');
  const { GOLD_MINES } = await server.ssrLoadModule('/src/data/goldMines.ts');

  const demoSnap = mq.HISTORICAL_DEMO_SNAPSHOT_20261219;
  // Explicit demo normalization anchored to snapshotAtUtc so frozen 2026-12-19 demo is reproducible
  const demoNorm = mq.normalizeMarketSnapshot(demoSnap, {
    isDemoMode: true,
    nowMs: Date.parse(demoSnap.snapshotAtUtc),
  });

  // ==================== P0-3: Default Policy Prevents G&A Double-Charging on WGC Filers ====================
  const defaultFormalParams = {
    referenceGoldUsdOz: 3675.1,
    useJurisdictionTieredWacc: true,
    uniformWaccPct: 9,
    effectiveTaxRatePct: 28,
    corporateOverheadPct: 7,
    onlyPureGoldMiners: false,
    // Intentionally OMIT respectAiscGaIncluded to assert default is true!
  };
  const rowsFormalDefault = val.computeCompanyValuationRows(demoNorm, defaultFormalParams);
  const nemDefault = rowsFormalDefault.find((r) => r.profile.companyGroup === 'Newmont');
  const barrickDefault = rowsFormalDefault.find((r) => r.profile.companyGroup === 'Barrick Gold');
  const kinrossDefault = rowsFormalDefault.find((r) => r.profile.companyGroup === 'Kinross Gold');
  const evoDefault = rowsFormalDefault.find((r) => r.profile.companyGroup === 'Evolution Mining');
  const zijinFormalDefault = rowsFormalDefault.find((r) => r.profile.companyGroup === '紫金矿业');

  assert(nemDefault && barrickDefault && kinrossDefault && evoDefault && zijinFormalDefault);
  assert.equal(nemDefault.gaDoubleCountPrevented, true, 'P0-3: default must prevent WGC G&A double-counting');
  assert.equal(nemDefault.appliedOverheadPct, 0);
  // On exact 2026-12-19 legacy-market.json (NEM $98.33, EV $113,959.7M): 0% extra G&A -> $3,845/oz vs 7% -> $4,134/oz
  assert(
    Math.abs(nemDefault.impliedGoldUsdOz - 3845) <= 2,
    `P0-3: Newmont default on 2026-12-19 demo expected ~3845, got ${nemDefault.impliedGoldUsdOz}`
  );
  // Barrick, Kinross, Evolution MUST all be below 3675.1 under default dedup policy!
  assert(
    barrickDefault.impliedGoldUsdOz < 3675.1,
    `P0-3: Barrick default (${barrickDefault.impliedGoldUsdOz}) must be < 3675.1`
  );
  assert(
    kinrossDefault.impliedGoldUsdOz < 3675.1,
    `P0-3: Kinross default (${kinrossDefault.impliedGoldUsdOz}) must be < 3675.1`
  );
  assert(
    evoDefault.impliedGoldUsdOz < 3675.1,
    `P0-3: Evolution default (${evoDefault.impliedGoldUsdOz}) must be < 3675.1`
  );
  // Zijin AISC G&A status is unknown -> keeps 7% overhead under default
  assert.equal(zijinFormalDefault.aiscCorporateGaStatus, 'unknown');
  assert.equal(zijinFormalDefault.appliedOverheadPct, 7);

  // ==================== V01: Zijin 3 fixed legacy parameter scenarios + forward EV check < 1e-6 ====================
  const legacyUniformParams = {
    referenceGoldUsdOz: 3675.1,
    useJurisdictionTieredWacc: true,
    uniformWaccPct: 9,
    effectiveTaxRatePct: 28,
    corporateOverheadPct: 7,
    respectAiscGaIncluded: false,
    onlyPureGoldMiners: false,
  };
  const rowsLegacyUniform = val.computeCompanyValuationRows(demoNorm, legacyUniformParams);
  const rowsNoGa = val.computeCompanyValuationRows(demoNorm, {
    ...legacyUniformParams,
    corporateOverheadPct: 0,
  });
  const rowsW9 = val.computeCompanyValuationRows(demoNorm, {
    ...legacyUniformParams,
    useJurisdictionTieredWacc: false,
  });

  const zijinDef = rowsLegacyUniform.find((r) => r.profile.companyGroup === '紫金矿业');
  const zijinNoGa = rowsNoGa.find((r) => r.profile.companyGroup === '紫金矿业');
  const zijinW9 = rowsW9.find((r) => r.profile.companyGroup === '紫金矿业');
  assert(zijinDef && zijinNoGa && zijinW9);
  // With exact legacy-market.json (USDCNY=6.7025, Zijin marketCapUsdM=99399.93):
  // Let's assert forward EV reconstruction < 1e-6 AND monotonicity across all 3 scenarios!
  assert(zijinDef.impliedGoldUsdOz > zijinNoGa.impliedGoldUsdOz, 'V01 7% G&A > 0% G&A');
  assert(zijinDef.impliedGoldUsdOz > zijinW9.impliedGoldUsdOz, 'V01 tiered WACC > uniform 9%');
  assert(Math.abs(zijinDef.impliedGoldUsdOz - 4339) <= 1, `V01 Zijin exact legacy expected 4339, got ${zijinDef.impliedGoldUsdOz}`);
  assert(Math.abs(zijinNoGa.impliedGoldUsdOz - 4036) <= 1, `V01 Zijin exact legacy 0% G&A expected 4036, got ${zijinNoGa.impliedGoldUsdOz}`);
  assert(Math.abs(zijinW9.impliedGoldUsdOz - 3988) <= 1, `V01 Zijin exact legacy 9% WACC expected 3988, got ${zijinW9.impliedGoldUsdOz}`);
  assert(zijinDef.forwardCheckRelError !== null && zijinDef.forwardCheckRelError < 1e-6, 'V01 forward EV check');
  assert(zijinNoGa.forwardCheckRelError !== null && zijinNoGa.forwardCheckRelError < 1e-6);
  assert(zijinW9.forwardCheckRelError !== null && zijinW9.forwardCheckRelError < 1e-6);

  // ==================== P0-2: Chifeng Gold Post-H-Share Capital Structure Sensitivity ====================
  const chifengOld = rowsFormalDefault.find((r) => r.profile.companyGroup === '赤峰黄金');
  const chifengUpdatedSnap = {
    ...demoSnap,
    equities: demoSnap.equities.map((q) =>
      q.companyGroup === '赤峰黄金'
        ? {
            ...q,
            sharesM: 1900.411178,
            marketCapUsdM: Number(((q.sharePrice * 1900.411178) / demoSnap.fx.USDCNY).toFixed(2)),
            evUsdM: Number(((q.sharePrice * 1900.411178) / demoSnap.fx.USDCNY + q.netDebtUsdM).toFixed(2)),
            sharesPeriod: '2025 AR / 2026 Q3 p.9',
          }
        : q
    ),
  };
  const chifengUpdatedNorm = mq.normalizeMarketSnapshot(chifengUpdatedSnap, {
    isDemoMode: true,
    nowMs: Date.parse(demoSnap.snapshotAtUtc),
  });
  const chifengNew = val
    .computeCompanyValuationRows(chifengUpdatedNorm, defaultFormalParams)
    .find((r) => r.profile.companyGroup === '赤峰黄金');
  assert(chifengOld && chifengNew);
  assert(
    chifengOld.quality.reasons.includes('stale_share_count_vs_filing'),
    'P0-2: legacy 1664M Chifeng shares flagged stale_share_count_vs_filing'
  );
  assert(
    !chifengNew.quality.reasons.includes('stale_share_count_vs_filing'),
    'P0-2: updated 1900.411178M Chifeng shares clears stale_share_count_vs_filing'
  );
  const chifengDeltaUsdOz = chifengNew.impliedGoldUsdOz - chifengOld.impliedGoldUsdOz;
  assert(
    chifengDeltaUsdOz > 450 && chifengDeltaUsdOz < 600,
    `P0-2: Chifeng H-share dilution impact expected ~+$524/oz, got +$${chifengDeltaUsdOz}/oz`
  );

  // Monotonicity checks (Gold & Copper)
  const pBase = val.solveImpliedGoldPriceExact({
    corpAiscUsdOz: 1140, evGoldUsdM: 37980.789, corpMinedKoz: 72.938 * 32.1507466,
    annuityFactor: val.computeAnnuityFactor(0.1086, 18), taxDecimal: 0.28, gaDecimal: 0.07,
  });
  const pHighEv = val.solveImpliedGoldPriceExact({
    corpAiscUsdOz: 1140, evGoldUsdM: 42000, corpMinedKoz: 72.938 * 32.1507466,
    annuityFactor: val.computeAnnuityFactor(0.1086, 18), taxDecimal: 0.28, gaDecimal: 0.07,
  });
  const pHighAisc = val.solveImpliedGoldPriceExact({
    corpAiscUsdOz: 1300, evGoldUsdM: 37980.789, corpMinedKoz: 72.938 * 32.1507466,
    annuityFactor: val.computeAnnuityFactor(0.1086, 18), taxDecimal: 0.28, gaDecimal: 0.07,
  });
  const pHighOut = val.solveImpliedGoldPriceExact({
    corpAiscUsdOz: 1140, evGoldUsdM: 37980.789, corpMinedKoz: 90 * 32.1507466,
    annuityFactor: val.computeAnnuityFactor(0.1086, 18), taxDecimal: 0.28, gaDecimal: 0.07,
  });
  assert(pHighEv > pBase && pHighAisc > pBase && pHighOut < pBase, 'V01 monotonicity gold');

  const cuBase = cu.solveImpliedCopperPriceExact({
    corpAiscUsdTon: 5500, evCopperUsdM: 20000, corpMinedKt: 500,
    annuityFactor: val.computeAnnuityFactor(0.10, 20), taxDecimal: 0.28, gaDecimal: 0.04,
  });
  const cuRebuiltEv = cu.forwardReconstructCopperEvUsdM({
    impliedCopperUsdTonExact: cuBase, corpAiscUsdTon: 5500, corpMinedKt: 500,
    annuityFactor: val.computeAnnuityFactor(0.10, 20), taxDecimal: 0.28, gaDecimal: 0.04,
  });
  assert(Math.abs(cuRebuiltEv - 20000) / 20000 < 1e-6, 'V01 forward EV check copper');

  // ==================== V02: Reference benchmark change never alters implied price ====================
  const rowsRef4200 = val.computeCompanyValuationRows(demoNorm, {
    ...legacyUniformParams,
    referenceGoldUsdOz: 4200,
  });
  const rowsRefZero = val.computeCompanyValuationRows(demoNorm, {
    ...legacyUniformParams,
    referenceGoldUsdOz: 0,
  });
  const zijin4200 = rowsRef4200.find((r) => r.profile.companyGroup === '紫金矿业');
  const zijinZero = rowsRefZero.find((r) => r.profile.companyGroup === '紫金矿业');
  assert.equal(zijin4200.impliedGoldUsdOzExact, zijinDef.impliedGoldUsdOzExact, 'V02 implied price invariant');
  assert.notEqual(zijin4200.deviationPct, zijinDef.deviationPct, 'V02 deviation updates with benchmark');
  assert.equal(zijinZero.deviationPct, null, 'V02 benchmark=0 yields null deviation');

  // ==================== V03: Fixed 0% <-> 7% flips on frozen 37-company demo ====================
  const validDemo37 = rowsLegacyUniform.filter((r) => r.quality.eligibility !== 'excluded');
  assert.equal(validDemo37.length, 37, 'V03 frozen demo must exclude delisted Yulong & private NMMC -> 37');
  const flippers = validDemo37.filter((r) => r.gaSensitivity.flipsDirection).map((r) => r.profile.companyGroup);
  assert.deepEqual(
    flippers,
    ['潼关黄金', 'Barrick Gold', 'Kinross Gold', 'Evolution Mining'],
    `V03 expected 4 flips at 3699.4, got ${flippers.join(', ')}`
  );
  // Changing G&A slider from 7% to 3% must NOT alter fixed 0% <-> 7% endpoints!
  const rowsGa3 = val.computeCompanyValuationRows(demoNorm, {
    ...legacyUniformParams,
    corporateOverheadPct: 3,
  });
  const tgDefault = rowsLegacyUniform.find((r) => r.profile.companyGroup === '潼关黄金');
  const tgGa3 = rowsGa3.find((r) => r.profile.companyGroup === '潼关黄金');
  assert.equal(tgGa3.gaSensitivity.priceAt0, tgDefault.gaSensitivity.priceAt0);
  assert.equal(tgGa3.gaSensitivity.priceAt7, tgDefault.gaSensitivity.priceAt7);

  // ==================== V04: Edge cases (no equity output, r=0, tax=100%, negative EV) ====================
  assert.equal(tgDefault.waccSource, 'uniform_fallback_no_equity_output');
  assert(tgDefault.waccExplanationCn.includes('统一 9%'));
  assert.equal(val.computeAnnuityFactor(0, 15), 15, 'V04 r=0 annuity factor limit equals n');
  const rowsTax100 = val.computeCompanyValuationRows(demoNorm, {
    ...legacyUniformParams,
    effectiveTaxRatePct: 100,
  });
  const zijinTax100 = rowsTax100.find((r) => r.profile.companyGroup === '紫金矿业');
  assert.equal(zijinTax100.canCalculate, false, 'V04 tax=100% must fail cleanly without NaN');
  assert.equal(zijinTax100.impliedGoldUsdOz, null);

  // Negative EV test (net cash > market cap — reconcile marketCapUsdM properly with sharePrice*shares/fx!)
  const negEvSnap = {
    ...demoSnap,
    equities: demoSnap.equities.map((q) => {
      if (q.companyGroup !== '集海资源') return q;
      const fxHkd = demoSnap.fx.USDHKD;
      const mcap = (q.sharePrice * q.sharesM) / fxHkd;
      const netDebt = -(mcap + 40);
      return { ...q, marketCapUsdM: Number(mcap.toFixed(2)), netDebtUsdM: Number(netDebt.toFixed(2)), evUsdM: -40 };
    }),
  };
  const negNorm = mq.normalizeMarketSnapshot(negEvSnap, {
    isDemoMode: true,
    nowMs: Date.parse(demoSnap.snapshotAtUtc),
  });
  const negRows = val.computeCompanyValuationRows(negNorm, legacyUniformParams);
  const jihaiNeg = negRows.find((r) => r.profile.companyGroup === '集海资源');
  assert(Math.abs(jihaiNeg.evTotalUsdM - -40) < 0.1, `V04 negative EV expected -40, got ${jihaiNeg.evTotalUsdM}`);
  assert.equal(jihaiNeg.canCalculate, false);
  assert.equal(jihaiNeg.impliedGoldUsdOz, null);
  assert(jihaiNeg.calculationErrors.includes('non_positive_ev'));

  // A/H engine must NOT use fake 1500M USD cap for excluded Yulong
  const ahRows = ah.computeAhGoldEarningsRows(demoNorm, {
    quarterGoldRmbG: 795,
    benchmarkGoldRmbG: 740,
    quarterVolumeWeightPct: 25,
    costInflationPct: 0,
    nonGoldMultiplier: 1,
    use2025RunRate: false,
  });
  const ahYulong = ahRows.find((r) => r.profile.companyGroup === '玉龙股份');
  assert.equal(ahYulong.canValue, false);
  assert.equal(ahYulong.marketCapRmbB, null);
  assert.equal(ahYulong.dynamicPe, null);
  assert.equal(ahYulong.canForecastEarnings, true);

  // ==================== V06: Copper smelter TC/RC unit conservation + Cu-Au EV allocation check ====================
  const smelter = cu.computeCopperSmelterEconomics({
    tcUsdPerDmt: 6,
    rcCentsPerLb: 0.6,
    concentrateGradePct: 26,
    payableRecoveryPct: 96.5,
    sulfuricAcidRmbPerTon: 480,
    acidYieldTonPerTonCu: 3.5,
    freeMetalRmbPerTonCu: 1180,
    smeltOpCostRmbPerTonCu: 2520,
    cnyPerUsd: 7.0,
  });
  assert(smelter && Math.abs(smelter.dmtConcPerTonCu - 1 / (0.26 * 0.965)) < 1e-6);
  assert(Math.abs(smelter.rcRevenueUsdPerTonCu - 0.006 * 2204.62262) < 1e-6);
  assert.equal(smelter.acidRevenueRmbPerTonCu, 480 * 3.5);
  // Multi-metal producer (紫金矿业) must NOT allocate 100% EV to gold alone
  assert(zijinDef.goldPurityPct < 50 && zijinDef.evGoldUsdM < zijinDef.evTotalUsdM * 0.5, 'V06 multi-metal EV purity split');

  // ==================== Buy-side reverse output & sequential attribution ====================
  const revValid = val.solveRequiredAnnualOutputTonnes({
    targetGoldUsdOz: 3699.4,
    corpAiscUsdOz: zijinDef.corpAiscUsdOz,
    evGoldUsdM: zijinDef.evGoldUsdM,
    reserveLifeYears: zijinDef.reserveLifeYears,
    appliedWaccPct: zijinDef.appliedWaccPct,
    effectiveTaxRatePct: 28,
    corporateOverheadPct: 7,
    currentTonnesPerYear: zijinDef.corpMinedTonnes,
  });
  assert.equal(revValid.valid, true);
  assert(revValid.requiredTonnesPerYear > zijinDef.corpMinedTonnes);

  const attr = val.computeSequentialAttribution({
    row: zijinDef,
    targetWaccPct: 9,
    targetGaPct: 0,
    targetLifeYears: 20,
    effectiveTaxRatePct: 28,
  });
  assert(attr && attr.steps.length === 3);
  const sumSteps = attr.steps.reduce((s, x) => s + x.deltaUsdOz, 0);
  assert(Math.abs(sumSteps - attr.totalDeltaUsdOz) < 1e-6);

  // ==================== A01 (Round 2 Must-Fix 2): Deduplication, Missing != 0, Period Filter & Same-Owner Dedup ====================
  const a01 = acc.aggregateDeduplicatedSupply([
    { assetId: 'mine-x', period: 'FY2024', asset100OutputTonnes: 10, ownerId: 'owner-a', economicPct: 70, disclosedConsolidatedTonnes: 10 },
    { assetId: 'mine-x', period: 'FY2024', asset100OutputTonnes: 10, ownerId: 'owner-b', economicPct: 30, disclosedConsolidatedTonnes: null },
    // Duplicate same-owner row MUST NOT double-count physical OR owner-a equity output!
    { assetId: 'mine-x', period: 'FY2024', asset100OutputTonnes: 10, ownerId: 'owner-a', economicPct: 70, disclosedConsolidatedTonnes: 10 },
  ]);
  assert.equal(a01.globalDeduplicatedTonnes, 10, 'A01 physical dedup');
  assert.equal(a01.byOwner['owner-a'].equityOutputTonnes, 7, 'A01 duplicate same-owner row must NOT double equity');
  assert.equal(a01.byOwner['owner-b'].equityOutputTonnes, 3);
  assert.equal(a01.byOwner['owner-a'].disclosedConsolidatedTonnes, 10);
  assert.equal(a01.byOwner['owner-b'].disclosedConsolidatedTonnes, null);
  assert(a01.duplicateWarnings.length >= 1, 'A01 duplicate same-owner row must emit warning');

  // Missing output must stay null (NEVER 0.00 t!) and stay strictly separate from explicit reported_zero
  const a01Missing = acc.aggregateDeduplicatedSupply([
    { assetId: 'mine-null', period: 'FY2024', asset100OutputTonnes: null, outputStatus: 'missing', ownerId: 'owner-m', economicPct: 100, disclosedConsolidatedTonnes: null },
  ]);
  assert.equal(a01Missing.globalDeduplicatedTonnes, null, 'Must-Fix 2: all-missing summary must be null, NEVER 0');
  assert.equal(a01Missing.byOwner['owner-m'].equityOutputTonnes, null, 'Must-Fix 2: missing owner equity must be null, NEVER 0');
  assert.equal(a01Missing.missingOutputAssetCount, 1);
  assert.equal(a01Missing.explicitZeroAssetCount, 0);

  const a01ExplicitZero = acc.aggregateDeduplicatedSupply([
    { assetId: 'mine-zero', period: 'FY2024', asset100OutputTonnes: 0, outputStatus: 'reported_zero', ownerId: 'owner-z', economicPct: 50, disclosedConsolidatedTonnes: null },
  ]);
  assert.equal(a01ExplicitZero.globalDeduplicatedTonnes, 0);
  assert.equal(a01ExplicitZero.explicitZeroAssetCount, 1);
  assert.equal(a01ExplicitZero.byOwner['owner-z'].equityOutputTonnes, 0);

  // Period filtering: 2025-04-16 Akyem must NOT enter FY2024
  assert.equal(acc.isOwnershipActiveInPeriod('2025-04-16', null, 'FY2024'), false);
  assert.equal(acc.isOwnershipActiveInPeriod('2025-04-16', null, 'FY2025'), true);
  assert.equal(acc.isOwnershipActiveInPeriod('2012-08-01', null, 'FY2024'), true);

  // Real FY2024 JV deduplication check on Pueblo Viejo + Kibali from GOLD_MINES
  const pvMine = GOLD_MINES.find((m) => m.id === 'pueblo-viejo');
  const kibaliMine = GOLD_MINES.find((m) => m.id === 'kibali');
  assert(pvMine?.outputTonnes && kibaliMine?.outputTonnes);
  const realJvDedup = acc.aggregateDeduplicatedSupply([
    { assetId: 'asset:pueblo-viejo-gold', period: 'FY2024', asset100OutputTonnes: pvMine.outputTonnes, ownerId: 'Barrick Gold', economicPct: 60, disclosedConsolidatedTonnes: null },
    { assetId: 'asset:pueblo-viejo-gold', period: 'FY2024', asset100OutputTonnes: pvMine.outputTonnes, ownerId: 'Newmont', economicPct: 40, disclosedConsolidatedTonnes: null },
    { assetId: 'asset:kibali-gold', period: 'FY2024', asset100OutputTonnes: kibaliMine.outputTonnes, ownerId: 'Barrick Gold', economicPct: 45, disclosedConsolidatedTonnes: null },
    { assetId: 'asset:kibali-gold', period: 'FY2024', asset100OutputTonnes: kibaliMine.outputTonnes, ownerId: 'AngloGold Ashanti', economicPct: 45, disclosedConsolidatedTonnes: null },
  ]);
  assert(Math.abs(realJvDedup.globalDeduplicatedTonnes - (pvMine.outputTonnes + kibaliMine.outputTonnes)) < 1e-6);
  assert(Math.abs(realJvDedup.naiveUndeduplicatedTonnes - 2 * (pvMine.outputTonnes + kibaliMine.outputTonnes)) < 1e-6);
  assert(Math.abs(realJvDedup.byOwner['Newmont'].equityOutputTonnes - pvMine.outputTonnes * 0.4) < 1e-6);
  assert.equal(realJvDedup.physicalAssets.length, 2, 'physicalAssets has strictly 1 row per physical asset');
  const kibaliRow = realJvDedup.physicalAssets.find((p) => p.assetId === 'asset:kibali-gold');
  assert.equal(kibaliRow?.coveredEconomicPct, 90);
  assert.equal(kibaliRow?.uncoveredMinorityPct, 10, 'Kibali 10% DRC SOKIMO minority explicitly surfaced');

  // Round 3 Fix 6: Mid-year acquisition (July 1 closing) & Mid-year ownership step-up (50% H1 -> 70% H2)
  const midYearAcq = acc.aggregateDeduplicatedSupply([
    {
      assetId: 'asset:july-acq',
      period: 'FY2025',
      asset100OutputTonnes: 36.5, // 0.1 t/day in 365-day year
      ownershipStartDate: '2025-07-01',
      ownershipEndDate: '2025-12-31', // 184 days -> 18.4 t @ 100%
      ownerId: 'buyer-a',
      economicPct: 100,
      disclosedConsolidatedTonnes: null,
    },
  ]);
  assert.equal(midYearAcq.duplicateWarnings.length, 0);
  assert(Math.abs(midYearAcq.globalDeduplicatedTonnes - 36.5) < 1e-6);
  assert(Math.abs(midYearAcq.byOwner['buyer-a'].equityOutputTonnes - 18.4) < 1e-6, 'July 1 acquisition day-prorated to 184/365');
  assert.equal(midYearAcq.byOwner['buyer-a'].hasDayProratedSegments, true);

  const midYearStepUp = acc.aggregateDeduplicatedSupply([
    {
      assetId: 'asset:step-up',
      period: 'FY2025',
      asset100OutputTonnes: 36.5,
      ownershipStartDate: '2025-01-01',
      ownershipEndDate: '2025-06-30', // 181 days -> 18.1 t @ 50% = 9.05 t
      ownerId: 'owner-s',
      economicPct: 50,
      disclosedConsolidatedTonnes: null,
    },
    {
      assetId: 'asset:step-up',
      period: 'FY2025',
      asset100OutputTonnes: 36.5,
      ownershipStartDate: '2025-07-01',
      ownershipEndDate: '2025-12-31', // 184 days -> 18.4 t @ 70% = 12.88 t
      ownerId: 'owner-s',
      economicPct: 70,
      disclosedConsolidatedTonnes: null,
    },
  ]);
  assert.equal(midYearStepUp.duplicateWarnings.length, 0, 'Disjoint mid-year step-up segments MUST NOT be rejected as duplicates');
  assert(Math.abs(midYearStepUp.globalDeduplicatedTonnes - 36.5) < 1e-6, 'Physical asset still counted once');
  assert(Math.abs(midYearStepUp.byOwner['owner-s'].equityOutputTonnes - (9.05 + 12.88)) < 1e-6, 'Expected 21.93 t weighted equity');
  assert.equal(midYearStepUp.byOwner['owner-s'].assetCount, 1, 'Same physical asset across two segments counts as 1 unique asset');

  // Exact subPeriodOutputTonnes overrides day-proration cleanly
  const exactSubPeriod = acc.aggregateDeduplicatedSupply([
    {
      assetId: 'asset:exact-sub',
      period: 'FY2025',
      asset100OutputTonnes: 20,
      subPeriodOutputTonnes: 11.5,
      ownershipStartDate: '2025-07-01',
      ownershipEndDate: '2025-12-31',
      ownerId: 'owner-e',
      economicPct: 80,
      disclosedConsolidatedTonnes: null,
    },
  ]);
  assert(Math.abs(exactSubPeriod.byOwner['owner-e'].equityOutputTonnes - 11.5 * 0.8) < 1e-6);
  assert.equal(exactSubPeriod.byOwner['owner-e'].hasDayProratedSegments, false);
  assert.equal(exactSubPeriod.segments[0].calculationMethod, 'exact_subperiod_output');

  // ==================== Round 4 Fix 2 & Fix 3: Unified Segment CSV + Time-Sliced Sweep-Line Ownership ====================
  const parseCsvRows = (csvText) => {
    const parseLine = (line) => {
      const cells = [];
      let cur = '';
      let q = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q;
        } else if (ch === ',' && !q) {
          cells.push(cur); cur = '';
        } else cur += ch;
      }
      cells.push(cur);
      return cells;
    };
    const lines = csvText.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
    const hdr = parseLine(lines[0]);
    return lines.slice(1).map((ln) => {
      const cols = parseLine(ln);
      return Object.fromEntries(hdr.map((h, i) => [h, cols[i] ?? '']));
    });
  };

  // R4-2: Exact mid-year acquisition CSV parity (Pueblo Viejo 18.2266374048 t, 2024-07-01..null, 40% -> 3.6652 t, NEVER 7.2907 t!)
  const r4MidYear = acc.aggregateDeduplicatedSupply([
    {
      assetId: 'asset:pueblo-viejo-gold',
      assetNameCn: '普韦布洛维耶霍金矿 (Pueblo Viejo)',
      period: 'FY2024',
      asset100OutputTonnes: 18.2266374048,
      ownershipStartDate: '2024-07-01',
      ownershipEndDate: null,
      outputStatus: 'reported_positive',
      ownerId: '测试股东',
      economicPct: 40,
      disclosedConsolidatedTonnes: null,
      sourceRef: 'newmont-2024-10k',
    },
  ]);
  const expectedMidEq = (18.2266374048 * 0.4 * 184) / 366;
  assert(Math.abs(r4MidYear.byOwner['测试股东'].equityOutputTonnes - expectedMidEq) < 1e-12);
  assert.equal(r4MidYear.segments.length, 1);
  assert.equal(r4MidYear.segments[0].activeDays, 184);
  assert.equal(r4MidYear.segments[0].periodTotalDays, 366);
  assert.equal(r4MidYear.segments[0].calculationMethod, 'day_prorated_approx');
  const r4MidCsvRows = parseCsvRows(acc.buildOwnerEquitySegmentsCsv(r4MidYear));
  assert.equal(r4MidCsvRows.length, 1);
  assert.equal(r4MidCsvRows[0]['持股生效起日'], '2024-07-01');
  assert.equal(r4MidCsvRows[0]['持股生效止日'], '2024-12-31');
  assert.equal(r4MidCsvRows[0]['有效天数'], '184');
  assert.equal(r4MidCsvRows[0]['期间总天数'], '366');
  assert.equal(r4MidCsvRows[0]['按权益折算产量(t)'], '3.6652', 'CSV must match prorated 3.6652 t, NEVER naive 7.2907 t');
  assert(Math.abs(Number(r4MidCsvRows[0]['未舍入权益产量(t)']) - r4MidYear.byOwner['测试股东'].equityOutputTonnes) < 1e-12);
  assert(r4MidCsvRows[0]['计算方法'].includes('day_prorated_approx'));

  // R4-3A: Seamless mid-year 100% transfer (A H1 100%, B H2 100%) -> covered=100%, peak=100%, ZERO false 200% warning!
  const r4Transfer = acc.aggregateDeduplicatedSupply([
    { assetId: 'A', assetNameCn: 'A', period: 'FY2024', asset100OutputTonnes: 10, ownershipStartDate: '2024-01-01', ownershipEndDate: '2024-06-30', outputStatus: 'reported_positive', ownerId: '甲', economicPct: 100, disclosedConsolidatedTonnes: null },
    { assetId: 'A', assetNameCn: 'A', period: 'FY2024', asset100OutputTonnes: 10, ownershipStartDate: '2024-07-01', ownershipEndDate: null, outputStatus: 'reported_positive', ownerId: '乙', economicPct: 100, disclosedConsolidatedTonnes: null },
  ]);
  assert(Math.abs(r4Transfer.byOwner['甲'].equityOutputTonnes - (10 * 182) / 366) < 1e-12);
  assert(Math.abs(r4Transfer.byOwner['乙'].equityOutputTonnes - (10 * 184) / 366) < 1e-12);
  assert.equal(r4Transfer.physicalAssets[0].coveredEconomicPct, 100, 'Seamless transfer weighted coverage is 100%, NEVER 200%');
  assert.equal(r4Transfer.physicalAssets[0].periodEndCoveredEconomicPct, 100);
  assert.equal(r4Transfer.physicalAssets[0].peakCoveredEconomicPct, 100);
  assert.equal(r4Transfer.physicalAssets[0].uncoveredMinorityPct, 0);
  assert.equal(r4Transfer.physicalAssets[0].hasOwnershipGap, false);
  assert.equal(r4Transfer.physicalAssets[0].gapDays, 0);
  assert.equal(r4Transfer.duplicateWarnings.length, 0, `Seamless transfer must emit ZERO warnings, got: ${r4Transfer.duplicateWarnings}`);

  // R4-3B: True simultaneous overlap > 100% (A 60% Jan-Jul, B 60% Jun-Dec -> Jun-Jul simultaneous 120%!) -> MUST warn!
  const r4TrueOverlap = acc.aggregateDeduplicatedSupply([
    { assetId: 'B', assetNameCn: 'B', period: 'FY2024', asset100OutputTonnes: 10, ownershipStartDate: '2024-01-01', ownershipEndDate: '2024-07-31', outputStatus: 'reported_positive', ownerId: '甲', economicPct: 60, disclosedConsolidatedTonnes: null },
    { assetId: 'B', assetNameCn: 'B', period: 'FY2024', asset100OutputTonnes: 10, ownershipStartDate: '2024-06-01', ownershipEndDate: '2024-12-31', outputStatus: 'reported_positive', ownerId: '乙', economicPct: 60, disclosedConsolidatedTonnes: null },
  ]);
  assert.equal(r4TrueOverlap.physicalAssets[0].peakCoveredEconomicPct, 120);
  assert.equal(r4TrueOverlap.physicalAssets[0].periodEndCoveredEconomicPct, 60);
  assert.equal(r4TrueOverlap.physicalAssets[0].uncoveredMinorityPct, null);
  assert(r4TrueOverlap.duplicateWarnings.some((w) => w.includes('2024-06-01~2024-07-31') && w.includes('120.0%')), 'True overlap >100% must emit dated warning');

  // R4-3C: Ownership gap (A Jan-May 100%, June 30d gap, B Jul-Dec 100%)
  const r4Gap = acc.aggregateDeduplicatedSupply([
    { assetId: 'C', assetNameCn: 'C', period: 'FY2024', asset100OutputTonnes: 10, ownershipStartDate: '2024-01-01', ownershipEndDate: '2024-05-31', outputStatus: 'reported_positive', ownerId: '甲', economicPct: 100, disclosedConsolidatedTonnes: null },
    { assetId: 'C', assetNameCn: 'C', period: 'FY2024', asset100OutputTonnes: 10, ownershipStartDate: '2024-07-01', ownershipEndDate: '2024-12-31', outputStatus: 'reported_positive', ownerId: '乙', economicPct: 100, disclosedConsolidatedTonnes: null },
  ]);
  assert.equal(r4Gap.physicalAssets[0].hasOwnershipGap, true);
  assert.equal(r4Gap.physicalAssets[0].gapDays, 30);
  assert.equal(r4Gap.physicalAssets[0].peakCoveredEconomicPct, 100);
  assert.equal(r4Gap.physicalAssets[0].periodEndCoveredEconomicPct, 100);
  assert.equal(r4Gap.physicalAssets[0].periodWeightedCoveredEconomicPct, Number(((336 / 366) * 100).toFixed(2)));
  assert.equal(r4Gap.duplicateWarnings.length, 0);

  // R4-3D: Same-owner step-up sweep-line check + CSV reconciliation
  assert.equal(midYearStepUp.physicalAssets[0].peakCoveredEconomicPct, 70);
  assert.equal(midYearStepUp.physicalAssets[0].periodEndCoveredEconomicPct, 70);
  assert.equal(midYearStepUp.physicalAssets[0].periodWeightedCoveredEconomicPct, Number((((50 * 181 + 70 * 184) / 365)).toFixed(2)));
  const stepCsvRows = parseCsvRows(acc.buildOwnerEquitySegmentsCsv(midYearStepUp));
  assert.equal(stepCsvRows.length, 2);
  const stepCsvSum = stepCsvRows.reduce((s, r) => s + Number(r['未舍入权益产量(t)']), 0);
  assert(Math.abs(stepCsvSum - midYearStepUp.byOwner['owner-s'].equityOutputTonnes) < 1e-12);

  // R4-3E: Conflicting output disclosure & same-owner overlapping conflicting pct
  const r4Conflict = acc.aggregateDeduplicatedSupply([
    { assetId: 'D', assetNameCn: 'D', period: 'FY2024', asset100OutputTonnes: 10, ownershipStartDate: '2024-01-01', ownershipEndDate: '2024-12-31', outputStatus: 'reported_positive', ownerId: '甲', economicPct: 40, disclosedConsolidatedTonnes: null },
    { assetId: 'D', assetNameCn: 'D', period: 'FY2024', asset100OutputTonnes: 10, ownershipStartDate: '2024-06-01', ownershipEndDate: '2024-12-31', outputStatus: 'reported_positive', ownerId: '甲', economicPct: 50, disclosedConsolidatedTonnes: null },
    { assetId: 'D', assetNameCn: 'D', period: 'FY2024', asset100OutputTonnes: 12, ownershipStartDate: '2024-01-01', ownershipEndDate: '2024-12-31', outputStatus: 'reported_positive', ownerId: '乙', economicPct: 40, disclosedConsolidatedTonnes: null },
  ]);
  assert(r4Conflict.duplicateWarnings.some((w) => w.includes('经济权益冲突 40% vs 50%')), 'Conflicting same-owner pct overlap must warn');
  assert(r4Conflict.duplicateWarnings.some((w) => w.includes('不一致的 100% 产量披露（10 vs 12）')), 'Conflicting 100% output disclosure must warn');
  assert.equal(r4Conflict.physicalAssets[0].peakCoveredEconomicPct, 80);

  const a02 = acc.computeExpansionMetalTonnes({
    oldLineThroughputTonnes: 120_000,
    newLineThroughputTonnes: 250_000,
    gradeGramsPerTonne: 2.23,
    gradeAlreadyDiluted: false,
    dilutionPct: 15.6,
    recoveryPct: 83,
  });
  assert.equal(a02.netIncrementalOreTonnes, 130_000);
  assert(Math.abs(a02.incrementalMetalTonnes - 0.203099124) < 1e-4);
  const a02Already = acc.computeExpansionMetalTonnes({
    oldLineThroughputTonnes: 120_000,
    newLineThroughputTonnes: 250_000,
    gradeGramsPerTonne: a02.effectiveHeadGradeGt,
    gradeAlreadyDiluted: true,
    dilutionPct: 15.6,
    recoveryPct: 83,
  });
  assert(Math.abs(a02Already.incrementalMetalTonnes - a02.incrementalMetalTonnes) < 1e-12);

  const a03 = acc.computeProratedEquityOutputForYear({
    annualized100OutputTonnes: 365,
    year: 2025,
    outages: [
      { startDate: '2024-12-25', endDate: '2025-01-10' },
      { startDate: '2025-01-05', endDate: '2025-01-15' },
    ],
    ownershipSegments: [
      { startDate: '2025-01-01', endDate: '2025-06-30', economicPct: 50 },
      { startDate: '2025-07-01', endDate: '2025-12-31', economicPct: 100 },
    ],
  });
  assert.equal(a03.outageDays, 15);
  assert.equal(a03.operatingDays, 350);
  assert(Math.abs(a03.effectiveEquityOutputTonnes - 267) < 1e-9);

  const mineWithReservesNoResources = GOLD_MINES.find(
    (m) => m.reservesTonnes !== null && m.reservesTonnes > 0 && (m.resourcesTonnes === null || m.resourcesTonnes === undefined)
  );
  const spec = enrich.getEnrichedMineSpecs(mineWithReservesNoResources);
  assert.equal(spec.disclosedResourcesTonnes, null);
  assert.equal(spec.isResourcesEstimated, true);

  const vp = acc.computeVolumePriceBridge({
    oldVolume: 100,
    newVolume: 120,
    oldPrice: 2000,
    newPrice: 2500,
  });
  assert.equal(vp.priceEffect + vp.volumeEffect + vp.mixInteractionEffect, vp.revenueDelta);

  const csv = acc.serializeCsvWithBom(
    ['公司', '偏离%', '备注'],
    [
      ['紫金矿业', -4.2, '=HYPERLINK("http://bad")'],
      ['测试"引号",换行\n行2', 18.1, '+SUM(A1:A2)'],
    ]
  );
  assert(csv.startsWith('\uFEFF'));
  assert(csv.includes('紫金矿业,-4.2,"\'=HYPERLINK(""http://bad"")"'));
  assert(csv.includes('"测试""引号"",换行\n行2",18.1,\'+SUM(A1:A2)'));

  console.log(
    `PASS verify_valuation (V01-V06, A01-A04, P0-2/P0-3, M5/U06): Newmont default=${nemDefault.impliedGoldUsdOz}, Barrick=${barrickDefault.impliedGoldUsdOz}, Kinross=${kinrossDefault.impliedGoldUsdOz}, Evolution=${evoDefault.impliedGoldUsdOz}, Chifeng H-share delta=+${chifengDeltaUsdOz} USD/oz.`
  );
} finally {
  await server.close();
}
