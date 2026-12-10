export type DisruptionDriver =
  | 'GREENFIELD_EXPANSION'
  | 'RESTART_RAMPUP'
  | 'RESOURCE_NATIONALISM'
  | 'TECHNICAL_WEATHER'
  | 'SECURITY_LABOR'
  | 'GRADE_DEPLETION';

export interface SupplyShockEvent {
  id: string;
  /** Exact reference to GoldMine.id */
  mineId: string;
  mineNameCn: string;
  countryCn: string;
  companyGroup: string;
  ticker: string;
  driver: DisruptionDriver;
  period: string;
  status: '持续发酵' | '爬坡兑现中' | '在建待投产' | '风险观察';
  /** Annualized marginal supply delta in metric tonnes (+ for expansion/restart, - for disruption/depletion) */
  annualDeltaTonnes: number;
  /** Default active in base marginal balance simulation */
  defaultActive: boolean;
  headline: string;
  sourceNote: string;
}

export const GLOBAL_BASELINE_MINE_SUPPLY_TONNES = 3650;
export const UNTRACKED_NATURAL_DEPLETION_TONNES = -42;

export function getDriverLabel(driver: DisruptionDriver): string {
  switch (driver) {
    case 'GREENFIELD_EXPANSION':
      return '绿地新建与深井扩能';
    case 'RESTART_RAMPUP':
      return '停产复产与技改修复';
    case 'RESOURCE_NATIONALISM':
      return '资源民族主义与税改封锁';
    case 'TECHNICAL_WEATHER':
      return '选冶工程故障与极端气候';
    case 'SECURITY_LABOR':
      return '劳工罢工与矿区安保袭扰';
    case 'GRADE_DEPLETION':
      return '老矿品位衰减与露转地过渡';
  }
}

