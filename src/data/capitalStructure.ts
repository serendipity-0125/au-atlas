/**
 * Versioned Capital Structure & Net Debt Registry (P0-2, Round 2 Must-Fix 4 & Round 3 Fix 2)
 *
 * Strictly separates:
 * - `effectiveFrom` / `effectiveTo`: economic effective date interval (YYYY-MM-DD)
 * - `visibleFrom`: point-in-time public disclosure date (YYYY-MM-DD)
 * - `visibleFromUtc`: optional exact/conservative UTC visibility boundary so intraday queries
 *   on a disclosure day before an unverified announcement timestamp NEVER leak post-filing share counts!
 * - `registrationStatus` & `effectiveDateBasis`: distinguishes official HKEX Next Day Disclosure Return /
 *   share-change confirmation from expected listing dates pending issuance.
 */

export type CapitalReviewStatus = 'verified_filing' | 'pending_latest_filing_review';
export type CapitalRegistrationStatus = 'registered' | 'pending_registration';
export type EffectiveDateBasis =
  | 'registered_filing'
  | 'next_day_disclosure_return'
  | 'expected_listing_pending_registration'
  | 'announcement_date';

export interface CapitalStructureVersion {
  companyGroup: string;
  companyId: string;
  /** Economic effective start date (inclusive, YYYY-MM-DD) */
  effectiveFrom: string;
  /** Economic effective end date (inclusive, YYYY-MM-DD) or null if open-ended */
  effectiveTo: string | null;
  /** Point-in-time date when this filing/evidence became publicly visible (YYYY-MM-DD) */
  visibleFrom: string;
  /**
   * Optional UTC visibility boundary on `visibleFrom` when intraday submission timestamp is unverified.
   * For example, `'2025-04-09T23:59:59Z'` ensures intraday queries on 2025-04-09 before announcement
   * confirmation still resolve the prior confirmed share count!
   */
  visibleFromUtc?: string | null;
  /** Whether share issuance/change is formally confirmed vs pending confirmation */
  registrationStatus: CapitalRegistrationStatus;
  /** Evidentiary basis of `effectiveFrom` */
  effectiveDateBasis: EffectiveDateBasis;
  /** Confirmed total issued shares (millions) */
  sharesM: number;
  /** Optional exercised-but-unissued additional shares (millions), e.g., over-allotment before issuance */
  pendingAdditionalSharesM?: number | null;
  /** Explicit valuation basis */
  basisType: 'A_EQUIV_TOTAL' | 'SINGLE_CLASS' | 'MULTI_CLASS_SPLIT' | 'ADR_EQUIV';
  basisNoteCn: string;
  /** Latest reported net debt ($M) for this period, or null if not yet independently audited */
  netDebtUsdM: number | null;
  /** Contemporaneous filing date of `sourceDocument` (NEVER a future report!) */
  filingDate: string | null;
  sourceDocument: string;
  sourceUrl: string | null;
  reviewStatus: CapitalReviewStatus;
}

