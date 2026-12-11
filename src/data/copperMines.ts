import type {
  CopperBelt,
  CopperCostTier,
  CopperMarketSegment,
  CopperMine,
  CopperProcessType,
  CopperRegion,
} from '../types/copper';
import type { JurisdictionRisk } from '../types/mine';
import { CHINA_LISTED_COPPER_MINES } from './copperMinesChina';
import { GLOBAL_MAJOR_COPPER_MINES } from './copperMinesGlobal';

export type { CopperBelt, CopperMine, CopperProcessType };

/**
 * 全球及中国上市铜企核心铜矿全集（63 座：中资 14 家上市公司 36 座 + 海外 14 家巨头/主权 27 座）
 */
export const COPPER_MINES: CopperMine[] = [
  ...CHINA_LISTED_COPPER_MINES,
  ...GLOBAL_MAJOR_COPPER_MINES,
];

export const COPPER_REGIONS: { key: CopperRegion | 'ALL'; label: string }[] = [
  { key: 'ALL', label: '全球区域' },
  { key: '拉美安第斯', label: '拉美安第斯' },
  { key: '中非铜钴带', label: '中非铜钴带' },
  { key: '中国本土', label: '中国本土' },
  { key: '北美与亚太', label: '北美与亚太' },
  { key: '欧亚与非洲其他', label: '欧亚与非洲其他' },
];

export const COPPER_SEGMENTS: { key: CopperMarketSegment | 'ALL'; label: string }[] = [
  { key: 'ALL', label: '全部板块' },
  { key: 'CN_LISTED', label: '中资A/H股' },
  { key: 'GLOBAL_MAJOR', label: '海外巨头' },
  { key: 'STATE_GIANT', label: '智利国铜' },
];

export const COPPER_CAMERA_PRESETS: {
  id: string;
  label: string;
  center: [number, number];
  zoom: number;
  pitch?: number;
}[] = [
  { id: 'global', label: '全球总览', center: [15, 8], zoom: 1.65, pitch: 0 },
  { id: 'andes', label: '安第斯斑岩带', center: [-70.2, -21.8], zoom: 3.9, pitch: 18 },
  { id: 'central-africa', label: '中非铜钴带', center: [26.4, -11.4], zoom: 6.1, pitch: 20 },
  { id: 'tibet', label: '青藏冈底斯—玉龙', center: [93.2, 30.2], zoom: 5.5, pitch: 20 },
  { id: 'yangtze', label: '长江中下游—赣东北', center: [116.8, 29.8], zoom: 6.4, pitch: 18 },
  { id: 'arizona', label: '北美科迪勒拉', center: [-110.8, 34.5], zoom: 4.5, pitch: 16 },
];

export const COPPER_COMPANY_GROUPS: string[] = Array.from(
  new Set(COPPER_MINES.map((m) => m.companyGroup))
);

/**
 * 全球六大核心铜成矿省 / 成矿带地质边界
 */
