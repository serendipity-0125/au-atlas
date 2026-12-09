import { useState } from 'react';

interface GoldChainPageProps {
  onNavigateToMapWithCompany?: (companyGroup: string) => void;
}

type StageId = 'upstream' | 'midstream' | 'downstream' | 'pricing';

interface StageDetail {
  id: StageId;
  code: string;
  title: string;
  subtitle: string;
  marginProfile: string;
  elasticity: string;
  bottleneck: string;
  keyMetrics: string[];
  companies: { name: string; ticker: string; role: string; mapGroup?: string }[];
  insight: string;
}

const STAGE_DETAILS: Record<StageId, StageDetail> = {
  upstream: {
    id: 'upstream',
    code: '01 / UPSTREAM',
    title: '上游：地质勘探与矿山采选',
    subtitle: '价值链利润最丰厚、对金价弹性最大的核心环节',
    marginProfile: '毛利率 35%–55%（随金价与品位剧烈波动）',
    elasticity: '极高（固定成本占比高，金价上涨直接转化为税前利润）',
    bottleneck: '优质大矿发现周期长（10–15年）、入选品位趋势性下行、环保审批与资源国税费博弈',
    keyMetrics: [
      '证实与概略储量 (P&P Reserves) 及储采比',
      '全维持成本 (AISC, $/oz) 与现金成本 (C1)',
      '原矿入选品位 (g/t) 与选矿回收率 (%)',
      '权益矿产金产量与资本开支指引 (CapEx)',
    ],
    companies: [
      { name: '紫金矿业', ticker: '601899.SH', role: '全球化并购矿产金龙头', mapGroup: '紫金矿业' },
      { name: '山东黄金', ticker: '600547.SH', role: '国内胶东与海外双轮驱动', mapGroup: '山东黄金' },
      { name: '山金国际', ticker: '000975.SZ', role: '低成本高品位标杆', mapGroup: '山金国际' },
      { name: 'Newmont', ticker: 'NYSE: NEM', role: '全球第一大黄金矿商', mapGroup: 'Newmont' },
      { name: 'Agnico Eagle', ticker: 'NYSE: AEM', role: '北美 Tier-1 法域龙头', mapGroup: 'Agnico Eagle' },
    ],
    insight:
      '全球矿产金年产量长期停滞在 3,600–3,700 吨平台期，供给高度刚性。在金价上行周期中，高品位、低 AISC 或具备产能扩张兑现能力（如海域金矿、纱岭金矿、卡蒂诺等）的上游矿企享有最强的业绩与估值双击。',
  },
  midstream: {
    id: 'midstream',
    code: '02 / MIDSTREAM',
    title: '中游：冶炼精炼、再生金回收与交易所交割',
    subtitle: '赚取稳定加工费与副产品综合回收收益的枢纽环节',
    marginProfile: '毛利率 1%–5%（精炼加工费薄，依靠大周转与套保对冲）',
    elasticity: '低（需严格套期保值锁定库存风险，警惕金价单边暴涨下的套保浮亏）',
    bottleneck: '精矿原料自给率、难选冶多金属综合回收技术、LBMA/SGE 交割资质壁垒',
    keyMetrics: [
      '矿产金自给率 vs 外购精矿冶炼占比',
      '冶炼加工费 (TC/RC) 与伴生铜/银/硫酸综合收益',
      '再生金回收量（对高金价高度敏感的边际供给调节阀）',
      'SGE / LBMA / COMEX 显性库存与内外盘溢价',
    ],
    companies: [
      { name: '恒邦股份', ticker: '002237.SZ', role: '国内黄金冶炼与综合回收龙头', mapGroup: '恒邦股份' },
      { name: '中金黄金', ticker: '600489.SH', role: '中原冶炼厂 + 矿山一体化', mapGroup: '中金黄金' },
      { name: '贺利氏 / 瓦尔坎比', ticker: '瑞士精炼巨头', role: '全球 LBMA 交割金锭核心精炼商' },
    ],
    insight:
      '全球约 26% 的黄金供给来自再生金（主要为旧首饰回收）。当金价快速创出新高或新兴市场本币贬值时，再生金供给往往迅速放量，成为平抑短期供需缺口的核心缓冲垫。',
  },
  downstream: {
    id: 'downstream',
    code: '03 / DOWNSTREAM',
    title: '下游：珠宝消费、实物投资、央行储备与工业科技',
    subtitle: '兼具消费品属性与主权货币储备属性的四元需求结构',
    marginProfile: '珠宝品牌毛利率 12%–25%（按克重工费为主，古法金/一口价溢价更高）',
    elasticity: '分化（高金价短期抑制首饰克重消费，但激发投资金条与央行购金需求）',
    bottleneck: '金价急涨导致的终端消费者观望、渠道库存周转压力与品牌同质化',
    keyMetrics: [
      '全球央行净购金量（WGC 季度统计，近年核心结构性买盘）',
      '黄金 ETF 持仓变化（SPDR / 华安黄金 ETF 资金净流入）',
      '中国与印度婚庆及节庆金饰消费克重增速',
      '半导体金丝键合与 AI 算力服务器精密连接件工业用金',
    ],
    companies: [
      { name: '老铺黄金', ticker: '6181.HK', role: '高端古法黄金高毛利品牌' },
      { name: '周大福', ticker: '1929.HK', role: '大中华区珠宝零售龙头' },
      { name: '老凤祥', ticker: '600612.SH', role: '百年黄金珠宝渠道龙头' },
      { name: '各国央行', ticker: 'PBOC / 波兰 / 印度等', role: '去美元化周期的刚性战略买家' },
    ],
    insight:
      '2022 年以来，黄金下游需求发生历史性结构切换：央行年度净购金连续突破 1,000 吨，占比跃升至 21% 左右，使金价定价锚从单一“美债实际利率”切换为“利率周期 + 央行货币信用对冲”双轮驱动。',
  },
  pricing: {
    id: 'pricing',
    code: '04 / PRICING & FINANCE',
    title: '定价中枢：全球三大交易市场与宏观金融框架',
    subtitle: '伦敦现货定盘、纽约期货杠杆与上海人民币实物溢价的三足鼎立',
    marginProfile: '金融交易与做市息差（受全球流动性、跨市价差与借贷利率驱动）',
    elasticity: '宏观主导（美元信用、美债 TIPS 实际利率与地缘风险溢价实时映射）',
    bottleneck: 'COMEX/LBMA 期现跨市套利物流瓶颈（如关税预期引发的伦敦向纽约空运金条）',
    keyMetrics: [
      '美国 10 年期 TIPS 实际收益率与美元指数 (DXY)',
      '沪金与伦敦金内外盘价差（反映国内实物供需与进口配额松紧）',
      'COMEX 非商业净多头持仓与黄金租赁利率 (GOFO/Lease Rate)',
      '金银比 (Au/Ag) 与铜金比 (Cu/Au，表征宏观滞胀 vs 复苏)',
    ],
    companies: [
      { name: 'LBMA 伦敦金银市场', ticker: 'XAU/USD', role: '全球最大场外现货清算中心' },
      { name: 'CME COMEX', ticker: 'GC 期货', role: '全球最具流动性的黄金衍生品市场' },
      { name: '上海黄金交易所', ticker: 'Au99.99 / SHAU', role: '全球最大纯实物交割黄金市场' },
    ],
    insight:
      '黄金本质上是“无主权信用风险的零息超长久期资产”。传统框架下其机会成本由美债实际利率决定；但在美国财政赤字扩张与地缘割裂背景下，主权信用对冲溢价持续抬升，推动金价脱离传统实际利率回归模型。',
  },
};

