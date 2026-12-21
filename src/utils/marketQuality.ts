import type {
  BenchmarkProxy,
  EquityQuoteSnapshot,
  FxRateMeta,
  MarketSnapshot,
  Origin,
  Quality,
  SecurityState,
} from '../types/market';
import {
  getSecurityStateAtDate,
  resolveSecurityMaster,
  type SecurityMasterRecord,
} from '../data/securityMaster';
import {
  resolveCapitalStructureAtDate,
  type CapitalStructureVersion,
} from '../data/capitalStructure';
import {
  HISTORICAL_DEMO_SNAPSHOT_20261219,
  HISTORICAL_DEMO_SOURCE_SHA256,
} from '../data/historicalDemo20261219';
import { resolveFxLocalPerUsd, rmbPerGramToUsdPerOz } from './units';

export { HISTORICAL_DEMO_SNAPSHOT_20261219, HISTORICAL_DEMO_SOURCE_SHA256 };

export const DEFAULT_MAX_STALE_HOURS = 96;
/** Maximum tolerated clock skew into the future before rejecting as invalid future timestamp */
export const MAX_FUTURE_SKEW_MS = 10 * 60 * 1000;

const ALLOWED_ACTIVE_QUOTE_STATUSES = new Set(['live', 'cached']);

const CCY_TO_FX_KEY: Record<string, string> = {
  USD: 'USD',
  CNY: 'USDCNY',
  HKD: 'USDHKD',
  CAD: 'USDCAD',
  AUD: 'USDAUD',
  ZAR: 'USDZAR',
  GBP: 'USDGBP',
  GBp: 'USDGBp',
  PLN: 'USDPLN',
  RUB: 'USDRUB',
};

const PLACEHOLDER_PERIOD_RE = /^(unknown|n\/?a|tbd|none|null|undefined|-+|待核|未知)$/i;
const PENDING_PERIOD_RE = /(pending|unverified|待核|待更新)/i;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_EXPLICIT_TZ_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/;
const INVALID_SOURCE_TOKEN_RE =
  /\b(unknown|n\/a|na|tbd|none|null|undefined|pending|unverified|placeholder|estimate|estimated|assumed|manual|default|internal|other|todo|dummy|fake)\b/i;
const INVALID_SOURCE_CN_RE =
  /(待核|待查|待补充|待更新|未知|暂无|估算|假设|未披露|未核)/;
const EMPTY_SYMBOL_SOURCE_RE = /^(无|空|-+|—+|\?+|\.+)$/;
const TRACEABLE_FILING_DOC_RE =
  /(10-?K|10-?Q|20-?F|40-?F|AIF|\bAR\b|FY\d{2,4}|\bQ[1-4]\b|\bH[12]\b|Report|Filing|Notice|Return|Disclosure|Balance\s*Sheet|Financial|Statement|SEC|HKEX|SEHK|SSE|SZSE|ASX|LSE|TSX|SEDAR|https?:\/\/|\.pdf|\bp\.\s*\d+|年报|季报|季度报告|半年报|中报|公告|披露|报表|资产负债表|股本表|报告|财报|第\s*\d+\s*页)/i;
const STRUCTURED_SOURCE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{3,}$/;

const EXCHANGE_TIMEZONE_MAP: Record<string, string> = {
  SSE: 'Asia/Shanghai',
  SZSE: 'Asia/Shanghai',
  BSE: 'Asia/Shanghai',
  HKEX: 'Asia/Hong_Kong',
  SEHK: 'Asia/Hong_Kong',
  NYSE: 'America/New_York',
  NASDAQ: 'America/New_York',
  AMEX: 'America/New_York',
  TSX: 'America/Toronto',
  TSXV: 'America/Toronto',
  ASX: 'Australia/Sydney',
  LSE: 'Europe/London',
  AIM: 'Europe/London',
  JSE: 'Africa/Johannesburg',
  WSE: 'Europe/Warsaw',
  GPW: 'Europe/Warsaw',
  MOEX: 'Europe/Moscow',
};

const CURRENCY_TIMEZONE_MAP: Record<string, string> = {
  CNY: 'Asia/Shanghai',
  HKD: 'Asia/Hong_Kong',
  USD: 'America/New_York',
  CAD: 'America/Toronto',
  AUD: 'Australia/Sydney',
  GBP: 'Europe/London',
  GBp: 'Europe/London',
  ZAR: 'Africa/Johannesburg',
  PLN: 'Europe/Warsaw',
  RUB: 'Europe/Moscow',
};

export function resolveDisclosureMarketTimeZone(
  exchange?: string | null,
  currency?: string | null
): string {
  if (typeof exchange === 'string' && exchange.trim()) {
    const upper = exchange.trim().toUpperCase();
    if (EXCHANGE_TIMEZONE_MAP[upper]) return EXCHANGE_TIMEZONE_MAP[upper];
    for (const [prefix, tz] of Object.entries(EXCHANGE_TIMEZONE_MAP)) {
      if (upper.startsWith(prefix)) return tz;
    }
  }
  if (typeof currency === 'string' && CURRENCY_TIMEZONE_MAP[currency.trim()]) {
    return CURRENCY_TIMEZONE_MAP[currency.trim()];
  }
  // Maximally conservative fallback when exchange & currency are unknown
  return 'Etc/GMT+12';
}

function getTimeZoneOffsetMs(utcMs: number, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = dtf.formatToParts(new Date(utcMs));
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  const asIfUtc = Date.UTC(
    map.year,
    (map.month ?? 1) - 1,
    map.day ?? 1,
    map.hour ?? 0,
    map.minute ?? 0,
    map.second ?? 0
  );
  return asIfUtc - utcMs;
}

/**
 * Converts a calendar date YYYY-MM-DD to conservative local end-of-day (23:59:59.999)
 * in the disclosure market's IANA timezone, returned as exact UTC epoch milliseconds.
 */
export function localEndOfDayUtcMs(dateYmd: string, timeZone: string): number | null {
  const m = dateYmd.match(DATE_ONLY_RE);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  const naiveEnd = Date.UTC(year, month - 1, day, 23, 59, 59);
  const off1 = getTimeZoneOffsetMs(naiveEnd, timeZone);
  const guess = naiveEnd - off1;
  const off2 = getTimeZoneOffsetMs(guess, timeZone);
  return naiveEnd - off2 + 999;
}

/**
 * Parses a financial disclosure availability timestamp into exact UTC epoch milliseconds:
 * - Explicit timezone timestamp (Z or ±HH:MM): parsed directly to exact UTC instant.
 * - Date-only YYYY-MM-DD: conservatively mapped to 23:59:59.999 local end-of-day in `marketTimeZone`.
 * - Naive datetime without timezone or malformed strings: rejected (returns null).
 */
export function parseFinancialAvailableAtUtcMs(
  raw: unknown,
  marketTimeZone: string
): { utcMs: number; precision: 'timestamp' | 'date_only_local_eod' } | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (ISO_EXPLICIT_TZ_RE.test(trimmed)) {
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? { utcMs: ms, precision: 'timestamp' } : null;
  }
  if (DATE_ONLY_RE.test(trimmed)) {
    const eod = localEndOfDayUtcMs(trimmed, marketTimeZone);
    return eod !== null ? { utcMs: eod, precision: 'date_only_local_eod' } : null;
  }
  return null;
}

