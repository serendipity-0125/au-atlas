/**
 * Relational Asset Master Overlay & Evidence Provenance Layer (M3.1)
 *
 * Separates stable recordId, physical assetId, parentId, issuerId, and time-bounded
 * ownership interests (economicPct vs votingPct vs consolidation) without bulk-regenerating
 * existing minesChina.ts / minesGlobal.ts datasets.
 *
 * Pilot full company-to-mine evidence templates:
 * 1) 紫金矿业 (Zijin Mining)
 * 2) 灵宝黄金 (Lingbao Gold)
 * 3) 招金矿业 (Zhaojin Mining)
 */

export type ReviewStatus = 'verified_filing' | 'cross_checked' | 'pending_review' | 'model_assumption';

export interface EvidenceRecord {
  id: string;
  entityType: 'company' | 'asset' | 'event' | 'benchmark';
  entityKey: string; // companyGroup, mineId, or metricKey
  metricKey: string;
  metricLabelCn: string;
  rawValue: string;
  rawUnit: string;
  normalizedValue: string;
  normalizedUnit: string;
  currency?: string;
  period: string;
  disclosedAt: string | null;
  effectiveAt: string | null;
  sourceDocument: string;
  pageOrTable: string;
  /** Genuine verified URL only — strictly null when unverified (never link to generic homepages) */
  url: string | null;
  reviewStatus: ReviewStatus;
  method: string;
  updatedAt: string;
  notes?: string;
}

export interface OwnershipInterestRecord {
  ownerId: string;
  ownerNameCn: string;
  assetId: string;
  recordId: string;
  assetNameCn: string;
  parentId: string | null;
  issuerId: string;
  economicPct: number;
  votingPct: number | null;
  validFrom: string;
  validTo: string | null;
  consolidation: 'consolidated' | 'equity_method' | 'group_non_listed' | 'pending_closing';
  sourceId: string;
  /** Optional exact primary filing figure before display rounding (e.g. Barrick 2024 AIF exact oz) */
  exactFilingFigure?: string | null;
  notes?: string;
}