export const CAPITAL_STRUCTURE_ARCHIVE: CapitalStructureVersion[] = [
  // ==================== 赤峰黄金 (600988.SS / 6693.HK) — Official HKEX Point-in-Time H-Share Timeline ====================
  // Stage 1: Pre-H-share IPO (1,663,911,378 A-shares)
  {
    companyGroup: '赤峰黄金',
    companyId: 'chifeng',
    effectiveFrom: '2024-01-01',
    effectiveTo: '2025-03-09',
    visibleFrom: '2024-03-30',
    visibleFromUtc: null,
    registrationStatus: 'registered',
    effectiveDateBasis: 'registered_filing',
    sharesM: 1663.911378,
    pendingAdditionalSharesM: null,
    basisType: 'SINGLE_CLASS',
    basisNoteCn: 'H 股首发上市前单一 A 股已发行总股本 1,663,911,378 股',
    netDebtUsdM: 210,
    filingDate: '2024-03-30',
    sourceDocument: '赤峰黄金 2023 年年度报告 / H 股招股书首发前已发行总股本（1,663,911,378 股）',
    sourceUrl: null,
    reviewStatus: 'verified_filing',
  },
  // Stage 2: Post-Base H-Share IPO, Pre-Over-Allotment Exercise (1,663,911,378 + 205,652,000 = 1,869,563,378)
  {
    companyGroup: '赤峰黄金',
    companyId: 'chifeng',
    effectiveFrom: '2025-03-10',
    effectiveTo: '2025-04-05',
    visibleFrom: '2025-03-09',
    visibleFromUtc: null,
    registrationStatus: 'registered',
    effectiveDateBasis: 'announcement_date',
    sharesM: 1869.563378,
    pendingAdditionalSharesM: null,
    basisType: 'A_EQUIV_TOTAL',
    basisNoteCn:
      'H 股首发（不含尚未行使的超额配股权）：原股本 1,663,911,378 + 首发新发 205,652,000 = 1,869,563,378 股；2025-04-02 港交所 3 月证券变动月报亦佐证 3 月末 H 股为 205,652,000 股',
    netDebtUsdM: null,
    filingDate: '2025-03-09',
    sourceDocument: '赤峰黄金 H 股全球发售配发结果公告（2025-03-09，首发新发 205,652,000 股；后续 2025-04-02 月报佐证）',
    sourceUrl: 'https://www1.hkexnews.hk/listedco/listconews/sehk/2025/0402/2025040201992_c.pdf',
    reviewStatus: 'verified_filing',
  },
  // Stage 3: Over-Allotment Exercised (2025-04-04), Pending Issuance Confirmation (2025-04-06 through 2025-04-09 pre-announcement)
  {
    companyGroup: '赤峰黄金',
    companyId: 'chifeng',
    effectiveFrom: '2025-04-06',
    effectiveTo: '2025-04-09',
    visibleFrom: '2025-04-06',
    visibleFromUtc: null,
    registrationStatus: 'pending_registration',
    effectiveDateBasis: 'expected_listing_pending_registration',
    sharesM: 1869.563378,
    pendingAdditionalSharesM: 30.8478,
    basisType: 'A_EQUIV_TOTAL',
    basisNoteCn:
      '2025-04-06 港交所公告披露 30,847,800 股超额配股权已于 2025-04-04 行使并预计 2025-04-09 开始交易；在 4 月 9 日翌日披露报表正式刊发前（含 4 月 9 日未核公告时刻前的盘中截面），仍沿用已发行基数 1,869,563,378 股并单列待发行超配 30,847,800 股',
    netDebtUsdM: null,
    filingDate: '2025-04-06',
    sourceDocument: '赤峰黄金港交所公告（2025-04-06，行使超额配股权 30,847,800 股，预计 2025-04-09 发行上市）',
    sourceUrl: 'https://www1.hkexnews.hk/listedco/listconews/sehk/2025/0406/2025040600051.pdf',
    reviewStatus: 'verified_filing',
  },
  // Stage 4: Official HKEX Next Day Disclosure Return (2025-04-09 p.1) — Over-allotment +30,847,800 Issued => 1,900,411,178!
  // Intraday guard: visibleFromUtc = '2025-04-09T23:59:59Z' so intraday queries on 2025-04-09 before verified announcement time
  // cannot leak post-filing shares, while post-announcement 2025-04-09 and 2025-04-10..2025-05-19 resolve 1,900,411,178!
  {
    companyGroup: '赤峰黄金',
    companyId: 'chifeng',
    effectiveFrom: '2025-04-09',
    effectiveTo: '2025-05-19',
    visibleFrom: '2025-04-09',
    visibleFromUtc: '2025-04-09T23:59:59Z',
    registrationStatus: 'registered',
    effectiveDateBasis: 'next_day_disclosure_return',
    sharesM: 1900.411178,
    pendingAdditionalSharesM: null,
    basisType: 'A_EQUIV_TOTAL',
    basisNoteCn:
      '港交所 2025-04-09 翌日披露报表第 1 页确认当日增发 30,847,800 股 H 股，H 股期末 236,499,800 股，A+H 总股本 1,900,411,178 股；因未核精确盘中刊发时刻，4 月 9 日盘中公告前禁止提前使用',
    netDebtUsdM: null,
    filingDate: '2025-04-09',
    sourceDocument: '赤峰黄金港交所 2025-04-09 翌日披露报表第 1 页（变动日 4 月 9 日，增发 30,847,800 股，H 股期末 236,499,800 股）',
    sourceUrl: 'https://www1.hkexnews.hk/listedco/listconews/sehk/2025/0409/2025040900951.pdf#page=1',
    reviewStatus: 'verified_filing',
  },
  // Stage 5: Corroborating 2025-05-20 Company Announcement (total new issuance 236,499,800 => 1,900,411,178)
  {
    companyGroup: '赤峰黄金',
    companyId: 'chifeng',
    effectiveFrom: '2025-05-20',
    effectiveTo: '2026-10-23',
    visibleFrom: '2025-05-20',
    visibleFromUtc: null,
    registrationStatus: 'registered',
    effectiveDateBasis: 'registered_filing',
    sharesM: 1900.411178,
    pendingAdditionalSharesM: null,
    basisType: 'A_EQUIV_TOTAL',
    basisNoteCn:
      'A 股等价估值口径（600988.SS × 已确认 A+H 合计总股本 1,900,411,178 股；2025-05-20 公司公告作为 4 月 9 日翌日披露报表之后续佐证）',
    netDebtUsdM: null,
    filingDate: '2025-05-20',
    sourceDocument: '赤峰黄金 2025-05-20 公司公告（后续佐证合计新发 236,499,800 股含超配 30,847,800 股，总股本 1,900,411,178 股）',
    sourceUrl: 'https://www.hkexnews.hk/listedco/listconews/sehk/2025/0520/2025052001295_c.pdf',
    reviewStatus: 'verified_filing',
  },
  // Stage 6: Subsequent 2026 Q3 Report Confirmation (visible from 2026-10-24 onward only!)
  {
    companyGroup: '赤峰黄金',
    companyId: 'chifeng',
    effectiveFrom: '2026-10-24',
    effectiveTo: null,
    visibleFrom: '2026-10-24',
    visibleFromUtc: null,
    registrationStatus: 'registered',
    effectiveDateBasis: 'registered_filing',
    sharesM: 1900.411178,
    pendingAdditionalSharesM: null,
    basisType: 'A_EQUIV_TOTAL',
    basisNoteCn:
      'A 股等价估值口径（600988.SS × 2026 Q3 确认 A+H 合计总股本 1,900,411,178 股；未拆 A/H 分腿折价）',
    netDebtUsdM: null,
    filingDate: '2026-10-24',
    sourceDocument: '赤峰黄金 2026 年第三季度报告第 9 页（确认总股本 1,900,411,178 股）',
    sourceUrl: 'https://static.cninfo.com.cn/finalpage/2026-10-24/1225619492.PDF#page=9',
    reviewStatus: 'verified_filing',
  },
  // ==================== 紫金矿业 (601899.SS / 2899.HK) ====================
  {
    companyGroup: '紫金矿业',
    companyId: 'zijin',
    effectiveFrom: '2024-01-01',
    effectiveTo: null,
    visibleFrom: '2025-03-21',
    visibleFromUtc: null,
    registrationStatus: 'registered',
    effectiveDateBasis: 'registered_filing',
    sharesM: 26578,
    pendingAdditionalSharesM: null,
    basisType: 'A_EQUIV_TOTAL',
    basisNoteCn: 'A 股等价估值（601899.SS × A+H 合计股本，2024 年报基线；2025–2026 后续股本/净债务变动待核）',
    netDebtUsdM: 15800,
    filingDate: '2025-03-21',
    sourceDocument: '紫金矿业 2024 年年度报告（后续最新季报股本与净债务待核）',
    sourceUrl: 'https://www.zijinmining.com/upload/file/2025/04/25/82a3a18e2e544232ae7fbe2825fa9308.pdf#page=38',
    reviewStatus: 'pending_latest_filing_review',
  },
  // ==================== 山东黄金 (600547.SS / 1787.HK) ====================
  {
    companyGroup: '山东黄金',
    companyId: 'sdgold',
    effectiveFrom: '2024-01-01',
    effectiveTo: null,
    visibleFrom: '2025-03-28',
    visibleFromUtc: null,
    registrationStatus: 'registered',
    effectiveDateBasis: 'registered_filing',
    sharesM: 4473,
    pendingAdditionalSharesM: null,
    basisType: 'A_EQUIV_TOTAL',
    basisNoteCn: 'A 股等价估值（600547.SS × A+H 总股本，2024 年报基线；最新报告期股本待核）',
    netDebtUsdM: 6400,
    filingDate: null,
    sourceDocument: '山东黄金 2024 年报基线（待核最新季报股本变动）',
    sourceUrl: null,
    reviewStatus: 'pending_latest_filing_review',
  },
  // ==================== 洛阳钼业 (603993.SS / 3993.HK) ====================
  {
    companyGroup: '洛阳钼业',
    companyId: 'cmoc',
    effectiveFrom: '2024-01-01',
    effectiveTo: null,
    visibleFrom: '2025-03-22',
    visibleFromUtc: null,
    registrationStatus: 'registered',
    effectiveDateBasis: 'registered_filing',
    sharesM: 21599,
    pendingAdditionalSharesM: null,
    basisType: 'A_EQUIV_TOTAL',
    basisNoteCn: 'A 股等价估值（603993.SS × A+H 总股本，2024 年报基线；最新报告期股本待核）',
    netDebtUsdM: 1450,
    filingDate: null,
    sourceDocument: '洛阳钼业 2024 年报基线（待核最新季报股本变动）',
    sourceUrl: null,
    reviewStatus: 'pending_latest_filing_review',
  },
  // ==================== 江西铜业 (600362.SS / 0358.HK) ====================
  {
    companyGroup: '江西铜业',
    companyId: 'jiangxi-copper',
    effectiveFrom: '2024-01-01',
    effectiveTo: null,
    visibleFrom: '2025-03-28',
    visibleFromUtc: null,
    registrationStatus: 'registered',
    effectiveDateBasis: 'registered_filing',
    sharesM: 3463,
    pendingAdditionalSharesM: null,
    basisType: 'A_EQUIV_TOTAL',
    basisNoteCn: 'A 股等价估值（600362.SS × A+H 总股本，2024 年报基线；最新报告期股本待核）',
    netDebtUsdM: 1820,
    filingDate: null,
    sourceDocument: '江西铜业 2024 年报基线（待核最新季报股本变动）',
    sourceUrl: null,
    reviewStatus: 'pending_latest_filing_review',
  },
];