export function isValidTraceableFinancialSource(
  source: unknown,
  sourceId?: unknown
): boolean {
  const checkClean = (val: string): boolean => {
    const t = val.trim();
    if (t.length < 4) return false;
    if (EMPTY_SYMBOL_SOURCE_RE.test(t)) return false;
    if (INVALID_SOURCE_TOKEN_RE.test(t)) return false;
    if (INVALID_SOURCE_CN_RE.test(t)) return false;
    if (/^[\d\s.,:/-]+$/.test(t)) return false;
    return true;
  };

  const hasValidSourceId =
    typeof sourceId === 'string' &&
    checkClean(sourceId) &&
    STRUCTURED_SOURCE_ID_RE.test(sourceId.trim());

  if (typeof source === 'string' && source.trim().length > 0) {
    const trimmed = source.trim();
    if (!checkClean(trimmed)) return false;
    if (TRACEABLE_FILING_DOC_RE.test(trimmed)) return true;
    return hasValidSourceId;
  }

  return hasValidSourceId;
}

export interface FinancialFieldEvidence {
  field: 'shares' | 'net_debt';
  value: number | null;
  period: string | null;
  source: string | null;
  sourceId: string | null;
  availableAt: string | null;
  availableAtUtcMs: number | null;
  marketTimeZone: string;
  reviewStatus: string | null;
  verified: boolean;
}

function parseReportingPeriodYear(period: unknown): number | null {
  if (typeof period !== 'string') return null;
  const trimmed = period.trim();
  if (!trimmed || PLACEHOLDER_PERIOD_RE.test(trimmed)) return null;
  const match = trimmed.match(/(?:^|[^0-9])(19\d{2}|20\d{2})(?:[^0-9]|$)/);
  if (!match) return null;
  const yr = Number(match[1]);
  return Number.isFinite(yr) && yr >= 1990 && yr <= 2099 ? yr : null;
}

function validateFinancialField(args: {
  field: 'shares' | 'net_debt';
  value: number | null;
  period: unknown;
  source?: unknown;
  sourceId?: unknown;
  fallbackSource?: string | null;
  availableAt?: unknown;
  validUntil?: unknown;
  reviewStatus?: unknown;
  refDate: string;
  snapshotDate: string;
  effectiveUpperMs: number;
  marketTimeZone: string;
  isDemoMode: boolean;
}): { hardErrors: string[]; softReasons: string[]; evidence: FinancialFieldEvidence } {
  const {
    field,
    value,
    period,
    source,
    sourceId,
    fallbackSource,
    availableAt,
    validUntil,
    reviewStatus,
    refDate,
    snapshotDate,
    effectiveUpperMs,
    marketTimeZone,
    isDemoMode,
  } = args;
  const hardErrors: string[] = [];
  const softReasons: string[] = [];
  const unverifiedCode =
    field === 'shares' ? 'unverified_shares_period' : 'unverified_net_debt_period';
  const staleCode =
    field === 'shares' ? 'stale_shares_period' : 'stale_net_debt_period';
  const missingReviewCode =
    field === 'shares' ? 'missing_shares_review_status' : 'missing_net_debt_review_status';
  const missingAvailCode =
    field === 'shares' ? 'missing_shares_available_date' : 'missing_net_debt_available_date';
  const missingSourceCode =
    field === 'shares' ? 'missing_shares_source' : 'missing_net_debt_source';

  const effectiveUpperDate = new Date(effectiveUpperMs).toISOString().slice(0, 10);
  const parsedAvail = parseFinancialAvailableAtUtcMs(availableAt, marketTimeZone);

  // Round 4 Fix 1: Compare exact UTC instant (explicit TZ) or conservative local market EOD (date-only)
  // directly against effectiveUpperMs = min(nowMs, snapshotMs, asOfCutoffMs). Never truncate with slice(0,10)!
  if (parsedAvail !== null && parsedAvail.utcMs > effectiveUpperMs) {
    hardErrors.push('future_financial_filing');
  }

  const explicitSourceProvided = typeof source === 'string' && source.trim().length > 0;
  // Never mask an explicitly invalid/placeholder source (e.g. 'unknown') using fallbackSource
  const effectiveSource = explicitSourceProvided
    ? (source as string).trim()
    : typeof fallbackSource === 'string' && fallbackSource.trim().length > 0
      ? fallbackSource.trim()
      : null;
  const effectiveSourceId =
    typeof sourceId === 'string' && sourceId.trim().length > 0 ? sourceId.trim() : null;

  const buildEvidence = (verified: boolean): FinancialFieldEvidence => ({
    field,
    value,
    period: typeof period === 'string' && period.trim() ? period.trim() : null,
    source: effectiveSource,
    sourceId: effectiveSourceId,
    availableAt:
      typeof availableAt === 'string' && availableAt.trim() ? availableAt.trim() : null,
    availableAtUtcMs: parsedAvail?.utcMs ?? null,
    marketTimeZone,
    reviewStatus: typeof reviewStatus === 'string' ? reviewStatus : null,
    verified,
  });

  if (isDemoMode) {
    return {
      hardErrors,
      softReasons,
      evidence: buildEvidence(hardErrors.length === 0),
    };
  }

  // Round 3 & Round 4: Independent field-bound positive-whitelist evidence checks
  if (value === null || !Number.isFinite(value)) {
    if (field === 'net_debt') {
      softReasons.push('missing_net_debt');
    } else {
      hardErrors.push('non_positive_shares');
    }
  }

  if (
    typeof period !== 'string' ||
    !period.trim() ||
    PLACEHOLDER_PERIOD_RE.test(period.trim()) ||
    PENDING_PERIOD_RE.test(period.trim())
  ) {
    softReasons.push(unverifiedCode);
    return { hardErrors, softReasons, evidence: buildEvidence(false) };
  }

  const periodYear = parseReportingPeriodYear(period);
  if (periodYear === null) {
    softReasons.push(unverifiedCode);
    return { hardErrors, softReasons, evidence: buildEvidence(false) };
  }

  const upperCalDate = snapshotDate < refDate ? snapshotDate : refDate;
  const refYear = Number((effectiveUpperDate < upperCalDate ? effectiveUpperDate : upperCalDate).slice(0, 4));
  if (Number.isFinite(refYear) && periodYear > refYear) {
    hardErrors.push('future_financial_filing');
    return { hardErrors, softReasons, evidence: buildEvidence(false) };
  }

  const isPositiveReviewStatus =
    reviewStatus === 'verified_filing' || reviewStatus === 'confirmed_carried_forward';
  if (reviewStatus === 'pending_review' || reviewStatus === 'unverified') {
    softReasons.push(unverifiedCode);
  } else if (!isPositiveReviewStatus) {
    softReasons.push(missingReviewCode);
  }

  if (parsedAvail === null) {
    softReasons.push(missingAvailCode);
  }

  const hasTraceableSource = isValidTraceableFinancialSource(effectiveSource, effectiveSourceId);
  if (!hasTraceableSource) {
    softReasons.push(missingSourceCode);
  }

  const parsedValidUntil = parseFinancialAvailableAtUtcMs(validUntil, marketTimeZone);
  if (parsedValidUntil !== null) {
    if (parsedValidUntil.utcMs < effectiveUpperMs) {
      softReasons.push(staleCode);
      return { hardErrors, softReasons, evidence: buildEvidence(false) };
    }
    if (parsedValidUntil.utcMs >= effectiveUpperMs && isPositiveReviewStatus) {
      // Older fiscal baseline explicitly confirmed still valid by subsequent evidence
      return {
        hardErrors,
        softReasons,
        evidence: buildEvidence(hardErrors.length === 0 && softReasons.length === 0),
      };
    }
  }

  // Without explicit validUntil confirmation, fiscal period older than (refYear - 1) cannot enter formal ranking
  if (Number.isFinite(refYear) && refYear - periodYear > 1) {
    softReasons.push(staleCode);
  }

  return {
    hardErrors,
    softReasons,
    evidence: buildEvidence(hardErrors.length === 0 && softReasons.length === 0),
  };
}