export const OWNERSHIP_INTEREST_OVERLAY: OwnershipInterestRecord[] = [
  // --- Pilot 1: 紫金矿业 ---
  {
    ownerId: 'issuer:zijin',
    ownerNameCn: '紫金矿业',
    assetId: 'asset:zijinshan-gold-copper',
    recordId: 'zijinshan-zijin',
    assetNameCn: '紫金山金铜矿',
    parentId: null,
    issuerId: 'issuer:zijin',
    economicPct: 100,
    votingPct: 100,
    validFrom: '2003-01-01',
    validTo: null,
    consolidation: 'consolidated',
    sourceId: 'zijin-2024-ar',
    notes: '集团核心旗舰直营矿山，全额并表。',
  },
  {
    ownerId: 'issuer:zijin',
    ownerNameCn: '紫金矿业',
    assetId: 'asset:porgera-gold',
    recordId: 'porgera',
    assetNameCn: '波格拉金矿 (Porgera)',
    parentId: null,
    issuerId: 'issuer:zijin',
    economicPct: 24.5,
    votingPct: 24.5,
    validFrom: '2023-12-22',
    validTo: null,
    consolidation: 'equity_method',
    sourceId: 'zijin-2024-ar',
    notes: '巴新新合资架构（BNL 持有 49%，紫金与 Barrick 各占 BNL 50%，对应 24.5% 经济权益）；全球汇总时与 Barrick 去重。',
  },
  {
    ownerId: 'issuer:zijin',
    ownerNameCn: '紫金矿业',
    assetId: 'asset:akyem-gold',
    recordId: 'akyem',
    assetNameCn: '加纳阿基姆金矿 (Akyem)',
    parentId: null,
    issuerId: 'issuer:zijin',
    economicPct: 100,
    votingPct: 100,
    validFrom: '2025-04-16',
    validTo: null,
    consolidation: 'consolidated',
    sourceId: 'zijin-akyem-closing',
    notes: '2024-10 签约收购 Newmont 资产，交割并表生效日与 2024 年历史产量归属需分期追溯。',
  },
  // --- Pilot 2: 灵宝黄金 ---
  {
    ownerId: 'issuer:lingbao',
    ownerNameCn: '灵宝黄金',
    assetId: 'asset:lingbao-nanshan',
    recordId: 'lingbao-nanshan',
    assetNameCn: '河南南山金矿',
    parentId: 'complex:xiaoqinling',
    issuerId: 'issuer:lingbao',
    economicPct: 100,
    votingPct: 100,
    validFrom: '2006-01-01',
    validTo: null,
    consolidation: 'consolidated',
    sourceId: 'lingbao-2024-ar',
  },
  {
    ownerId: 'issuer:lingbao',
    ownerNameCn: '灵宝黄金',
    assetId: 'asset:simberi-gold',
    recordId: 'simberi-lingbao-pending',
    assetNameCn: '巴新 Simberi 金矿（关联收购关注项）',
    parentId: null,
    issuerId: 'issuer:lingbao',
    economicPct: 0,
    votingPct: null,
    validFrom: '2025-01-01',
    validTo: null,
    consolidation: 'pending_closing',
    sourceId: 'pending-filing',
    notes: '待核公开原件：需分别核实公告日、交易交割完成日、实际经济权益比例及会计并表边界；未核实交割前不计入 2024 年历史并表产量。',
  },
  // --- Pilot 3: 招金矿业 ---
  {
    ownerId: 'issuer:zhaojin',
    ownerNameCn: '招金矿业',
    assetId: 'asset:haiyu-ruihai-gold',
    recordId: 'haiyu-gold',
    assetNameCn: '海域/瑞海金矿',
    parentId: 'complex:jiaodong-laizhou',
    issuerId: 'issuer:zhaojin',
    economicPct: 70,
    votingPct: 70,
    validFrom: '2022-11-01',
    validTo: null,
    consolidation: 'consolidated',
    sourceId: 'zhaojin-2024-ar',
    notes: '持股 70%（控股并表）；设计达产能力 15–16 吨/年，供给事件净增量假设 14.5 吨/年（扣除基线与爬坡周期），建设、试车与实际爬坡进展需按最新公告核对。',
  },
  {
    ownerId: 'issuer:zhongjin',
    ownerNameCn: '中金黄金',
    assetId: 'asset:shaling-gold',
    recordId: 'shaling-zhongjin',
    assetNameCn: '莱州纱岭金矿',
    parentId: 'complex:jiaodong-laizhou',
    issuerId: 'issuer:zhongjin',
    economicPct: 44,
    votingPct: null,
    validFrom: '2023-01-01',
    validTo: null,
    consolidation: 'equity_method',
    sourceId: 'zhongjin-2024-ar',
    notes: '矿山设计目标 10 吨/年，供给事件净增量 9.7 吨/年，上市公司直接/间接经济权益字段 44%（项目能力与上市公司权益增量分列，不机械划等号）。',
  },
  // --- Real Verified FY2024 Joint-Venture Mines (Two-Shareholder Deduplication Benchmark) ---
  {
    ownerId: 'issuer:barrick',
    ownerNameCn: 'Barrick Gold',
    assetId: 'asset:pueblo-viejo-gold',
    recordId: 'pueblo-viejo',
    assetNameCn: '普韦布洛维耶霍金矿 (Pueblo Viejo)',
    parentId: null,
    issuerId: 'issuer:barrick',
    economicPct: 60,
    votingPct: 60,
    validFrom: '2012-08-01',
    validTo: null,
    consolidation: 'consolidated',
    sourceId: 'barrick-2024-40f',
    exactFilingFigure: 'Barrick 2024 AIF: 60% share 351,680 oz (implied 100% ~586.13 koz; map dataset rounded 586 koz = 18.23 t)',
    notes: 'Barrick 持股 60% 并担任运营方（合资方 Newmont 持股 40%）；原件 60% 权益 351,680 oz（折 100% 约 586.13 koz，图谱展示取约 586 koz = 18.23 t），全球汇总严格去重。',
  },
  {
    ownerId: 'issuer:newmont',
    ownerNameCn: 'Newmont',
    assetId: 'asset:pueblo-viejo-gold',
    recordId: 'pueblo-viejo',
    assetNameCn: '普韦布洛维耶霍金矿 (Pueblo Viejo)',
    parentId: null,
    issuerId: 'issuer:newmont',
    economicPct: 40,
    votingPct: 40,
    validFrom: '2012-08-01',
    validTo: null,
    consolidation: 'equity_method',
    sourceId: 'newmont-2024-10k',
    exactFilingFigure: 'Barrick 2024 AIF 100% implied ~586.13 koz (display 586 koz)',
    notes: 'Newmont 持有非并表合营权益 40%（与 Barrick 60% 指向同一物理资产 asset:pueblo-viejo-gold，全球供给仅计入 1 次 100% 物理产量）。',
  },
  {
    ownerId: 'issuer:barrick',
    ownerNameCn: 'Barrick Gold',
    assetId: 'asset:kibali-gold',
    recordId: 'kibali',
    assetNameCn: '基巴利金矿 (Kibali)',
    parentId: null,
    issuerId: 'issuer:barrick',
    economicPct: 45,
    votingPct: 45,
    validFrom: '2013-09-01',
    validTo: null,
    consolidation: 'equity_method',
    sourceId: 'barrick-2024-40f',
    exactFilingFigure: 'Barrick 2024 AIF: 100% basis 686,417 oz (= 21.3500 t; 10% DRC SOKIMO unmodeled minority)',
    notes: 'Barrick 持股 45% 并担任运营方（AngloGold Ashanti 45%，刚果金国有 SOKIMO 10% 未纳入试点）；FY2024 100% 物理产量原件 686,417 oz（21.35 t）。',
  },
  {
    ownerId: 'issuer:anglogold',
    ownerNameCn: 'AngloGold Ashanti',
    assetId: 'asset:kibali-gold',
    recordId: 'kibali',
    assetNameCn: '基巴利金矿 (Kibali)',
    parentId: null,
    issuerId: 'issuer:anglogold',
    economicPct: 45,
    votingPct: 45,
    validFrom: '2013-09-01',
    validTo: null,
    consolidation: 'equity_method',
    sourceId: 'anglogold-2024-20f',
    exactFilingFigure: 'Barrick 2024 AIF: 100% basis 686,417 oz (10% DRC SOKIMO unmodeled minority)',
    notes: 'AngloGold Ashanti 持股 45%（与 Barrick 45% 指向同一物理资产 asset:kibali-gold，剩余 10% SOKIMO 未纳入试点，全球供给严格去重）。',
  },
];