export const COPPER_BELTS: CopperBelt[] = [
  {
    id: 'andean-cu',
    nameCn: '南美安第斯巨型斑岩铜矿带 (智利—秘鲁—厄瓜多尔)',
    nameEn: 'Andean Porphyry Copper Belt',
    depositStyle: '纳斯卡板块俯冲新生代斑岩—矽卡岩型铜钼金矿',
    globalShareNote: '占全球矿产铜总供给 ~38% · 储量占比逾 42%',
    summary:
      '地球上规模最大的铜资源富集带，聚集 Escondida、Collahuasi、El Teniente、Chuquicamata、Cerro Verde、Las Bambas、Quellaveco、米拉多等世界级巨矿。长期硬约束为百年老矿品位衰减（由 1.2% 降至 0.6%）、阿塔卡马沙漠极端缺水（依赖数十亿美元高扬程海水淡化管道）及社区路权与新特许权税博弈。',
    representativeMines: ['Escondida', 'Collahuasi', 'El Teniente', '拉斯邦巴斯', '米拉多'],
    polygon: [
      [-79.6, -35.8],
      [-67.2, -35.8],
      [-68.8, -14.0],
      [-75.5, -1.5],
      [-80.8, -1.5],
      [-75.0, -16.5],
      [-79.6, -35.8],
    ],
  },
  {
    id: 'african-copperbelt',
    nameCn: '中非卢菲利安弧层控沉积型铜钴带 (刚果金—赞比亚)',
    nameEn: 'Central African Copperbelt (Lufilian Arc)',
    depositStyle: '新元古代砂页岩层控沉积型超高品位铜钴矿',
    globalShareNote: '过去五年全球第一大增量极 · 占全球矿产铜 ~14%',
    summary:
      '中资矿企海外崛起的核心战略腹地（卡莫阿-卡库拉、TFM、KFM、谦比希、科卢韦齐、刚波夫、金塞维尔），原矿铜品位高达 2.0%–5.0%（约为南美斑岩矿的 4–7 倍），且广泛采用湿法 SX-EW 直产阴极铜；核心瓶颈为南部非洲水电干旱限电及跨越逾两千公里的陆路港口物流通道。',
    representativeMines: ['卡莫阿-卡库拉', 'TFM', 'KFM', '谦比希', 'KCC'],
    polygon: [
      [24.2, -13.8],
      [29.4, -13.8],
      [29.4, -9.6],
      [24.2, -9.6],
      [24.2, -13.8],
    ],
  },
  {
    id: 'tibet-gangdese-yulong',
    nameCn: '中国青藏高原冈底斯—玉龙碰撞型斑岩铜矿带',
    nameEn: 'Tibetan Gangdese & Yulong Porphyry Belt',
    depositStyle: '印度—欧亚陆陆碰撞造山期高海拔斑岩—矽卡岩铜钼金矿',
    globalShareNote: '中国本土储量超 6,000 万吨的头号战略资源接替基地',
    summary:
      '中国本土唯一具备孕育千万吨级世界巨矿地质潜力的年轻成矿省（西藏巨龙铜矿、玉龙铜矿、甲玛铜金多金属矿、朱诺铜矿、雄村/铁格隆南）。随着藏中联网特高压供电、高原无人/大型电气化矿卡与绿色生态修复技术成熟，正迈入未来五年翻倍扩产爆发期。',
    representativeMines: ['西藏巨龙', '西藏玉龙', '西藏甲玛', '西藏朱诺'],
    polygon: [
      [86.2, 28.6],
      [99.2, 28.6],
      [99.2, 32.3],
      [86.2, 32.3],
      [86.2, 28.6],
    ],
  },
  {
    id: 'yangtze-dexing-belt',
    nameCn: '长江中下游—钦杭东段矽卡岩/斑岩铜金成矿带',
    nameEn: 'Middle-Lower Yangtze & Dexing Metallogenic Belt',
    depositStyle: '燕山期陆内岩浆热液斑岩—层控矽卡岩型铜金硫铁矿',
    globalShareNote: '中国传统采选冶加工一体化核心走廊 (赣东北—铜陵—九瑞—鄂东南)',
    summary:
      '孕育江西铜业、铜陵有色、大冶有色三大民族铜业巨头的百年工业摇篮（德兴铜矿、冬瓜山、城门山、武山、银山、沙溪、铜绿山），矿山紧邻长江黄金水道与世界级双闪火法冶炼集群，硫酸就地消纳与副产金银铁硫综合回收效率冠绝全球。',
    representativeMines: ['德兴铜矿', '冬瓜山', '城门山', '沙溪铜矿', '铜绿山'],
    polygon: [
      [114.3, 28.0],
      [118.6, 28.0],
      [118.6, 31.7],
      [114.3, 31.7],
      [114.3, 28.0],
    ],
  },
  {
    id: 'lara-cordillera-cu',
    nameCn: '北美科迪勒拉—亚利桑那/索诺拉斑岩铜矿带',
    nameEn: 'North American Laramide Porphyry Province',
    depositStyle: '拉拉米造山期巨型低品位次生斑岩铜钼矿带',
    globalShareNote: '横跨美国亚利桑那/犹他—墨西哥索诺拉—加拿大 BC 省 · 占全球 ~11%',
    summary:
      '现代露天斑岩铜矿大规模开采与 SX-EW 溶剂萃取电积技术的发源地（Buenavista、Morenci、Bingham Canyon、Highland Valley 及待批巨矿 Resolution）。资源禀赋优异但美国本土新矿联邦环评审批周期常长达 15–20 年，存量矿山正依靠废石新型催浸技术挖掘内生增量。',
    representativeMines: ['布埃纳维斯塔', '莫伦西', '肯尼科特', '海兰瓦利'],
    polygon: [
      [-122.5, 51.5],
      [-108.0, 51.5],
      [-107.5, 29.2],
      [-113.8, 29.2],
      [-122.5, 51.5],
    ],
  },
  {
    id: 'central-asia-kupferschiefer',
    nameCn: '中亚造山带南蒙古斑岩带 & 中欧波兰含铜页岩带',
    nameEn: 'Central Asian Gurvansaikhan & European Kupferschiefer',
    depositStyle: '岛弧斑岩铜金矿 (蒙古奥尤陶勒盖) & 二叠纪海相黑色页岩铜银矿 (波兰)',
    globalShareNote: '欧亚大陆腹地毗邻中欧制造业需求中心的两大战略支点',
    summary:
      '东端南蒙古戈壁斑岩带（奥尤陶勒盖、查干苏布尔加、哈马戈泰）紧贴中国北方边境，是直供中国火法冶炼厂陆路运距最短的世界级增量源；西端波兰蔡希斯坦黑色页岩带（KGHM 卢宾矿区）则是欧盟战略关键原材料法案唯一依托的本土四十万吨级铜银基地。',
    representativeMines: ['奥尤陶勒盖', '波兰卢宾铜银矿区'],
    polygon: [
      [104.5, 42.2],
      [109.2, 42.2],
      [109.2, 44.6],
      [104.5, 44.6],
      [104.5, 42.2],
    ],
  },
];