function isRecordVisibleAt(
  rec: CapitalStructureVersion,
  knownDate: string,
  knownUtcMs: number | null,
  intradayPhase?: 'pre_announcement' | 'post_announcement'
): boolean {
  if (rec.visibleFrom > knownDate) return false;
  if (rec.visibleFrom === knownDate && rec.visibleFromUtc) {
    if (intradayPhase === 'post_announcement') return true;
    if (intradayPhase === 'pre_announcement') return false;
    if (knownUtcMs !== null) {
      const visMs = Date.parse(rec.visibleFromUtc);
      if (Number.isFinite(visMs) && knownUtcMs < visMs) {
        return false;
      }
    } else {
      // Plain date-only query on a filing day whose exact intraday filing timestamp is unverified:
      // conservatively do NOT assume intraday visibility before announcement!
      return false;
    }
  }
  return true;
}

/**
 * Resolves the capital structure version effective on `asOfDate` (YYYY-MM-DD or full ISO timestamp)
 * AND publicly visible at `knownAsOfDate` / `knownAsOfUtc`.
 *
 * Strictly prevents both multi-day AND intraday look-ahead bias:
 * - On `2025-04-09` intraday before announcement (or plain date without post_announcement), returns `1,869,563,378` + pending `30.8478M`.
 * - On `2025-04-09` post-announcement (`intradayPhase: 'post_announcement'` or `'2025-04-09T23:59:59Z'`) and `2025-04-10..2025-05-19`, returns `1,900,411,178` citing HKEX 2025-04-09 Next Day Disclosure Return p.1.
 * - On `2025-05-20`, returns `1,900,411,178` citing 2025-05-20 corroborating announcement.
 */