export function GoldChainPage({ onNavigateToMapWithCompany }: GoldChainPageProps) {
  const [activeStage, setActiveStage] = useState<StageId>('upstream');
  const detail = STAGE_DETAILS[activeStage];

  return (
    <div className="fixed top-12 right-0 bottom-0 left-0 overflow-y-auto bg-[var(--bg-paper)]">
      <div className="mx-auto max-w-[1160px] px-6 py-8">
        {/* Editorial Masthead */}
        <header className="border-b-2 border-[var(--ink-primary)] pb-6">
          <div className="font-mono-num text-[10.5px] font-semibold tracking-widest text-[var(--mineral-gold)] uppercase">
            AU·ATLAS RESEARCH BRIEFING · GOLD VALUE CHAIN ARCHITECTURE
          </div>
          <div className="mt-2 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <h1 className="font-serif-editorial text-[28px] leading-tight font-bold text-[var(--ink-primary)]">
                黄金上下游全产业链深度拆解
              </h1>
              <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[var(--ink-secondary)]">
                从地质勘探、采选冶工艺到全球供需流向、利润分配与三因子宏观定价框架——系统化呈现一克黄金跨越矿山、精炼厂、交易所与央行金库的完整价值链。
              </p>
            </div>
            <div className="shrink-0 font-mono-num text-[10.5px] text-[var(--ink-muted)]">
              数据基准：WGC 世界黄金协会 · FY2024 行业结构
            </div>
          </div>

          {/* 4 Headline Structural KPIs (FT Hairline Strip) */}
          <div className="mt-6 grid grid-cols-2 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-strong)] pt-4 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="py-2 sm:py-0 sm:pr-5">
              <div className="text-[10.5px] text-[var(--ink-muted)]">全球年总供应 (WGC)</div>
              <div className="mt-1 font-mono-num text-xl font-bold text-[var(--ink-primary)]">
                ~4,900 <span className="text-xs font-normal text-[var(--ink-secondary)]">吨</span>
              </div>
              <div className="mt-0.5 text-[10.5px] text-[var(--ink-secondary)]">
                矿产金 74% · 再生金 26%
              </div>
            </div>
            <div className="py-2 sm:py-0 sm:px-5">
              <div className="text-[10.5px] text-[var(--ink-muted)]">矿产金供给增速</div>
              <div className="mt-1 font-mono-num text-xl font-bold text-[var(--copper-green)]">
                +0.5%–1.5%
              </div>
              <div className="mt-0.5 text-[10.5px] text-[var(--ink-secondary)]">
                十年平台期，高度供给刚性
              </div>
            </div>
            <div className="py-2 sm:py-0 sm:px-5">
              <div className="text-[10.5px] text-[var(--ink-muted)]">全球央行年度净购金</div>
              <div className="mt-1 font-mono-num text-xl font-bold text-[var(--mineral-gold)]">
                &gt;1,000 <span className="text-xs font-normal text-[var(--ink-secondary)]">吨/年</span>
              </div>
              <div className="mt-0.5 text-[10.5px] text-[var(--ink-secondary)]">
                2022–2024 连续三年破千吨
              </div>
            </div>
            <div className="py-2 sm:py-0 sm:pl-5">
              <div className="text-[10.5px] text-[var(--ink-muted)]">利润弹性核心环节</div>
              <div className="mt-1 font-mono-num text-xl font-bold text-[var(--ink-primary)]">
                上游矿山
              </div>
              <div className="mt-0.5 text-[10.5px] text-[var(--ink-secondary)]">
                毛利率 35%–55%，强周期杠杆
              </div>
            </div>
          </div>
        </header>

        {/* ================================================================
            SECTION 1: Interactive End-to-End Value Chain Architecture Diagram
            ================================================================ */}
        <section className="border-b border-[var(--border-strong)] py-8">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
                FIGURE 01 · INTERACTIVE VALUE CHAIN MAP
              </div>
              <h2 className="font-serif-editorial mt-0.5 text-lg font-bold text-[var(--ink-primary)]">
                黄金全产业链交互架构图（点击任意环节查看深度拆解）
              </h2>
            </div>
            <span className="text-[11px] text-[var(--ink-muted)]">
              当前选中：<strong className="text-[var(--ink-primary)]">{detail.title}</strong>
            </span>
          </div>

          {/* Interactive SVG Flow Diagram */}
          <div className="overflow-x-auto border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
            <svg
              viewBox="0 0 1080 230"
              className="w-full min-w-[760px]"
              role="img"
              aria-label="黄金上下游产业链架构图"
            >
              {/* Connecting Flow Arrows */}
              <defs>
                <marker
                  id="arrow-ink"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#4D4B45" />
                </marker>
                <marker
                  id="arrow-gold"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#9A742B" />
                </marker>
              </defs>

              {/* Main Horizontal Flow Spine */}
              <line
                x1="242"
                y1="108"
                x2="274"
                y2="108"
                stroke="#4D4B45"
                strokeWidth="1.5"
                markerEnd="url(#arrow-ink)"
              />
              <line
                x1="516"
                y1="108"
                x2="548"
                y2="108"
                stroke="#4D4B45"
                strokeWidth="1.5"
                markerEnd="url(#arrow-ink)"
              />
              <line
                x1="790"
                y1="108"
                x2="822"
                y2="108"
                stroke="#4D4B45"
                strokeWidth="1.5"
                markerEnd="url(#arrow-ink)"
              />

              {/* Circular Recycling Feedback Loop (Downstream -> Midstream) */}
              <path
                d="M 670 198 L 670 218 L 395 218 L 395 200"
                fill="none"
                stroke="#9A742B"
                strokeWidth="1.3"
                strokeDasharray="4 3"
                markerEnd="url(#arrow-gold)"
              />
              <rect x="466" y="209" width="134" height="16" fill="#FBF9F4" />
              <text
                x="533"
                y="220"
                textAnchor="middle"
                fill="#9A742B"
                fontSize="10"
                fontWeight="600"
                fontFamily="Inter, Noto Sans SC, sans-serif"
              >
                再生金回流 (~1,250 t/年)
              </text>

              {/* Stage 1: Upstream */}
              <g
                onClick={() => setActiveStage('upstream')}
                className="cursor-pointer"
              >
                <rect
                  x="12"
                  y="14"
                  width="230"
                  height="184"
                  fill={activeStage === 'upstream' ? '#EFEAE0' : '#FBF9F4'}
                  stroke={activeStage === 'upstream' ? '#1A1A18' : '#B9B0A0'}
                  strokeWidth={activeStage === 'upstream' ? '2' : '1'}
                />
                <rect x="12" y="14" width="230" height="4" fill="#2F6655" />
                <text x="24" y="36" fill="#2F6655" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  01 · UPSTREAM
                </text>
                <text x="24" y="56" fill="#1A1A18" fontSize="14" fontWeight="700">
                  上游：勘探与矿山采选
                </text>
                <line x1="24" y1="66" x2="230" y2="66" stroke="#DED7C9" strokeWidth="1" />
                <text x="24" y="86" fill="#4D4B45" fontSize="11">• 地质勘探 / 储量认证 (JORC)</text>
                <text x="24" y="106" fill="#4D4B45" fontSize="11">• 露天采矿 / 深井地下采矿</text>
                <text x="24" y="126" fill="#4D4B45" fontSize="11">• 浮选 / 氰化 / POX / BIOX</text>
                <text x="24" y="146" fill="#1A1A18" fontSize="11" fontWeight="600">→ 产出：合质金 (Doré 60–90%)</text>
                <line x1="24" y1="162" x2="230" y2="162" stroke="#DED7C9" strokeWidth="1" />
                <text x="24" y="182" fill="#2F6655" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  年产 ~3,650t · 毛利 35–55%
                </text>
              </g>

              {/* Stage 2: Midstream */}
              <g
                onClick={() => setActiveStage('midstream')}
                className="cursor-pointer"
              >
                <rect
                  x="286"
                  y="14"
                  width="230"
                  height="184"
                  fill={activeStage === 'midstream' ? '#EFEAE0' : '#FBF9F4'}
                  stroke={activeStage === 'midstream' ? '#1A1A18' : '#B9B0A0'}
                  strokeWidth={activeStage === 'midstream' ? '2' : '1'}
                />
                <rect x="286" y="14" width="230" height="4" fill="#9A742B" />
                <text x="298" y="36" fill="#9A742B" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  02 · MIDSTREAM
                </text>
                <text x="298" y="56" fill="#1A1A18" fontSize="14" fontWeight="700">
                  中游：冶炼精炼与回收
                </text>
                <line x1="298" y1="66" x2="504" y2="66" stroke="#DED7C9" strokeWidth="1" />
                <text x="298" y="86" fill="#4D4B45" fontSize="11">• 氯化法 / 电解法提纯精炼</text>
                <text x="298" y="106" fill="#4D4B45" fontSize="11">• 旧金饰与工业废料回收</text>
                <text x="298" y="126" fill="#4D4B45" fontSize="11">• 铜铅锌冶炼阳极泥副产金</text>
                <text x="298" y="146" fill="#1A1A18" fontSize="11" fontWeight="600">→ 产出：Au99.95 / Au99.99</text>
                <line x1="298" y1="162" x2="504" y2="162" stroke="#DED7C9" strokeWidth="1" />
                <text x="298" y="182" fill="#9A742B" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  加工费模式 · 毛利 1–5%
                </text>
              </g>

              {/* Stage 3: Downstream */}
              <g
                onClick={() => setActiveStage('downstream')}
                className="cursor-pointer"
              >
                <rect
                  x="560"
                  y="14"
                  width="230"
                  height="184"
                  fill={activeStage === 'downstream' ? '#EFEAE0' : '#FBF9F4'}
                  stroke={activeStage === 'downstream' ? '#1A1A18' : '#B9B0A0'}
                  strokeWidth={activeStage === 'downstream' ? '2' : '1'}
                />
                <rect x="560" y="14" width="230" height="4" fill="#1A1A18" />
                <text x="572" y="36" fill="#4D4B45" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  03 · DOWNSTREAM
                </text>
                <text x="572" y="56" fill="#1A1A18" fontSize="14" fontWeight="700">
                  下游：终端消费与储备
                </text>
                <line x1="572" y1="66" x2="778" y2="66" stroke="#DED7C9" strokeWidth="1" />
                <text x="572" y="86" fill="#4D4B45" fontSize="11">• 黄金珠宝首饰 (~44%)</text>
                <text x="572" y="106" fill="#4D4B45" fontSize="11">• 实物金条 / 金币 / ETF (~25%)</text>
                <text x="572" y="126" fill="#1A1A18" fontSize="11" fontWeight="600">• 全球央行战略储备 (~21%)</text>
                <text x="572" y="146" fill="#4D4B45" fontSize="11">• 电子键合丝 / 工业 (~7%)</text>
                <line x1="572" y1="162" x2="778" y2="162" stroke="#DED7C9" strokeWidth="1" />
                <text x="572" y="182" fill="#4D4B45" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  总需求 ~4,900t · 央行托底
                </text>
              </g>

              {/* Stage 4: Pricing & Capital Market */}
              <g
                onClick={() => setActiveStage('pricing')}
                className="cursor-pointer"
              >
                <rect
                  x="834"
                  y="14"
                  width="234"
                  height="184"
                  fill={activeStage === 'pricing' ? '#EFEAE0' : '#FBF9F4'}
                  stroke={activeStage === 'pricing' ? '#1A1A18' : '#B9B0A0'}
                  strokeWidth={activeStage === 'pricing' ? '2' : '1'}
                />
                <rect x="834" y="14" width="234" height="4" fill="#8F3A2F" />
                <text x="846" y="36" fill="#8F3A2F" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  04 · PRICING &amp; MARKETS
                </text>
                <text x="846" y="56" fill="#1A1A18" fontSize="14" fontWeight="700">
                  定价中枢与金融衍生
                </text>
                <line x1="846" y1="66" x2="1056" y2="66" stroke="#DED7C9" strokeWidth="1" />
                <text x="846" y="86" fill="#4D4B45" fontSize="11">• 伦敦 LBMA 现货定盘价</text>
                <text x="846" y="106" fill="#4D4B45" fontSize="11">• 纽约 COMEX 期货杠杆定价</text>
                <text x="846" y="126" fill="#4D4B45" fontSize="11">• 上海 SGE 人民币实物溢价</text>
                <text x="846" y="146" fill="#1A1A18" fontSize="11" fontWeight="600">→ 宏观锚：利率 + 信用对冲</text>
                <line x1="846" y1="162" x2="1056" y2="162" stroke="#DED7C9" strokeWidth="1" />
                <text x="846" y="182" fill="#8F3A2F" fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                  日均成交 &gt;$180B 全球流动性
                </text>
              </g>
            </svg>
          </div>

          {/* Interactive Stage Inspector Below Diagram */}
          <div className="mt-5 grid grid-cols-1 gap-8 border-t border-[var(--border-hairline)] pt-5 lg:grid-cols-[1.25fr_1fr]">
            <div>
              <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--mineral-gold)]">
                {detail.code}
              </div>
              <h3 className="font-serif-editorial mt-1 text-base font-bold text-[var(--ink-primary)]">
                {detail.title}
              </h3>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">{detail.subtitle}</p>

              <table className="mt-4 w-full border-collapse text-xs">
                <tbody className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-strong)]">
                  <tr>
                    <td className="w-28 py-2 text-[var(--ink-muted)]">盈利特征</td>
                    <td className="py-2 font-medium text-[var(--ink-primary)]">
                      {detail.marginProfile}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 text-[var(--ink-muted)]">金价弹性</td>
                    <td className="py-2 text-[var(--ink-primary)]">{detail.elasticity}</td>
                  </tr>
                  <tr>
                    <td className="py-2 text-[var(--ink-muted)]">核心瓶颈</td>
                    <td className="py-2 text-[var(--ink-secondary)]">{detail.bottleneck}</td>
                  </tr>
                </tbody>
              </table>

              <div className="mt-4 text-xs leading-relaxed text-[var(--ink-secondary)]">
                <strong className="text-[var(--ink-primary)]">行研核心判断：</strong>
                {detail.insight}
              </div>
            </div>

            <div className="space-y-5 border-t border-[var(--border-hairline)] pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-7">
              <div>
                <div className="text-[11px] font-bold tracking-wide text-[var(--ink-primary)]">
                  该环节核心跟踪指标
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-[var(--ink-secondary)]">
                  {detail.keyMetrics.map((m, i) => (
                    <li key={m} className="flex gap-2">
                      <span className="font-mono-num text-[10px] text-[var(--mineral-gold)]">
                        0{i + 1}
                      </span>
                      <span>{m}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-4">
                <div className="mb-2 text-[11px] font-bold tracking-wide text-[var(--ink-primary)]">
                  代表性上市标的与机构映射
                </div>
                <table className="w-full border-collapse text-[11.5px]">
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {detail.companies.map((c) => (
                      <tr key={c.name}>
                        <td className="py-1.5 font-semibold text-[var(--ink-primary)]">
                          {c.mapGroup && onNavigateToMapWithCompany ? (
                            <button
                              type="button"
                              onClick={() => onNavigateToMapWithCompany(c.mapGroup!)}
                              className="underline decoration-[var(--mineral-gold)] underline-offset-3 hover:text-[var(--mineral-gold)]"
                              title="跳转至地图筛选该矿企旗下矿山"
                            >
                              {c.name}
                            </button>
                          ) : (
                            c.name
                          )}
                        </td>
                        <td className="py-1.5 font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                          {c.ticker}
                        </td>
                        <td className="py-1.5 text-right text-[11px] text-[var(--ink-secondary)]">
                          {c.role}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================
            SECTION 2: Global Supply & Demand Proportional Flow (Sankey SVG)
            ================================================================ */}
        <section className="border-b border-[var(--border-strong)] py-8">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
                FIGURE 02 · GLOBAL GOLD SUPPLY &amp; DEMAND FLOW (WGC ~4,900 TONNES)
              </div>
              <h2 className="font-serif-editorial mt-0.5 text-lg font-bold text-[var(--ink-primary)]">
                全球黄金供需流量结构图（单位：公吨 / 占比）
              </h2>
            </div>
            <span className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
              总流量基准 ≈ 4,900 t/年
            </span>
          </div>

          <div className="overflow-x-auto border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
            <svg
              viewBox="0 0 1040 284"
              className="w-full min-w-[760px]"
              role="img"
              aria-label="全球黄金供需流量结构图"
            >
              {/* Column Headers */}
              <text x="12" y="18" fill="#7C786E" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                SUPPLY · 供给端 (4,900 t)
              </text>
              <text x="520" y="18" textAnchor="middle" fill="#7C786E" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                GLOBAL MARKET POOL
              </text>
              <text x="1028" y="18" textAnchor="end" fill="#7C786E" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                DEMAND · 需求端 (4,900 t)
              </text>

              {/*
                Exact Edge-to-Edge Sankey Geometry:
                - Left Labels: x = 12..258 (right-aligned at 254)
                - Left Bars:   x = 264..278 (width 14)
                  * Mine Production (74.5%): y = 36..196 (h = 160)
                  * Recycled Gold   (25.5%): y = 204..260 (h = 56)
                - Center Pool: x = 474..566 (width 92), y = 36..260 (total h = 224)
                  * Left side splits flush: 36..203 (h=167) and 203..260 (h=57)
                  * Right side splits flush:
                    - Jewelry  (43.9%): 36..134 (h=98)
                    - Invest   (24.5%): 134..189 (h=55)
                    - CB       (21.2%): 189..237 (h=48)
                    - Tech/OTC (10.4%): 237..260 (h=23)
                - Right Bars:  x = 762..776 (width 14)
                  * Jewelry:  y = 36..130  (h=94)
                  * Invest:   y = 136..188 (h=52)
                  * CB:       y = 194..238 (h=44)
                  * Tech/OTC: y = 244..260 (h=16)
                - Right Labels: x = 788..1028 (left-aligned at 788)
              */}

              {/* Left Supply Ribbons (flush from x=278 to x=474) */}
              <path
                d="M 278 36 C 376 36, 376 36, 474 36 L 474 203 C 376 203, 376 196, 278 196 Z"
                fill="#2F6655"
                fillOpacity="0.22"
              />
              <path
                d="M 278 204 C 376 204, 376 203, 474 203 L 474 260 C 376 260, 376 260, 278 260 Z"
                fill="#9A742B"
                fillOpacity="0.24"
              />

              {/* Right Demand Ribbons (flush from x=566 to x=762) */}
              <path
                d="M 566 36 C 664 36, 664 36, 762 36 L 762 130 C 664 130, 664 134, 566 134 Z"
                fill="#1A1A18"
                fillOpacity="0.13"
              />
              <path
                d="M 566 134 C 664 134, 664 136, 762 136 L 762 188 C 664 188, 664 189, 566 189 Z"
                fill="#9A742B"
                fillOpacity="0.22"
              />
              <path
                d="M 566 189 C 664 189, 664 194, 762 194 L 762 238 C 664 238, 664 237, 566 237 Z"
                fill="#2F6655"
                fillOpacity="0.24"
              />
              <path
                d="M 566 237 C 664 237, 664 244, 762 244 L 762 260 C 664 260, 664 260, 566 260 Z"
                fill="#8F3A2F"
                fillOpacity="0.24"
              />

              {/* Left Supply Bars */}
              <rect x="264" y="36" width="14" height="160" fill="#2F6655" />
              <rect x="264" y="204" width="14" height="56" fill="#9A742B" />

              {/* Left Supply Labels (right-aligned cleanly to bar edge) */}
              <text x="252" y="102" textAnchor="end" fill="#1A1A18" fontSize="12.5" fontWeight="700">
                矿产金供给 (Mine Production)
              </text>
              <text x="252" y="121" textAnchor="end" fill="#2F6655" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                ~3,650 t (74.5%)
              </text>
              <text x="252" y="138" textAnchor="end" fill="#7C786E" fontSize="10">
                前五大产金国：中 / 俄 / 澳 / 加 / 美
              </text>

              <text x="252" y="227" textAnchor="end" fill="#1A1A18" fontSize="12.5" fontWeight="700">
                再生金回收 (Recycled Gold)
              </text>
              <text x="252" y="246" textAnchor="end" fill="#9A742B" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                ~1,250 t (25.5%)
              </text>

              {/* Center Pool Column (wider 92px so text breathes cleanly) */}
              <rect x="474" y="36" width="92" height="224" fill="#EFEAE0" stroke="#1A1A18" strokeWidth="1.2" />
              <text x="520" y="142" textAnchor="middle" fill="#1A1A18" fontSize="12.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                4,900 t
              </text>
              <text x="520" y="160" textAnchor="middle" fill="#4D4B45" fontSize="10">
                全球精炼流通池
              </text>

              {/* Right Demand Bars */}
              <rect x="762" y="36" width="14" height="94" fill="#1A1A18" />
              <rect x="762" y="136" width="14" height="52" fill="#9A742B" />
              <rect x="762" y="194" width="14" height="44" fill="#2F6655" />
              <rect x="762" y="244" width="14" height="16" fill="#8F3A2F" />

              {/* Right Demand Labels (left-aligned cleanly to bar edge) */}
              <text x="788" y="76" fill="#1A1A18" fontSize="12" fontWeight="700">
                珠宝首饰消费 (Jewelry)
              </text>
              <text x="788" y="94" fill="#4D4B45" fontSize="10.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                ~2,150 t (43.9%) · 中印占比超 55%
              </text>

              <text x="788" y="158" fill="#1A1A18" fontSize="12" fontWeight="700">
                实物投资与 ETF (Bars &amp; ETFs)
              </text>
              <text x="788" y="175" fill="#9A742B" fontSize="10.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                ~1,200 t (24.5%) · 金融属性弹性项
              </text>

              <text x="788" y="212" fill="#1A1A18" fontSize="12" fontWeight="700">
                全球央行净购金 (Central Banks)
              </text>
              <text x="788" y="229" fill="#2F6655" fontSize="10.5" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                ~1,040 t (21.2%) · 结构性战略买盘
              </text>

              <text x="788" y="256" fill="#4D4B45" fontSize="11" fontWeight="600">
                科技工业与场外 (Tech &amp; OTC) ·{' '}
                <tspan fill="#8F3A2F" fontFamily="JetBrains Mono, monospace">
                  ~510 t (10.4%)
                </tspan>
              </text>
            </svg>
          </div>
        </section>

        {/* ================================================================
            SECTION 3: Metallurgical Process Schematic (易选冶 vs 难选冶工艺)
            ================================================================ */}
        <section className="border-b border-[var(--border-strong)] py-8">
          <div className="mb-4">
            <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
              FIGURE 03 · METALLURGICAL PROCESSING ROUTES (WHY AISC DIFFERS)
            </div>
            <h2 className="font-serif-editorial mt-0.5 text-lg font-bold text-[var(--ink-primary)]">
              一克黄金的诞生：易选冶 vs 难选冶工艺路径图解
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              矿石的矿物学特征直接决定选冶 CapEx 与运营成本——难选冶硫化矿/卡林型矿需额外增加预氧化工序（焙烧 / POX / BIOX），是导致不同矿山 AISC 差异的核心技术原因。
            </p>
          </div>

          <div className="overflow-x-auto border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
            <svg
              viewBox="0 0 1040 185"
              className="w-full min-w-[720px]"
              role="img"
              aria-label="黄金采选冶工艺流程图"
            >
              {/* Common Front Step: Mining & Crushing */}
              <rect x="10" y="54" width="142" height="74" fill="#EFEAE0" stroke="#1A1A18" strokeWidth="1.2" />
              <text x="81" y="84" textAnchor="middle" fill="#1A1A18" fontSize="12" fontWeight="700">
                矿石采掘与破碎
              </text>
              <text x="81" y="103" textAnchor="middle" fill="#4D4B45" fontSize="10">
                露天爆破 / 井下采矿
              </text>
              <text x="81" y="118" textAnchor="middle" fill="#7C786E" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                品位 0.5–10 g/t
              </text>

              {/* Branch lines */}
              <path d="M 152 78 L 190 78 L 190 42 L 222 42" fill="none" stroke="#2F6655" strokeWidth="1.4" markerEnd="url(#arrow-ink)" />
              <path d="M 152 106 L 190 106 L 190 142 L 222 142" fill="none" stroke="#8F3A2F" strokeWidth="1.4" markerEnd="url(#arrow-ink)" />

              {/* Route A: Free-Milling / Oxide Ore (Top) */}
              <text x="226" y="16" fill="#2F6655" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                ROUTE A · 易选冶氧化矿 / 游离金（低能耗、低成本）
              </text>
              <rect x="226" y="22" width="180" height="42" fill="#FBF9F4" stroke="#2F6655" strokeWidth="1.2" />
              <text x="316" y="40" textAnchor="middle" fill="#1A1A18" fontSize="11.5" fontWeight="600">
                堆浸 / 炭浆全泥氰化 (CIL)
              </text>
              <text x="316" y="55" textAnchor="middle" fill="#7C786E" fontSize="9.5">
                如 Paracatu、Veladero、Namdini
              </text>

              <line x1="406" y1="43" x2="660" y2="43" stroke="#2F6655" strokeWidth="1.3" />
              <path d="M 660 43 L 660 80 L 686 80" fill="none" stroke="#2F6655" strokeWidth="1.3" markerEnd="url(#arrow-ink)" />

              {/* Route B: Refractory / Sulfide / Carlin Ore (Bottom) */}
              <text x="226" y="116" fill="#8F3A2F" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                ROUTE B · 难选冶硫化矿 / 卡林型金矿（高资本开支、强技术壁垒）
              </text>
              <rect x="226" y="122" width="146" height="44" fill="#FBF9F4" stroke="#8F3A2F" strokeWidth="1.2" />
              <text x="299" y="141" textAnchor="middle" fill="#1A1A18" fontSize="11.5" fontWeight="600">
                磨矿浮选富集
              </text>
              <text x="299" y="156" textAnchor="middle" fill="#7C786E" fontSize="9.5">
                产出载金硫化精矿
              </text>

              <line x1="372" y1="144" x2="404" y2="144" stroke="#8F3A2F" strokeWidth="1.3" markerEnd="url(#arrow-ink)" />

              <rect x="408" y="122" width="218" height="44" fill="#F2E4E1" stroke="#8F3A2F" strokeWidth="1.3" />
              <text x="517" y="140" textAnchor="middle" fill="#1A1A18" fontSize="11.5" fontWeight="700">
                预氧化：焙烧 / 高压釜 POX / BIOX
              </text>
              <text x="517" y="156" textAnchor="middle" fill="#8F3A2F" fontSize="9.5">
                如 Carlin、Olimpiada、水银洞、Lihir
              </text>

              <path d="M 626 144 L 660 144 L 660 104 L 686 104" fill="none" stroke="#8F3A2F" strokeWidth="1.3" markerEnd="url(#arrow-ink)" />

              {/* Convergence Step 1: Dore Bar */}
              <rect x="690" y="54" width="146" height="74" fill="#EFE4CE" stroke="#9A742B" strokeWidth="1.4" />
              <text x="763" y="83" textAnchor="middle" fill="#1A1A18" fontSize="12" fontWeight="700">
                解吸电积与熔炼
              </text>
              <text x="763" y="101" textAnchor="middle" fill="#9A742B" fontSize="11" fontWeight="700">
                合质金 (Doré Bar)
              </text>
              <text x="763" y="117" textAnchor="middle" fill="#4D4B45" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                含金 60%–90%
              </text>

              <line x1="836" y1="91" x2="868" y2="91" stroke="#1A1A18" strokeWidth="1.5" markerEnd="url(#arrow-ink)" />

              {/* Final Step: Refined Bullion */}
              <rect x="872" y="54" width="156" height="74" fill="#1A1A18" />
              <text x="950" y="83" textAnchor="middle" fill="#FBF9F4" fontSize="12" fontWeight="700">
                精炼厂电解提纯
              </text>
              <text x="950" y="101" textAnchor="middle" fill="#EFE4CE" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                Au99.95 / Au99.99
              </text>
              <text x="950" y="117" textAnchor="middle" fill="#B9B0A0" fontSize="9.5">
                LBMA / SGE 标准交割金锭
              </text>
            </svg>
          </div>
        </section>

        {/* ================================================================
            SECTION 4: Margin Capture & Three-Factor Macro Pricing Framework
            ================================================================ */}
        <section className="py-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            {/* Left: Value Chain Margin & Elasticity Comparison Chart */}
            <div>
              <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
                FIGURE 04 · VALUE CAPTURE ACROSS THE CHAIN
              </div>
              <h2 className="font-serif-editorial mt-0.5 text-base font-bold text-[var(--ink-primary)]">
                产业链各环节毛利率区间与金价弹性对比
              </h2>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                利润高度集中于上游资源端；中游冶炼呈薄利周转特征；下游零售端盈利取决于品牌溢价与一口价/古法金占比。
              </p>

              <div className="mt-4 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
                <svg viewBox="0 0 460 190" className="w-full" role="img" aria-label="毛利率对比图">
                  {[
                    { label: '上游 · 高品位/低成本矿山', min: 40, max: 60, color: '#2F6655', note: '40–60% · 强弹性' },
                    { label: '上游 · 行业均值矿山', min: 25, max: 42, color: '#9A742B', note: '25–42% · 高弹性' },
                    { label: '中游 · 黄金冶炼精炼厂', min: 1, max: 5, color: '#7C786E', note: '1–5% · 加工费模式' },
                    { label: '下游 · 传统克重金饰零售', min: 10, max: 18, color: '#4D4B45', note: '10–18% · 工费模式' },
                    { label: '下游 · 高端古法品牌金饰', min: 30, max: 42, color: '#1A1A18', note: '30–42% · 品牌溢价' },
                  ].map((row, idx) => {
                    const y = 20 + idx * 34;
                    const xStart = 175 + (row.min / 65) * 185;
                    const width = Math.max(6, ((row.max - row.min) / 65) * 185);
                    return (
                      <g key={row.label}>
                        <text x="4" y={y + 9} fill="#1A1A18" fontSize="10.5" fontWeight="500">
                          {row.label}
                        </text>
                        <line x1="175" x2="360" y1={y + 5} y2={y + 5} stroke="#DED7C9" strokeWidth="1" />
                        <rect x={xStart} y={y - 1} width={width} height="12" fill={row.color} />
                        <text
                          x="368"
                          y={y + 9}
                          fill="#4D4B45"
                          fontSize="9.5"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {row.note}
                        </text>
                      </g>
                    );
                  })}
                  {/* Axis ticks */}
                  {[0, 20, 40, 60].map((pct) => {
                    const x = 175 + (pct / 65) * 185;
                    return (
                      <text
                        key={pct}
                        x={x}
                        y="186"
                        textAnchor="middle"
                        fill="#7C786E"
                        fontSize="9"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {pct}%
                      </text>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Right: Three-Factor Pricing Framework Diagram */}
            <div>
              <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
                FIGURE 05 · MACRO PRICING FRAMEWORK
              </div>
              <h2 className="font-serif-editorial mt-0.5 text-base font-bold text-[var(--ink-primary)]">
                黄金三因子定价框架（新旧范式融合）
              </h2>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                理解金价中枢为何在 2022–2025 年脱离传统美债实际利率单因子模型，核心在于货币信用对冲因子权重上升。
              </p>

              <div className="mt-4 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
                <svg viewBox="0 0 460 190" className="w-full" role="img" aria-label="黄金三因子定价框架图">
                  {/* Center Hub */}
                  <polygon points="230,62 278,95 230,128 182,95" fill="#EFE4CE" stroke="#9A742B" strokeWidth="1.5" />
                  <text x="230" y="92" textAnchor="middle" fill="#1A1A18" fontSize="11.5" fontWeight="700">
                    黄金定价
                  </text>
                  <text x="230" y="106" textAnchor="middle" fill="#9A742B" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                    XAU / SHAU
                  </text>

                  {/* Connectors */}
                  <line x1="145" y1="42" x2="198" y2="78" stroke="#4D4B45" strokeWidth="1.2" />
                  <line x1="315" y1="42" x2="262" y2="78" stroke="#2F6655" strokeWidth="1.2" />
                  <line x1="230" y1="128" x2="230" y2="148" stroke="#8F3A2F" strokeWidth="1.2" />

                  {/* Factor 1: Real Rates */}
                  <rect x="8" y="12" width="160" height="54" fill="#FBF9F4" stroke="#4D4B45" strokeWidth="1.1" />
                  <text x="18" y="30" fill="#1A1A18" fontSize="11" fontWeight="700">
                    1. 金融属性 · 实际利率
                  </text>
                  <text x="18" y="45" fill="#4D4B45" fontSize="9.5">
                    美债 10Y TIPS / 美联储降息周期
                  </text>
                  <text x="18" y="58" fill="#7C786E" fontSize="9">
                    决定欧美 ETF 资金配置节奏
                  </text>

                  {/* Factor 2: Sovereign Credit & Central Banks */}
                  <rect x="292" y="12" width="160" height="54" fill="#E2ECE8" stroke="#2F6655" strokeWidth="1.2" />
                  <text x="302" y="30" fill="#1A1A18" fontSize="11" fontWeight="700">
                    2. 货币属性 · 央行购金
                  </text>
                  <text x="302" y="45" fill="#2F6655" fontSize="9.5">
                    美债财政赤字 / 外汇储备多元化
                  </text>
                  <text x="302" y="58" fill="#4D4B45" fontSize="9">
                    重塑长期金价中枢与底部支撑
                  </text>

                  {/* Factor 3: Geopolitical & Inflation Risk */}
                  <rect x="115" y="148" width="230" height="36" fill="#F2E4E1" stroke="#8F3A2F" strokeWidth="1.1" />
                  <text x="230" y="164" textAnchor="middle" fill="#1A1A18" fontSize="11" fontWeight="700">
                    3. 避险与通胀溢价 · 地缘冲突 / 关税摩擦
                  </text>
                  <text x="230" y="177" textAnchor="middle" fill="#8F3A2F" fontSize="9.5">
                    触发短期脉冲行情与 COMEX/LBMA 跨市期现异动
                  </text>
                </svg>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================
            SECTION 5: Global Producers vs Central Bank Reserves (Figure 06)
            ================================================================ */}
        <section className="border-t border-[var(--border-strong)] py-8">
          <div className="mb-4">
            <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
              FIGURE 06 · GLOBAL PRODUCTION &amp; SOVEREIGN RESERVE STRUCTURE
            </div>
            <h2 className="font-serif-editorial mt-0.5 text-lg font-bold text-[var(--ink-primary)]">
              全球十大产金国供给格局 vs 主要央行黄金占外汇储备比例
            </h2>
            <p className="mt-1 text-xs text-[var(--ink-secondary)]">
              全球矿产金供给高度分散（第一大产金国中国仅占全球 ~10%，无单一“黄金 OPEC”）；而需求端新兴市场央行黄金占外储比重不足 10%，与欧美发达经济体（&gt;70%）存在显著结构性代差。
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Left SVG: Top 10 Gold Producing Countries */}
            <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-xs font-bold text-[var(--ink-primary)]">
                  全球 Top 10 矿产金生产国 (吨/年 · WGC/USGS)
                </span>
                <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                  占全球 ~66%
                </span>
              </div>
              <svg viewBox="0 0 460 225" className="w-full" role="img" aria-label="全球十大产金国">
                {[
                  { country: '01 中国 China', tonnes: 378, color: '#9A742B' },
                  { country: '02 俄罗斯 Russia', tonnes: 325, color: '#2F6655' },
                  { country: '03 澳大利亚 Australia', tonnes: 295, color: '#2F6655' },
                  { country: '04 加拿大 Canada', tonnes: 202, color: '#2F6655' },
                  { country: '05 美国 USA', tonnes: 168, color: '#2F6655' },
                  { country: '06 加纳 Ghana', tonnes: 135, color: '#4D4B45' },
                  { country: '07 墨西哥 Mexico', tonnes: 125, color: '#4D4B45' },
                  { country: '08 印度尼西亚 Indonesia', tonnes: 122, color: '#4D4B45' },
                  { country: '09 秘鲁 Peru', tonnes: 120, color: '#4D4B45' },
                  { country: '10 乌兹别克斯坦 Uzbekistan', tonnes: 118, color: '#4D4B45' },
                ].map((item, i) => {
                  const y = 14 + i * 21;
                  const barW = (item.tonnes / 400) * 215;
                  return (
                    <g key={item.country}>
                      <text x="4" y={y + 10} fill="#1A1A18" fontSize="10" fontWeight="500">
                        {item.country}
                      </text>
                      <rect x="168" y={y + 1} width={barW} height="11" fill={item.color} />
                      <text
                        x={174 + barW}
                        y={y + 10}
                        fill="#1A1A18"
                        fontSize="9.5"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {item.tonnes}t ({((item.tonnes / 3650) * 100).toFixed(1)}%)
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Right SVG: Central Bank Gold Share of FX Reserves */}
            <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-xs font-bold text-[var(--ink-primary)]">
                  主要央行黄金占官方外汇储备比重 (%)
                </span>
                <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                  WGC 储备统计口径
                </span>
              </div>
              <svg viewBox="0 0 460 225" className="w-full" role="img" aria-label="主要央行黄金占外储比重">
                {[
                  { name: '美国 (8,133t)', pct: 74.9, color: '#1A1A18' },
                  { name: '德国 (3,351t)', pct: 74.4, color: '#1A1A18' },
                  { name: '法国 / 意大利', pct: 72.1, color: '#4D4B45' },
                  { name: '俄罗斯 (2,335t)', pct: 31.5, color: '#2F6655' },
                  { name: '全球央行平均水平', pct: 18.2, color: '#8F3A2F' },
                  { name: '波兰 (持续大幅增持)', pct: 16.8, color: '#2F6655' },
                  { name: '印度 (876t)', pct: 11.4, color: '#9A742B' },
                  { name: '中国 (~2,280t)', pct: 5.9, color: '#9A742B' },
                  { name: '日本 (846t)', pct: 5.8, color: '#7C786E' },
                ].map((item, i) => {
                  const y = 16 + i * 23;
                  const barW = Math.max(4, (item.pct / 80) * 230);
                  return (
                    <g key={item.name}>
                      <text x="4" y={y + 10} fill="#1A1A18" fontSize="10" fontWeight="500">
                        {item.name}
                      </text>
                      <rect x="148" y={y + 1} width={barW} height="11" fill={item.color} />
                      <text
                        x={154 + barW}
                        y={y + 10}
                        fill={item.color}
                        fontSize="9.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {item.pct.toFixed(1)}%
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </section>

        {/* ================================================================
            SECTION 6: Four Business Models (Incl. Royalty & Streaming)
            ================================================================ */}
        <section className="border-t border-[var(--border-strong)] py-8">
          <div className="mb-3">
            <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
              TABLE 01 · GOLD EQUITY BUSINESS MODELS
            </div>
            <h2 className="font-serif-editorial mt-0.5 text-base font-bold text-[var(--ink-primary)]">
              黄金行业四类上市主体商业模式对比（含海外特色 Royalty &amp; Streaming 金属流公司）
            </h2>
          </div>

          <div className="overflow-x-auto border border-[var(--border-strong)] bg-[var(--bg-surface)]">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[10.5px] text-[var(--ink-secondary)]">
                  <th className="px-4 py-2 font-semibold">商业模式类别</th>
                  <th className="px-4 py-2 font-semibold">核心盈利机制</th>
                  <th className="px-4 py-2 font-semibold">抗成本通胀能力</th>
                  <th className="px-4 py-2 font-semibold">代表性上市公司</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] text-[11.5px]">
                <tr>
                  <td className="px-4 py-2.5 font-bold text-[var(--ink-primary)]">
                    1. 初级勘探商 (Junior Explorers)
                  </td>
                  <td className="px-4 py-2.5 text-[var(--ink-secondary)]">
                    无现金流，靠股权融资钻探找矿，探获世界级矿体后溢价卖给大型矿商
                  </td>
                  <td className="px-4 py-2.5 text-[var(--iron-rust)]">
                    弱（对融资利率高度敏感）
                  </td>
                  <td className="px-4 py-2.5 font-mono-num text-[11px] text-[var(--ink-secondary)]">
                    De Grey (被收购)、Osino (被山金收购)、Snowline Gold
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-bold text-[var(--ink-primary)]">
                    2. 矿山生产商 (Senior / Mid-Tier Producers)
                  </td>
                  <td className="px-4 py-2.5 text-[var(--ink-secondary)]">
                    重资产自建运营矿山，赚取 (现货金价 − AISC) 经营价差，金价牛市经营杠杆最大
                  </td>
                  <td className="px-4 py-2.5 text-[var(--mineral-gold)]">
                    中等（受柴油、人工及资源国增税影响）
                  </td>
                  <td className="px-4 py-2.5 font-mono-num text-[11px] text-[var(--ink-secondary)]">
                    紫金矿业、山东黄金、赤峰黄金、Newmont、Agnico Eagle
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-bold text-[var(--copper-green)]">
                    3. 特许权与金属流 (Royalty &amp; Streaming)
                  </td>
                  <td className="px-4 py-2.5 text-[var(--ink-secondary)]">
                    前期向矿企提供建矿资金，换取矿山全生命周期 1%–3% 营收分成或固定低价购金权，不承担矿山日常运营与 CapEx 超支
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-[var(--copper-green)]">
                    极强（毛利率 &gt;80%，免疫矿山成本通胀，享最高估值倍数）
                  </td>
                  <td className="px-4 py-2.5 font-mono-num text-[11px] text-[var(--ink-secondary)]">
                    Franco-Nevada (FNV)、Wheaton Precious Metals (WPM)、Royal Gold
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-bold text-[var(--ink-primary)]">
                    4. 中游精炼与下游品牌零售
                  </td>
                  <td className="px-4 py-2.5 text-[var(--ink-secondary)]">
                    中游赚取冶炼 TC/RC 与伴生多金属回收差价；下游赚取克重加工费或高端古法金品牌溢价
                  </td>
                  <td className="px-4 py-2.5 text-[var(--ink-secondary)]">
                    稳健（重周转率、渠道动销与原料库存套保管理）
                  </td>
                  <td className="px-4 py-2.5 font-mono-num text-[11px] text-[var(--ink-secondary)]">
                    恒邦股份、老铺黄金 (6181.HK)、周大福、老凤祥
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* ================================================================
            SECTION 7: Cost Accounting Reconciliation & Authoritative Data Sources
            ================================================================ */}
        <section className="border-t border-[var(--border-strong)] py-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.15fr_1fr]">
            {/* Cost Standard Matrix */}
            <div>
              <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
                TABLE 02 · COST ACCOUNTING STANDARDS RECONCILIATION
              </div>
              <h2 className="font-serif-editorial mt-0.5 text-base font-bold text-[var(--ink-primary)]">
                中外黄金成本会计口径逐项对照表（案头换算必读）
              </h2>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                A股年报披露的“克金销售成本”通常仅涵盖矿山生产成本，直接按汇率折算与海外 AISC 对比会低估约 $200–$350/oz（未含总部费用及维持性资本开支）。
              </p>

              <div className="mt-3 overflow-x-auto border border-[var(--border-strong)] bg-[var(--bg-surface)]">
                <table className="w-full border-collapse text-center text-[11px]">
                  <thead>
                    <tr className="border-b border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[10px] text-[var(--ink-secondary)]">
                      <th className="px-3 py-1.5 text-left font-semibold">成本构成科目</th>
                      <th className="px-2 py-1.5 font-semibold">国内克金成本</th>
                      <th className="px-2 py-1.5 font-semibold">国际 C1</th>
                      <th className="px-2 py-1.5 font-semibold text-[var(--mineral-gold)]">国际 AISC</th>
                      <th className="px-2 py-1.5 font-semibold">全成本 AIC</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {[
                      { item: '矿山采矿、选矿直接现金成本', cn: '包含', c1: '包含', aisc: '包含', aic: '包含' },
                      { item: '矿山折旧摊销 (D&A)', cn: '包含', c1: '不含', aisc: '不含(改计CapEx)', aic: '不含' },
                      { item: '精炼费、运输保险及资源税', cn: '部分计入税金', c1: '包含', aisc: '包含', aic: '包含' },
                      { item: '伴生副产品收益抵扣 (铜/银)', cn: '按分摊法不一', c1: '扣减', aisc: '扣减', aic: '扣减' },
                      { item: '集团总部管理费用 & 股权激励', cn: '不含(列期间费)', c1: '不含', aisc: '包含', aic: '包含' },
                      { item: '维持性资本开支 & 近矿生产勘探', cn: '不含', c1: '不含', aisc: '包含', aic: '包含' },
                      { item: '新建绿地项目扩产资本开支', cn: '不含', c1: '不含', aisc: '不含', aic: '包含' },
                    ].map((r) => (
                      <tr key={r.item}>
                        <td className="px-3 py-1.5 text-left font-medium text-[var(--ink-primary)]">
                          {r.item}
                        </td>
                        <td className="px-2 py-1.5 text-[var(--ink-secondary)]">{r.cn}</td>
                        <td className="px-2 py-1.5 text-[var(--ink-secondary)]">{r.c1}</td>
                        <td className="px-2 py-1.5 font-semibold text-[var(--mineral-gold)]">
                          {r.aisc}
                        </td>
                        <td className="px-2 py-1.5 text-[var(--ink-secondary)]">{r.aic}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Free Authoritative Public Data Directory */}
            <div>
              <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
                TABLE 03 · AUTHORITATIVE OPEN DATA DIRECTORY
              </div>
              <h2 className="font-serif-editorial mt-0.5 text-base font-bold text-[var(--ink-primary)]">
                黄金与有色研究免费权威公开数据源导航
              </h2>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                无需商业付费终端即可独立交叉核验全球供需、宏观利率与矿山储量的第一手官方信源。
              </p>

              <div className="mt-3 divide-y divide-[var(--border-hairline)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[11px]">
                {[
                  {
                    cat: '全球供需与央行储备',
                    src: '世界黄金协会 (WGC · Goldhub) / 中国黄金协会季报',
                    desc: '每季度更新全球矿产金、再生金、各国央行净购金及 ETF 流量表',
                  },
                  {
                    cat: '国家储量与产量底座',
                    src: '美国地质调查局 (USGS Mineral Commodity Summaries)',
                    desc: '每年 1 月免费发布全球各国金、铜、锑、钨、稀土产量与国家储量权威年鉴',
                  },
                  {
                    cat: '宏观实际利率与流动性',
                    src: '圣路易斯联储 FRED (DFII10 / T10YIE / SOFR)',
                    desc: '免费导出美债 10Y TIPS 实际收益率、盈亏平衡通胀预期与美联储资产负债表',
                  },
                  {
                    cat: '交易所库存与持仓结构',
                    src: 'CFTC Commitments of Traders / 上海黄金交易所月报 / LBMA Vault Data',
                    desc: '跟踪 COMEX 基金净多头拥挤度、伦敦金库实物存量与上金所出库量',
                  },
                  {
                    cat: '矿山级第一手披露文件',
                    src: '巨潮资讯 / 港交所披露易 / SEC EDGAR (10-K/20-F) / 加拿大 SEDAR+ (NI 43-101)',
                    desc: '核查单矿入选品位、选矿回收率、储量边界品位假设与资本开支指引的唯一准绳',
                  },
                ].map((d) => (
                  <div key={d.cat} className="px-3.5 py-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-bold text-[var(--ink-primary)]">{d.cat}</span>
                      <span className="font-mono-num text-[10px] font-semibold text-[var(--copper-green)]">
                        {d.src}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10.5px] text-[var(--ink-secondary)]">{d.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Footer Research Provenance */}
        <footer className="border-t border-[var(--border-hairline)] pt-4 pb-8 text-[10.5px] text-[var(--ink-muted)]">
          资料来源：世界黄金协会 (World Gold Council)《全球黄金需求趋势报告》、Metals Focus、LBMA 及全球上市矿企公开年报整理。本页面仅用于有色金属行业研究教学与社区知识分享。
        </footer>
      </div>
    </div>
  );
}
