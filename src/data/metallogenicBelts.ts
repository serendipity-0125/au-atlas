export interface MetallogenicBelt {
  id: string;
  nameCn: string;
  nameEn: string;
  geologicalAge: string;
  depositStyle: string;
  summary: string;
  /** Polygon ring coordinates [[lng, lat], ...] (closed ring) */
  polygon: [number, number][];
}

export const METALLOGENIC_BELTS: MetallogenicBelt[] = [
  {
    id: 'jiaodong',
    nameCn: '中国胶东巨型金成矿省',
    nameEn: 'Jiaodong Peninsula Gold Province',
    geologicalAge: '早白垩世 (125–115 Ma · 华北克拉通破坏)',
    depositStyle: '焦家式破碎带蚀变岩型 / 玲珑式石英脉型',
    summary:
      '全球唯一在古老克拉通破坏背景下于千万年极短时间内爆发成矿的巨型金矿集区，占中国全国黄金探明资源储量四分之一以上（代表：三山岛、海域、焦家、纱岭、夏甸）。',
    polygon: [
      [119.4, 36.7],
      [122.3, 36.8],
      [122.6, 37.8],
      [119.6, 37.8],
      [119.4, 36.7],
    ],
  },
  {
    id: 'qinling',
    nameCn: '中国小秦岭—西秦岭造山型金矿带',
    nameEn: 'Qinling Orogenic Gold Belt',
    geologicalAge: '中生代印支—燕山期大陆碰撞造山',
    depositStyle: '东段小秦岭高品位石英脉型 / 西段微细浸染卡林—类卡林型',
    summary:
      '横跨陕豫甘川的中国第二大黄金资源走廊，东段小秦岭以超高品位脉金著称（灵宝南山、潼关），西段西秦岭发育超百吨级微细浸染型大矿（陇南李坝、早子沟）。',
    polygon: [
      [102.2, 33.4],
      [111.3, 33.8],
      [111.3, 35.1],
      [102.2, 35.4],
      [102.2, 33.4],
    ],
  },
  {
    id: 'tianshan',
    nameCn: '中亚南天山—克孜勒库姆巨型成矿带',
    nameEn: 'Central Asian Tien Shan Gold Belt',
    geologicalAge: '晚古生代海西期造山带',
    depositStyle: '黑色岩系造山型 / 金锑共生热液型',
    summary:
      '横贯乌兹别克斯坦、吉尔吉斯斯坦、塔吉克斯坦至中国新疆西南天山的世界第一大造山型巨型金矿带，孕育了地球第一大露天金矿穆龙套及左岸、富金、泽拉夫尚、萨瓦亚尔顿等集群。',
    polygon: [
      [62.5, 38.5],
      [77.0, 39.5],
      [77.5, 43.3],
      [63.0, 42.8],
      [62.5, 38.5],
    ],
  },
  {
    id: 'carlin-nevada',
    nameCn: '美国内华达卡林金矿省',
    nameEn: 'Nevada Carlin & Cortez Trends',
    geologicalAge: '始新世 (42–34 Ma · 弧后伸展岩浆热液)',
    depositStyle: '卡林型碳酸盐岩容矿微细浸染难选冶金矿',
    summary:
      '北美最大黄金产区与“卡林型金矿”命名地，矿体受北北西向深大断裂与碳酸盐岩层位联合控制，依托高压氧化与焙烧集群实现超大规模生产（Carlin、Cortez、Turquoise Ridge）。',
    polygon: [
      [-118.4, 39.2],
      [-115.0, 39.2],
      [-115.0, 41.8],
      [-118.4, 41.8],
      [-118.4, 39.2],
    ],
  },
  {
    id: 'abitibi',
    nameCn: '加拿大阿比蒂比太古宙绿岩带',
    nameEn: 'Abitibi Greenstone Belt',
    geologicalAge: '新太古代 (2.75–2.67 Ga)',
    depositStyle: '太古宙绿岩带造山型 / 富金 VMS',
    summary:
      '横跨安大略省与魁北克省的全球最富集太古宙绿岩成矿带，累计产金逾 6,000 吨，基础设施与水电条件极佳（Detour Lake、Canadian Malartic、Côté Gold、Island Gold）。',
    polygon: [
      [-85.2, 47.0],
      [-76.5, 47.3],
      [-76.5, 50.8],
      [-85.2, 50.5],
      [-85.2, 47.0],
    ],
  },
  {
    id: 'birimian',
    nameCn: '西非比里姆古元古代克拉通绿岩带',
    nameEn: 'West African Birimian Greenstone Belt',
    geologicalAge: '古元古代埃布尼造山期 (2.2–2.0 Ga)',
    depositStyle: '造山型剪切带金矿 / 塔夸古砾岩型',
    summary:
      '过去二十年全球新发现百万盎司级大矿最多的黄金热土，覆盖加纳、马里、科特迪瓦、布基纳法索与塞内加尔（Loulo-Gounkoto、Ahafo、Tarkwa、Akyem、Namdini、Wassa、Ity）。',
    polygon: [
      [-13.0, 4.6],
      [0.5, 4.6],
      [0.5, 14.5],
      [-13.0, 14.5],
      [-13.0, 4.6],
    ],
  },
  {
    id: 'witwatersrand',
    nameCn: '南非威特沃特斯兰德古砾岩盆地',
    nameEn: 'Witwatersrand Basin',
    geologicalAge: '太古宙 (2.97–2.71 Ga)',
    depositStyle: '古砂金热液改造型石英卵石砾岩金矿',
    summary:
      '人类历史上累计产金最多的地质奇迹（占人类已开采黄金总量逾 35%），现已转入地下 2,500–4,000 米超深井高品位开采阶段（South Deep、Mponeng、奥尼金矿）。',
    polygon: [
      [26.0, -27.5],
      [29.2, -27.5],
      [29.2, -25.6],
      [26.0, -25.6],
      [26.0, -27.5],
    ],
  },
  {
    id: 'yilgarn',
    nameCn: '西澳伊尔岗太古宙克拉通',
    nameEn: 'Yilgarn Craton Gold Province',
    geologicalAge: '新太古代 (2.7–2.63 Ga)',
    depositStyle: '太古宙绿岩带韧性剪切带造山型金矿',
    summary:
      '澳大利亚黄金工业心脏，以卡尔古利“黄金英里”与扬达尔带最为著名，露天与深部地下大规模机械化开采成熟（Super Pit、Boddington、St Ives、诺顿帕丁顿、Tropicana）。',
    polygon: [
      [115.6, -33.6],
      [125.2, -33.6],
      [125.2, -25.6],
      [115.6, -25.6],
      [115.6, -33.6],
    ],
  },
  {
    id: 'andean',
    nameCn: '南美安第斯斑岩—浅成低温热液金铜带',
    nameEn: 'Andean Epithermal-Porphyry Belt',
    geologicalAge: '新生代俯冲弧岩浆成矿带',
    depositStyle: '高硫化浅成低温热液型 / 斑岩铜金型',
    summary:
      '沿太平洋板块俯冲带延伸的巨型火山弧成矿带，高海拔氧化矿适宜大型堆浸，深部富集斑岩铜金（Yanacocha、Veladero、Salares Norte、Fruta del Norte、武里蒂卡）。',
    polygon: [
      [-79.5, -31.5],
      [-67.5, -31.5],
      [-74.0, 8.0],
      [-80.5, 8.0],
      [-79.5, -31.5],
    ],
  },
];

export function buildBeltsGeoJSON(): GeoJSON.FeatureCollection<GeoJSON.Polygon> {
  return {
    type: 'FeatureCollection',
    features: METALLOGENIC_BELTS.map((belt) => ({
      type: 'Feature',
      id: belt.id,
      geometry: {
        type: 'Polygon',
        coordinates: [belt.polygon],
      },
      properties: {
        id: belt.id,
        nameCn: belt.nameCn,
        nameEn: belt.nameEn,
        geologicalAge: belt.geologicalAge,
        depositStyle: belt.depositStyle,
        summary: belt.summary,
      },
    })),
  };
}