export const QUALITY_REASON_LABELS: Record<string, string> = {
  delisted_security: '证券已公告终止上市，当前截面已隔离',
  private_unlisted: '非上市/国有主体，无可比二级市场股价',
  suspended_security: '证券停牌，缺乏有效当期成交价',
  unknown_security_state: '证券上市状态待核',
  security_state_conflict_master: '输入证券状态与证券主表冲突，已按主表隔离',
  company_id_mismatch_master: '输入主体标识 companyId 与证券主表冲突，已隔离',
  symbol_mismatch_master: '输入证券代码与证券主表不匹配，已隔离',
  currency_mismatch_master: '输入报价币种与证券主表不匹配，已隔离',
  unknown_quote_status: '报价状态不在白名单内，禁止入榜',
  malformed_equity_record: '证券行情记录结构损坏或字段类型错误，已隔离',
  missing_quote: '行情快照缺失该证券报价记录',
  non_positive_price: '股价为零、负值或非有限数，禁止入榜',
  non_positive_shares: '股本数为零或缺失，无法校验市值',
  non_positive_mcap: '市值为零、负值或非有限数',
  mcap_reconciliation_mismatch: '输入市值与「股价 × 股本 ÷ 汇率」独立验算偏差超容差，已隔离',
  stale_share_count_vs_filing: '快照股本与已核最新公告股本存在差异（如增发/H 股发行），降入研究样本层',
  unverified_shares_period: '股本报告期缺失、占位或待核，降入研究样本层',
  stale_shares_period: '股本报告期超期且缺少延续有效性确认，降入研究样本层',
  missing_shares_review_status: '缺少股本审核状态确认（须为 verified_filing 或 confirmed_carried_forward），降入研究样本层',
  missing_shares_available_date: '缺少股本报告公开可用日期，降入研究样本层',
  missing_shares_source: '缺少可追溯股本披露来源，降入研究样本层',
  unverified_net_debt_period: '净债务报告期缺失、占位或待核，降入研究样本层',
  stale_net_debt_period: '净债务报告期超期且缺少延续有效性确认，降入研究样本层',
  missing_net_debt_review_status: '缺少净债务审核状态确认（须为 verified_filing 或 confirmed_carried_forward），降入研究样本层',
  missing_net_debt_available_date: '缺少净债务报告公开可用日期，降入研究样本层',
  missing_net_debt_source: '缺少可追溯净债务披露来源，降入研究样本层',
  future_financial_filing: '财务报告可得日期或报告期晚于当前截面日期（未来时间穿越），已隔离',
  observation_after_snapshot: '观测时间晚于快照生成时间（超出时钟容差），存在时间穿越风险，已隔离',
  invalid_fx_rate: '对应币种汇率缺失或非正数',
  stale_or_unverified_fx: '跨币种换算汇率来自旧缓存、超期或缺少独立观测时间，降入研究样本层',
  future_fx_timestamp: '汇率观测时间晚于当前时点（未来时间），已隔离',
  duplicate_security_class: '同一主体存在重复证券类别记录',
  baseline_filing_placeholder: '属无实时价格的历史/占位基准值，不得充当实时行情',
  cached_quote: '使用前次缓存报价（非本轮新抓成交），仅限研究样本层',
  stale_snapshot: '行情快照已超过时效阈值，降入研究样本层（禁止进入当期正式排名）',
  future_snapshot_timestamp: '行情快照时间晚于当前时点（未来时间），已隔离',
  stale_observed_timestamp: '单只证券成交观测时间已超期，降入研究样本层',
  future_observed_timestamp: '单只证券观测时间晚于当前时点（未来时间），已隔离',
  invalid_observed_timestamp: '单只证券观测时间格式非法，已隔离',
  missing_observed_timestamp: '缺少单只证券确切成交观测时间，降入研究样本层（禁止进入正式排名）',
  exchange_calendar_unverified: '未接入交易所交易日历，时效判定保守提示待核',
  a_share_equiv_mcap: '双地上市采用 A 股等价总市值，未拆 A/H 折价',
  missing_net_debt: '缺少净债务披露，无法计算企业价值',
  non_positive_ev: '简化企业价值非正，不适用反推隐含价',
  missing_output_or_reserves: '缺少有效年产量或储量，无法反推',
  invalid_purity: '自产金属毛利占比异常或缺失',
  invalid_tax_or_overhead: '税率或额外费用率超出有效区间',
};

export function translateQualityReason(code: string): string {
  const base = code.split(':')[0];
  return QUALITY_REASON_LABELS[base] ?? code;
}

export interface EvaluatedEquityQuote {
  companyGroup: string;
  companyId: string;
  securityId: string | null;
  master: SecurityMasterRecord | null;
  capitalRecord: CapitalStructureVersion | null;
  rawQuote: EquityQuoteSnapshot | null;
  listingState: SecurityState;
  origin: Origin;
  quality: Quality;
  sharePrice: number | null;
  sharesM: number | null;
  currency: string;
  fxLocalPerUsd: number | null;
  /** Independently calculated market cap = sharePrice * sharesM / fxLocalPerUsd */
  computedMarketCapUsdM: number | null;
  /** Reconciled market cap (only populated when reconciliation passes!) */
  marketCapUsdM: number | null;
  /** If filing shares differ from snapshot shares, shows filing-recomputed sensitivity market cap */
  filingSensitivityMarketCapUsdM: number | null;
  netDebtUsdM: number | null;
  /** Raw simplified EV = MarketCap + NetDebt (no artificial floor!) */
  evRawUsdM: number | null;
  /** Independently bound share-count filing evidence (never cross-borrowed with net debt) */
  sharesEvidence?: FinancialFieldEvidence | null;
  /** Independently bound net-debt filing evidence (never cross-borrowed with shares) */
  netDebtEvidence?: FinancialFieldEvidence | null;
}

