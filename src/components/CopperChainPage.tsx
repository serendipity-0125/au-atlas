import { useState } from 'react';

interface CopperChainPageProps {
  onNavigateToMapWithCompany: (companyGroup: string) => void;
}

interface StageSpec {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  grossMargin: string;
  capexCycle: string;
  coreBottleneck: string;
  pricingAnchor: string;
  summary: string;
  keyMetrics: { label: string; value: string }[];
  representativeCompanies: string[];
}

const COPPER_CHAIN_STAGES: StageSpec[] = [
  {
    id: 'mining',
    code: 'STAGE 01 · UPSTREAM MINING',
    title: '上游勘探与矿山采选',
    subtitle: '斑岩露天/自然崩落采矿 → 碎磨浮选铜精矿 (25%–30% Cu) 或氧化矿堆浸',
    grossMargin: '42% – 68%',
    capexCycle: '绿地发现至投产 12–17 年 · 吨铜产能投资 $18,000–$28,000/t',
    coreBottleneck: '全球老矿品位由 1.2% 衰减至 0.55%、安第斯缺水、资源民族主义与环评拉长',
    pricingAnchor: 'LME / COMEX 铜价直接定价（扣减给予冶炼厂的 TC/RC 加工费）',
    summary:
      '全产业链 80% 以上的超额利润沉淀于上游矿山采选环节。全球约 80% 矿产铜来自硫化矿浮选产出含铜 25%–30% 的铜精矿跨洋贸易；约 20% 来自智利与刚果(金)氧化矿酸浸直接电积产出阴极铜（SX-EW）。资本开支通胀使新建绿地斑岩大矿的激励铜价抬升至 $10,500–$11,500/t。',
    keyMetrics: [
      { label: '全球矿产铜年供给', value: '~2,280 万吨' },
      { label: '全球平均入选铜品位', value: '~0.53% Cu (持续下行)' },
      { label: '行业 P90 边际 C1/AISC', value: '~$2.15 / $2.68 /lb' },
      { label: '代表性伴生副产抵扣', value: '黄金 / 钼 / 钴 / 白银 / 锌' },
    ],
    representativeCompanies: [
      '紫金矿业',
      '洛阳钼业',
      'Freeport-McMoRan',
      'BHP (必和必拓)',
      'Southern Copper',
      '五矿资源',
      '西部矿业',
      'Antofagasta',
    ],
  },
  {
    id: 'smelting',
    code: 'STAGE 02 · MIDSTREAM SMELTING & REFINING',
    title: '中游火法冶炼与电解精炼',
    subtitle: '双闪/富氧顶吹熔炼冰铜 → 吹炼粗铜 → 电解精炼 99.99% 阴极铜 + 副产硫酸/阳极泥',
    grossMargin: '2.5% – 7.5%',
    capexCycle: '建设周期 2.5–3.5 年 · 中国掌控全球 ~47% 精炼铜冶炼产能',
    coreBottleneck: '上游矿山增速滞后于中国/印尼/印度新建火法冶炼产能，引发原料争抢与零/负 TC',
    pricingAnchor: '长单与现货粗炼/精炼费 (TC/RC) + 98% 硫酸出厂价 + 1.2% 游离铜溢价',
    summary:
      '火法冶炼本质是赚取加工费的制造业：每生产 1 吨阴极铜需采购约 3.85 干吨铜精矿，同时捕集二氧化硫副产约 3.5 吨工业硫酸，并从阳极泥中提炼金银铂钯硒碲。在现货 TC 跌至零值附近时，拥有高比例长单（Benchmark）、园区硫酸就地高价消纳及奥图泰双闪低能耗炉型的头部大厂仍具韧性。',
    keyMetrics: [
      { label: '全球精炼阴极铜总产量', value: '~2,720 万吨 (含再生铜)' },
      { label: '中国精炼铜产量全球占比', value: '~47% (~1,300 万吨)' },
      { label: '吨铜副产 98% 工业硫酸', value: '3.3 – 3.7 吨酸/吨铜' },
      { label: '冶炼全流程现金加工成本', value: '¥2,200 – ¥2,750 /吨铜' },
    ],
    representativeCompanies: [
      '江西铜业',
      '铜陵有色',
      '云南铜业',
      '北方铜业',
      '大冶有色',
      'KGHM (波兰铜业)',
      'Glencore (嘉能可)',
    ],
  },
  {
    id: 'fabrication',
    code: 'STAGE 03 · SEMIS & FOIL FABRICATION',
    title: '下游铜材初加工与高端铜箔',
    subtitle: '连铸连轧无氧铜杆 (53%) / 精密空调铜管 (14%) / 蚀刻引线框架板带 / 极薄电解铜箔',
    grossMargin: '1.8% – 16%',
    capexCycle: '传统铜杆产能过剩（毛利仅 1.5%–3%）· AI 高频高速 RTF/HVLP 铜箔壁垒高',
    coreBottleneck: '铜价剧烈拉升期间下游线缆厂资金周转承压（“畏高观望”压制短期开工率）',
    pricingAnchor: '“沪铜/伦铜现货基准价 + 分品种吨加工费”成本加成模式',
    summary:
      '铜材加工是连接标准化阴极铜与终端工业的桥梁。其中电力电缆用铜杆占半壁江山，采用透明的“铜价+几百元加工费”定价；而在 AI 服务器高速覆铜板（HVLP 超低轮廓铜箔）、半导体引线框架铜镍硅合金带以及 4.5–6 微米锂电铜箔领域，具备技术溢价的头部材料商可获取 12%–18% 毛利率。',
    keyMetrics: [
      { label: '中国第一大加工形态：铜杆', value: '占铜材消费 ~53%' },
      { label: '普通低氧/无氧铜杆加工费', value: '¥450 – ¥850 /吨' },
      { label: '新能源汽车单车用铜强度', value: '65 – 83 kg/辆 (燃油车 ~23kg)' },
      { label: 'AI 智算中心兆瓦用铜强度', value: '27 – 45 吨铜 / MW' },
    ],
    representativeCompanies: [
      '江西铜业',
      '铜陵有色',
      '北方铜业',
      '华友钴业',
    ],
  },
  {
    id: 'enduse',
    code: 'STAGE 04 · END-USE & URBAN MINING',
    title: '终端电气化需求与再生废铜循环',
    subtitle: '特高压电网 / 风光储并网 / AI 数据中心供配电与液冷 / 新能源车 + 城市矿山废铜回流',
    grossMargin: '终端刚需传导 · 废铜精废价差调节器',
    capexCycle: '电网改造与能源转型 10–20 年长周期景气共振，对冲传统地产竣工回落',
    coreBottleneck: '欧美老旧电网变压器交期长达 2–3 年；高铜价刺激紫杂铜/光亮铜拆解回流',
    pricingAnchor: '精废铜价差 (合理中枢 ¥1,300–1,800/t) 与洋山铜进口溢价',
    summary:
      '铜是人类电气化不可替代的导电导热载体（铝仅能在部分架空高压线替代，无法在紧凑电机、AI 服务器铜缆高速互连 DAC 与变压器绕组中全面替代）。需求结构已完成历史性换挡：风光储电网升级、电动汽车与 AI 算力基建带来的增量已彻底覆盖中国传统地产后周期的减量；同时废铜占全球精炼铜原料比重已达 ~16.5%，扮演牛市短期缓冲垫角色。',
    keyMetrics: [
      { label: '电力电网与新能源消费占比', value: '~34.0% (第一大支柱)' },
      { label: '中国占全球精炼铜总消费', value: '~56.5%' },
      { label: '再生废铜占精炼铜总供给', value: '~16.5% (~450 万吨)' },
      { label: '光伏/风电装机耗铜密度', value: '4,000 – 8,000 吨铜 / GW' },
    ],
    representativeCompanies: [
      '紫金矿业',
      '洛阳钼业',
      'BHP (必和必拓)',
      'Rio Tinto (力拓)',
    ],
  },
];

