/**
 * Asset Accounting, Deduplication, Ore-to-Metal, Outage Interval Merging,
 * Sell-Side Volume-Price Bridge & Safe CSV Serialization (M3 & M5).
 */

/* ============================================================================
   1. Global Supply Deduplication & Ownership Accounting (A01 & Round 2 Must-Fix 2)
   ============================================================================ */

export type AssetOutputStatus =
  | 'reported_positive'
  | 'reported_zero'
  | 'missing'
  | 'pending_closing';

export interface AssetProductionDisclosure {
  assetId: string;
  assetNameCn?: string;
  period: string;
  /** Physical 100%-basis full-period production of the asset (tonnes), strictly null when missing! */
  asset100OutputTonnes: number | null;
  /** Optional exact sub-period 100% production (tonnes) when filing discloses exact sub-period output */
  subPeriodOutputTonnes?: number | null;
  /** Optional ownership start date within/before period (YYYY-MM-DD, inclusive) for mid-year acquisition/step-up */
  ownershipStartDate?: string | null;
  /** Optional ownership end date (YYYY-MM-DD, inclusive) or null if open-ended */
  ownershipEndDate?: string | null;
  /** Explicit output disclosure status (distinguishes missing vs explicit zero vs pending closing) */
  outputStatus?: AssetOutputStatus;
  ownerId: string;
  economicPct: number;
  /** Disclosed consolidated output booked by this owner (strictly from filing, NEVER inferred from equityPct) */
  disclosedConsolidatedTonnes: number | null;
  /** Optional exact primary filing figure before display rounding (e.g. '686,417 oz') */
  exactFilingFigure?: string | null;
  sourceRef?: string;
}

export type SegmentCalculationMethod =
  | 'exact_subperiod_output'
  | 'full_period_exact'
  | 'day_prorated_approx'
  | 'missing_output'
  | 'pending_closing';

export interface AssetEquitySegmentRow {
  period: string;
  assetId: string;
  assetNameCn: string;
  ownerId: string;
  ownershipStartDate: string | null;
  ownershipEndDate: string | null;
  effectiveStartDate: string | null;
  effectiveEndDate: string | null;
  activeDays: number | null;
  periodTotalDays: number | null;
  economicPct: number;
  outputStatus: AssetOutputStatus;
  /** Original 100% full-period asset output (tonnes, strictly null if missing; non-summable across owners) */
  rawAsset100OutputTonnes: number | null;
  /** Effective 100% output for THIS segment (exact sub-period output if disclosed, else day-prorated) */
  segment100OutputTonnes: number | null;
  /** Unrounded attributable equity output for THIS segment (single source of truth for UI & CSV!) */
  equityOutputTonnesUnrounded: number | null;
  calculationMethod: SegmentCalculationMethod;
  isDayProrated: boolean;
  disclosedConsolidatedTonnes: number | null;
  exactFilingFigure: string | null;
  sourceRef: string | null;
}

export interface OwnershipTimeSlice {
  startDate: string;
  endDate: string;
  days: number;
  totalEconomicPct: number;
  owners: { ownerId: string; economicPct: number }[];
}

export interface PhysicalAssetDedupRow {
  assetId: string;
  assetNameCn: string;
  period: string;
  outputStatus: AssetOutputStatus;
  asset100OutputTonnes: number | null;
  /** Period-weighted covered economic ownership (%) across calendar days in the period */
  coveredEconomicPct: number;
  /** Explicit alias for period-weighted covered economic ownership (%) */
  periodWeightedCoveredEconomicPct: number;
  /** Covered economic ownership (%) effective at period end (e.g. Dec 31) */
  periodEndCoveredEconomicPct: number;
  /** Peak simultaneous covered economic ownership (%) across all time slices (used for >100% check!) */
  peakCoveredEconomicPct: number;
  /** Period-weighted uncovered minority/gap (%) when peak <= 100%, else null */
  uncoveredMinorityPct: number | null;
  hasOwnershipGap: boolean;
  gapDays: number;
  ownershipSlices: OwnershipTimeSlice[];
  ownersSummary: string;
  exactFilingFigure: string | null;
}

export interface OwnerSupplySummary {
  /** Attributable equity output (tonnes), strictly null when owner has zero valid-output assets! */
  equityOutputTonnes: number | null;
  disclosedConsolidatedTonnes: number | null;
  /** Backward-compatible total linked unique assets for this owner in period */
  assetCount: number;
  validOutputAssetCount: number;
  explicitZeroAssetCount: number;
  missingOutputAssetCount: number;
  pendingClosingCount: number;
  hasDayProratedSegments: boolean;
}

