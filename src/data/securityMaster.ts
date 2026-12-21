import type { SecurityState } from '../types/market';

export type SecurityClassType =
  | 'A_SHARE'
  | 'A_EQUIV_TOTAL'
  | 'HK_SHARE'
  | 'COMMON'
  | 'ADR'
  | 'STATE_UNLISTED';

export type AiscCorporateGaStatus = 'included' | 'excluded' | 'unknown';

export interface SecurityMasterRecord {
  /** Stable lowercase slug for routing & persistence (e.g. 'zijin', 'yulong') */
  companyId: string;
  /** Issuer legal/entity identifier */
  issuerId: string;
  /** Primary tracked security identifier (exchange:symbol) or null if unlisted */
  securityId: string | null;
  /** Legacy display key matching COMPANY_PROFILES & COPPER_COMPANY_PROFILES */
  companyGroup: string;
  /** Primary listing exchange */
  exchange: string;
  /** Share class / valuation basis */
  securityClass: SecurityClassType;
  /** Explicit valuation basis label shown in UI & exports */
  marketCapBasisCn: string;
  /** Primary quote currency */
  currency: string;
  /** Yahoo Finance symbol if listed */
  yahooSymbol: string | null;
  /** Effective start date of this security mapping (YYYY-MM-DD or null if historical unverified) */
  validFrom: string | null;
  /** Effective end date if delisted/replaced (null if active; never equate announcement date with last trading day without filing check) */
  validTo: string | null;
  /** Current cross-section security state */
  state: SecurityState;
  /** Disclosure/announcement date of state change if applicable */
  statusAnnouncementDate: string | null;
  /** Confirmed effective date of state change (null if pending primary-filing verification) */
  statusEffectiveDate: string | null;
  /** Provenance note for security state */
  statusEvidence: string;
  /** Verified official URL if available (null when not verified — never link to generic homepages) */
  statusEvidenceUrl: string | null;
  /** Reporting period & source for static share count in snapshot script */
  shareCountPeriod: string;
  shareCountSource: string;
  /** Reporting period & source for static net debt in snapshot script */
  netDebtPeriod: string;
  netDebtSource: string;
  /** Whether disclosed corporate AISC already includes corporate G&A per WGC standard */
  aiscCorporateGaStatus: AiscCorporateGaStatus;
  aiscBasisNote: string;
  /** Commodities this issuer participates in */
  commodities: ('Au' | 'Cu')[];
}

function makeRecord(
  partial: Omit<
    SecurityMasterRecord,
    | 'issuerId'
    | 'validFrom'
    | 'validTo'
    | 'statusAnnouncementDate'
    | 'statusEffectiveDate'
    | 'statusEvidence'
    | 'statusEvidenceUrl'
    | 'shareCountPeriod'
    | 'shareCountSource'
    | 'netDebtPeriod'
    | 'netDebtSource'
    | 'aiscCorporateGaStatus'
    | 'aiscBasisNote'
  > &
    Partial<
      Pick<
        SecurityMasterRecord,
        | 'issuerId'
        | 'validFrom'
        | 'validTo'
        | 'statusAnnouncementDate'
        | 'statusEffectiveDate'
        | 'statusEvidence'
        | 'statusEvidenceUrl'
        | 'shareCountPeriod'
        | 'shareCountSource'
        | 'netDebtPeriod'
        | 'netDebtSource'
        | 'aiscCorporateGaStatus'
        | 'aiscBasisNote'
      >
    >
): SecurityMasterRecord {
  return {
    issuerId: partial.issuerId ?? `issuer:${partial.companyId}`,
    validFrom: partial.validFrom ?? null,
    validTo: partial.validTo ?? null,
    statusAnnouncementDate: partial.statusAnnouncementDate ?? null,
    statusEffectiveDate: partial.statusEffectiveDate ?? null,
    statusEvidence:
      partial.statusEvidence ??
      (partial.state === 'private'
        ? '国有独资/非上市主体，无可比二级市场股价'
        : '公开交易所挂牌证券（交易状态待接入交易所日历核验）'),
    statusEvidenceUrl: partial.statusEvidenceUrl ?? null,
    shareCountPeriod: partial.shareCountPeriod ?? '2024 年报/公开披露基线（待定期复核）',
    shareCountSource: partial.shareCountSource ?? '公司公开财报及交易所公告',
    netDebtPeriod: partial.netDebtPeriod ?? '2024 年报基线（有息负债减现金，待季报更新）',
    netDebtSource: partial.netDebtSource ?? '公司公开年报资产负债表',
    aiscCorporateGaStatus: partial.aiscCorporateGaStatus ?? 'unknown',
    aiscBasisNote:
      partial.aiscBasisNote ??
      '未核验该口径是否已含总部管理费（WGC AISC 准则包含公司级 G&A，中资财报多按营业成本推算），请结合 0%↔7% 敏感性区间判断',
    ...partial,
  };
}