export function buildCopperBeltsGeoJSON(): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  return {
    type: 'FeatureCollection',
    features: COPPER_BELTS.map((b) => ({
      type: 'Feature',
      id: b.id,
      geometry: {
        type: 'Polygon',
        coordinates: [b.polygon],
      },
      properties: {
        id: b.id,
        nameCn: b.nameCn,
        nameEn: b.nameEn,
        depositStyle: b.depositStyle,
        globalShareNote: b.globalShareNote,
        summary: b.summary,
        representativeMines: b.representativeMines.join(' / '),
      },
    })),
  };
}

export function getCopperCostTier(c1UsdPerLb: number): CopperCostTier {
  if (c1UsdPerLb < 1.4) return 'low';
  if (c1UsdPerLb <= 1.85) return 'mid';
  return 'high';
}

export function getCopperCostTierColor(tier: CopperCostTier): string {
  switch (tier) {
    case 'low':
      return '#2F6655'; // Oxidized Copper Green (1st Quartile <$1.40/lb)
    case 'mid':
      return '#9A742B'; // Mineral Gold (2nd-3rd Quartile $1.40–$1.85/lb)
    case 'high':
      return '#8F3A2F'; // Iron Rust (4th Quartile >$1.85/lb)
  }
}

export function getCopperRiskColor(risk: JurisdictionRisk): string {
  switch (risk) {
    case 'Tier-1':
      return '#2F6655';
    case 'Tier-2':
      return '#9A742B';
    case 'Tier-3':
      return '#8F3A2F';
  }
}

export function getCopperSegmentColor(seg: CopperMarketSegment): string {
  switch (seg) {
    case 'CN_LISTED':
      return '#9A742B';
    case 'GLOBAL_MAJOR':
      return '#2F6655';
    case 'STATE_GIANT':
      return '#4D4B45';
  }
}