export interface DeduplicatedSupplySummary {
  /** Global deduplicated physical output across valid-output assets, strictly null when no valid output exists! */
  globalDeduplicatedTonnes: number | null;
  /** Naive sum before asset deduplication (diagnostic comparison only) */
  naiveUndeduplicatedTonnes: number | null;
  totalLinkedRecords: number;
  uniquePhysicalAssetCount: number;
  validOutputAssetCount: number;
  explicitZeroAssetCount: number;
  missingOutputAssetCount: number;
  pendingClosingCount: number;
  /** One-row-per-physical-asset table (safe to sum directly in Excel!) */
  physicalAssets: PhysicalAssetDedupRow[];
  /** Canonical per-segment equity calculation results (consumed directly by BOTH UI and owner-detail CSV!) */
  segments: AssetEquitySegmentRow[];
  byOwner: Record<string, OwnerSupplySummary>;
  duplicateWarnings: string[];
}

export const SEGMENT_CALC_METHOD_LABELS: Record<SegmentCalculationMethod, string> = {
  exact_subperiod_output: '同期间实报产量(exact_subperiod_output)',
  full_period_exact: '全期实报产量(full_period_exact)',
  day_prorated_approx: '按在持天数近似分摊(day_prorated_approx)',
  missing_output: '产量缺失(missing_output)',
  pending_closing: '待交割(pending_closing)',
};

/**
 * Checks whether an ownership interval [validFrom, validTo] overlaps a reporting period
 * (e.g. 'FY2024' -> 2024-01-01..2024-12-31, or '2025' -> 2025-01-01..2025-12-31).
 */
export function isOwnershipActiveInPeriod(
  validFrom: string,
  validTo: string | null,
  period: string
): boolean {
  const match = period.match(/(?:^|[^0-9])(19\d{2}|20\d{2})(?:[^0-9]|$)/);
  if (!match) return true;
  const yr = match[1];
  const periodStart = `${yr}-01-01`;
  const periodEnd = `${yr}-12-31`;
  const start = validFrom.slice(0, 10);
  const end = validTo ? validTo.slice(0, 10) : '9999-12-31';
  return start <= periodEnd && end >= periodStart;
}

function inferOutputStatus(rec: AssetProductionDisclosure): AssetOutputStatus {
  if (rec.outputStatus) return rec.outputStatus;
  if (rec.asset100OutputTonnes === null || !Number.isFinite(rec.asset100OutputTonnes)) {
    return 'missing';
  }
  return rec.asset100OutputTonnes === 0 ? 'reported_zero' : 'reported_positive';
}

function parsePeriodYearBounds(period: string): {
  year: number;
  startMs: number;
  endMs: number;
  totalDays: number;
} | null {
  const match = period.match(/(?:^|[^0-9])(19\d{2}|20\d{2})(?:[^0-9]|$)/);
  if (!match) return null;
  const year = Number(match[1]);
  const startMs = Date.UTC(year, 0, 1);
  const endMs = Date.UTC(year, 11, 31);
  const totalDays = Math.round((endMs - startMs) / MS_PER_DAY) + 1;
  return { year, startMs, endMs, totalDays };
}

function parseIsoDayUtc(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function formatUtcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Deduplicates physical global supply by (assetId, period) while supporting:
 * 1) NEVER converting `null` / missing output into `0`!
 * 2) Unified per-segment calculation (`segments[]`) consumed directly by BOTH UI and CSV export:
 *    prefers exact `subPeriodOutputTonnes` when disclosed, otherwise day-prorates across active days.
 * 3) Overlapping/identical `(assetId, period, ownerId)` submissions: deduplicates and emits `duplicateWarnings`.
 * 4) Sweep-line interval partitioning across ownership change dates:
 *    distinguishes period-end, period-weighted, and peak simultaneous ownership; ONLY alerts >100% on true time overlap!
 */