export const SUPPLY_SHOCK_EVENTS: SupplyShockEvent[] = [
  // ==================== 正向边际增量：绿地投产、深井扩能与复产 ====================
  {
    id: 'shock-haiyu',
    mineId: 'haiyu-gold',
    mineNameCn: '瑞海 / 海域金矿',
    countryCn: '中国',
    companyGroup: '招金矿业',
    ticker: '1818.HK / 601899.SH',
    driver: 'GREENFIELD_EXPANSION',
    period: '2025–2027',
    status: '爬坡兑现中',
    annualDeltaTonnes: 14.5,
    defaultActive: true,
    headline: '中国最大单体海底金矿（1.2万吨/日选厂）建成投产，贡献全球级低成本增量',
    sourceNote: '招金矿业及紫金矿业年度报告在建工程进度披露',
  },
  {
    id: 'shock-shaling',
    mineId: 'shaling-zhongjin',
    mineNameCn: '纱岭金矿',
    countryCn: '中国',
    companyGroup: '中金黄金',
    ticker: '600489.SH',
    driver: 'GREENFIELD_EXPANSION',
    period: '2025–2027',
    status: '在建待投产',
    annualDeltaTonnes: 9.7,
    defaultActive: true,
    headline: '胶东焦家带 372 吨储量超大型深井新矿投产爬坡，大幅增厚中金黄金自产金',
    sourceNote: '中金黄金重点工程建设进度公告',
  },
  {
    id: 'shock-porgera',
    mineId: 'porgera',
    mineNameCn: '波格拉金矿',
    countryCn: '巴布亚新几内亚',
    companyGroup: '紫金矿业',
    ticker: '601899.SH / NYSE: GOLD',
    driver: 'RESTART_RAMPUP',
    period: '2024–2026',
    status: '爬坡兑现中',
    annualDeltaTonnes: 9.5,
    defaultActive: true,
    headline: '停产近四年重签协议后全面复产，向年产 18–20 吨稳态规模恢复',
    sourceNote: 'Barrick Gold & 紫金矿业联合运营季报',
  },
  {
    id: 'shock-salares',
    mineId: 'salares-norte',
    mineNameCn: '萨拉雷斯诺特金矿',
    countryCn: '智利',
    companyGroup: 'Gold Fields',
    ticker: 'NYSE: GFI',
    driver: 'GREENFIELD_EXPANSION',
    period: '2025–2026',
    status: '爬坡兑现中',
    annualDeltaTonnes: 9.0,
    defaultActive: true,
    headline: '克服安第斯高原冬季管道冰冻瓶颈，超高品位露天新矿释放低成本产能',
    sourceNote: 'Gold Fields FY24/25 Production Guidance',
  },
  {
    id: 'shock-superpit',
    mineId: 'super-pit',
    mineNameCn: '卡尔古利超级矿坑',
    countryCn: '澳大利亚',
    companyGroup: 'Northern Star',
    ticker: 'ASX: NST',
    driver: 'GREENFIELD_EXPANSION',
    period: '2026–2028',
    status: '在建待投产',
    annualDeltaTonnes: 8.0,
    defaultActive: true,
    headline: 'Fimiston 选厂 15 亿澳元翻倍扩建至 2,700 万吨/年，迈向 90 万盎司目标',
    sourceNote: 'Northern Star KCGM Mill Expansion FID',
  },
  {
    id: 'shock-namdini',
    mineId: 'namdini',
    mineNameCn: '卡蒂诺 (纳姆迪尼) 金矿',
    countryCn: '加纳',
    companyGroup: '山东黄金',
    ticker: '600547.SH',
    driver: 'GREENFIELD_EXPANSION',
    period: '2025–2026',
    status: '爬坡兑现中',
    annualDeltaTonnes: 7.6,
    defaultActive: true,
    headline: '2024 年 11 月试车产出首炉合质金，成为山东黄金最大海外自产金增量极',
    sourceNote: '山东黄金卡蒂诺项目试生产公告',
  },
  {
    id: 'shock-ahafo',
    mineId: 'ahafo',
    mineNameCn: '阿哈福金矿 (Ahafo North)',
    countryCn: '加纳',
    companyGroup: 'Newmont',
    ticker: 'NYSE: NEM',
    driver: 'GREENFIELD_EXPANSION',
    period: '2025–2026',
    status: '爬坡兑现中',
    annualDeltaTonnes: 7.5,
    defaultActive: true,
    headline: 'Ahafo North 绿地露天金矿投产，前五年预计年均贡献约 30 万盎司',
    sourceNote: 'Newmont Form 10-K Project Pipeline',
  },
  {
    id: 'shock-cote',
    mineId: 'cote-gold-iag',
    mineNameCn: '科特金矿 (Côté Gold)',
    countryCn: '加拿大',
    companyGroup: 'IAMGOLD',
    ticker: 'NYSE: IAG',
    driver: 'GREENFIELD_EXPANSION',
    period: '2025–2026',
    status: '爬坡兑现中',
    annualDeltaTonnes: 6.5,
    defaultActive: true,
    headline: '北美全无人矿卡旗舰新矿达成商业化满产，稳态年产迈向 15 吨级',
    sourceNote: 'IAMGOLD Côté Gold Ramp-up Update',
  },
  {
    id: 'shock-jiaojia',
    mineId: 'jiaojia-sdgold',
    mineNameCn: '焦家金矿整合扩建',
    countryCn: '中国',
    companyGroup: '山东黄金',
    ticker: '600547.SH',
    driver: 'GREENFIELD_EXPANSION',
    period: '2026–2028',
    status: '在建待投产',
    annualDeltaTonnes: 6.5,
    defaultActive: false,
    headline: '14 宗矿权统一整合建设 660 万吨/年采选系统，中长期产能大幅跃升',
    sourceNote: '山东黄金焦家矿区资源整合开发方案',
  },
  {
    id: 'shock-twinhills',
    mineId: 'twinhills-shanjin',
    mineNameCn: '纳米比亚 Twin Hills 金矿',
    countryCn: '纳米比亚',
    companyGroup: '山金国际',
    ticker: '000975.SZ',
    driver: 'GREENFIELD_EXPANSION',
    period: '2027',
    status: '在建待投产',
    annualDeltaTonnes: 5.0,
    defaultActive: false,
    headline: '山金国际收购 Osino 后启动 500 万吨/年选厂建设，打造海外首座主力矿',
    sourceNote: '山金国际纳米比亚项目建设投资公告',
  },
  {
    id: 'shock-pv',
    mineId: 'pueblo-viejo',
    mineNameCn: '普韦布洛维耶霍金矿',
    countryCn: '多米尼加',
    companyGroup: 'Barrick Gold',
    ticker: 'NYSE: GOLD',
    driver: 'RESTART_RAMPUP',
    period: '2025–2026',
    status: '爬坡兑现中',
    annualDeltaTonnes: 4.2,
    defaultActive: true,
    headline: '选厂扩建浮选回收率修复及新尾矿库推进，产量自低谷回升',
    sourceNote: 'Barrick Gold Quarterly MD&A',
  },
  {
    id: 'shock-jiama',
    mineId: 'jiama-cgg',
    mineNameCn: '甲玛铜金多金属矿',
    countryCn: '中国',
    companyGroup: '中国黄金国际',
    ticker: '2099.HK',
    driver: 'RESTART_RAMPUP',
    period: '2024–2025',
    status: '爬坡兑现中',
    annualDeltaTonnes: 1.8,
    defaultActive: true,
    headline: '尾矿库整改验收后二期 3.4 万吨/日选厂全面恢复运行',
    sourceNote: '中国黄金国际复产公告',
  },

  // ==================== 负向边际冲击：资源民族主义、工程事故、罢工与品位衰减 ====================
  {
    id: 'shock-mali-loulo',
    mineId: 'loulo-gounkoto',
    mineNameCn: '卢洛-贡科托金矿',
    countryCn: '马里',
    companyGroup: 'Barrick Gold',
    ticker: 'NYSE: GOLD',
    driver: 'RESOURCE_NATIONALISM',
    period: '2024–2025',
    status: '持续发酵',
    annualDeltaTonnes: -12.5,
    defaultActive: true,
    headline: '马里军政府追溯执行新矿业法、扣押库存黄金并限制出口，引发阶段性停产危机',
    sourceNote: 'Barrick Gold Mali Operations Press Releases',
  },
  {
    id: 'shock-grasberg-smelter',
    mineId: 'grasberg',
    mineNameCn: '格拉斯伯格铜金矿',
    countryCn: '印度尼西亚',
    companyGroup: 'Freeport-McMoRan',
    ticker: 'NYSE: FCX',
    driver: 'TECHNICAL_WEATHER',
    period: '2024–2025',
    status: '风险观察',
    annualDeltaTonnes: -4.5,
    defaultActive: true,
    headline: '印尼新建 Manyar 冶炼厂硫酸装置火灾叠加铜精矿出口配额审批衔接扰动',
    sourceNote: 'Freeport-McMoRan 10-Q Smelter Incident Disclosure',
  },
  {
    id: 'shock-mali-fekola',
    mineId: 'fekola',
    mineNameCn: '费科拉金矿',
    countryCn: '马里',
    companyGroup: 'B2Gold',
    ticker: 'NYSE: BTG',
    driver: 'RESOURCE_NATIONALISM',
    period: '2024–2025',
    status: '风险观察',
    annualDeltaTonnes: -3.8,
    defaultActive: true,
    headline: '新矿业法谈判延缓周边高品位卫星矿开采许可发放，阶段性压制入选品位',
    sourceNote: 'B2Gold Mali Framework Agreement Filing',
  },
  {
    id: 'shock-carlin',
    mineId: 'carlin',
    mineNameCn: '卡林金矿带综合体',
    countryCn: '美国',
    companyGroup: 'Barrick Gold',
    ticker: 'NYSE: GOLD / NEM',
    driver: 'GRADE_DEPLETION',
    period: '2024–2025',
    status: '持续发酵',
    annualDeltaTonnes: -3.5,
    defaultActive: true,
    headline: '老矿深部难选冶比例提高叠加 Goldstrike 高压釜与焙烧炉周期性大修',
    sourceNote: 'Nevada Gold Mines Operating Review',
  },
  {
    id: 'shock-olimpiada',
    mineId: 'olimpiada',
    mineNameCn: '奥林匹亚达金矿',
    countryCn: '俄罗斯',
    companyGroup: 'Polyus',
    ticker: 'MOEX: PLZL',
    driver: 'GRADE_DEPLETION',
    period: '2025',
    status: '风险观察',
    annualDeltaTonnes: -2.8,
    defaultActive: true,
    headline: 'Vostochny 矿坑四期超高品位峰值过后转入五期大剥采过渡，叠加设备进口制裁摩擦',
    sourceNote: 'Polyus Production Guidance Commentary',
  },
  {
    id: 'shock-penasquito',
    mineId: 'penasquito',
    mineNameCn: '佩尼亚斯基托多金属矿',
    countryCn: '墨西哥',
    companyGroup: 'Newmont',
    ticker: 'NYSE: NEM',
    driver: 'SECURITY_LABOR',
    period: '常态风险情景',
    status: '风险观察',
    annualDeltaTonnes: -2.5,
    defaultActive: false,
    headline: '工会利润分成谈判与社区货运封堵历史高发区（2023 年曾罢工停产 4 个月）',
    sourceNote: 'Newmont Mexico Labor Risk Disclosure',
  },
  {
    id: 'shock-fosterville',
    mineId: 'fosterville',
    mineNameCn: '福斯特维尔金矿',
    countryCn: '澳大利亚',
    companyGroup: 'Agnico Eagle',
    ticker: 'NYSE: AEM',
    driver: 'GRADE_DEPLETION',
    period: '2024–2026',
    status: '持续发酵',
    annualDeltaTonnes: -2.2,
    defaultActive: true,
    headline: '传奇超高品位 Swan Zone 采毕后入选品位向常规区间回归',
    sourceNote: 'Agnico Eagle Annual Operations Review',
  },
  {
    id: 'shock-akyem',
    mineId: 'akyem',
    mineNameCn: '阿基姆金矿',
    countryCn: '加纳',
    companyGroup: '紫金矿业',
    ticker: '601899.SH',
    driver: 'GRADE_DEPLETION',
    period: '2024–2025',
    status: '风险观察',
    annualDeltaTonnes: -1.8,
    defaultActive: true,
    headline: '露天采坑步入末期处理低品位矿堆，待紫金接手完成地下开拓前处于产量低谷',
    sourceNote: '紫金矿业收购阿基姆金矿公告',
  },
  {
    id: 'shock-buritica',
    mineId: 'buritica',
    mineNameCn: '武里蒂卡金矿',
    countryCn: '哥伦比亚',
    companyGroup: '紫金矿业',
    ticker: '601899.SH',
    driver: 'SECURITY_LABOR',
    period: '2024–2025',
    status: '持续发酵',
    annualDeltaTonnes: -1.5,
    defaultActive: true,
    headline: '矿区外围非法武装盗采坑道袭扰局部采区，需高强度安保防控保障主系统运行',
    sourceNote: '紫金矿业哥伦比亚矿山运营情况说明',
  },
  {
    id: 'shock-csh',
    mineId: 'csh-cgg',
    mineNameCn: '长山壕金矿 (CSH)',
    countryCn: '中国',
    companyGroup: '中国黄金国际',
    ticker: '2099.HK',
    driver: 'GRADE_DEPLETION',
    period: '2024–2026',
    status: '持续发酵',
    annualDeltaTonnes: -1.2,
    defaultActive: true,
    headline: '大型露天采坑接近设计底界、边坡限采，等待地下采矿工程接续',
    sourceNote: '中国黄金国际年度报告',
  },
];

export const DISRUPTION_MAP_BY_MINE: Record<string, SupplyShockEvent> = Object.fromEntries(
  SUPPLY_SHOCK_EVENTS.map((e) => [e.mineId, e])
);