export interface NormalizedMarketSnapshot {
  raw: MarketSnapshot;
  snapshotAtUtc: string;
  snapshotDate: string;
  isStale: boolean;
  staleHours: number | null;
  fx: Record<string, number>;
  fxMeta: Record<string, FxRateMeta>;
  benchmarks: {
    goldFuturesProxy: BenchmarkProxy;
    goldBenchmarkFresh: boolean;
    silverFuturesProxy: BenchmarkProxy;
    copperFuturesProxyTon: BenchmarkProxy;
    copperFuturesProxyLb: BenchmarkProxy;
    copperBenchmarkFresh: boolean;
    brentFuturesProxy: BenchmarkProxy;
    sgeAu9999: BenchmarkProxy;
    sgeVsComexProxySpreadUsdOz: number | null;
    sgeVsComexProxySpreadRmbG: number | null;
    tips10yYieldPct: number | null;
    tips10yDate: string | null;
    breakeven10yPct: number | null;
    broadUsdIndex: number | null;
    macroDate: string | null;
  };
  equitiesByGroup: Map<string, EvaluatedEquityQuote>;
  duplicateGroups: string[];
  malformedRows: { index: number; reason: string }[];
}

export interface EligibilityPartition<T extends { quality: Quality }> {
  eligibleRows: T[];
  scenarioRows: T[];
  excludedRows: T[];
  reasonCounts: Record<string, number>;
}

/**
 * Shared eligibility partitioner used across Gold, Copper, A/H earnings, scatter plots,
 * peer statistics, percentiles, and CSV exports.
 */