export function aggregateDeduplicatedSupply(
  records: AssetProductionDisclosure[]
): DeduplicatedSupplySummary {
  const seenAssets = new Map<
    string,
    {
      assetId: string;
      assetNameCn: string;
      period: string;
      bounds: ReturnType<typeof parsePeriodYearBounds>;
      status: AssetOutputStatus;
      outputTonnes: number | null;
      exactFilingFigure: string | null;
      ownershipIntervals: {
        ownerId: string;
        economicPct: number;
        startDayIdx: number;
        endDayIdxExcl: number;
      }[];
    }
  >();
  // Track per (assetId, period, ownerId) active intervals to distinguish disjoint mid-year segments vs overlapping duplicates!
  const seenOwnerIntervals = new Map<
    string,
    { startMs: number; endMs: number; economicPct: number }[]
  >();
  const seenOwnerAssets = new Map<string, Set<string>>();
  const duplicateWarnings: string[] = [];
  const byOwner: Record<string, OwnerSupplySummary> = {};
  const segments: AssetEquitySegmentRow[] = [];
  let naiveSum = 0;
  let hasAnyNaive = false;
  let totalLinkedRecords = 0;

  for (const rec of records) {
    const assetKey = `${rec.assetId}::${rec.period}`;
    const ownerAssetKey = `${assetKey}::${rec.ownerId}`;
    const status = inferOutputStatus(rec);
    const validNum =
      (status === 'reported_positive' || status === 'reported_zero') &&
      typeof rec.asset100OutputTonnes === 'number' &&
      Number.isFinite(rec.asset100OutputTonnes) &&
      rec.asset100OutputTonnes >= 0
        ? rec.asset100OutputTonnes
        : null;
    const hasExactSubPeriod =
      typeof rec.subPeriodOutputTonnes === 'number' &&
      Number.isFinite(rec.subPeriodOutputTonnes) &&
      rec.subPeriodOutputTonnes >= 0;

    const bounds = parsePeriodYearBounds(rec.period);
    let segStartMs = bounds ? bounds.startMs : 0;
    let segEndMs = bounds ? bounds.endMs : 0;
    let activeDays: number | null = bounds ? bounds.totalDays : null;
    let periodTotalDays: number | null = bounds ? bounds.totalDays : null;
    let dayFraction = 1;
    let isDayProrated = false;

    if (bounds && (rec.ownershipStartDate || rec.ownershipEndDate)) {
      const rawStart = rec.ownershipStartDate
        ? parseIsoDayUtc(rec.ownershipStartDate)
        : bounds.startMs;
      const rawEnd = rec.ownershipEndDate
        ? parseIsoDayUtc(rec.ownershipEndDate)
        : bounds.endMs;
      segStartMs = Math.max(bounds.startMs, rawStart);
      segEndMs = Math.min(bounds.endMs, rawEnd);
      if (segStartMs > segEndMs) {
        // Ownership segment falls entirely outside this reporting period -> skip cleanly!
        continue;
      }
      activeDays = Math.round((segEndMs - segStartMs) / MS_PER_DAY) + 1;
      dayFraction = activeDays / bounds.totalDays;
      isDayProrated = activeDays < bounds.totalDays && !hasExactSubPeriod;
    }

    // Check overlap against existing intervals for the same (assetId, period, ownerId)
    const prevIntervals = seenOwnerIntervals.get(ownerAssetKey) ?? [];
    const overlappingPrev = prevIntervals.find(
      (iv) => segStartMs <= iv.endMs && segEndMs >= iv.startMs
    );
    if (overlappingPrev) {
      const pctConflict =
        Math.abs(overlappingPrev.economicPct - rec.economicPct) > 1e-6
          ? `（且经济权益冲突 ${overlappingPrev.economicPct}% vs ${rec.economicPct}%）`
          : '';
      duplicateWarnings.push(
        `同一股东 ${rec.ownerId} 在 ${assetKey} 存在重叠或重复披露记录${pctConflict}，已自动去重（物理产量与权益产量均不重复累计）`
      );
      continue;
    }
    prevIntervals.push({ startMs: segStartMs, endMs: segEndMs, economicPct: rec.economicPct });
    seenOwnerIntervals.set(ownerAssetKey, prevIntervals);
    totalLinkedRecords += 1;

    if (validNum !== null) {
      naiveSum += validNum;
      hasAnyNaive = true;
    }

    let assetEntry = seenAssets.get(assetKey);
    if (!assetEntry) {
      assetEntry = {
        assetId: rec.assetId,
        assetNameCn: rec.assetNameCn ?? rec.assetId,
        period: rec.period,
        bounds,
        status,
        outputTonnes: validNum,
        exactFilingFigure: rec.exactFilingFigure ?? null,
        ownershipIntervals: [],
      };
      seenAssets.set(assetKey, assetEntry);
    } else {
      if (assetEntry.outputTonnes === null && validNum !== null) {
        assetEntry.status = status;
        assetEntry.outputTonnes = validNum;
      } else if (
        assetEntry.outputTonnes !== null &&
        validNum !== null &&
        Math.abs(assetEntry.outputTonnes - validNum) > 1e-6
      ) {
        duplicateWarnings.push(
          `同一物理资产 ${assetKey} 存在不一致的 100% 产量披露（${assetEntry.outputTonnes} vs ${validNum}），保留首条用于全球去重汇总`
        );
      }
      if (!assetEntry.exactFilingFigure && rec.exactFilingFigure) {
        assetEntry.exactFilingFigure = rec.exactFilingFigure;
      }
    }

    const startDayIdx = bounds
      ? Math.round((segStartMs - bounds.startMs) / MS_PER_DAY)
      : 0;
    const endDayIdxExcl = bounds
      ? Math.round((segEndMs - bounds.startMs) / MS_PER_DAY) + 1
      : 1;
    assetEntry.ownershipIntervals.push({
      ownerId: rec.ownerId,
      economicPct: rec.economicPct,
      startDayIdx,
      endDayIdxExcl,
    });

    if (!byOwner[rec.ownerId]) {
      byOwner[rec.ownerId] = {
        equityOutputTonnes: null,
        disclosedConsolidatedTonnes: null,
        assetCount: 0,
        validOutputAssetCount: 0,
        explicitZeroAssetCount: 0,
        missingOutputAssetCount: 0,
        pendingClosingCount: 0,
        hasDayProratedSegments: false,
      };
    }
    const bucket = byOwner[rec.ownerId];
    const ownerAssetSet = seenOwnerAssets.get(rec.ownerId) ?? new Set<string>();
    const isNewAssetForOwner = !ownerAssetSet.has(assetKey);
    if (isNewAssetForOwner) {
      ownerAssetSet.add(assetKey);
      seenOwnerAssets.set(rec.ownerId, ownerAssetSet);
      bucket.assetCount += 1;
    }

    let calculationMethod: SegmentCalculationMethod;
    let segment100OutputTonnes: number | null = null;
    let equityOutputTonnesUnrounded: number | null = null;

    if (status === 'pending_closing') {
      calculationMethod = 'pending_closing';
      if (isNewAssetForOwner) bucket.pendingClosingCount += 1;
    } else if (validNum === null && !hasExactSubPeriod) {
      calculationMethod = 'missing_output';
      if (isNewAssetForOwner) bucket.missingOutputAssetCount += 1;
    } else {
      if (isNewAssetForOwner) {
        bucket.validOutputAssetCount += 1;
        if (status === 'reported_zero' || validNum === 0) {
          bucket.explicitZeroAssetCount += 1;
        }
      }
      if (hasExactSubPeriod) {
        calculationMethod = 'exact_subperiod_output';
        segment100OutputTonnes = rec.subPeriodOutputTonnes as number;
      } else if (isDayProrated) {
        calculationMethod = 'day_prorated_approx';
        segment100OutputTonnes = (validNum ?? 0) * dayFraction;
        bucket.hasDayProratedSegments = true;
      } else {
        calculationMethod = 'full_period_exact';
        segment100OutputTonnes = validNum ?? 0;
      }
      equityOutputTonnesUnrounded = (segment100OutputTonnes * rec.economicPct) / 100;
      bucket.equityOutputTonnes =
        (bucket.equityOutputTonnes ?? 0) + equityOutputTonnesUnrounded;
    }

    if (rec.disclosedConsolidatedTonnes !== null) {
      bucket.disclosedConsolidatedTonnes =
        (bucket.disclosedConsolidatedTonnes ?? 0) + rec.disclosedConsolidatedTonnes;
    }

    segments.push({
      period: rec.period,
      assetId: rec.assetId,
      assetNameCn: rec.assetNameCn ?? rec.assetId,
      ownerId: rec.ownerId,
      ownershipStartDate: rec.ownershipStartDate ?? null,
      ownershipEndDate: rec.ownershipEndDate ?? null,
      effectiveStartDate: bounds ? formatUtcDay(segStartMs) : rec.ownershipStartDate ?? null,
      effectiveEndDate: bounds ? formatUtcDay(segEndMs) : rec.ownershipEndDate ?? null,
      activeDays,
      periodTotalDays,
      economicPct: rec.economicPct,
      outputStatus: status,
      rawAsset100OutputTonnes: validNum,
      segment100OutputTonnes,
      equityOutputTonnesUnrounded,
      calculationMethod,
      isDayProrated,
      disclosedConsolidatedTonnes: rec.disclosedConsolidatedTonnes,
      exactFilingFigure: rec.exactFilingFigure ?? null,
      sourceRef: rec.sourceRef ?? null,
    });
  }

  let globalSum = 0;
  let validOutputAssetCount = 0;
  let explicitZeroAssetCount = 0;
  let missingOutputAssetCount = 0;
  let pendingClosingCount = 0;
  const physicalAssets: PhysicalAssetDedupRow[] = [];

  for (const asset of seenAssets.values()) {
    if (asset.status === 'pending_closing') {
      pendingClosingCount += 1;
    } else if (asset.outputTonnes === null) {
      missingOutputAssetCount += 1;
    } else {
      validOutputAssetCount += 1;
      if (asset.status === 'reported_zero' || asset.outputTonnes === 0) {
        explicitZeroAssetCount += 1;
      }
      globalSum += asset.outputTonnes;
    }

    // Round 4 Fix 3: Sweep-line interval partitioning across every ownership change date!
    const totalDays = asset.bounds ? asset.bounds.totalDays : 1;
    const boundarySet = new Set<number>([0, totalDays]);
    for (const iv of asset.ownershipIntervals) {
      boundarySet.add(iv.startDayIdx);
      boundarySet.add(iv.endDayIdxExcl);
    }
    const sortedBounds = [...boundarySet].sort((a, b) => a - b);

    const ownershipSlices: OwnershipTimeSlice[] = [];
    let peakPct = 0;
    let weightedPctSum = 0;
    let periodEndPct = 0;
    let gapDays = 0;

    for (let i = 0; i < sortedBounds.length - 1; i++) {
      const s = sortedBounds[i];
      const e = sortedBounds[i + 1];
      const days = e - s;
      if (days <= 0) continue;
      const active = asset.ownershipIntervals.filter(
        (iv) => iv.startDayIdx <= s && iv.endDayIdxExcl >= e
      );
      const slicePct = active.reduce((acc, iv) => acc + iv.economicPct, 0);
      const startDate = asset.bounds
        ? formatUtcDay(asset.bounds.startMs + s * MS_PER_DAY)
        : asset.period;
      const endDate = asset.bounds
        ? formatUtcDay(asset.bounds.startMs + (e - 1) * MS_PER_DAY)
        : asset.period;

      ownershipSlices.push({
        startDate,
        endDate,
        days,
        totalEconomicPct: Number(slicePct.toFixed(2)),
        owners: active.map((iv) => ({ ownerId: iv.ownerId, economicPct: iv.economicPct })),
      });

      if (slicePct > peakPct) peakPct = slicePct;
      weightedPctSum += slicePct * days;
      if (e === totalDays) {
        periodEndPct = slicePct;
      }
      if (active.length === 0) {
        gapDays += days;
      }
      if (slicePct > 100.01) {
        const activeDesc = active.map((iv) => `${iv.ownerId} ${iv.economicPct}%`).join(' + ');
        duplicateWarnings.push(
          `物理资产 ${asset.assetId}::${asset.period} 在 ${startDate}~${endDate} 同时有效合并持股达 ${slicePct.toFixed(1)}% (>100%：${activeDesc})，请核对持股重叠区间`
        );
      }
    }

    const periodWeightedPct = weightedPctSum / totalDays;
    const activeSlices = ownershipSlices.filter((sl) => sl.owners.length > 0);
    const sliceSignatures = new Set(
      activeSlices.map((sl) =>
        sl.owners.map((o) => `${o.ownerId} ${o.economicPct}%`).join(' + ')
      )
    );
    const ownersSummary =
      activeSlices.length === 0
        ? '无有效持股'
        : sliceSignatures.size === 1 && gapDays === 0
          ? [...sliceSignatures][0]
          : activeSlices
              .map(
                (sl) =>
                  `${sl.startDate}~${sl.endDate}: ${sl.owners
                    .map((o) => `${o.ownerId} ${o.economicPct}%`)
                    .join(' + ')}`
              )
              .join(' | ');

    physicalAssets.push({
      assetId: asset.assetId,
      assetNameCn: asset.assetNameCn,
      period: asset.period,
      outputStatus: asset.status,
      asset100OutputTonnes: asset.outputTonnes,
      coveredEconomicPct: Number(periodWeightedPct.toFixed(2)),
      periodWeightedCoveredEconomicPct: Number(periodWeightedPct.toFixed(2)),
      periodEndCoveredEconomicPct: Number(periodEndPct.toFixed(2)),
      peakCoveredEconomicPct: Number(peakPct.toFixed(2)),
      uncoveredMinorityPct:
        peakPct <= 100.01 ? Number(Math.max(0, 100 - periodWeightedPct).toFixed(2)) : null,
      hasOwnershipGap: gapDays > 0,
      gapDays,
      ownershipSlices,
      ownersSummary,
      exactFilingFigure: asset.exactFilingFigure,
    });
  }

  return {
    globalDeduplicatedTonnes: validOutputAssetCount > 0 ? globalSum : null,
    naiveUndeduplicatedTonnes: hasAnyNaive ? naiveSum : null,
    totalLinkedRecords,
    uniquePhysicalAssetCount: seenAssets.size,
    validOutputAssetCount,
    explicitZeroAssetCount,
    missingOutputAssetCount,
    pendingClosingCount,
    physicalAssets,
    segments,
    byOwner,
    duplicateWarnings,
  };
}