export const SECURITY_MASTER: SecurityMasterRecord[] = [
  // ==================== 20 Chinese Gold Issuers ====================
  makeRecord({
    companyId: 'zijin',
    securityId: 'SSE:601899',
    companyGroup: '紫金矿业',
    exchange: 'SSE / HKEX',
    securityClass: 'A_EQUIV_TOTAL',
    marketCapBasisCn: 'A 股等价估值（601899.SS × A+H 总股本，未按 A/H 分腿折价拆算）',
    currency: 'CNY',
    yahooSymbol: '601899.SS',
    state: 'listed',
    commodities: ['Au', 'Cu'],
    shareCountPeriod: '2024 年报期末总股本 26,578 百万股（含 A+H）',
    shareCountSource: '紫金矿业 2024 年年度报告',
    aiscCorporateGaStatus: 'unknown',
    aiscBasisNote: '中资财报无 WGC 调节表，AISC 为矿产金单位销售成本加维持资本开支口径估算，总部费归属待核',
  }),
  makeRecord({
    companyId: 'sdgold',
    securityId: 'SSE:600547',
    companyGroup: '山东黄金',
    exchange: 'SSE / HKEX',
    securityClass: 'A_EQUIV_TOTAL',
    marketCapBasisCn: 'A 股等价估值（600547.SS × A+H 总股本）',
    currency: 'CNY',
    yahooSymbol: '600547.SS',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'zhongjin',
    securityId: 'SSE:600489',
    companyGroup: '中金黄金',
    exchange: 'SSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '600489.SS',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'zhaojin',
    securityId: 'HKEX:1818',
    companyGroup: '招金矿业',
    exchange: 'HKEX',
    securityClass: 'HK_SHARE',
    marketCapBasisCn: '港股全流通口径（1818.HK × 总股本含内资股等价估值）',
    currency: 'HKD',
    yahooSymbol: '1818.HK',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'chifeng',
    securityId: 'SSE:600988',
    companyGroup: '赤峰黄金',
    exchange: 'SSE / HKEX',
    securityClass: 'A_EQUIV_TOTAL',
    marketCapBasisCn: 'A 股等价估值（600988.SS × A+H 合计总股本 1,900.411178 百万股；H 股发行后已按 2025 年报及 2026 三季报第 9 页核验，未拆 A/H 分腿折价）',
    currency: 'CNY',
    yahooSymbol: '600988.SS',
    state: 'listed',
    commodities: ['Au'],
    shareCountPeriod: '2026 三季报第 9 页（1,900,411,178 股，2025-03 H 股发行后）',
    shareCountSource: '赤峰黄金 2025 年年报股份变动表 & 2026 年三季报第 9 页',
  }),
  makeRecord({
    companyId: 'shanjin',
    securityId: 'SZSE:000975',
    companyGroup: '山金国际',
    exchange: 'SZSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '000975.SZ',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'lingbao',
    securityId: 'HKEX:3330',
    companyGroup: '灵宝黄金',
    exchange: 'HKEX',
    securityClass: 'HK_SHARE',
    marketCapBasisCn: '港股全流通口径（3330.HK × 总股本）',
    currency: 'HKD',
    yahooSymbol: '3330.HK',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'hunan-gold',
    securityId: 'SZSE:002155',
    companyGroup: '湖南黄金',
    exchange: 'SZSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '002155.SZ',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'hengbang',
    securityId: 'SZSE:002237',
    companyGroup: '恒邦股份',
    exchange: 'SZSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '002237.SZ',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'cgg-intl',
    securityId: 'HKEX:2099',
    companyGroup: '中国黄金国际',
    exchange: 'HKEX / TSX',
    securityClass: 'HK_SHARE',
    marketCapBasisCn: '港股挂牌普通股（2099.HK）',
    currency: 'HKD',
    yahooSymbol: '2099.HK',
    state: 'listed',
    commodities: ['Au', 'Cu'],
  }),
  makeRecord({
    companyId: 'xibu-gold',
    securityId: 'SSE:601069',
    companyGroup: '西部黄金',
    exchange: 'SSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '601069.SS',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'sichuan-gold',
    securityId: 'SZSE:001337',
    companyGroup: '四川黄金',
    exchange: 'SZSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '001337.SZ',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'zhongrun',
    securityId: 'SZSE:000506',
    companyGroup: '招金黄金(中润)',
    exchange: 'SZSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '000506.SZ',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'xiaocheng',
    securityId: 'SZSE:300139',
    companyGroup: '晓程科技',
    exchange: 'SZSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '300139.SZ',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'wanguo',
    securityId: 'HKEX:3939',
    companyGroup: '万国黄金集团',
    exchange: 'HKEX',
    securityClass: 'HK_SHARE',
    marketCapBasisCn: '港股普通股（3939.HK）',
    currency: 'HKD',
    yahooSymbol: '3939.HK',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'tongguan',
    securityId: 'HKEX:0340',
    companyGroup: '潼关黄金',
    exchange: 'HKEX',
    securityClass: 'HK_SHARE',
    marketCapBasisCn: '港股普通股（0340.HK）',
    currency: 'HKD',
    yahooSymbol: '0340.HK',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'jihai',
    securityId: 'HKEX:2489',
    companyGroup: '集海资源',
    exchange: 'HKEX',
    securityClass: 'HK_SHARE',
    marketCapBasisCn: '港股普通股（2489.HK）',
    currency: 'HKD',
    yahooSymbol: '2489.HK',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'yulong',
    securityId: 'SSE:601028',
    companyGroup: '玉龙股份',
    exchange: 'SSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '已终止上市（历史档案保留，不参与当期横评）',
    currency: 'CNY',
    yahooSymbol: '601028.SS',
    state: 'delisted',
    validTo: null,
    statusAnnouncementDate: '2025-05-21',
    statusEffectiveDate: null,
    statusEvidence:
      '上交所 2025-05-21 发布终止上市暨摘牌相关公告（具体最后交易日与摘牌生效日以原件公告为准，不将公告日直接等同最后交易日）；当前截面隔离出横评与统计池，保留历史档案。',
    statusEvidenceUrl:
      'https://www.sse.com.cn/assortment/stock/list/info/announcement/index.shtml?productId=601028',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'pengxin',
    securityId: 'SSE:600490',
    companyGroup: '鹏欣资源',
    exchange: 'SSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '600490.SS',
    state: 'listed',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'huayu',
    securityId: 'SSE:601020',
    companyGroup: '华钰矿业',
    exchange: 'SSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '601020.SS',
    state: 'listed',
    commodities: ['Au'],
  }),

  // ==================== 19 Global Gold Issuers ====================
  makeRecord({
    companyId: 'newmont',
    securityId: 'NYSE:NEM',
    companyGroup: 'Newmont',
    exchange: 'NYSE',
    securityClass: 'COMMON',
    marketCapBasisCn: '美股普通股（NYSE:NEM）',
    currency: 'USD',
    yahooSymbol: 'NEM',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    aiscBasisNote: '按 WGC 2018 准则披露的合并 AISC，已包含公司级一般及行政费用（G&A）与维持性资本开支',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'barrick',
    securityId: 'NYSE:GOLD',
    companyGroup: 'Barrick Gold',
    exchange: 'NYSE / TSX',
    securityClass: 'COMMON',
    marketCapBasisCn: '美股普通股（NYSE:GOLD）',
    currency: 'USD',
    yahooSymbol: 'GOLD',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    aiscBasisNote: '按 WGC 准则披露的合并 AISC，通常已含公司级 G&A；再叠加额外总部费率可能导致重复扣减',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'agnico-eagle',
    securityId: 'NYSE:AEM',
    companyGroup: 'Agnico Eagle',
    exchange: 'NYSE / TSX',
    securityClass: 'COMMON',
    marketCapBasisCn: '美股普通股（NYSE:AEM）',
    currency: 'USD',
    yahooSymbol: 'AEM',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    aiscBasisNote: '按 WGC 准则披露的合并 AISC（按副产品抵扣口径），已包含公司级 G&A',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'nmmc',
    securityId: null,
    companyGroup: 'NMMC (国有)',
    exchange: 'UNLISTED',
    securityClass: 'STATE_UNLISTED',
    marketCapBasisCn: '乌兹别克斯坦国有非上市主体，无二级市场股价',
    currency: 'USD',
    yahooSymbol: null,
    state: 'private',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'polyus',
    securityId: 'MOEX:PLZL',
    companyGroup: 'Polyus',
    exchange: 'MOEX',
    securityClass: 'COMMON',
    marketCapBasisCn: '莫斯科交易所卢布普通股（PLZL.ME，需核卢布汇率及制裁折价）',
    currency: 'RUB',
    yahooSymbol: 'PLZL.ME',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    aiscBasisNote: '按 WGC 口径披露 TCC/AISC，但 MOEX 报价与卢布汇率流动性存在显著跨市场摩擦',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'anglogold',
    securityId: 'NYSE:AU',
    companyGroup: 'AngloGold Ashanti',
    exchange: 'NYSE',
    securityClass: 'COMMON',
    marketCapBasisCn: '美股普通股（NYSE:AU）',
    currency: 'USD',
    yahooSymbol: 'AU',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    aiscBasisNote: '按 WGC 准则披露合并 AISC，含公司级 G&A',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'gold-fields',
    securityId: 'NYSE:GFI',
    companyGroup: 'Gold Fields',
    exchange: 'NYSE / JSE',
    securityClass: 'ADR',
    marketCapBasisCn: '美股 ADR 口径（NYSE:GFI，1:1 对应普通股）',
    currency: 'USD',
    yahooSymbol: 'GFI',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    aiscBasisNote: '按 WGC 准则披露合并 AISC，含公司级 G&A',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'kinross',
    securityId: 'NYSE:KGC',
    companyGroup: 'Kinross Gold',
    exchange: 'NYSE / TSX',
    securityClass: 'COMMON',
    marketCapBasisCn: '美股普通股（NYSE:KGC）',
    currency: 'USD',
    yahooSymbol: 'KGC',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    aiscBasisNote: '按 WGC 准则披露合并 AISC，含公司级 G&A；再额外扣 7% 将导致偏离方向翻转',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'freeport',
    securityId: 'NYSE:FCX',
    companyGroup: 'Freeport-McMoRan',
    exchange: 'NYSE',
    securityClass: 'COMMON',
    marketCapBasisCn: '美股普通股（NYSE:FCX）',
    currency: 'USD',
    yahooSymbol: 'FCX',
    state: 'listed',
    aiscCorporateGaStatus: 'unknown',
    aiscBasisNote: '以铜为主、伴生巨额副产金，黄金成本口径受铜金联产分摊影响显著',
    commodities: ['Au', 'Cu'],
  }),
  makeRecord({
    companyId: 'northern-star',
    securityId: 'ASX:NST',
    companyGroup: 'Northern Star',
    exchange: 'ASX',
    securityClass: 'COMMON',
    marketCapBasisCn: '澳股普通股（ASX:NST，AUD 折算）',
    currency: 'AUD',
    yahooSymbol: 'NST.AX',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    aiscBasisNote: '按 WGC 准则披露澳元/美元 AISC，含公司级管理费',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'endeavour',
    securityId: 'TSX:EDV',
    companyGroup: 'Endeavour Mining',
    exchange: 'TSX / LSE',
    securityClass: 'COMMON',
    marketCapBasisCn: '加股普通股（TSX:EDV，CAD 折算）',
    currency: 'CAD',
    yahooSymbol: 'EDV.TO',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    aiscBasisNote: '按 WGC 准则披露集团 AISC，含公司级 G&A',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'harmony',
    securityId: 'NYSE:HMY',
    companyGroup: 'Harmony Gold',
    exchange: 'NYSE / JSE',
    securityClass: 'ADR',
    marketCapBasisCn: '美股 ADR 口径（NYSE:HMY，1:1 对应普通股）',
    currency: 'USD',
    yahooSymbol: 'HMY',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'b2gold',
    securityId: 'NYSE:BTG',
    companyGroup: 'B2Gold',
    exchange: 'NYSE / TSX',
    securityClass: 'COMMON',
    marketCapBasisCn: '美股普通股（NYSE:BTG）',
    currency: 'USD',
    yahooSymbol: 'BTG',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'evolution',
    securityId: 'ASX:EVN',
    companyGroup: 'Evolution Mining',
    exchange: 'ASX',
    securityClass: 'COMMON',
    marketCapBasisCn: '澳股普通股（ASX:EVN，AUD 折算）',
    currency: 'AUD',
    yahooSymbol: 'EVN.AX',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    aiscBasisNote: '按 WGC 准则披露 AISC（含铜副产抵扣与公司级 G&A）',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'alamos',
    securityId: 'NYSE:AGI',
    companyGroup: 'Alamos Gold',
    exchange: 'NYSE / TSX',
    securityClass: 'COMMON',
    marketCapBasisCn: '美股普通股（NYSE:AGI）',
    currency: 'USD',
    yahooSymbol: 'AGI',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'lundin-gold',
    securityId: 'TSX:LUG',
    companyGroup: 'Lundin Gold',
    exchange: 'TSX',
    securityClass: 'COMMON',
    marketCapBasisCn: '加股普通股（TSX:LUG，CAD 折算）',
    currency: 'CAD',
    yahooSymbol: 'LUG.TO',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'iamgold',
    securityId: 'NYSE:IAG',
    companyGroup: 'IAMGOLD',
    exchange: 'NYSE / TSX',
    securityClass: 'COMMON',
    marketCapBasisCn: '美股普通股（NYSE:IAG）',
    currency: 'USD',
    yahooSymbol: 'IAG',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'eldorado',
    securityId: 'NYSE:EGO',
    companyGroup: 'Eldorado Gold',
    exchange: 'NYSE / TSX',
    securityClass: 'COMMON',
    marketCapBasisCn: '美股普通股（NYSE:EGO）',
    currency: 'USD',
    yahooSymbol: 'EGO',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    commodities: ['Au'],
  }),
  makeRecord({
    companyId: 'perseus',
    securityId: 'ASX:PRU',
    companyGroup: 'Perseus Mining',
    exchange: 'ASX / TSX',
    securityClass: 'COMMON',
    marketCapBasisCn: '澳股普通股（ASX:PRU，AUD 折算）',
    currency: 'AUD',
    yahooSymbol: 'PRU.AX',
    state: 'listed',
    aiscCorporateGaStatus: 'included',
    commodities: ['Au'],
  }),

  // ==================== 25 Additional Copper Issuers ====================
  makeRecord({
    companyId: 'cmoc',
    securityId: 'SSE:603993',
    companyGroup: '洛阳钼业',
    exchange: 'SSE / HKEX',
    securityClass: 'A_EQUIV_TOTAL',
    marketCapBasisCn: 'A 股等价估值（603993.SS × A+H 总股本）',
    currency: 'CNY',
    yahooSymbol: '603993.SS',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'jiangxi-copper',
    securityId: 'SSE:600362',
    companyGroup: '江西铜业',
    exchange: 'SSE / HKEX',
    securityClass: 'A_EQUIV_TOTAL',
    marketCapBasisCn: 'A 股等价估值（600362.SS × A+H 总股本）',
    currency: 'CNY',
    yahooSymbol: '600362.SS',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'tongling',
    securityId: 'SZSE:000630',
    companyGroup: '铜陵有色',
    exchange: 'SZSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '000630.SZ',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'mmg',
    securityId: 'HKEX:1208',
    companyGroup: '五矿资源',
    exchange: 'HKEX',
    securityClass: 'HK_SHARE',
    marketCapBasisCn: '港股普通股（1208.HK）',
    currency: 'HKD',
    yahooSymbol: '1208.HK',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'cnmc',
    securityId: 'HKEX:1258',
    companyGroup: '中国有色矿业',
    exchange: 'HKEX',
    securityClass: 'HK_SHARE',
    marketCapBasisCn: '港股普通股（1258.HK）',
    currency: 'HKD',
    yahooSymbol: '1258.HK',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'western-mining',
    securityId: 'SSE:601168',
    companyGroup: '西部矿业',
    exchange: 'SSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '601168.SS',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'yunnan-copper',
    securityId: 'SZSE:000878',
    companyGroup: '云南铜业',
    exchange: 'SZSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '000878.SZ',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'north-copper',
    securityId: 'SZSE:000737',
    companyGroup: '北方铜业',
    exchange: 'SZSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '000737.SZ',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'hbis-res',
    securityId: 'SZSE:000923',
    companyGroup: '河钢资源',
    exchange: 'SZSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '000923.SZ',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'huayou',
    securityId: 'SSE:603799',
    companyGroup: '华友钴业',
    exchange: 'SSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '603799.SS',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'chengtun',
    securityId: 'SSE:600711',
    companyGroup: '盛屯矿业',
    exchange: 'SSE',
    securityClass: 'A_SHARE',
    marketCapBasisCn: '单一 A 股普通股',
    currency: 'CNY',
    yahooSymbol: '600711.SS',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'daye',
    securityId: 'HKEX:0661',
    companyGroup: '大冶有色',
    exchange: 'HKEX',
    securityClass: 'HK_SHARE',
    marketCapBasisCn: '港股普通股（0661.HK）',
    currency: 'HKD',
    yahooSymbol: '0661.HK',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'bhp',
    securityId: 'ASX:BHP',
    companyGroup: 'BHP (必和必拓)',
    exchange: 'ASX / LSE / NYSE',
    securityClass: 'COMMON',
    marketCapBasisCn: '澳股普通股（ASX:BHP，AUD 折算）',
    currency: 'AUD',
    yahooSymbol: 'BHP.AX',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'codelco',
    securityId: null,
    companyGroup: 'Codelco (智利国铜)',
    exchange: 'UNLISTED',
    securityClass: 'STATE_UNLISTED',
    marketCapBasisCn: '智利国有非上市主体，无二级市场股价',
    currency: 'USD',
    yahooSymbol: null,
    state: 'private',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'scco',
    securityId: 'NYSE:SCCO',
    companyGroup: 'Southern Copper',
    exchange: 'NYSE',
    securityClass: 'COMMON',
    marketCapBasisCn: '美股普通股（NYSE:SCCO）',
    currency: 'USD',
    yahooSymbol: 'SCCO',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'glencore',
    securityId: 'LSE:GLEN',
    companyGroup: 'Glencore (嘉能可)',
    exchange: 'LSE',
    securityClass: 'COMMON',
    marketCapBasisCn: '伦交所便士普通股（GLEN.L，按 GBp ÷ (USDGBP×100) 折算美元）',
    currency: 'GBp',
    yahooSymbol: 'GLEN.L',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'anglo-american',
    securityId: 'LSE:AAL',
    companyGroup: 'Anglo American',
    exchange: 'LSE',
    securityClass: 'COMMON',
    marketCapBasisCn: '伦交所便士普通股（AAL.L，按 GBp 折算美元）',
    currency: 'GBp',
    yahooSymbol: 'AAL.L',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'antofagasta',
    securityId: 'LSE:ANTO',
    companyGroup: 'Antofagasta',
    exchange: 'LSE',
    securityClass: 'COMMON',
    marketCapBasisCn: '伦交所便士普通股（ANTO.L，按 GBp 折算美元）',
    currency: 'GBp',
    yahooSymbol: 'ANTO.L',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'rio-tinto',
    securityId: 'NYSE:RIO',
    companyGroup: 'Rio Tinto (力拓)',
    exchange: 'NYSE / LSE / ASX',
    securityClass: 'ADR',
    marketCapBasisCn: '美股 ADR 等价估值（NYSE:RIO × PLC+Ltd 合并总股本）',
    currency: 'USD',
    yahooSymbol: 'RIO',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'first-quantum',
    securityId: 'TSX:FM',
    companyGroup: 'First Quantum',
    exchange: 'TSX',
    securityClass: 'COMMON',
    marketCapBasisCn: '加股普通股（TSX:FM，CAD 折算）',
    currency: 'CAD',
    yahooSymbol: 'FM.TO',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'teck',
    securityId: 'NYSE:TECK',
    companyGroup: 'Teck Resources',
    exchange: 'NYSE / TSX',
    securityClass: 'COMMON',
    marketCapBasisCn: '美股普通股（NYSE:TECK）',
    currency: 'USD',
    yahooSymbol: 'TECK',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'lundin-mining',
    securityId: 'TSX:LUN',
    companyGroup: 'Lundin Mining',
    exchange: 'TSX',
    securityClass: 'COMMON',
    marketCapBasisCn: '加股普通股（TSX:LUN，CAD 折算）',
    currency: 'CAD',
    yahooSymbol: 'LUN.TO',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'kghm',
    securityId: 'WSE:KGH',
    companyGroup: 'KGHM (波兰铜业)',
    exchange: 'WSE',
    securityClass: 'COMMON',
    marketCapBasisCn: '华沙证交所兹罗提普通股（KGH.WA，PLN 折算）',
    currency: 'PLN',
    yahooSymbol: 'KGH.WA',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'ivanhoe',
    securityId: 'TSX:IVN',
    companyGroup: 'Ivanhoe Mines',
    exchange: 'TSX',
    securityClass: 'COMMON',
    marketCapBasisCn: '加股普通股（TSX:IVN，CAD 折算）',
    currency: 'CAD',
    yahooSymbol: 'IVN.TO',
    state: 'listed',
    commodities: ['Cu'],
  }),
  makeRecord({
    companyId: 'hudbay',
    securityId: 'NYSE:HBM',
    companyGroup: 'Hudbay Minerals',
    exchange: 'NYSE / TSX',
    securityClass: 'COMMON',
    marketCapBasisCn: '美股普通股（NYSE:HBM）',
    currency: 'USD',
    yahooSymbol: 'HBM',
    state: 'listed',
    commodities: ['Cu'],
  }),
];