export function partitionByEligibility<T extends { quality: Quality }>(
  rows: T[]
): EligibilityPartition<T> {
  const eligibleRows: T[] = [];
  const scenarioRows: T[] = [];
  const excludedRows: T[] = [];
  const reasonCounts: Record<string, number> = {};

  for (const row of rows) {
    if (row.quality.eligibility === 'rankable') {
      eligibleRows.push(row);
    } else if (row.quality.eligibility === 'scenarioOnly') {
      scenarioRows.push(row);
    } else {
      excludedRows.push(row);
    }
    for (const reason of row.quality.reasons) {
      reasonCounts[reason] = (reasonCounts[reason] ?? 0) + 1;
    }
  }

  return { eligibleRows, scenarioRows, excludedRows, reasonCounts };
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isValidIsoTimestamp(v: unknown): v is string {
  if (typeof v !== 'string' || !v.trim()) return false;
  if (!/^\d{4}-\d{2}-\d{2}/.test(v.trim())) return false;
  return Number.isFinite(Date.parse(v));
}

/**
 * Strict root & structural validation (P0-5):
 * Rejects non-objects, unparseable snapshotAtUtc, non-object fx/benchmarks, non-array equities,
 * and flags invalid FX tables cleanly so malformed JSON never crashes downstream normalization.
 */
export function validateMarketSnapshotShape(data: unknown): {
  valid: boolean;
  error: string | null;
  malformedEquityIndices: number[];
} {
  if (!isPlainObject(data)) {
    return { valid: false, error: '快照根节点不是有效 JSON 对象', malformedEquityIndices: [] };
  }
  if (!isValidIsoTimestamp(data.snapshotAtUtc)) {
    return { valid: false, error: '缺少有效 ISO 格式的 snapshotAtUtc 时间戳', malformedEquityIndices: [] };
  }
  if (!isPlainObject(data.fx)) {
    return { valid: false, error: '缺少汇率表 fx', malformedEquityIndices: [] };
  }
  const hasPositiveFx = Object.values(data.fx).some(
    (v) => typeof v === 'number' && Number.isFinite(v) && v > 0
  );
  if (!hasPositiveFx) {
    return { valid: false, error: '汇率表 fx 中没有有效正数汇率', malformedEquityIndices: [] };
  }
  if (!isPlainObject(data.benchmarks)) {
    return { valid: false, error: '缺少基准行情 benchmarks', malformedEquityIndices: [] };
  }
  if (!Array.isArray(data.equities)) {
    return { valid: false, error: '缺少证券报价数组 equities', malformedEquityIndices: [] };
  }

  const malformedEquityIndices: number[] = [];
  for (let i = 0; i < data.equities.length; i++) {
    const item = data.equities[i];
    if (
      !isPlainObject(item) ||
      typeof item.companyGroup !== 'string' ||
      !item.companyGroup.trim()
    ) {
      malformedEquityIndices.push(i);
    }
  }

  if (malformedEquityIndices.length > 0) {
    return {
      valid: false,
      error: `equities 数组包含 ${malformedEquityIndices.length} 条非对象或缺少 companyGroup 的异常记录`,
      malformedEquityIndices,
    };
  }

  return { valid: true, error: null, malformedEquityIndices };
}

/**
 * Evaluates a single issuer/security quote strictly without silent defaults or ticker-specific hacks (P0-1, P0-2, P0-5).
 *
 * Security Master Authority:
 * - `master` state (delisted / private), primary `yahooSymbol`, and `currency` ALWAYS take precedence over conflicting input.
 * - `quoteStatus` must match the explicit whitelist (`'live'` | `'cached'`).
 * - `marketCapUsdM` is independently verified against `sharePrice * sharesM / fxLocalPerUsd` within rounding tolerance.
 * - Missing `observedAtUtc`, stale observation, stale snapshot, missing `sharesPeriod`, or filing share-count drift
 *   demotes the row to `scenarioOnly` (never `rankable` in formal ranking!).
 */
export function evaluateEquityQuality(args: {
  companyGroup: string;
  rawQuote: EquityQuoteSnapshot | null;
  fxPerUsd: Record<string, number>;
  fxMeta?: Record<string, FxRateMeta>;
  snapshotAtUtc: string;
  asOfDate?: string | null;
  nowMs?: number;
  snapshotIsStale?: boolean;
  snapshotIsFuture?: boolean;
  isDemoMode?: boolean;
  maxStaleHours?: number;
  isDuplicateClass?: boolean;
  masterOverride?: SecurityMasterRecord | null;
}): EvaluatedEquityQuote {
  const {
    companyGroup,
    rawQuote,
    fxPerUsd,
    fxMeta,
    snapshotAtUtc,
    asOfDate,
    nowMs = Date.now(),
    snapshotIsStale = false,
    snapshotIsFuture = false,
    isDemoMode = false,
    maxStaleHours = DEFAULT_MAX_STALE_HOURS,
    isDuplicateClass = false,
    masterOverride,
  } = args;

  const refDate = (asOfDate ?? snapshotAtUtc).slice(0, 10);
  const snapshotDay = isValidIsoTimestamp(snapshotAtUtc)
    ? snapshotAtUtc.slice(0, 10)
    : refDate;
  const snapshotMs = isValidIsoTimestamp(snapshotAtUtc) ? Date.parse(snapshotAtUtc) : NaN;
  const master = masterOverride ?? resolveSecurityMaster(companyGroup);
  const prelimCurrency =
    rawQuote && typeof rawQuote.currency === 'string' && rawQuote.currency
      ? rawQuote.currency
      : master?.currency ?? 'USD';
  const marketTimeZone = resolveDisclosureMarketTimeZone(master?.exchange, prelimCurrency);
  const asOfParsed = asOfDate
    ? parseFinancialAvailableAtUtcMs(asOfDate, marketTimeZone)
    : null;
  const baseUpperMs = Number.isFinite(snapshotMs) ? Math.min(nowMs, snapshotMs) : nowMs;
  const shouldClampWithAsOf =
    asOfParsed !== null &&
    (asOfParsed.precision === 'timestamp' ||
      (typeof asOfDate === 'string' && asOfDate.slice(0, 10) < snapshotDay));
  const effectiveUpperMs = shouldClampWithAsOf
    ? Math.min(baseUpperMs, asOfParsed.utcMs)
    : baseUpperMs;
  const capitalRecord = resolveCapitalStructureAtDate(companyGroup, refDate, {
    knownAsOfDate: refDate,
    knownAsOfUtc: Number.isFinite(effectiveUpperMs)
      ? new Date(effectiveUpperMs).toISOString()
      : isValidIsoTimestamp(snapshotAtUtc)
        ? snapshotAtUtc
        : null,
  });
  const companyId = master?.companyId ?? companyGroup.toLowerCase().replace(/\s+/g, '-');
  const securityId =
    master?.securityId ??
    (rawQuote && typeof rawQuote.yahooSymbol === 'string' && rawQuote.yahooSymbol
      ? `YAHOO:${rawQuote.yahooSymbol}`
      : null);

  // Master state ALWAYS governs over rawQuote.securityState!
  const masterState: SecurityState = master
    ? getSecurityStateAtDate(master, asOfDate)
    : 'unknown';
  const rawState = rawQuote?.securityState;
  const stateConflictsWithMaster =
    master !== null &&
    rawState !== undefined &&
    rawState !== masterState &&
    (masterState === 'delisted' || masterState === 'private');

  const listingState: SecurityState =
    masterState === 'delisted' || masterState === 'private'
      ? masterState
      : rawState ?? masterState;

  const reasons: string[] = [];
  const advisories: string[] = [];

  if (master?.securityClass === 'A_EQUIV_TOTAL') {
    advisories.push('a_share_equiv_mcap');
  }
  advisories.push('exchange_calendar_unverified');

  const fetchedAt =
    rawQuote && isValidIsoTimestamp(rawQuote.fetchedAtUtc)
      ? rawQuote.fetchedAtUtc
      : isValidIsoTimestamp(snapshotAtUtc)
        ? snapshotAtUtc
        : null;
  const rawObserved = rawQuote?.observedAtUtc;
  const observedAt = isValidIsoTimestamp(rawObserved) ? rawObserved : null;
  const sourceId = rawQuote?.sourceId ?? (rawQuote ? 'yahoo_chart_v8' : null);

  if (isDuplicateClass) {
    reasons.push('duplicate_security_class');
  }
  if (stateConflictsWithMaster) {
    reasons.push('security_state_conflict_master');
  }

  const netDebt =
    rawQuote &&
    typeof rawQuote.netDebtUsdM === 'number' &&
    Number.isFinite(rawQuote.netDebtUsdM)
      ? rawQuote.netDebtUsdM
      : null;

  const buildExcluded = (
    origin: Origin,
    extra: Partial<EvaluatedEquityQuote> = {}
  ): EvaluatedEquityQuote => ({
    companyGroup,
    companyId,
    securityId,
    master,
    capitalRecord,
    rawQuote,
    listingState,
    origin,
    quality: {
      eligibility: 'excluded',
      reasons: [...new Set(reasons)],
      advisories,
      observedAt: null,
      fetchedAt,
      sourceId,
    },
    sharePrice: null,
    sharesM:
      rawQuote && typeof rawQuote.sharesM === 'number' && Number.isFinite(rawQuote.sharesM)
        ? rawQuote.sharesM
        : null,
    currency:
      (rawQuote && typeof rawQuote.currency === 'string' && rawQuote.currency) ||
      master?.currency ||
      'USD',
    fxLocalPerUsd: null,
    computedMarketCapUsdM: null,
    marketCapUsdM: null,
    filingSensitivityMarketCapUsdM: null,
    netDebtUsdM: netDebt,
    evRawUsdM: null,
    ...extra,
  });

  // 1. Security lifecycle gate (master authoritative!)
  if (listingState === 'delisted') {
    reasons.push('delisted_security');
    return buildExcluded('missing');
  }
  if (listingState === 'private') {
    reasons.push('private_unlisted');
    return buildExcluded('missing', { securityId: null, sharesM: null, netDebtUsdM: null });
  }

  // 2. Missing or malformed quote
  if (!rawQuote || !isPlainObject(rawQuote)) {
    reasons.push('missing_quote');
    return buildExcluded('missing');
  }

  // 3. Explicit quoteStatus whitelist check
  const rawStatus = rawQuote.quoteStatus;
  if (rawStatus === 'delisted') {
    reasons.push('delisted_security');
    return buildExcluded('missing');
  }
  if (rawStatus === 'missing') {
    reasons.push('missing_quote');
    return buildExcluded('missing');
  }
  if (rawStatus === 'baseline_filing') {
    reasons.push('baseline_filing_placeholder');
    return buildExcluded('missing');
  }
  if (typeof rawStatus !== 'string' || !ALLOWED_ACTIVE_QUOTE_STATUSES.has(rawStatus)) {
    reasons.push('unknown_quote_status');
    return buildExcluded('missing');
  }

  // 4. Master identity verification: companyId, symbol & currency (P0-1 & Round 2 Must-Fix 3)
  if (
    master?.companyId &&
    typeof rawQuote.companyId === 'string' &&
    rawQuote.companyId.trim() &&
    rawQuote.companyId.trim() !== master.companyId
  ) {
    reasons.push('company_id_mismatch_master');
  }
  if (
    master?.yahooSymbol &&
    typeof rawQuote.yahooSymbol === 'string' &&
    rawQuote.yahooSymbol.trim() !== master.yahooSymbol
  ) {
    reasons.push('symbol_mismatch_master');
  }
  if (
    master?.currency &&
    typeof rawQuote.currency === 'string' &&
    rawQuote.currency.trim() !== master.currency
  ) {
    reasons.push('currency_mismatch_master');
  }

  // 5. Invalid or future observedAtUtc / snapshotAtUtc check (Round 2 Must-Fix 3 & Round 3 Fix 3)
  // Checks BOTH against evaluation `nowMs` AND against `snapshotAtUtc` (cannot observe at 09:00 inside an 08:00 snapshot!)
  if (snapshotIsFuture) {
    reasons.push('future_snapshot_timestamp');
  }
  if (rawObserved !== undefined && rawObserved !== null && rawObserved !== '' && !observedAt) {
    reasons.push('invalid_observed_timestamp');
  } else if (observedAt) {
    const obsMs = Date.parse(observedAt);
    if (obsMs - nowMs > MAX_FUTURE_SKEW_MS) {
      reasons.push('future_observed_timestamp');
    }
    if (Number.isFinite(snapshotMs) && obsMs - snapshotMs > MAX_FUTURE_SKEW_MS) {
      reasons.push('observation_after_snapshot');
    }
  }

  // 6. Strict numeric & type validation (rejects string amounts / NaN / <= 0!)
  const price = rawQuote.sharePrice;
  const shares = rawQuote.sharesM;
  const currency =
    typeof rawQuote.currency === 'string' && rawQuote.currency
      ? rawQuote.currency
      : master?.currency ?? 'USD';
  const fxRate = resolveFxLocalPerUsd(currency, fxPerUsd);
  const reportedMcap = rawQuote.marketCapUsdM;

  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
    reasons.push('non_positive_price');
  }
  if (typeof shares !== 'number' || !Number.isFinite(shares) || shares <= 0) {
    reasons.push('non_positive_shares');
  }
  if (fxRate === null || !Number.isFinite(fxRate) || fxRate <= 0) {
    reasons.push('invalid_fx_rate');
  }
  if (
    typeof reportedMcap !== 'number' ||
    !Number.isFinite(reportedMcap) ||
    reportedMcap <= 0
  ) {
    reasons.push('non_positive_mcap');
  }

  // 7. Market Cap Equation Reconciliation: reported vs (sharePrice * sharesM / fxLocalPerUsd) (P0-2)
  let computedMcapUsdM: number | null = null;
  if (
    typeof price === 'number' &&
    Number.isFinite(price) &&
    price > 0 &&
    typeof shares === 'number' &&
    Number.isFinite(shares) &&
    shares > 0 &&
    fxRate !== null &&
    fxRate > 0
  ) {
    computedMcapUsdM = (price * shares) / fxRate;
    if (
      typeof reportedMcap === 'number' &&
      Number.isFinite(reportedMcap) &&
      reportedMcap > 0
    ) {
      // Allow 0.6% or $0.5M tolerance for display rounding / FX snapshot rounding
      const tolerance = Math.max(0.5, computedMcapUsdM * 0.006);
      if (Math.abs(reportedMcap - computedMcapUsdM) > tolerance) {
        reasons.push('mcap_reconciliation_mismatch');
      }
    }
  }

  // 7.5 Per-currency FX freshness & future-date check for cross-currency issuers (Round 2 & Round 3)
  const fxSoftReasons: string[] = [];
  if (currency !== 'USD' && !isDemoMode) {
    const fxKey = CCY_TO_FX_KEY[currency] ?? `USD${currency}`;
    const meta = fxMeta?.[fxKey];
    if (!meta || meta.status !== 'observed' || !isValidIsoTimestamp(meta.observedAtUtc)) {
      fxSoftReasons.push('stale_or_unverified_fx');
    } else {
      const fxObsMs = Date.parse(meta.observedAtUtc);
      if (fxObsMs - effectiveUpperMs > MAX_FUTURE_SKEW_MS) {
        reasons.push('future_fx_timestamp');
      } else if ((nowMs - fxObsMs) / 3_600_000 > maxStaleHours) {
        fxSoftReasons.push('stale_or_unverified_fx');
      }
    }
  }

  // 7.6 Financial metadata (independent per-field evidence binding: shares & netDebt NEVER borrow each other!)
  const sharesFallbackSource =
    capitalRecord?.reviewStatus === 'verified_filing' &&
    typeof shares === 'number' &&
    Number.isFinite(shares) &&
    capitalRecord.sharesM > 0 &&
    Math.abs(shares - capitalRecord.sharesM) / capitalRecord.sharesM <= 0.01
      ? capitalRecord.sourceDocument
      : null;
  const sharesCheck = validateFinancialField({
    field: 'shares',
    value: typeof shares === 'number' && Number.isFinite(shares) && shares > 0 ? shares : null,
    period: rawQuote.sharesPeriod,
    source: rawQuote.sharesSource,
    sourceId: rawQuote.sharesSourceId,
    fallbackSource: sharesFallbackSource,
    availableAt: rawQuote.sharesAvailableAt,
    validUntil: rawQuote.sharesValidUntil,
    reviewStatus: rawQuote.sharesReviewStatus,
    refDate,
    snapshotDate: snapshotDay,
    effectiveUpperMs,
    marketTimeZone,
    isDemoMode,
  });
  const netDebtCheck = validateFinancialField({
    field: 'net_debt',
    value: netDebt,
    period: rawQuote.netDebtPeriod,
    source: rawQuote.netDebtSource,
    sourceId: rawQuote.netDebtSourceId,
    fallbackSource: null,
    availableAt: rawQuote.netDebtAvailableAt,
    validUntil: rawQuote.netDebtValidUntil,
    reviewStatus: rawQuote.netDebtReviewStatus,
    refDate,
    snapshotDate: snapshotDay,
    effectiveUpperMs,
    marketTimeZone,
    isDemoMode,
  });
  for (const he of [...sharesCheck.hardErrors, ...netDebtCheck.hardErrors]) {
    reasons.push(he);
  }

  const hardExclusions = new Set([
    'duplicate_security_class',
    'security_state_conflict_master',
    'company_id_mismatch_master',
    'symbol_mismatch_master',
    'currency_mismatch_master',
    'unknown_quote_status',
    'invalid_observed_timestamp',
    'future_observed_timestamp',
    'observation_after_snapshot',
    'future_snapshot_timestamp',
    'future_fx_timestamp',
    'future_financial_filing',
    'baseline_filing_placeholder',
    'non_positive_price',
    'non_positive_shares',
    'invalid_fx_rate',
    'non_positive_mcap',
    'mcap_reconciliation_mismatch',
  ]);

  if (reasons.some((r) => hardExclusions.has(r))) {
    return buildExcluded(rawStatus === 'cached' ? 'cached' : 'missing', {
      sharePrice: typeof price === 'number' && Number.isFinite(price) && price > 0 ? price : null,
      sharesM: typeof shares === 'number' && Number.isFinite(shares) && shares > 0 ? shares : null,
      fxLocalPerUsd: fxRate,
      computedMarketCapUsdM: computedMcapUsdM,
      sharesEvidence: sharesCheck.evidence,
      netDebtEvidence: netDebtCheck.evidence,
    });
  }

  // Valid numeric & reconciled quote: now evaluate rankable vs scenarioOnly gates!
  const validPrice = price as number;
  const validShares = shares as number;
  const validFx = fxRate as number;
  const validMcap = reportedMcap as number;
  const evRawUsdM = netDebt !== null ? validMcap + netDebt : null;

  // Check filing share-count freshness against versioned capital structure archive (P0-2)
  let filingSensitivityMarketCapUsdM: number | null = null;
  if (
    capitalRecord &&
    capitalRecord.reviewStatus === 'verified_filing' &&
    capitalRecord.sharesM > 0
  ) {
    const shareDiffPct = Math.abs(validShares - capitalRecord.sharesM) / capitalRecord.sharesM;
    if (shareDiffPct > 0.01) {
      reasons.push('stale_share_count_vs_filing');
      filingSensitivityMarketCapUsdM = Number(
        ((validPrice * capitalRecord.sharesM) / validFx).toFixed(1)
      );
    }
  }

  // Financial metadata & cross-currency FX soft degradation gates (Round 2 Must-Fix 3)
  for (const sr of [...fxSoftReasons, ...sharesCheck.softReasons, ...netDebtCheck.softReasons]) {
    reasons.push(sr);
  }

  // Timestamp & staleness checks (P0-1)
  if (!observedAt) {
    reasons.push('missing_observed_timestamp');
  } else {
    const obsMs = Date.parse(observedAt);
    const obsAgeHours = (nowMs - obsMs) / 3_600_000;
    if (obsAgeHours > maxStaleHours) {
      reasons.push('stale_observed_timestamp');
    }
  }

  if (snapshotIsStale) {
    reasons.push('stale_snapshot');
  }
  if (rawStatus === 'cached') {
    reasons.push('cached_quote');
  }
  if (listingState === 'suspended') {
    reasons.push('suspended_security');
  }
  if (listingState === 'unknown') {
    reasons.push('unknown_security_state');
  }

  const isScenarioOnly = reasons.length > 0;

  return {
    companyGroup,
    companyId,
    securityId,
    master,
    capitalRecord,
    rawQuote,
    listingState,
    origin: rawStatus === 'cached' ? 'cached' : 'observed',
    quality: {
      eligibility: isScenarioOnly ? 'scenarioOnly' : 'rankable',
      reasons: [...new Set(reasons)],
      advisories,
      observedAt,
      fetchedAt,
      sourceId,
    },
    sharePrice: validPrice,
    sharesM: validShares,
    currency,
    fxLocalPerUsd: validFx,
    computedMarketCapUsdM: Number((computedMcapUsdM ?? validMcap).toFixed(1)),
    marketCapUsdM: validMcap,
    filingSensitivityMarketCapUsdM,
    netDebtUsdM: netDebt,
    evRawUsdM,
    sharesEvidence: sharesCheck.evidence,
    netDebtEvidence: netDebtCheck.evidence,
  };
}