/* ============================================================================
   2. Ore-to-Metal Expansion Calculator Without Double Dilution (A02)
   ============================================================================ */

export interface ExpansionMetalInputs {
  /** Old processing line throughput (tonnes ore/year) */
  oldLineThroughputTonnes: number;
  /** New/replacement line throughput (tonnes ore/year) */
  newLineThroughputTonnes: number;
  /** Grade in g/t */
  gradeGramsPerTonne: number;
  /** True if gradeGramsPerTonne is already diluted head grade (MUST NOT subtract dilution again!) */
  gradeAlreadyDiluted: boolean;
  /** Mining dilution rate (%) — ONLY applied when gradeAlreadyDiluted is false */
  dilutionPct?: number;
  /** Metallurgical recovery rate (%) */
  recoveryPct: number;
}

export interface ExpansionMetalResult {
  netIncrementalOreTonnes: number;
  effectiveHeadGradeGt: number;
  incrementalMetalTonnes: number;
  dilutionApplied: boolean;
}

/**
 * Computes net incremental metal tonnes = netOre(t) * effectiveHeadGrade(g/t) * recovery / 1,000,000.
 * - Subtracts old-line baseline when replacing/upgrading an existing mill.
 * - Never double-applies dilution if the input grade is already a diluted head grade.
 */