export const SECURITY_BY_GROUP: Record<string, SecurityMasterRecord> = Object.fromEntries(
  SECURITY_MASTER.map((r) => [r.companyGroup, r])
);

export const SECURITY_BY_ID: Record<string, SecurityMasterRecord> = Object.fromEntries(
  SECURITY_MASTER.map((r) => [r.companyId, r])
);

export const SECURITY_BY_SYMBOL: Record<string, SecurityMasterRecord> = Object.fromEntries(
  SECURITY_MASTER.filter((r) => r.yahooSymbol !== null).map((r) => [r.yahooSymbol!, r])
);

export function resolveSecurityMaster(companyGroupOrId: string): SecurityMasterRecord | null {
  return (
    SECURITY_BY_GROUP[companyGroupOrId] ??
    SECURITY_BY_ID[companyGroupOrId] ??
    SECURITY_BY_SYMBOL[companyGroupOrId] ??
    null
  );
}

/**
 * Determine security state at a requested cross-section date.
 * Note: For 601028.SS (玉龙股份), SSE published the delisting announcement on 2025-05-21;
 * any current cross-section (>= 2025-05-21) isolates it as 'delisted', while earlier historical
 * dates retain 'listed' with a note that exact last trading date requires primary announcement check.
 */
export function getSecurityStateAtDate(
  record: SecurityMasterRecord,
  asOfDate?: string | null
): SecurityState {
  if (record.state !== 'delisted') return record.state;
  if (!asOfDate) return 'delisted';
  const refDate = asOfDate.slice(0, 10);
  const cutoff = record.statusEffectiveDate ?? record.statusAnnouncementDate;
  if (cutoff && refDate < cutoff) {
    return 'listed';
  }
  return 'delisted';
}