export function CopperChainPage({
  onNavigateToMapWithCompany,
}: CopperChainPageProps) {
  const [selectedStageId, setSelectedStageId] = useState<string>('mining');
  const activeStage =
    COPPER_CHAIN_STAGES.find((s) => s.id === selectedStageId) ??
    COPPER_CHAIN_STAGES[0];

  return (
    <main className="fixed top-12 right-0 bottom-0 left-0 z-20 overflow-y-auto bg-[var(--bg-paper)] px-6 py-7 text-[var(--ink-primary)]">
      <div className="mx-auto max-w-[1180px] space-y-8 pb-12">
        {/* Editorial Masthead */}
        <header className="border-b-2 border-[var(--ink-primary)] pb-5">
          <div className="font-mono-num text-[10.5px] font-semibold tracking-widest text-[var(--copper-green)] uppercase">
            COPPER INDUSTRY VALUE CHAIN ATLAS · 从斑岩矿坑、双闪炉 TC/RC 博弈到 AI 与电网终端
          </div>
          <h1 className="font-serif-editorial mt-1.5 text-3xl font-bold text-[var(--ink-primary)]">
            全球铜产业链深度全解：地质矿源、火湿双法冶炼、利润分配与宏观微观定价锚
          </h1>
          <p className="mt-2 max-w-4xl text-xs leading-relaxed text-[var(--ink-secondary)]">
            不同于黄金“矿山直产合质金、无中游冶炼瓶颈、金融属性压倒商品属性”的单线逻辑，铜产业链的核心矛盾在于<strong>「南美/中非高度集中的矿山供给刚性」</strong>与<strong>「中国占比近半的火法冶炼产能及全球电气化需求扩张」</strong>之间的跨洋博弈。读懂铜，必须同时掌握矿端 C1 曲线、中游 TC/RC 与硫酸副产平衡、以及下游精废价差三大抓手。
          </p>
        </header>

        {/* ==================== FIGURE 01: INTERACTIVE 4-STAGE VALUE CHAIN ==================== */}
        <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--copper-green)] uppercase">
                FIGURE 01 · INTERACTIVE 4-STAGE COPPER VALUE CHAIN ARCHITECTURE
              </div>
              <h2 className="font-serif-editorial mt-0.5 text-lg font-bold">
                铜全产业链四阶价值传导图（点击任一环节拆解技术经济性与代表标的）
              </h2>
            </div>
            <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
              交互提示：点击下方 01–04 节点切换深度参数
            </span>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-4">
            {COPPER_CHAIN_STAGES.map((st, idx) => {
              const active = st.id === activeStage.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedStageId(st.id)}
                  className={`relative border p-3.5 text-left transition ${
                    active
                      ? 'border-[var(--ink-primary)] bg-[var(--bg-active)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-paper)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono-num text-[10px]">
                    <span className="font-bold text-[var(--copper-green)]">
                      0{idx + 1}
                    </span>
                    <span className="text-[var(--ink-muted)]">
                      毛利率 {st.grossMargin}
                    </span>
                  </div>
                  <div className="font-serif-editorial mt-1 text-sm font-bold text-[var(--ink-primary)]">
                    {st.title}
                  </div>
                  <div className="mt-1 text-[10.5px] leading-snug text-[var(--ink-secondary)]">
                    {st.subtitle}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Stage Drilldown Panel */}
          <div className="mt-4 grid gap-5 border-t border-[var(--border-strong)] pt-4 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="font-mono-num text-[10px] font-bold text-[var(--mineral-gold)]">
                {activeStage.code}
              </div>
              <h3 className="font-serif-editorial mt-0.5 text-base font-bold">
                {activeStage.title} — 商业模式与产业瓶颈深度解析
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--ink-primary)]">
                {activeStage.summary}
              </p>

              <div className="mt-3 space-y-1.5 border-t border-[var(--border-hairline)] pt-2.5 text-[11.5px]">
                <div>
                  <strong className="text-[var(--ink-primary)]">资本周期：</strong>
                  <span className="text-[var(--ink-secondary)]">
                    {activeStage.capexCycle}
                  </span>
                </div>
                <div>
                  <strong className="text-[var(--iron-rust)]">核心瓶颈：</strong>
                  <span className="text-[var(--ink-secondary)]">
                    {activeStage.coreBottleneck}
                  </span>
                </div>
                <div>
                  <strong className="text-[var(--copper-green)]">定价机制：</strong>
                  <span className="text-[var(--ink-secondary)]">
                    {activeStage.pricingAnchor}
                  </span>
                </div>
              </div>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-3 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
              <div className="grid grid-cols-2 gap-2">
                {activeStage.keyMetrics.map((m) => (
                  <div
                    key={m.label}
                    className="border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-2.5 py-2"
                  >
                    <div className="text-[10px] text-[var(--ink-muted)]">
                      {m.label}
                    </div>
                    <div className="mt-0.5 font-mono-num text-xs font-bold text-[var(--ink-primary)]">
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3">
                <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
                  关联代表性企业（点击跳转铜矿图谱筛选）：
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {activeStage.representativeCompanies.map((comp) => (
                    <button
                      key={comp}
                      type="button"
                      onClick={() => onNavigateToMapWithCompany(comp)}
                      className="border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-0.5 text-[11px] font-medium hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
                    >
                      {comp} →
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== FIGURE 02: PIXEL-ALIGNED SANKEY FLOW (~2,720 万吨) ==================== */}
        <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)] uppercase">
                FIGURE 02 · GLOBAL REFINED COPPER SUPPLY & DEMAND FLOW (ICSG ~27.2 MILLION TONNES)
              </div>
              <h2 className="font-serif-editorial mt-0.5 text-lg font-bold">
                全球精炼铜供需流量全景桑基图（总平衡基准：~2,720 万吨/年）
              </h2>
            </div>
            <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
              数据口径：ICSG 国际铜研究小组 & WoodMac 年度平衡基准
            </span>
          </div>

          <div className="mt-4 overflow-x-auto border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4">
            <CopperSankeySvg />
          </div>
        </section>

        {/* ==================== FIGURE 03: PYRO vs SX-EW + MARGIN SMILE CURVE ==================== */}
        <section className="grid gap-6 lg:grid-cols-12">
          {/* Dual Process Route SVG */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 lg:col-span-7">
            <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--copper-green)] uppercase">
              FIGURE 03A · METALLURGICAL DUAL ROUTES (PYROMETALLURGY 80% vs. SX-EW 20%)
            </div>
            <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
              铜矿两大选冶工艺路线对比：火法浮选双闪路线 vs 湿法浸出萃取电积路线
            </h2>

            <div className="mt-3 overflow-x-auto">
              <svg viewBox="0 0 660 215" className="w-full min-w-[540px]">
                {/* Route 1: Pyrometallurgy */}
                <text
                  x="10"
                  y="20"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="#2F6655"
                >
                  路线 A · 硫化矿火法路线 (~80% 矿产铜：安第斯深部原生矿 / 巨龙 / 卡莫阿 / 德兴)
                </text>
                {[
                  { x: 10, w: 138, t1: '硫化铜原矿 (黄铜矿)', t2: '品位 0.35%–4.8% Cu' },
                  { x: 168, w: 146, t1: '碎磨 + 泡沫浮选厂', t2: '产出 25%–30% 铜精矿' },
                  { x: 334, w: 152, t1: '双闪火法熔炼 + 吹炼', t2: '付 TC/RC · 副产 3.5t 硫酸' },
                  { x: 506, w: 144, t1: '电解精炼 + 阳极泥提金', t2: '99.99% A级阴极铜' },
                ].map((box, i) => (
                  <g key={box.t1}>
                    <rect
                      x={box.x}
                      y={30}
                      width={box.w}
                      height={54}
                      fill="#FBF9F4"
                      stroke="#2F6655"
                      strokeWidth="1.3"
                    />
                    <text
                      x={box.x + box.w / 2}
                      y={52}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fill="#1A1A18"
                    >
                      {box.t1}
                    </text>
                    <text
                      x={box.x + box.w / 2}
                      y={70}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="#57534A"
                    >
                      {box.t2}
                    </text>
                    {i < 3 && (
                      <line
                        x1={box.x + box.w}
                        y1={57}
                        x2={box.x + box.w + 18}
                        y2={57}
                        stroke="#2F6655"
                        strokeWidth="1.5"
                      />
                    )}
                  </g>
                ))}

                {/* Route 2: Hydrometallurgy SX-EW */}
                <text
                  x="10"
                  y="122"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="#9A742B"
                >
                  路线 B · 氧化矿湿法 SX-EW 路线 (~20% 矿产铜：刚果金 TFM/KFM / 智利表生氧化带)
                </text>
                {[
                  { x: 10, w: 148, t1: '表生氧化铜矿 / 废石堆', t2: '孔雀石 / 硅孔雀石' },
                  { x: 182, w: 154, t1: '稀硫酸喷淋堆浸/搅拌浸出', t2: '铜离子进入浸出富液' },
                  { x: 360, w: 132, t1: '有机溶剂萃取 (SX)', t2: '分离铁钴杂质富集铜' },
                  { x: 514, w: 136, t1: '矿山现场电积 (EW)', t2: '直出阴极铜 · 零 TC/RC' },
                ].map((box, i) => (
                  <g key={box.t1}>
                    <rect
                      x={box.x}
                      y={132}
                      width={box.w}
                      height={54}
                      fill="#FBF9F4"
                      stroke="#9A742B"
                      strokeWidth="1.3"
                    />
                    <text
                      x={box.x + box.w / 2}
                      y={154}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fill="#1A1A18"
                    >
                      {box.t1}
                    </text>
                    <text
                      x={box.x + box.w / 2}
                      y={172}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="#57534A"
                    >
                      {box.t2}
                    </text>
                    {i < 3 && (
                      <line
                        x1={box.x + box.w}
                        y1={159}
                        x2={box.x + box.w + 22}
                        y2={159}
                        stroke="#9A742B"
                        strokeWidth="1.5"
                      />
                    )}
                  </g>
                ))}

                <text x="10" y="205" fontSize="9.5" fill="#6E6A61">
                  投研核心启示：随着全球地表浅部氧化铜矿渐趋枯竭，湿法 SX-EW 占比正缓慢下降，新增矿源越来越依赖深部原生硫化矿火法浮选。
                </text>
              </svg>
            </div>
          </div>

          {/* Margin Distribution Bar Chart */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 lg:col-span-5">
            <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)] uppercase">
              FIGURE 03B · VALUE CAPTURE & GROSS MARGIN DISTRIBUTION
            </div>
            <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
              铜产业链各环节稳态毛利率“极度左偏”分布
            </h2>
            <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">
              揭示为何买方配置铜周期多头必须首选<strong>高矿山自给率标的</strong>，而非仅看营业收入规模：
            </p>

            <div className="mt-3.5 space-y-2.5 text-xs">
              {[
                {
                  name: '第一梯队高品位/高副产铜矿 (Grasberg/卡莫阿/南方铜业)',
                  pct: 64,
                  label: '55% – 70%',
                  color: '#2F6655',
                },
                {
                  name: '主流大型斑岩/湿法矿山采选 (巨龙/TFM/Escondida)',
                  pct: 48,
                  label: '42% – 55%',
                  color: '#2F6655',
                },
                {
                  name: '高端 AI 高频高速 HVLP 铜箔 / 引线框架铜合金带',
                  pct: 16,
                  label: '12% – 20%',
                  color: '#9A742B',
                },
                {
                  name: '外购铜精矿火法冶炼 (高度依赖 TC/RC 与硫酸周期)',
                  pct: 5.5,
                  label: '2.5% – 7.5%',
                  color: '#6E6A61',
                },
                {
                  name: '大宗电力连铸连轧铜杆 / 常规铜管初加工',
                  pct: 2.8,
                  label: '1.5% – 3.8%',
                  color: '#9E998E',
                },
              ].map((bar) => (
                <div key={bar.name}>
                  <div className="flex justify-between text-[11px]">
                    <span className="font-medium text-[var(--ink-primary)]">
                      {bar.name}
                    </span>
                    <span className="font-mono-num font-bold">{bar.label}</span>
                  </div>
                  <div className="mt-1 h-2.5 w-full bg-[var(--bg-paper)]">
                    <div
                      className="h-full"
                      style={{
                        width: `${Math.max(4, (bar.pct / 70) * 100)}%`,
                        backgroundColor: bar.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ==================== FIGURE 04: MACRO x MICRO 6-FACTOR PRICING MATRIX ==================== */}
        <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
          <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--copper-green)] uppercase">
            FIGURE 04 · DR. COPPER DUAL-ENGINE PRICING FRAMEWORK (MACRO FINANCIAL × MICRO PHYSICAL)
          </div>
          <h2 className="font-serif-editorial mt-0.5 text-lg font-bold">
            “铜博士”宏观金融与微观现货六因子共振定价框架
          </h2>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="border border-[var(--border-strong)] bg-[var(--bg-paper)] p-4">
              <div className="font-mono-num text-[10px] font-bold text-[var(--mineral-gold)]">
                ENGINE A · 宏观金融定价三因子（决定估值中枢与趋势方向）
              </div>
              <div className="mt-3 divide-y divide-[var(--border-hairline)] text-xs">
                <div className="py-2">
                  <div className="font-bold">1. 中美欧制造业 PMI 与全球补库周期</div>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                    摩根大通全球制造业 PMI 站上 50 荣枯线且中美库存周期共振向上时，历史铜价胜率超 80%。
                  </p>
                </div>
                <div className="py-2">
                  <div className="font-bold">2. 美元指数与美联储实际利率流动性</div>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                    以美元计价的大宗商品受弱美元直接推升；预防式降息+制造业软着陆是铜与黄金联袂大涨的最强宏观温床。
                  </p>
                </div>
                <div className="py-2">
                  <div className="font-bold">3. 再通胀预期与“铜金比”跨资产配置锚</div>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                    铜金比（$/t 铜 ÷ $/oz 金）处于历史低位时，往往预示金价先行计入货币宽松后，顺周期工业金属存在强烈补涨均值回归动力。
                  </p>
                </div>
              </div>
            </div>

            <div className="border border-[var(--border-strong)] bg-[var(--bg-paper)] p-4">
              <div className="font-mono-num text-[10px] font-bold text-[var(--copper-green)]">
                ENGINE B · 微观现货验证三路标（决定逼仓斜率与拐点证伪）
              </div>
              <div className="mt-3 divide-y divide-[var(--border-hairline)] text-xs">
                <div className="py-2">
                  <div className="font-bold">1. 三大交易所+保税区显性库存可用天数 & 期限结构</div>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                    LME + SHFE + COMEX 显性库存低于全球 5 天消费量（~35 万吨）且呈现现货升水（Backwardation）时，极易触发跨市逼空行情。
                  </p>
                </div>
                <div className="py-2">
                  <div className="font-bold">2. 进口铜精矿现货 TC/RC（矿端紧缺领先指标）</div>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                    现货 TC 跌破 $20/dmt 直指上游矿端真实短缺；若进一步传导至冶炼厂联合检修减产，矿端短缺即正式转化为阴极铜现货硬缺口。
                  </p>
                </div>
                <div className="py-2">
                  <div className="font-bold">3. 洋山铜溢价与精废铜杆价差（国内下游承接力温度计）</div>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                    洋山铜溢价走高表明中国真实进口买盘强劲；精废价差若扩大至 ¥2,500+/t 则刺激废铜大量替代精铜，抑制短期过热斜率。
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== FIGURE 05: SUPPLY vs DEMAND GEOPOLITICAL MISMATCH ==================== */}
        <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
          <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--iron-rust)] uppercase">
            FIGURE 05 · GEOPOLITICAL RESOURCE MISMATCH · 矿源国高度集中 vs 中国 56.5% 终端需求失衡
          </div>
          <h2 className="font-serif-editorial mt-0.5 text-lg font-bold">
            全球矿产铜前六大资源产出地 vs 精炼铜消费分布（理解中资矿企出海的底层逻辑）
          </h2>

          <div className="mt-4 grid gap-6 md:grid-cols-2">
            <div>
              <div className="text-xs font-bold text-[var(--copper-green)]">
                全球矿产铜生产国份额（合计 ~2,280 万吨）
              </div>
              <div className="mt-2.5 space-y-2 text-xs">
                {[
                  { c: '1. 智利 (Chile)', pct: 23.4, note: '~535 万吨 · 老矿品位承压' },
                  { c: '2. 刚果(金) (DR Congo)', pct: 13.8, note: '~315 万吨 · 超越秘鲁跃居第二' },
                  { c: '3. 秘鲁 (Peru)', pct: 11.9, note: '~272 万吨 · 社区走廊扰动' },
                  { c: '4. 中国本土 (China)', pct: 8.1, note: '~185 万吨 · 西藏贡献主要增量' },
                  { c: '5. 印度尼西亚 (Indonesia)', pct: 4.7, note: '~108 万吨 · Grasberg + Batu Hijau' },
                  { c: '6. 美国 (United States)', pct: 4.6, note: '~106 万吨 · 新矿环评周期极长' },
                ].map((r) => (
                  <div key={r.c}>
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold">{r.c}</span>
                      <span className="font-mono-num">
                        <strong>{r.pct}%</strong> ·{' '}
                        <span className="text-[var(--ink-muted)]">{r.note}</span>
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full bg-[var(--bg-paper)]">
                      <div
                        className="h-full bg-[#2F6655]"
                        style={{ width: `${(r.pct / 30) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold text-[var(--mineral-gold)]">
                全球精炼阴极铜消费区域份额（合计 ~2,720 万吨）
              </div>
              <div className="mt-2.5 space-y-2 text-xs">
                {[
                  { c: '1. 中国 (China)', pct: 56.5, note: '~1,535 万吨 · 电网/新能源车/家电制造中心' },
                  { c: '2. 欧洲联盟 (EU-27)', pct: 11.4, note: '~310 万吨 · 绿色电网改造' },
                  { c: '3. 北美 (美国+墨西哥+加拿大)', pct: 8.6, note: '~235 万吨 · AI 数据中心与制造业回流' },
                  { c: '4. 印度与东南亚新兴经济体', pct: 8.2, note: '~223 万吨 · 基建电气化增速最快' },
                  { c: '5. 日本与韩国', pct: 6.4, note: '~175 万吨 · 高端电子铜材与汽车出口' },
                  { c: '6. 世界其他地区', pct: 8.9, note: '~242 万吨' },
                ].map((r) => (
                  <div key={r.c}>
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold">{r.c}</span>
                      <span className="font-mono-num">
                        <strong>{r.pct}%</strong> ·{' '}
                        <span className="text-[var(--ink-muted)]">{r.note}</span>
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full bg-[var(--bg-paper)]">
                      <div
                        className="h-full bg-[#9A742B]"
                        style={{ width: `${(r.pct / 60) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ==================== REFERENCE TABLES ==================== */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
            <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--copper-green)] uppercase">
              REFERENCE TABLE A · DEPOSIT TYPES & GEOLOGICAL ECONOMICS
            </div>
            <h3 className="font-serif-editorial mt-0.5 text-base font-bold">
              全球三大主力铜矿床地质类型经济特征对照
            </h3>
            <table className="mt-3 w-full border-collapse text-[11.5px]">
              <thead>
                <tr className="border-y border-[var(--border-strong)] bg-[var(--bg-subtle)] text-left text-[10.5px] text-[var(--ink-muted)]">
                  <th className="py-1.5">矿床类型</th>
                  <th className="px-2 py-1.5">全球占比</th>
                  <th className="px-2 py-1.5">典型品位</th>
                  <th className="py-1.5">核心伴生与经济特征</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                <tr>
                  <td className="py-2 font-bold">斑岩型 (Porphyry)</td>
                  <td className="px-2 py-2 font-mono-num">~62%</td>
                  <td className="px-2 py-2 font-mono-num">0.3%–1.1%</td>
                  <td className="py-2 text-[var(--ink-secondary)]">
                    伴生金/钼；储量动辄千万吨、寿命 30–50 年，适合日处理十万吨级超大露天坑或自然崩落法
                  </td>
                </tr>
                <tr>
                  <td className="py-2 font-bold">砂页岩层控型 (Sediment)</td>
                  <td className="px-2 py-2 font-mono-num">~22%</td>
                  <td className="px-2 py-2 font-mono-num">1.5%–5.0%</td>
                  <td className="py-2 text-[var(--ink-secondary)]">
                    中非铜钴带(伴生钴)与波兰页岩带(伴生银)；品位极高、单吨选矿能耗低，投资回收期最快
                  </td>
                </tr>
                <tr>
                  <td className="py-2 font-bold">矽卡岩 & IOCG 型</td>
                  <td className="px-2 py-2 font-mono-num">~12%</td>
                  <td className="px-2 py-2 font-mono-num">0.7%–2.2%</td>
                  <td className="py-2 text-[var(--ink-secondary)]">
                    如奥林匹克坝(铜铀金)、安塔米纳(铜锌银)、冬瓜山/大红山；多金属副产价值极高
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
            <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--mineral-gold)] uppercase">
              REFERENCE TABLE B · WOOD MACKENZIE COST ACCOUNTING HIERARCHY
            </div>
            <h3 className="font-serif-editorial mt-0.5 text-base font-bold">
              国际铜矿 C1 / C2 / C3 / AISC 成本口径权威界定
            </h3>
            <table className="mt-3 w-full border-collapse text-[11.5px]">
              <thead>
                <tr className="border-y border-[var(--border-strong)] bg-[var(--bg-subtle)] text-left text-[10.5px] text-[var(--ink-muted)]">
                  <th className="py-1.5">成本指标</th>
                  <th className="px-2 py-1.5">核算公式构成</th>
                  <th className="py-1.5">买方实战用途</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                <tr>
                  <td className="py-2 font-mono-num font-bold text-[var(--copper-green)]">
                    C1 净现金成本
                  </td>
                  <td className="px-2 py-2 text-[var(--ink-secondary)]">
                    采矿 + 选矿 + 精矿运保费 + 外部 TC/RC - 伴生副产品收入
                  </td>
                  <td className="py-2 text-[var(--ink-secondary)]">
                    衡量极端熊市矿山是否触及停产现金流底线（P90 C1 强支撑）
                  </td>
                </tr>
                <tr>
                  <td className="py-2 font-mono-num font-bold">AISC 全维持成本</td>
                  <td className="px-2 py-2 text-[var(--ink-secondary)]">
                    C1 + 资源特许权税(Royalties) + 总部管理费 + 维持性资本开支
                  </td>
                  <td className="py-2 text-[var(--ink-secondary)]">
                    衡量矿企在维持现有产能不萎缩前提下的真实自由现金流盈亏点
                  </td>
                </tr>
                <tr>
                  <td className="py-2 font-mono-num font-bold text-[var(--mineral-gold)]">
                    激励铜价 (Incentive)
                  </td>
                  <td className="px-2 py-2 text-[var(--ink-secondary)]">
                    AISC + 绿地新矿初始建设资本开支满足 15% IRR 所需铜价
                  </td>
                  <td className="py-2 text-[var(--ink-secondary)]">
                    决定下一轮全球绿地大矿能否获批 FID（当前约 $10,500–11,500/t）
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}

/**
 * Pixel-Aligned Global Refined Copper Sankey SVG (2,720 万吨 / 27,200 kt)
 * Exact edge-to-edge cubic Bezier ribbons with zero floating gaps.
 */
function CopperSankeySvg() {
  // Total = 2720 (unit: 万吨)
  // Scale: 210px total vertical bar height -> k = 210 / 2720
  const TOTAL = 2720;
  const H_FLOW = 210;
  const k = H_FLOW / TOTAL;

  // Left supply bars at x = 256..270
  const s1H = 1820 * k; // 火法精矿冶炼 1820
  const s2H = 450 * k; // 湿法 SX-EW 450
  const s3H = 450 * k; // 再生废铜 450
  const leftGap = 14;
  const s1Y = 38;
  const s2Y = s1Y + s1H + leftGap;
  const s3Y = s2Y + s2H + leftGap;

  // Center pool box at x = 456..556, y = 44..254 (exact height 210!)
  const poolX = 456;
  const poolW = 100;
  const poolY = 48;
  const p1Y = poolY;
  const p2Y = p1Y + s1H;
  const p3Y = p2Y + s2H;

  // Right demand bars at x = 742..756
  const demands = [
    { label: '电力电网与风光储新能源', val: 925, pct: '34.0%', color: '#2F6655' },
    { label: '建筑地产与传统市政基建', val: 650, pct: '23.9%', color: '#1A1A18' },
    { label: '家电电子与 AI 智算中心供电', val: 490, pct: '18.0%', color: '#9A742B' },
    { label: '新能源汽车、充电桩与交通', val: 355, pct: '13.1%', color: '#6B5220' },
    { label: '工业机械装备与军工其他', val: 300, pct: '11.0%', color: '#8F3A2F' },
  ];
  const rightGap = 8;
  let curPoolOutY = poolY;
  let curRightY = 32;
  const demandNodes = demands.map((d) => {
    const h = d.val * k;
    const node = {
      ...d,
      h,
      poolTop: curPoolOutY,
      poolBot: curPoolOutY + h,
      barTop: curRightY,
      barBot: curRightY + h,
    };
    curPoolOutY += h;
    curRightY += h + rightGap;
    return node;
  });

  const ribbon = (
    x0: number,
    y0Top: number,
    y0Bot: number,
    x1: number,
    y1Top: number,
    y1Bot: number
  ) => {
    const xm = (x0 + x1) / 2;
    return `M ${x0} ${y0Top.toFixed(1)} C ${xm} ${y0Top.toFixed(1)}, ${xm} ${y1Top.toFixed(1)}, ${x1} ${y1Top.toFixed(1)} L ${x1} ${y1Bot.toFixed(1)} C ${xm} ${y1Bot.toFixed(1)}, ${xm} ${y0Bot.toFixed(1)}, ${x0} ${y0Bot.toFixed(1)} Z`;
  };

  return (
    <svg viewBox="0 0 1020 295" className="w-full min-w-[760px]">
      <text x="16" y="20" fontSize="10" fontWeight="700" fill="#6E6A61">
        SUPPLY · 精炼铜原料供给端 (2,720 万吨)
      </text>
      <text
        x={poolX + poolW / 2}
        y="20"
        textAnchor="middle"
        fontSize="10"
        fontWeight="700"
        fill="#6E6A61"
      >
        REFINED CATHODE POOL
      </text>
      <text
        x="1004"
        y="20"
        textAnchor="end"
        fontSize="10"
        fontWeight="700"
        fill="#6E6A61"
      >
        DEMAND · 终端行业消费结构 (2,720 万吨)
      </text>

      {/* Left Ribbons into Pool */}
      <path
        d={ribbon(270, s1Y, s1Y + s1H, poolX, p1Y, p1Y + s1H)}
        fill="#2F6655"
        fillOpacity="0.22"
      />
      <path
        d={ribbon(270, s2Y, s2Y + s2H, poolX, p2Y, p2Y + s2H)}
        fill="#9A742B"
        fillOpacity="0.24"
      />
      <path
        d={ribbon(270, s3Y, s3Y + s3H, poolX, p3Y, p3Y + s3H)}
        fill="#4D4B45"
        fillOpacity="0.20"
      />

      {/* Right Ribbons out of Pool */}
      {demandNodes.map((dn) => (
        <path
          key={dn.label}
          d={ribbon(
            poolX + poolW,
            dn.poolTop,
            dn.poolBot,
            742,
            dn.barTop,
            dn.barBot
          )}
          fill={dn.color}
          fillOpacity="0.21"
        />
      ))}

      {/* Left Supply Bars & Labels */}
      <rect x="256" y={s1Y} width="14" height={s1H} fill="#2F6655" />
      <text
        x="246"
        y={s1Y + s1H / 2 - 6}
        textAnchor="end"
        fontSize="11.5"
        fontWeight="700"
        fill="#1A1A18"
      >
        火法铜精矿冶炼 (Pyro)
      </text>
      <text
        x="246"
        y={s1Y + s1H / 2 + 10}
        textAnchor="end"
        fontSize="10.5"
        fill="#2F6655"
        fontWeight="700"
      >
        ~1,820 万吨 (66.9%) · 受 TC/RC 约束
      </text>

      <rect x="256" y={s2Y} width="14" height={s2H} fill="#9A742B" />
      <text
        x="246"
        y={s2Y + s2H / 2 - 3}
        textAnchor="end"
        fontSize="11"
        fontWeight="700"
        fill="#1A1A18"
      >
        湿法浸出电积 (SX-EW)
      </text>
      <text
        x="246"
        y={s2Y + s2H / 2 + 12}
        textAnchor="end"
        fontSize="10"
        fill="#9A742B"
        fontWeight="700"
      >
        ~450 万吨 (16.5%) · 矿山直出阴极铜
      </text>

      <rect x="256" y={s3Y} width="14" height={s3H} fill="#4D4B45" />
      <text
        x="246"
        y={s3Y + s3H / 2 - 3}
        textAnchor="end"
        fontSize="11"
        fontWeight="700"
        fill="#1A1A18"
      >
        废铜再生精炼 (Secondary)
      </text>
      <text
        x="246"
        y={s3Y + s3H / 2 + 12}
        textAnchor="end"
        fontSize="10"
        fill="#4D4B45"
        fontWeight="600"
      >
        ~450 万吨 (16.5%) · 精废价差驱动
      </text>

      {/* Center Pool Box */}
      <rect
        x={poolX}
        y={poolY}
        width={poolW}
        height={H_FLOW}
        fill="#EFEAE0"
        stroke="#1A1A18"
        strokeWidth="1.5"
      />
      <text
        x={poolX + poolW / 2}
        y={poolY + H_FLOW / 2 - 6}
        textAnchor="middle"
        fontSize="14"
        fontWeight="700"
        fill="#1A1A18"
      >
        2,720万t
      </text>
      <text
        x={poolX + poolW / 2}
        y={poolY + H_FLOW / 2 + 11}
        textAnchor="middle"
        fontSize="10"
        fill="#57534A"
      >
        全球精炼阴极铜
      </text>
      <text
        x={poolX + poolW / 2}
        y={poolY + H_FLOW / 2 + 25}
        textAnchor="middle"
        fontSize="9.5"
        fill="#2F6655"
        fontWeight="700"
      >
        中国冶炼占 ~47%
      </text>

      {/* Right Demand Bars & Labels */}
      {demandNodes.map((dn) => (
        <g key={dn.label}>
          <rect
            x="742"
            y={dn.barTop}
            width="14"
            height={dn.h}
            fill={dn.color}
          />
          <text
            x="766"
            y={dn.barTop + dn.h / 2 - 2}
            fontSize="11"
            fontWeight="700"
            fill="#1A1A18"
          >
            {dn.label}
          </text>
          <text
            x="766"
            y={dn.barTop + dn.h / 2 + 12}
            fontSize="10"
            fill={dn.color}
            fontWeight="700"
          >
            ~{dn.val} 万吨 ({dn.pct})
          </text>
        </g>
      ))}
    </svg>
  );
}