export const EVIDENCE_RECORDS: EvidenceRecord[] = [
  // ==================== 紫金矿业 Verified Evidence ====================
  {
    id: 'ev-zijin-output-2024',
    entityType: 'company',
    entityKey: '紫金矿业',
    metricKey: 'corpMinedGoldTonnes',
    metricLabelCn: '2024 年矿产金产量',
    rawValue: '72,938',
    rawUnit: '千克 (kg)',
    normalizedValue: '72.938',
    normalizedUnit: '吨 (t)',
    period: 'FY2024 (2024-01-01 至 2024-12-31)',
    disclosedAt: '2025-03-21',
    effectiveAt: '2024-12-31',
    sourceDocument: '紫金矿业 2024 年年度报告',
    pageOrTable: '印刷页 36（PDF 第 38 页）主营业务产销量表',
    url: 'https://www.zijinmining.com/upload/file/2025/04/25/82a3a18e2e544232ae7fbe2825fa9308.pdf#page=38',
    reviewStatus: 'verified_filing',
    method: '72,938 千克 ÷ 1,000 = 72.938 吨；严格区分自产矿产金与冶炼加工及贸易金（不含冶炼金），历史实绩不作当期年化替代。',
    updatedAt: '2026-12-20',
  },
  {
    id: 'ev-zijin-purity-2024',
    entityType: 'company',
    entityKey: '紫金矿业',
    metricKey: 'goldPurityPct',
    metricLabelCn: '自产金毛利占比分摊假设',
    rawValue: '33',
    rawUnit: '%',
    normalizedValue: '33',
    normalizedUnit: '%',
    period: 'FY2024 分部毛利结构口径',
    disclosedAt: '2025-03-21',
    effectiveAt: '2024-12-31',
    sourceDocument: '紫金矿业 2024 年年度报告分部毛利表（模型分摊估算）',
    pageOrTable: '经营情况讨论与分析 — 分产品毛利结构（待逐项复核铜金抵扣与少数权益）',
    url: 'https://www.zijinmining.com/upload/file/2025/04/25/82a3a18e2e544232ae7fbe2825fa9308.pdf#page=38',
    reviewStatus: 'cross_checked',
    method: '按自产矿产金毛利占全公司总毛利比例估算黄金业务 EV；并非分部现金流严格 SOTP，多金属（矿产铜约 107 万吨）盈利弹性会直接改变该占比。',
    updatedAt: '2026-12-20',
  },
  {
    id: 'ev-zijin-mcap-basis',
    entityType: 'company',
    entityKey: '紫金矿业',
    metricKey: 'marketCapUsdM',
    metricLabelCn: '市值与 A/H 股本口径',
    rawValue: '601899.SS × 26,578 百万股 ÷ USDCNY',
    rawUnit: '百万美元',
    normalizedValue: '按当期快照动态计算',
    normalizedUnit: '百万美元',
    currency: 'CNY → USD',
    period: '2024 年报期末总股本 + 当期 A 股行情',
    disclosedAt: null,
    effectiveAt: null,
    sourceDocument: '紫金矿业 2024 年报股本表 + Yahoo 601899.SS',
    pageOrTable: '股本变动情况（A+H 合计股本）',
    url: 'https://www.zijinmining.com/upload/file/2025/04/25/82a3a18e2e544232ae7fbe2825fa9308.pdf#page=38',
    reviewStatus: 'cross_checked',
    method: '当前采用“A 股等价估值”（601899.SS 价格乘以 A+H 合计股本），未对 H 股部分单独按 2899.HK 折价拆算；多类别分腿测算函数已在 units.ts 中实现，待接入双腿实时行情。',
    updatedAt: '2026-12-20',
  },
  {
    id: 'ev-zijin-aisc',
    entityType: 'company',
    entityKey: '紫金矿业',
    metricKey: 'corpAiscUsdOz',
    metricLabelCn: '公司级估算 AISC',
    rawValue: '1,140',
    rawUnit: 'USD/oz',
    normalizedValue: '1,140',
    normalizedUnit: 'USD/oz',
    currency: 'USD',
    period: 'FY2024 研究估算口径',
    disclosedAt: null,
    effectiveAt: '2024-12-31',
    sourceDocument: '中资年报矿产金单位销售成本 + 维持性资本开支研究估算',
    pageOrTable: '待核：A 股年报未附 WGC AISC 调节表',
    url: 'https://www.gold.org/sites/default/files/downloads/2018-11/2018-updated-guidance-note.pdf',
    reviewStatus: 'pending_review',
    method: '依据单位矿产金销售成本与维持资本开支折算美元/盎司；是否已含公司级总部管理费标为“未知”，请同时查看 0% ↔ 7% 敏感性两端。',
    updatedAt: '2026-12-20',
  },

  // ==================== 灵宝黄金 Pilot Evidence ====================
  {
    id: 'ev-lingbao-output-2024',
    entityType: 'company',
    entityKey: '灵宝黄金',
    metricKey: 'corpMinedGoldTonnes',
    metricLabelCn: '2024 年矿产金基线与 Simberi 边界',
    rawValue: '5.164',
    rawUnit: '吨 (t)',
    normalizedValue: '5.164',
    normalizedUnit: '吨 (t)',
    period: 'FY2024 年报基线（Simberi 并购交割边界待核）',
    disclosedAt: null,
    effectiveAt: '2024-12-31',
    sourceDocument: '灵宝黄金 (3330.HK) 公开业绩公告（待核印刷页码）',
    pageOrTable: '待核原件',
    url: null,
    reviewStatus: 'pending_review',
    method: '严格区分自产矿产金与冶炼合质金产量；关于 Simberi 金矿项目，公告日、交割完成日、经济权益比例及会计并表边界在查验港交所正式公告原件前标记为“待核”，不预先并入 2024 基线。',
    updatedAt: '2026-12-20',
  },

  // ==================== 招金矿业 Pilot Evidence ====================
  {
    id: 'ev-zhaojin-output-2024',
    entityType: 'company',
    entityKey: '招金矿业',
    metricKey: 'corpMinedGoldTonnes',
    metricLabelCn: '2024 年矿产金与瑞海/海域金矿爬坡口径',
    rawValue: '18.33772',
    rawUnit: '吨 (t)',
    normalizedValue: '18.338',
    normalizedUnit: '吨 (t)',
    period: 'FY2024 年报基线',
    disclosedAt: null,
    effectiveAt: '2024-12-31',
    sourceDocument: '招金矿业 (1818.HK) 公开年度报告（待核单矿拆分明细）',
    pageOrTable: '待核原件页码',
    url: null,
    reviewStatus: 'pending_review',
    method: '公司级矿产金 18.338 吨来自年报汇总；瑞海（海域）金矿持股 70%，设计产能 15–16 吨/年，事件表净增量 14.5 吨/年为达产研究情景假设，建设、试车及实际爬坡节奏须以港交所定期公告为准。',
    updatedAt: '2026-12-20',
  },

  // ==================== 玉龙股份 Delisting Evidence ====================
  {
    id: 'ev-yulong-delisting',
    entityType: 'company',
    entityKey: '玉龙股份',
    metricKey: 'listingStatus',
    metricLabelCn: '601028.SS 终止上市暨摘牌隔离证据',
    rawValue: '终止上市公告',
    rawUnit: '交易所公告',
    normalizedValue: 'delisted（当前截面隔离）',
    normalizedUnit: '证券状态',
    period: '2025-05-21 公告起当前截面',
    disclosedAt: '2025-05-21',
    effectiveAt: null,
    sourceDocument: '上海证券交易所 601028 公告索引（2025-05-21 终止上市暨摘牌公告）',
    pageOrTable: '上交所上市公司公告索引',
    url: 'https://www.sse.com.cn/assortment/stock/list/info/announcement/index.shtml?productId=601028',
    reviewStatus: 'verified_filing',
    method: '禁止将公告日未经核实直接等同于最后交易日；当前截面明确隔离出排名与估值统计池，历史资产（帕金戈金矿）档案仍可查阅。',
    updatedAt: '2026-12-20',
  },

  // ==================== Benchmarks & Methodology Standards ====================
  {
    id: 'ev-benchmark-gcf',
    entityType: 'benchmark',
    entityKey: 'GC=F',
    metricKey: 'referenceGoldUsdOz',
    metricLabelCn: 'COMEX 黄金连续期货代理 (GC=F)',
    rawValue: 'Yahoo GC=F',
    rawUnit: 'USD/oz',
    normalizedValue: '期货代理（非伦敦现货）',
    normalizedUnit: 'USD/oz',
    period: '快照抓取截面',
    disclosedAt: null,
    effectiveAt: null,
    sourceDocument: 'CME COMEX Gold Futures Fact Card & Yahoo Finance Chart v8',
    pageOrTable: 'GC 100 troy oz 合约规格说明',
    url: 'https://www.cmegroup.com/market-regulation/files/gold-futures-and-options-fact-card.pdf',
    reviewStatus: 'verified_filing',
    method: '用作公开免费黄金价格代理；不标注为“伦敦现货/LBMA 实测/实时实盘”，不杜撰特定交割月份。',
    updatedAt: '2026-12-20',
  },
];

export function findEvidenceForMetric(
  entityKey: string,
  metricKey: string
): EvidenceRecord | null {
  return (
    EVIDENCE_RECORDS.find(
      (r) => r.entityKey === entityKey && r.metricKey === metricKey
    ) ?? null
  );
}

export function getCompanyEvidenceList(companyGroup: string): EvidenceRecord[] {
  return EVIDENCE_RECORDS.filter((r) => r.entityKey === companyGroup);
}

export function getCompanyOwnershipRecords(
  companyGroup: string
): OwnershipInterestRecord[] {
  return OWNERSHIP_INTEREST_OVERLAY.filter((o) => o.ownerNameCn === companyGroup);
}