/**
 * Normalizes a MarketSnapshot once for all downstream consumers (Au, Cu, A/H, Scatter, Exports).
 * Crash-proof against malformed rows (P0-5); enforces staleness & observation timestamps (P0-1).
 */
export function normalizeMarketSnapshot(
  raw: MarketSnapshot,
  options?: {
    asOfDate?: string | null;
    nowMs?: number;
    maxStaleHours?: number;
    isDemoMode?: boolean;
  }
): NormalizedMarketSnapshot {
  const shape = validateMarketSnapshotShape(raw);
  if (!shape.valid && shape.malformedEquityIndices.length === 0) {
    throw new Error(`Invalid MarketSnapshot: ${shape.error}`);
  }

  const nowMs = options?.nowMs ?? Date.now();
  const maxStaleHours = options?.maxStaleHours ?? DEFAULT_MAX_STALE_HOURS;
  const isDemoMode = Boolean(options?.isDemoMode);
  const parsedTs = Date.parse(raw.snapshotAtUtc);
  const snapshotIsFuture =
    Number.isFinite(parsedTs) && parsedTs - nowMs > MAX_FUTURE_SKEW_MS;
  const staleHours = Number.isFinite(parsedTs)
    ? Math.max(0, (nowMs - parsedTs) / 3_600_000)
    : null;
  const isStale = staleHours === null || staleHours > maxStaleHours;

  const cleanFx: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw.fx)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      cleanFx[k] = v;
    }
  }
  const cleanFxMeta: Record<string, FxRateMeta> = {};
  if (isPlainObject(raw.fxMeta)) {
    for (const [k, v] of Object.entries(raw.fxMeta)) {
      if (isPlainObject(v) && typeof v.rate === 'number' && Number.isFinite(v.rate) && v.rate > 0) {
        const status =
          v.status === 'observed' ||
          v.status === 'cached' ||
          v.status === 'missing' ||
          v.status === 'fixed_base'
            ? v.status
            : 'cached';
        cleanFxMeta[k] = {
          rate: v.rate,
          status,
          observedAtUtc: isValidIsoTimestamp(v.observedAtUtc) ? v.observedAtUtc : null,
          fetchedAtUtc: isValidIsoTimestamp(v.fetchedAtUtc) ? v.fetchedAtUtc : null,
          sourceId: typeof v.sourceId === 'string' ? v.sourceId : null,
        };
      }
    }
  }

  const malformedRows: { index: number; reason: string }[] = [];
  const validRawEquities: EquityQuoteSnapshot[] = [];
  const seenCount = new Map<string, number>();

  for (let i = 0; i < raw.equities.length; i++) {
    const item = raw.equities[i] as unknown;
    if (
      !isPlainObject(item) ||
      typeof item.companyGroup !== 'string' ||
      !item.companyGroup.trim()
    ) {
      malformedRows.push({
        index: i,
        reason: 'malformed_equity_record',
      });
      continue;
    }
    const eq = item as unknown as EquityQuoteSnapshot;
    validRawEquities.push(eq);
    seenCount.set(eq.companyGroup, (seenCount.get(eq.companyGroup) ?? 0) + 1);
  }

  const duplicateGroups = [...seenCount.entries()]
    .filter(([, count]) => count > 1)
    .map(([group]) => group);
  const dupSet = new Set(duplicateGroups);

  const equitiesByGroup = new Map<string, EvaluatedEquityQuote>();
  for (const eq of validRawEquities) {
    if (equitiesByGroup.has(eq.companyGroup)) continue;
    const evaluated = evaluateEquityQuality({
      companyGroup: eq.companyGroup,
      rawQuote: eq,
      fxPerUsd: cleanFx,
      fxMeta: cleanFxMeta,
      snapshotAtUtc: raw.snapshotAtUtc,
      asOfDate: options?.asOfDate ?? null,
      nowMs,
      snapshotIsStale: isStale,
      snapshotIsFuture,
      isDemoMode,
      maxStaleHours,
      isDuplicateClass: dupSet.has(eq.companyGroup),
    });
    equitiesByGroup.set(eq.companyGroup, evaluated);
  }

  const b = raw.benchmarks;
  const cnyPerUsd = resolveFxLocalPerUsd('CNY', cleanFx);
  const goldVal =
    typeof b.spotGoldUsdOz === 'number' && Number.isFinite(b.spotGoldUsdOz) && b.spotGoldUsdOz > 0
      ? b.spotGoldUsdOz
      : null;
  const silverVal =
    typeof b.spotSilverUsdOz === 'number' && Number.isFinite(b.spotSilverUsdOz) && b.spotSilverUsdOz > 0
      ? b.spotSilverUsdOz
      : null;
  const cuTonVal =
    typeof b.spotCopperUsdTon === 'number' && Number.isFinite(b.spotCopperUsdTon) && b.spotCopperUsdTon > 0
      ? b.spotCopperUsdTon
      : null;
  const cuLbVal =
    typeof b.spotCopperUsdLb === 'number' && Number.isFinite(b.spotCopperUsdLb) && b.spotCopperUsdLb > 0
      ? b.spotCopperUsdLb
      : null;
  const brentVal =
    typeof b.brentOilUsdBbl === 'number' && Number.isFinite(b.brentOilUsdBbl) && b.brentOilUsdBbl > 0
      ? b.brentOilUsdBbl
      : null;
  const sgeVal =
    typeof b.sgeAu9999RmbG === 'number' && Number.isFinite(b.sgeAu9999RmbG) && b.sgeAu9999RmbG > 0
      ? b.sgeAu9999RmbG
      : null;

  const sgeUsdOz =
    sgeVal !== null && cnyPerUsd !== null ? rmbPerGramToUsdPerOz(sgeVal, cnyPerUsd) : null;
  const sgeVsComexProxySpreadUsdOz =
    sgeUsdOz !== null && goldVal !== null ? Number((sgeUsdOz - goldVal).toFixed(2)) : null;
  const parityRmbG =
    goldVal !== null && cnyPerUsd !== null ? (goldVal * cnyPerUsd) / 31.1034768 : null;
  const sgeVsComexProxySpreadRmbG =
    sgeVal !== null && parityRmbG !== null ? Number((sgeVal - parityRmbG).toFixed(2)) : null;

  const benchUpperMs = Number.isFinite(parsedTs) ? Math.min(nowMs, parsedTs) : nowMs;
  const isTimestampFresh = (ts: unknown): boolean => {
    if (!isValidIsoTimestamp(ts)) return false;
    const ms = Date.parse(ts);
    if (ms - benchUpperMs > MAX_FUTURE_SKEW_MS) return false;
    return (nowMs - ms) / 3_600_000 <= maxStaleHours;
  };
  const goldObservedAt = isValidIsoTimestamp(b.goldObservedAtUtc) ? b.goldObservedAtUtc : null;
  const copperObservedAt = isValidIsoTimestamp(b.copperObservedAtUtc)
    ? b.copperObservedAtUtc
    : null;
  const goldBenchmarkFresh =
    isDemoMode ||
    (goldVal !== null &&
      (b.goldStatus === 'observed' || (b.goldStatus === undefined && goldObservedAt !== null)) &&
      isTimestampFresh(goldObservedAt));
  const copperBenchmarkFresh =
    isDemoMode ||
    (cuTonVal !== null &&
      (b.copperStatus === 'observed' ||
        (b.copperStatus === undefined && copperObservedAt !== null)) &&
      isTimestampFresh(copperObservedAt));

  return {
    raw,
    snapshotAtUtc: raw.snapshotAtUtc,
    snapshotDate: raw.snapshotDate,
    isStale,
    staleHours,
    fx: cleanFx,
    fxMeta: cleanFxMeta,
    benchmarks: {
      goldFuturesProxy: {
        id: 'comex_gold_proxy',
        labelCn: 'COMEX 黄金期货代理 (GC=F)',
        instrument: 'COMEX Gold Continuous Futures Proxy',
        sourceSymbol: 'GC=F',
        value: goldVal,
        unit: 'USD/oz',
        currency: 'USD',
        origin: goldVal !== null ? (b.goldStatus === 'cached' ? 'cached' : 'proxy') : 'missing',
        isIndependentSpot: false,
        observedAt: goldObservedAt,
        fetchedAt: raw.snapshotAtUtc,
        sourceId: 'yahoo_chart_v8:GC=F',
        disclaimer: '取自 Yahoo GC=F 连续期货代理，非伦敦金现货 (LBMA) 或特定到期月实盘合约。',
      },
      goldBenchmarkFresh,
      silverFuturesProxy: {
        id: 'comex_silver_proxy',
        labelCn: 'COMEX 白银期货代理 (SI=F)',
        instrument: 'COMEX Silver Continuous Futures Proxy',
        sourceSymbol: 'SI=F',
        value: silverVal,
        unit: 'USD/oz',
        currency: 'USD',
        origin: silverVal !== null ? 'proxy' : 'missing',
        isIndependentSpot: false,
        observedAt: null,
        fetchedAt: raw.snapshotAtUtc,
        sourceId: 'yahoo_chart_v8:SI=F',
        disclaimer: '取自 Yahoo SI=F 连续期货代理，非独立现货报价。',
      },
      copperFuturesProxyTon: {
        id: 'comex_copper_proxy_ton',
        labelCn: 'COMEX 铜期货折吨代理 (HG=F)',
        instrument: 'COMEX High-Grade Copper Futures Proxy (Converted to USD/t)',
        sourceSymbol: 'HG=F',
        value: cuTonVal,
        unit: 'USD/t',
        currency: 'USD',
        origin: cuTonVal !== null ? (b.copperStatus === 'cached' ? 'cached' : 'proxy') : 'missing',
        isIndependentSpot: false,
        observedAt: copperObservedAt,
        fetchedAt: raw.snapshotAtUtc,
        sourceId: 'yahoo_chart_v8:HG=F',
        disclaimer: '由 COMEX HG=F 美元/磅乘以 2,204.62262 折算，非 LME 三个月官方价，亦非上海期铜独立报价。',
      },
      copperFuturesProxyLb: {
        id: 'comex_copper_proxy_lb',
        labelCn: 'COMEX 铜期货代理 (HG=F)',
        instrument: 'COMEX High-Grade Copper Futures Proxy',
        sourceSymbol: 'HG=F',
        value: cuLbVal,
        unit: 'USD/lb',
        currency: 'USD',
        origin: cuLbVal !== null ? (b.copperStatus === 'cached' ? 'cached' : 'proxy') : 'missing',
        isIndependentSpot: false,
        observedAt: copperObservedAt,
        fetchedAt: raw.snapshotAtUtc,
        sourceId: 'yahoo_chart_v8:HG=F',
        disclaimer: '取自 Yahoo HG=F 期货代理，非 LME 现货价。',
      },
      copperBenchmarkFresh,
      brentFuturesProxy: {
        id: 'brent_futures_proxy',
        labelCn: '布伦特原油期货代理 (BZ=F)',
        instrument: 'Brent Crude Continuous Futures Proxy',
        sourceSymbol: 'BZ=F',
        value: brentVal,
        unit: 'USD/bbl',
        currency: 'USD',
        origin: brentVal !== null ? 'proxy' : 'missing',
        isIndependentSpot: false,
        observedAt: null,
        fetchedAt: raw.snapshotAtUtc,
        sourceId: 'yahoo_chart_v8:BZ=F',
        disclaimer: '取自 Yahoo BZ=F 连续期货代理。',
      },
      sgeAu9999: {
        id: 'sge_au9999',
        labelCn: '上金所 Au99.99 参考价',
        instrument: 'SGE Au99.99',
        sourceSymbol: '118.AU9999',
        value: sgeVal,
        unit: 'RMB/g',
        currency: 'CNY',
        origin: b.sgeStatus === 'cached' ? 'cached' : sgeVal !== null ? 'observed' : 'missing',
        isIndependentSpot: true,
        observedAt: isValidIsoTimestamp(b.sgeObservedAtUtc) ? b.sgeObservedAtUtc : null,
        fetchedAt: raw.snapshotAtUtc,
        sourceId: 'eastmoney_push2:118.AU9999',
        disclaimer: '上金所 Au99.99 抓取参考价；与 COMEX GC=F 对比为跨市场代理价差，非沪伦金现货实测价差。',
      },
      sgeVsComexProxySpreadUsdOz,
      sgeVsComexProxySpreadRmbG,
      tips10yYieldPct:
        typeof b.tips10yYieldPct === 'number' && Number.isFinite(b.tips10yYieldPct)
          ? b.tips10yYieldPct
          : null,
      tips10yDate: typeof b.tips10yDate === 'string' && b.tips10yDate ? b.tips10yDate : null,
      breakeven10yPct:
        typeof b.breakeven10yPct === 'number' && Number.isFinite(b.breakeven10yPct)
          ? b.breakeven10yPct
          : null,
      broadUsdIndex:
        typeof b.broadUsdIndex === 'number' && Number.isFinite(b.broadUsdIndex)
          ? b.broadUsdIndex
          : null,
      macroDate: typeof b.macroDate === 'string' && b.macroDate ? b.macroDate : null,
    },
    equitiesByGroup,
    duplicateGroups,
    malformedRows,
  };
}