export function computeExpansionMetalTonnes(
  inputs: ExpansionMetalInputs
): ExpansionMetalResult {
  const netIncrementalOreTonnes =
    inputs.newLineThroughputTonnes - inputs.oldLineThroughputTonnes;
  const dilutionPct = inputs.gradeAlreadyDiluted ? 0 : (inputs.dilutionPct ?? 0);
  const effectiveHeadGradeGt = inputs.gradeGramsPerTonne * (1 - dilutionPct / 100);
  const incrementalMetalTonnes =
    (netIncrementalOreTonnes * effectiveHeadGradeGt * (inputs.recoveryPct / 100)) /
    1_000_000;

  return {
    netIncrementalOreTonnes,
    effectiveHeadGradeGt,
    incrementalMetalTonnes,
    dilutionApplied: !inputs.gradeAlreadyDiluted && dilutionPct > 0,
  };
}

/* ============================================================================
   3. Overlapping Outage Deduplication & Mid-Year Equity Prorating (A03)
   ============================================================================ */

export interface DateRange {
  startDate: string; // YYYY-MM-DD (inclusive)
  endDate: string; // YYYY-MM-DD (inclusive)
}

export interface OwnershipSegment extends DateRange {
  economicPct: number;
}

const MS_PER_DAY = 86_400_000;