export function resolveCapitalStructureAtDate(
  companyGroup: string,
  asOfDate?: string | null,
  options?: {
    knownAsOfDate?: string | null;
    knownAsOfUtc?: string | null;
    intradayPhase?: 'pre_announcement' | 'post_announcement';
  }
): CapitalStructureVersion | null {
  const candidates = CAPITAL_STRUCTURE_ARCHIVE.filter(
    (c) => c.companyGroup === companyGroup
  );
  if (candidates.length === 0) return null;

  const rawKnown = options?.knownAsOfUtc ?? options?.knownAsOfDate ?? asOfDate ?? null;
  const knownDate = rawKnown ? rawKnown.slice(0, 10) : null;
  const knownUtcMs =
    rawKnown && rawKnown.includes('T') && Number.isFinite(Date.parse(rawKnown))
      ? Date.parse(rawKnown)
      : null;

  if (!asOfDate) {
    const pool = knownDate
      ? candidates.filter((c) =>
          isRecordVisibleAt(c, knownDate, knownUtcMs, options?.intradayPhase)
        )
      : candidates;
    if (pool.length === 0) return null;
    return pool.find((c) => c.effectiveTo === null) ?? pool[pool.length - 1];
  }

  const ref = asOfDate.slice(0, 10);
  const effectiveKnown = knownDate ?? ref;

  const matching = candidates.filter(
    (c) =>
      ref >= c.effectiveFrom &&
      (c.effectiveTo === null || ref <= c.effectiveTo) &&
      isRecordVisibleAt(c, effectiveKnown, knownUtcMs, options?.intradayPhase)
  );
  if (matching.length === 0) return null;

  matching.sort((a, b) => {
    const visCmp = b.visibleFrom.localeCompare(a.visibleFrom);
    if (visCmp !== 0) return visCmp;
    return b.effectiveFrom.localeCompare(a.effectiveFrom);
  });
  return matching[0];
}