function parseUtcDate(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Merges overlapping outage intervals within a specific calendar year [year-01-01, year-12-31]
 * and returns deduplicated outage days (never double-counting overlapping shutdowns).
 */
export function computeDeduplicatedOutageDaysInYear(
  outages: DateRange[],
  year: number
): {
  totalDaysInYear: number;
  outageDays: number;
  operatingDays: number;
  mergedIntervals: { startMs: number; endMs: number }[];
} {
  const yearStart = Date.UTC(year, 0, 1);
  const yearEnd = Date.UTC(year, 11, 31);
  const totalDaysInYear = Math.round((yearEnd - yearStart) / MS_PER_DAY) + 1;

  const clipped: { startMs: number; endMs: number }[] = [];
  for (const range of outages) {
    const s = Math.max(yearStart, parseUtcDate(range.startDate));
    const e = Math.min(yearEnd, parseUtcDate(range.endDate));
    if (s <= e) {
      clipped.push({ startMs: s, endMs: e });
    }
  }

  clipped.sort((a, b) => a.startMs - b.startMs);
  const merged: { startMs: number; endMs: number }[] = [];
  for (const interval of clipped) {
    const prev = merged[merged.length - 1];
    if (!prev || interval.startMs > prev.endMs + MS_PER_DAY) {
      merged.push({ ...interval });
    } else if (interval.endMs > prev.endMs) {
      prev.endMs = interval.endMs;
    }
  }

  const outageDays = merged.reduce(
    (sum, iv) => sum + Math.round((iv.endMs - iv.startMs) / MS_PER_DAY) + 1,
    0
  );

  return {
    totalDaysInYear,
    outageDays,
    operatingDays: Math.max(0, totalDaysInYear - outageDays),
    mergedIntervals: merged,
  };
}

/**
 * Computes time-weighted effective attributable output across a calendar year when
 * outages overlap/cross year boundaries AND equity ownership changes mid-year.
 * Explicitly flags day-prorating from annual nameplate as approximate.
 */
export function computeProratedEquityOutputForYear(args: {
  annualized100OutputTonnes: number;
  year: number;
  outages: DateRange[];
  ownershipSegments: OwnershipSegment[];
}): {
  effective100OutputTonnes: number;
  effectiveEquityOutputTonnes: number;
  outageDays: number;
  operatingDays: number;
  isDayProratedApproximation: boolean;
} {
  const { annualized100OutputTonnes, year, outages, ownershipSegments } = args;
  const yearStart = Date.UTC(year, 0, 1);
  const yearEnd = Date.UTC(year, 11, 31);
  const totalDays = Math.round((yearEnd - yearStart) / MS_PER_DAY) + 1;
  const daily100 = annualized100OutputTonnes / totalDays;

  const { mergedIntervals, outageDays, operatingDays } =
    computeDeduplicatedOutageDaysInYear(outages, year);

  const isOutageDay = (dayMs: number) =>
    mergedIntervals.some((iv) => dayMs >= iv.startMs && dayMs <= iv.endMs);

  const segs = ownershipSegments.map((s) => ({
    startMs: parseUtcDate(s.startDate),
    endMs: parseUtcDate(s.endDate),
    economicPct: s.economicPct,
  }));

  let eff100 = 0;
  let effEq = 0;
  for (let d = 0; d < totalDays; d++) {
    const dayMs = yearStart + d * MS_PER_DAY;
    if (isOutageDay(dayMs)) continue;
    eff100 += daily100;
    const activeSeg = segs.find((s) => dayMs >= s.startMs && dayMs <= s.endMs);
    if (activeSeg) {
      effEq += daily100 * (activeSeg.economicPct / 100);
    }
  }

  return {
    effective100OutputTonnes: eff100,
    effectiveEquityOutputTonnes: effEq,
    outageDays,
    operatingDays,
    isDayProratedApproximation: true,
  };
}

/* ============================================================================
   4. Sell-Side Volume-Price-Cost Profit Bridge (M5.B.2)
   ============================================================================ */

export interface VolumePriceBridgeInputs {
  oldVolume: number;
  newVolume: number;
  oldPrice: number;
  newPrice: number;
  /** Optional profit items (same currency unit as price*volume) */
  costDelta?: number; // positive = cost increase (reduces profit)
  taxDelta?: number; // positive = tax increase (reduces profit)
  fxDelta?: number; // positive = favorable FX impact
  minorityDelta?: number; // positive = higher minority deduction (reduces attributable profit)
  reportedNetProfitDelta?: number; // optional actual total delta to compute unexplained residual
}

export interface VolumePriceBridgeResult {
  oldRevenue: number;
  newRevenue: number;
  revenueDelta: number;
  /** V0 * (P1 - P0) */
  priceEffect: number;
  /** P0 * (V1 - V0) */
  volumeEffect: number;
  /** (P1 - P0) * (V1 - V0) */
  mixInteractionEffect: number;
  costImpact: number;
  taxImpact: number;
  fxImpact: number;
  minorityImpact: number;
  explainedNetDelta: number;
  unexplainedResidual: number | null;
}

export function computeVolumePriceBridge(
  inputs: VolumePriceBridgeInputs
): VolumePriceBridgeResult {
  const oldRevenue = inputs.oldVolume * inputs.oldPrice;
  const newRevenue = inputs.newVolume * inputs.newPrice;
  const deltaP = inputs.newPrice - inputs.oldPrice;
  const deltaV = inputs.newVolume - inputs.oldVolume;

  const priceEffect = inputs.oldVolume * deltaP;
  const volumeEffect = inputs.oldPrice * deltaV;
  const mixInteractionEffect = deltaP * deltaV;
  const revenueDelta = newRevenue - oldRevenue;

  const costImpact = -(inputs.costDelta ?? 0);
  const taxImpact = -(inputs.taxDelta ?? 0);
  const fxImpact = inputs.fxDelta ?? 0;
  const minorityImpact = -(inputs.minorityDelta ?? 0);

  const explainedNetDelta =
    priceEffect +
    volumeEffect +
    mixInteractionEffect +
    costImpact +
    taxImpact +
    fxImpact +
    minorityImpact;

  const unexplainedResidual =
    inputs.reportedNetProfitDelta !== undefined
      ? inputs.reportedNetProfitDelta - explainedNetDelta
      : null;

  return {
    oldRevenue,
    newRevenue,
    revenueDelta,
    priceEffect,
    volumeEffect,
    mixInteractionEffect,
    costImpact,
    taxImpact,
    fxImpact,
    minorityImpact,
    explainedNetDelta,
    unexplainedResidual,
  };
}

/* ============================================================================
   5. Safe UTF-8 BOM CSV Serialization with Formula-Injection Neutralization (M5.B.3 / U06)
   ============================================================================ */

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Formats a single CSV cell safely:
 * - True finite numbers (including negative numbers like -4.0 or -320) stay unquoted numeric literals!
 * - Strings starting with `=`, `+`, `-`, `@`, `\t`, or `\r` are neutralized with a leading single quote `'`
 *   to prevent Excel/Sheets formula injection.
 * - Commas, double quotes, and newlines are RFC-4180 escaped cleanly.
 */
export function formatCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  let text = String(value);
  if (FORMULA_PREFIX_RE.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Generates an Excel-compatible UTF-8 with BOM CSV string.
 */
export function serializeCsvWithBom(
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): string {
  const lines = [
    headers.map((h) => formatCsvCell(h)).join(','),
    ...rows.map((row) => row.map((cell) => formatCsvCell(cell)).join(',')),
  ];
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

/**
 * Builds the strictly summable 1-row-per-physical-asset CSV directly from `DeduplicatedSupplySummary`.
 * Shared single source of truth for UI export & automated verification.
 */
export function buildPhysicalAssetsCsv(summary: DeduplicatedSupplySummary): string {
  const headers = [
    '统计期间',
    '物理资产ID',
    '资产名称',
    '产量披露状态',
    '100%物理产量(可加总,t)',
    '试点已覆盖权益合计(%)',
    '期末已覆盖权益(%)',
    '同时有效峰值权益(%)',
    '未纳入试点少数权益(%)',
    '持股缺口天数',
    '试点股东构成',
    '原件精确口径与展示精度备注',
  ];
  const rows = summary.physicalAssets.map((a) => [
    a.period,
    a.assetId,
    a.assetNameCn,
    a.outputStatus,
    a.asset100OutputTonnes !== null ? Number(a.asset100OutputTonnes.toFixed(4)) : null,
    a.coveredEconomicPct,
    a.periodEndCoveredEconomicPct,
    a.peakCoveredEconomicPct,
    a.uncoveredMinorityPct,
    a.gapDays,
    a.ownersSummary,
    a.exactFilingFigure ?? '',
  ]);
  return serializeCsvWithBom(headers, rows);
}

/**
 * Builds the per-owner equity segment detail CSV directly from `DeduplicatedSupplySummary.segments`.
 * Strictly consumes the engine's unified segment outputs (ZERO independent recalculation in UI!).
 * Explicitly labels the 100% physical output reference column as non-summable across owners.
 */
export function buildOwnerEquitySegmentsCsv(summary: DeduplicatedSupplySummary): string {
  const headers = [
    '统计期间',
    '物理资产ID',
    '资产名称',
    '股东主体',
    '持股生效起日',
    '持股生效止日',
    '有效天数',
    '期间总天数',
    '经济权益(%)',
    '产量披露状态',
    '100%物理产量参考(不可跨股东加总,t)',
    '分段100%产量(t)',
    '按权益折算产量(t)',
    '未舍入权益产量(t)',
    '计算方法',
    '年报披露并表产量(t)',
    '原件精确口径备注',
    '来源ID',
  ];
  const rows = summary.segments.map((seg) => [
    seg.period,
    seg.assetId,
    seg.assetNameCn,
    seg.ownerId,
    seg.effectiveStartDate ?? seg.ownershipStartDate ?? '',
    seg.effectiveEndDate ?? seg.ownershipEndDate ?? '',
    seg.activeDays,
    seg.periodTotalDays,
    seg.economicPct,
    seg.outputStatus,
    seg.rawAsset100OutputTonnes !== null ? Number(seg.rawAsset100OutputTonnes.toFixed(4)) : null,
    seg.segment100OutputTonnes !== null ? Number(seg.segment100OutputTonnes.toFixed(4)) : null,
    seg.equityOutputTonnesUnrounded !== null
      ? Number(seg.equityOutputTonnesUnrounded.toFixed(4))
      : null,
    seg.equityOutputTonnesUnrounded,
    SEGMENT_CALC_METHOD_LABELS[seg.calculationMethod],
    seg.disclosedConsolidatedTonnes,
    seg.exactFilingFigure ?? '',
    seg.sourceRef ?? '',
  ]);
  return serializeCsvWithBom(headers, rows);
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
