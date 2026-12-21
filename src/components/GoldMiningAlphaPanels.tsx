import { useMemo, useState } from 'react';
import type { GoldMine } from '../types/mine';
import type { MarketSnapshot } from '../types/market';
import type { RoyaltyPeerQuote } from '../utils/kalmanGoldEngine';
import { GOLD_MINES, getMethodLabel, isPositive } from '../data/goldMines';
import { computeCompanyValuationRows } from '../utils/valuationEngine';

const TROY_OZ_G = 31.1034768;

// Standard Normal CDF approximation (Abramowitz & Stegun 7.1.26, error < 1.5e-7)
function normCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const erf =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t -
      0.284496736) *
      t +
      0.254829592) *
      t *
      Math.exp(-z * z);
  return 0.5 * (1 + sign * erf);
}

/**
 * Analytical Lasky Lognormal Orebody Block Model:
 * Total mineralized rock = M_0 (million tonnes), grade G ~ LogNormal(mu_ln, sigma_ln)
 */
function simulateLaskyOrebody(
  totalRockMt: number,
  medianGradeGt: number,
  sigmaLn: number,
  goldPriceUsdOz: number,
  unitOreCostUsdT: number,
  recoveryPct: number,
  sustainingOverheadUsdOz: number
) {
  const rec = recoveryPct / 100;
  const netValPerGram = (goldPriceUsdOz / TROY_OZ_G) * rec;
  // Optimal marginal cut-off grade g_c where marginal revenue per tonne ore equals marginal mining+milling cost
  const cutoffGt = Math.max(0.15, unitOreCostUsdT / Math.max(1, netValPerGram));

  const mu = Math.log(Math.max(0.1, medianGradeGt));
  const zTonnes = (Math.log(cutoffGt) - mu) / sigmaLn;
  const oreFraction = Math.max(0.01, 1 - normCdf(zTonnes));

  const meanUncondGrade = Math.exp(mu + 0.5 * sigmaLn * sigmaLn);
  const zMetal = (Math.log(cutoffGt) - (mu + sigmaLn * sigmaLn)) / sigmaLn;
  const metalFraction = Math.max(0.01, 1 - normCdf(zMetal));

  const economicOreMt = totalRockMt * oreFraction;
  const avgHeadGradeGt = (meanUncondGrade * metalFraction) / oreFraction;
  const payableGoldTonnes = economicOreMt * avgHeadGradeGt * rec;
  const payableGoldKoz = (payableGoldTonnes * 1_000_000) / TROY_OZ_G / 1000;

  // Apparent Cash Cost & AISC per oz ($/oz)
  const cashCostUsdOz =
    (unitOreCostUsdT / Math.max(0.05, avgHeadGradeGt * rec)) * TROY_OZ_G;
  const apparentAiscUsdOz = cashCostUsdOz + sustainingOverheadUsdOz;
  const totalLifePreTaxCashUsdM =
    ((goldPriceUsdOz - apparentAiscUsdOz) * payableGoldKoz) / 1000;

  return {
    cutoffGt,
    oreFractionPct: oreFraction * 100,
    economicOreMt,
    avgHeadGradeGt,
    payableGoldTonnes,
    payableGoldKoz,
    apparentAiscUsdOz: Math.round(apparentAiscUsdOz),
    totalLifePreTaxCashUsdM: Math.round(totalLifePreTaxCashUsdM),
  };
}

// ==================== PANEL 1: CUT-OFF GRADE PARADOX + LOG GRADE-TONNAGE ====================

export function CutoffGradeAndGeologyPanel({
  spotGoldUsdOz,
  onSelectMineOnMap,
}: {
  spotGoldUsdOz: number;
  onSelectMineOnMap: (mine: GoldMine) => void;
}) {
  const [simGoldUsd, setSimGoldUsd] = useState<number>(
    Math.round(spotGoldUsdOz || 3675)
  );
  const [oreCostUsdT, setOreCostUsdT] = useState<number>(52);
  const [recoveryPct, setRecoveryPct] = useState<number>(89);
  const [depositPreset, setDepositPreset] = useState<
    'carlin' | 'jiaodong' | 'epithermal'
  >('jiaodong');
  const [hoveredMine, setHoveredMine] = useState<GoldMine | null>(null);

  const presetSpec =
    depositPreset === 'carlin'
      ? { rockMt: 220, medianGt: 1.05, sigma: 0.68, overheadOz: 260, millMtYr: 11 }
      : depositPreset === 'jiaodong'
        ? { rockMt: 110, medianGt: 2.15, sigma: 0.62, overheadOz: 310, millMtYr: 4.5 }
        : { rockMt: 38, medianGt: 4.3, sigma: 0.72, overheadOz: 340, millMtYr: 1.6 };

  const baseline2000 = useMemo(
    () =>
      simulateLaskyOrebody(
        presetSpec.rockMt,
        presetSpec.medianGt,
        presetSpec.sigma,
        2000,
        oreCostUsdT,
        recoveryPct,
        presetSpec.overheadOz
      ),
    [presetSpec, oreCostUsdT, recoveryPct]
  );

  const currentSim = useMemo(
    () =>
      simulateLaskyOrebody(
        presetSpec.rockMt,
        presetSpec.medianGt,
        presetSpec.sigma,
        simGoldUsd,
        oreCostUsdT,
        recoveryPct,
        presetSpec.overheadOz
      ),
    [presetSpec, simGoldUsd, oreCostUsdT, recoveryPct]
  );

  // Build curve from $1,600 to $4,400/oz
  const priceSweep = useMemo(() => {
    const pts = [];
    for (let px = 1600; px <= 4400; px += 200) {
      pts.push({
        px,
        ...simulateLaskyOrebody(
          presetSpec.rockMt,
          presetSpec.medianGt,
          presetSpec.sigma,
          px,
          oreCostUsdT,
          recoveryPct,
          presetSpec.overheadOz
        ),
      });
    }
    return pts;
  }, [presetSpec, oreCostUsdT, recoveryPct]);

  return (
    <div className="space-y-6">
      {/* Section A: Cut-off Grade Paradox Interactive Simulator */}
      <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
          <div>
            <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--mineral-gold)] uppercase">
              LASKY LOGNORMAL BLOCK MODEL · 动态边界品位悖论模拟器（为何金价越高，入选品位反而下降、表观 AISC 抬升？）
            </div>
            <h2 className="font-serif-editorial mt-0.5 text-lg font-bold">
              矿山地质经济学核心定律：高金价驱动边界品位（Cut-off Grade）下移与矿山总价值（NPV）扩张
            </h2>
          </div>

          <div className="flex gap-1.5 text-[11px]">
            {(
              [
                { key: 'jiaodong', label: '胶东蚀变岩地下矿', cost: 52, rec: 91 },
                { key: 'carlin', label: '卡林型露天低品位矿', cost: 28, rec: 84 },
                { key: 'epithermal', label: '高品位浅成脉金矿', cost: 92, rec: 94 },
              ] as const
            ).map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  setDepositPreset(p.key);
                  setOreCostUsdT(p.cost);
                  setRecoveryPct(p.rec);
                }}
                className={`border px-2.5 py-1 font-medium ${
                  depositPreset === p.key
                    ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-paper)] text-[var(--ink-secondary)]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid gap-6 lg:grid-cols-12">
          {/* Controls + Comparison Readout */}
          <div className="space-y-3.5 text-xs lg:col-span-5">
            <div>
              <div className="flex justify-between">
                <span>模拟评估金价 ($/oz)</span>
                <strong className="font-mono-num text-[var(--mineral-gold)]">
                  ${simGoldUsd.toLocaleString()}/oz (对比 $2,000 旧基准)
                </strong>
              </div>
              <input
                type="range"
                min={1600}
                max={4400}
                step={50}
                value={simGoldUsd}
                onChange={(e) => setSimGoldUsd(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#9A742B]"
              />
            </div>

            <div>
              <div className="flex justify-between">
                <span>采矿+选矿单位矿石处理成本 ($/t 矿石)</span>
                <strong className="font-mono-num">${oreCostUsdT}/t ore</strong>
              </div>
              <input
                type="range"
                min={18}
                max={140}
                step={2}
                value={oreCostUsdT}
                onChange={(e) => setOreCostUsdT(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#1A1A18]"
              />
            </div>

            <div>
              <div className="flex justify-between">
                <span>选冶综合回收率 (%)</span>
                <strong className="font-mono-num">{recoveryPct}%</strong>
              </div>
              <input
                type="range"
                min={72}
                max={97}
                step={1}
                value={recoveryPct}
                onChange={(e) => setRecoveryPct(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#2F6655]"
              />
            </div>

            {/* Quantitative Paradox Comparison Table */}
            <table className="mt-3 w-full border-collapse border border-[var(--border-strong)] bg-[var(--bg-paper)] font-mono-num text-[11px]">
              <thead>
                <tr className="border-b border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[10px] text-[var(--ink-muted)]">
                  <th className="px-2.5 py-1.5 text-left font-sans">矿体经济指标</th>
                  <th className="px-2 py-1.5 text-right">$2,000基准</th>
                  <th className="px-2 py-1.5 text-right">${simGoldUsd}当前</th>
                  <th className="px-2.5 py-1.5 text-right">结构性变化</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                <tr>
                  <td className="px-2.5 py-1.5 font-sans">最优边界品位 g_c</td>
                  <td className="px-2 py-1.5 text-right">
                    {baseline2000.cutoffGt.toFixed(2)} g/t
                  </td>
                  <td className="px-2 py-1.5 text-right font-bold">
                    {currentSim.cutoffGt.toFixed(2)} g/t
                  </td>
                  <td className="px-2.5 py-1.5 text-right text-[var(--copper-green)]">
                    {(
                      ((currentSim.cutoffGt - baseline2000.cutoffGt) /
                        baseline2000.cutoffGt) *
                      100
                    ).toFixed(0)}
                    %
                  </td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5 font-sans">入选平均品位 ḡ</td>
                  <td className="px-2 py-1.5 text-right">
                    {baseline2000.avgHeadGradeGt.toFixed(2)} g/t
                  </td>
                  <td className="px-2 py-1.5 text-right font-bold">
                    {currentSim.avgHeadGradeGt.toFixed(2)} g/t
                  </td>
                  <td className="px-2.5 py-1.5 text-right text-[var(--iron-rust)]">
                    {(
                      ((currentSim.avgHeadGradeGt -
                        baseline2000.avgHeadGradeGt) /
                        baseline2000.avgHeadGradeGt) *
                      100
                    ).toFixed(1)}
                    %
                  </td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5 font-sans">表观全维持成本 AISC</td>
                  <td className="px-2 py-1.5 text-right">
                    ${baseline2000.apparentAiscUsdOz}
                  </td>
                  <td className="px-2 py-1.5 text-right font-bold text-[var(--iron-rust)]">
                    ${currentSim.apparentAiscUsdOz}
                  </td>
                  <td className="px-2.5 py-1.5 text-right text-[var(--iron-rust)]">
                    +$
                    {currentSim.apparentAiscUsdOz -
                      baseline2000.apparentAiscUsdOz}
                    /oz
                  </td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5 font-sans">可采黄金总储量 & 寿命</td>
                  <td className="px-2 py-1.5 text-right">
                    {baseline2000.payableGoldTonnes.toFixed(0)}t
                  </td>
                  <td className="px-2 py-1.5 text-right font-bold text-[var(--copper-green)]">
                    {currentSim.payableGoldTonnes.toFixed(0)}t (
                    {(currentSim.economicOreMt / presetSpec.millMtYr).toFixed(
                      1
                    )}
                    年)
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-bold text-[var(--copper-green)]">
                    +
                    {(
                      currentSim.payableGoldTonnes -
                      baseline2000.payableGoldTonnes
                    ).toFixed(0)}
                    t
                  </td>
                </tr>
                <tr className="bg-[var(--bg-active)]/50">
                  <td className="px-2.5 py-1.5 font-sans font-bold">
                    全周期累计经营净现金
                  </td>
                  <td className="px-2 py-1.5 text-right">
                    ${baseline2000.totalLifePreTaxCashUsdM.toLocaleString()}M
                  </td>
                  <td className="px-2 py-1.5 text-right font-bold text-[var(--mineral-gold)]">
                    ${currentSim.totalLifePreTaxCashUsdM.toLocaleString()}M
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-bold text-[var(--copper-green)]">
                    +
                    {baseline2000.totalLifePreTaxCashUsdM > 0
                      ? Math.round(
                          ((currentSim.totalLifePreTaxCashUsdM -
                            baseline2000.totalLifePreTaxCashUsdM) /
                            baseline2000.totalLifePreTaxCashUsdM) *
                            100
                        )
                      : 0}
                    %
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Right 7 Cols: Dual Axis Price-Sweep SVG */}
          <div className="lg:col-span-7">
            <div className="text-[11px] font-bold">
              随金价上行：平均入选品位主动下移（绿线）vs 表观盎司 AISC 被动抬升（红线）与可采金量扩张（金柱）
            </div>
            <CutoffSweepSvg sweep={priceSweep} currentPx={simGoldUsd} />
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
              买方排雷启示：当金价大涨季报中出现某金企「入选品位同比微降、克金成本有所上升」时，切勿简单定性为矿山恶化——只要吨矿石采选成本（$/t ore）受控且废石转矿石延展了总储量寿命，这恰恰是管理层追求矿体全生命周期净现值最大化的理性配矿行为。
            </p>
          </div>
        </div>
      </section>

      {/* Section B: Geological Log-Log Grade vs Reserves Plot */}
      <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--copper-green)] uppercase">
              GLOBAL GOLD MINES LOG-LOG GRADE-TONNAGE DIAGRAM · 矿床地质经济学双对数品位—储量剖面
            </div>
            <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
              已披露品位及储量的金矿样本 · 证实储量（横轴对数 10t–3,500t）vs 原矿品位（纵轴对数 0.4–18 g/t，点击圆点飞跃卫星矿坑）
            </h2>
          </div>

          {hoveredMine ? (
            <div className="border border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-1 font-mono-num text-[11px]">
              <strong>{hoveredMine.nameCn}</strong> ({hoveredMine.companyGroup}) ·
              储量 <strong>{hoveredMine.reservesTonnes}t</strong> · 品位{' '}
              <strong className="text-[var(--mineral-gold)]">
                {hoveredMine.gradeGt} g/t
              </strong>{' '}
              · AISC <strong>{isPositive(hoveredMine.aiscUsdPerOz) ? `$${hoveredMine.aiscUsdPerOz}/oz` : '未披露'}</strong> ·{' '}
              {getMethodLabel(hoveredMine.method)}
            </div>
          ) : (
            <div className="flex items-center gap-4 text-[11px]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#9A742B]" />
                <span>露天开采 (低品位巨量)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2F6655]" />
                <span>地下深井 (高品位富脉)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1A1A18]" />
                <span>露地联合开采</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#9E998E]" />
                <span>方式未披露</span>
              </span>
            </div>
          )}
        </div>

        <LogGradeReserveScatterSvg
          mines={GOLD_MINES}
          onHover={setHoveredMine}
          onSelect={onSelectMineOnMap}
        />
      </section>
    </div>
  );
}

// ==================== PANEL 2: RESERVE CLIFF M&A MATRIX + ROYALTY STREAMING BENCHMARK ====================

const STREAMED_ATLAS_MINES: {
  mineId: string;
  mineName: string;
  operator: string;
  royaltyCompany: string;
  dealStructure: string;
  cashPriceRule: string;
}[] = [
  {
    mineId: 'pueblo-viejo',
    mineName: '普韦布洛维耶霍金矿 (多米尼加)',
    operator: 'Barrick / Newmont',
    royaltyCompany: 'Royal Gold (RGLD)',
    dealStructure: '7.5% 黄金金属流 + 75% 白银金属流',
    cashPriceRule: '按现货金价的 30% 支付现金成本 (零通胀风险)',
  },
  {
    mineId: 'detour-lake',
    mineName: '迪图尔湖超大型露天金矿 (加拿大)',
    operator: 'Agnico Eagle',
    royaltyCompany: 'Franco-Nevada (FNV)',
    dealStructure: '2.0% 净熔炼收入特许权 (2% NSR Royalty)',
    cashPriceRule: '零现金提取成本 ($0/oz)，纯抽成矿山顶线营收，免费享深部扩产成果',
  },
  {
    mineId: 'cortez',
    mineName: '内华达科尔特斯卡林金矿群 (美国)',
    operator: 'Barrick / Newmont NGM',
    royaltyCompany: 'Royal Gold & Franco-Nevada',
    dealStructure: '重叠覆盖约 1.6%–9% 阶梯总特许权 (GSR / NVR)',
    cashPriceRule: '零资本开支分摊，持续分享 Fourmile 超高品位新发现储量延伸',
  },
  {
    mineId: 'fruta-del-norte',
    mineName: '弗鲁塔德尔诺特超高品位金矿 (厄瓜多尔)',
    operator: 'Lundin Gold',
    royaltyCompany: 'Franco-Nevada / Orion',
    dealStructure: '建设融资期黄金金属流及 NSR 特许权协议',
    cashPriceRule: '验证逆周期为高品位新矿提供无股权稀释建设资金的双赢机制',
  },
  {
    mineId: 'tongguan-shaanxi',
    mineName: '陕西潼关德兴金矿 (中国)',
    operator: '潼关黄金 (0340.HK)',
    royaltyCompany: '紫金矿业 (战略入股+金属流合作)',
    dealStructure: '2025 年紫金率先在港股引入预付款金属流包销范式',
    cashPriceRule: '中国本土矿业巨头首次规模化试水海外成熟 Streaming 金融工具',
  },
];

export function ReserveCliffAndRoyaltyPanel({
  snapshot,
  royaltyPeers,
  macroStatus = 'ready',
  macroError = null,
  onRetryMacro,
  onOpenCompanyProfile,
  onSelectMineOnMap,
}: {
  snapshot: MarketSnapshot;
  royaltyPeers: RoyaltyPeerQuote[];
  macroStatus?: 'loading' | 'ready' | 'error';
  macroError?: string | null;
  onRetryMacro?: () => void;
  onOpenCompanyProfile: (companyGroup: string) => void;
  onSelectMineOnMap: (mine: GoldMine) => void;
}) {
  const spotGold = snapshot.benchmarks.spotGoldUsdOz || 3675;

  const valRows = useMemo(
    () =>
      computeCompanyValuationRows(snapshot, {
        referenceGoldUsdOz: spotGold,
        useJurisdictionTieredWacc: true,
        uniformWaccPct: 9.0,
        effectiveTaxRatePct: 26,
        corporateOverheadPct: 6,
        onlyPureGoldMiners: false,
      }).filter((r) => r.canRank && r.marketCapUsdM !== null && r.netDebtUsdM !== null),
    [snapshot, spotGold]
  );

  // Split into potential acquirers vs long-life targets
  const acquirers = useMemo(() => {
    return valRows
      .filter(
        (r) =>
          (r.marketCapUsdM ?? 0) >= 6500 &&
          (r.corpReservesTonnes / Math.max(0.5, r.corpMinedTonnes) <= 16.5 ||
            (r.netDebtUsdM ?? 0) / Math.max(100, r.marketCapUsdM ?? 100) < 0.15)
      )
      .sort((a, b) => {
        const lifeA = a.corpReservesTonnes / Math.max(0.5, a.corpMinedTonnes);
        const lifeB = b.corpReservesTonnes / Math.max(0.5, b.corpMinedTonnes);
        return lifeA - lifeB;
      })
      .slice(0, 9);
  }, [valRows]);

  const targets = useMemo(() => {
    return valRows
      .filter(
        (r) =>
          (r.marketCapUsdM ?? 0) >= 250 &&
          (r.marketCapUsdM ?? 0) <= 11000 &&
          r.profile.grossProfitMix.minedGoldPct >= 65 &&
          (r.corpReservesTonnes / Math.max(0.3, r.corpMinedTonnes) >= 12 ||
            (r.deviationPct !== null && r.deviationPct <= -15))
      )
      .sort((a, b) => (a.deviationPct ?? 999) - (b.deviationPct ?? 999))
      .slice(0, 9);
  }, [valRows]);

  // Royalty vs Heavy-Asset Miner Inflation Stress Simulator
  const [goldChangePct, setGoldChangePct] = useState<number>(15);
  const [costInfPct, setCostInfPct] = useState<number>(25);

  const simGoldPx = Math.round(spotGold * (1 + goldChangePct / 100));
  const minerBaseAisc = 1320;
  const minerShockedAisc = Math.round(minerBaseAisc * (1 + costInfPct / 100));
  const minerBaseMargin = spotGold - minerBaseAisc;
  const minerShockMargin = simGoldPx - minerShockedAisc;
  const minerMarginChgPct =
    minerBaseMargin > 0
      ? ((minerShockMargin - minerBaseMargin) / minerBaseMargin) * 100
      : 0;

  // Streamer pays fixed $420/oz (or ~12% of spot), immune to CapEx & diesel inflation!
  const streamCashCost = 420;
  const streamBaseMargin = spotGold - streamCashCost;
  const streamShockMargin = simGoldPx - streamCashCost;
  const streamMarginChgPct =
    streamBaseMargin > 0
      ? ((streamShockMargin - streamBaseMargin) / streamBaseMargin) * 100
      : 0;

  return (
    <div className="space-y-6">
      {/* PART A: RESERVE CLIFF & M&A BUYER-TARGET PAIRING */}
      <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
        <div className="border-b border-[var(--border-hairline)] pb-3">
          <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--mineral-gold)] uppercase">
            MINE LIFE &amp; M&amp;A PAIRING · 按当前产量可开采年数与并购结构对照
          </div>
          <h2 className="font-serif-editorial mt-0.5 text-lg font-bold">
            38 家上市金企静态储采寿命（R/P 年）vs 市场隐含金价折价率（筛选“缺储多金买家”与“长寿命折价猎物”）
          </h2>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            金矿勘探发现至投产周期已拉长至 12–15 年。当大型龙头静态证实储采比（P&amp;P Reserves ÷ 年自产金）逼近 10 年警戒红线且高金价带来充沛自由现金流时，“直接溢价收购拥有现成选厂与长寿命储量的中小纯金矿企”便成为必然战略选择。
          </p>
        </div>

        <ReserveCliffScatterSvg
          rows={valRows}
          onSelect={onOpenCompanyProfile}
        />

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {/* Hungry Acquirers */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-paper)] p-4">
            <div className="font-mono-num text-[10px] font-bold text-[var(--iron-rust)] uppercase">
              ACQUIRER WATCHLIST · 补库意愿最强 / 资金弹药充裕的大型并购买家池
            </div>
            <table className="mt-2.5 w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-strong)] text-left text-[10px] text-[var(--ink-muted)]">
                  <th className="py-1.5">大型龙头买家</th>
                  <th className="px-2 py-1.5 text-right">总市值($B)</th>
                  <th className="px-2 py-1.5 text-right">净负债率</th>
                  <th className="py-1.5 text-right">静态储采比</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {acquirers.map((r) => {
                  const rp =
                    r.corpReservesTonnes / Math.max(0.5, r.corpMinedTonnes);
                  const ndRatio =
                    ((r.netDebtUsdM ?? 0) / Math.max(100, r.marketCapUsdM ?? 100)) * 100;
                  return (
                    <tr key={r.profile.companyGroup}>
                      <td className="py-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenCompanyProfile(r.profile.companyGroup)
                          }
                          className="font-bold hover:underline"
                        >
                          {r.profile.companyGroup}
                        </button>
                        <span className="ml-1.5 font-mono-num text-[10px] text-[var(--ink-muted)]">
                          {r.profile.primaryTicker}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono-num">
                        ${((r.marketCapUsdM ?? 0) / 1000).toFixed(1)}B
                      </td>
                      <td
                        className="px-2 py-1.5 text-right font-mono-num"
                        style={{ color: ndRatio <= 5 ? '#2F6655' : '#57534A' }}
                      >
                        {ndRatio <= 0 ? '净现金' : `${ndRatio.toFixed(0)}%`}
                      </td>
                      <td
                        className="py-1.5 text-right font-mono-num font-bold"
                        style={{ color: rp < 13 ? '#8F3A2F' : '#9A742B' }}
                      >
                        {rp.toFixed(1)} 年
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* High-Value M&A Targets */}
          <div className="border border-[var(--border-strong)] bg-[var(--bg-paper)] p-4">
            <div className="font-mono-num text-[10px] font-bold text-[var(--copper-green)] uppercase">
              POTENTIAL M&A TARGETS · 长储采寿命 / 高纯度且隐含金价深度折价的中型标的池
            </div>
            <table className="mt-2.5 w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-strong)] text-left text-[10px] text-[var(--ink-muted)]">
                  <th className="py-1.5">高性价比纯金标的</th>
                  <th className="px-2 py-1.5 text-right">总市值($B)</th>
                  <th className="px-2 py-1.5 text-right">储采寿命</th>
                  <th className="py-1.5 text-right">隐含金价折价垫</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {targets.map((r) => {
                  const rp =
                    r.corpReservesTonnes / Math.max(0.2, r.corpMinedTonnes);
                  return (
                    <tr key={r.profile.companyGroup}>
                      <td className="py-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenCompanyProfile(r.profile.companyGroup)
                          }
                          className="font-bold hover:underline"
                        >
                          {r.profile.companyGroup}
                        </button>
                        <span className="ml-1.5 font-mono-num text-[10px] text-[var(--ink-muted)]">
                          {r.profile.primaryTicker}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono-num">
                        ${((r.marketCapUsdM ?? 0) / 1000).toFixed(2)}B
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono-num font-semibold">
                        {rp.toFixed(1)} 年
                      </td>
                      <td className="py-1.5 text-right font-mono-num font-bold text-[var(--atlas-focus)]">
                        {r.deviationPct !== null
                          ? `${r.deviationPct > 0 ? '+' : ''}${r.deviationPct.toFixed(1)}%`
                          : '—'}{' '}
                        (${r.impliedGoldUsdOz ?? '—'})
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* PART B: ROYALTY & STREAMING BIG 3 BENCHMARK */}
      <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
        <div className="border-b border-[var(--border-hairline)] pb-3">
          <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--copper-green)] uppercase">
            ROYALTY & STREAMING BUSINESS MODEL BENCHMARK · 全球金属流三寡头 (FNV / WPM / RGLD) 商业模式对照台
          </div>
          <h2 className="font-serif-editorial mt-0.5 text-lg font-bold">
            为何人均不足 45 名的轻资产金属流公司总市值超千亿美元且享受 2.0x+ P/NAV 溢价？
          </h2>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            金属流（Streaming）与特许权（Royalty）公司在矿山建设期一次性支付预付款换取矿山全生命周期固定比例产金（如仅按 $400/oz 或现货 20% 提货），<strong>不承担任何后续采矿柴油涨价、选厂超支、尾矿环保复垦及深井资本开支通胀</strong>，且免费享有矿区外围新探获储量的上行期权。
          </p>
        </div>

        {/* Royalty Big 3 Table — ZERO hardcoded fallback stock prices (P0-4) */}
        <div className="mt-4 overflow-x-auto">
          {macroStatus === 'loading' ? (
            <div className="border border-[var(--atlas-line)] bg-white p-4 font-mono-num text-xs text-[var(--atlas-muted)]">
              正在加载金属流公司行情快照...
            </div>
          ) : macroStatus === 'error' || royaltyPeers.length === 0 ? (
            <div
              role="alert"
              className="border-l-2 border-[var(--atlas-exception)] bg-[#efe8dc] p-4 text-xs text-[#76402e]"
            >
              <div className="font-semibold">
                未获取到金属流公司行情数据（已阻断硬编码替代股价）
              </div>
              <p className="mt-1">
                {macroError ?? 'macro_alpha.json 缺失或 royaltyPeers 为空，页面不再填入虚构/硬编码参考股价与市值。'}
              </p>
              {onRetryMacro && (
                <button
                  type="button"
                  onClick={onRetryMacro}
                  className="mt-2.5 border border-[#76402e] bg-white px-3 py-1 font-semibold text-[#76402e] hover:bg-[#76402e] hover:text-white"
                >
                  重试加载宏观与金属流数据
                </button>
              )}
            </div>
          ) : (
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-y border-[var(--border-strong)] bg-[var(--bg-subtle)] text-left text-[10.5px] text-[var(--ink-muted)]">
                  <th className="py-2 pr-2">全球金属流三巨头</th>
                  <th className="px-2 py-2 text-right">抓取参考价(USD)</th>
                  <th className="px-2 py-2 text-right">估算市值($B)</th>
                  <th className="px-2 py-2 text-right">行情状态</th>
                  <th className="px-2 py-2 text-right">黄金当量(koz)</th>
                  <th className="px-2 py-2 text-right">提金现金成本</th>
                  <th className="px-2 py-2 text-right">EBITDA利润率</th>
                  <th className="px-2 py-2 text-right">全司员工数</th>
                  <th className="py-2 pl-3">核心抽成旗舰矿山资产组合</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {royaltyPeers.map((rp) => {
                  const hasPrice =
                    typeof rp.sharePriceUsd === 'number' &&
                    Number.isFinite(rp.sharePriceUsd) &&
                    rp.sharePriceUsd > 0;
                  const hasMcap =
                    hasPrice &&
                    typeof rp.marketCapUsdM === 'number' &&
                    Number.isFinite(rp.marketCapUsdM) &&
                    rp.marketCapUsdM > 0;
                  const statusLabel =
                    rp.quoteStatus === 'missing' || !hasPrice
                      ? '缺失'
                      : rp.quoteStatus === 'cached'
                        ? '缓存'
                        : rp.observedAtUtc
                          ? `已抓取 ${rp.observedAtUtc.slice(0, 10)}`
                          : '快照参考（时效待核）';
                  return (
                    <tr key={rp.ticker} className="hover:bg-[var(--bg-paper)]">
                      <td className="py-2 pr-2 font-bold">
                        {rp.name}{' '}
                        <span className="font-mono-num text-[10.5px] text-[var(--mineral-gold)]">
                          ({rp.ticker})
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num">
                        {hasPrice ? `$${rp.sharePriceUsd!.toFixed(2)}` : '缺失'}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num font-bold">
                        {hasMcap ? `$${(rp.marketCapUsdM! / 1000).toFixed(1)}B` : '缺失'}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                        {statusLabel}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num">
                        {rp.geoKoz}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num font-bold text-[var(--copper-green)]">
                        ${rp.cashCostUsdOz}/oz
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num font-bold">
                        {rp.ebitdaMarginPct}%
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num">
                        {rp.employees} 人
                      </td>
                      <td className="py-2 pl-3 text-[11px] text-[var(--ink-secondary)]">
                        {rp.flagshipStreams}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Cost-Inflation Immunity Interactive Stress Test + Streamed Atlas Mines */}
        <div className="mt-5 grid gap-5 border-t border-[var(--border-hairline)] pt-4 lg:grid-cols-12">
          <div className="border border-[var(--border-strong)] bg-[var(--bg-paper)] p-4 lg:col-span-5">
            <div className="font-mono-num text-[10px] font-bold text-[var(--mineral-gold)] uppercase">
              INFLATION IMMUNITY SANDBOX · 滞胀期重资产矿企 vs 金属流抗通胀对比
            </div>

            <div className="mt-3 space-y-3 text-xs">
              <div>
                <div className="flex justify-between">
                  <span>金价变动情景</span>
                  <strong className="font-mono-num">
                    {goldChangePct >= 0
                      ? `+${goldChangePct}%`
                      : `${goldChangePct}%`}{' '}
                    (${simGoldPx}/oz)
                  </strong>
                </div>
                <input
                  type="range"
                  min={-25}
                  max={40}
                  step={5}
                  value={goldChangePct}
                  onChange={(e) => setGoldChangePct(Number(e.target.value))}
                  className="mt-1 w-full accent-[#9A742B]"
                />
              </div>

              <div>
                <div className="flex justify-between">
                  <span>矿山柴油/人工/资本开支通胀</span>
                  <strong className="font-mono-num text-[var(--iron-rust)]">
                    +{costInfPct}%
                  </strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={45}
                  step={5}
                  value={costInfPct}
                  onChange={(e) => setCostInfPct(Number(e.target.value))}
                  className="mt-1 w-full accent-[#8F3A2F]"
                />
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 font-mono-num text-xs">
              <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                <div className="font-sans text-[10px] text-[var(--ink-muted)]">
                  传统重资产矿企单盎司净利
                </div>
                <div className="mt-0.5 text-base font-bold">
                  ${minerShockMargin}/oz
                </div>
                <div
                  className="text-[10.5px]"
                  style={{
                    color: minerMarginChgPct >= 0 ? '#2F6655' : '#8F3A2F',
                  }}
                >
                  AISC 升至 ${minerShockedAisc} ({minerMarginChgPct >= 0 ? '+' : ''}
                  {minerMarginChgPct.toFixed(1)}%)
                </div>
              </div>

              <div className="border border-[var(--ink-primary)] bg-[var(--bg-surface)] p-2.5">
                <div className="font-sans text-[10px] text-[var(--copper-green)]">
                  Royalty/金属流单盎司净利
                </div>
                <div className="mt-0.5 text-base font-bold text-[var(--copper-green)]">
                  ${streamShockMargin}/oz
                </div>
                <div className="text-[10.5px] text-[var(--copper-green)]">
                  锁定成本 $420 ({streamMarginChgPct >= 0 ? '+' : ''}
                  {streamMarginChgPct.toFixed(1)}%)
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="text-xs font-bold">
              图谱收录代表性金属流/特许权（Streaming &amp; Royalty）签约矿山案例（点击直飞矿坑）：
            </div>
            <div className="mt-2 divide-y divide-[var(--border-hairline)] border border-[var(--border-subtle)] bg-[var(--bg-paper)] text-xs">
              {STREAMED_ATLAS_MINES.map((sm) => (
                <div
                  key={sm.mineId}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        const found = GOLD_MINES.find(
                          (m) => m.id === sm.mineId
                        );
                        if (found) onSelectMineOnMap(found);
                      }}
                      className="font-bold underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--mineral-gold)]"
                    >
                      {sm.mineName} →
                    </button>
                    <span className="ml-2 text-[11px] text-[var(--ink-muted)]">
                      运营方: {sm.operator} · 抽成方:{' '}
                      <strong className="text-[var(--copper-green)]">
                        {sm.royaltyCompany}
                      </strong>
                    </span>
                    <div className="mt-0.5 text-[10.5px] text-[var(--ink-secondary)]">
                      {sm.dealStructure} — {sm.cashPriceRule}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

// ==================== Helper SVGs ====================

function CutoffSweepSvg({
  sweep,
  currentPx,
}: {
  sweep: {
    px: number;
    avgHeadGradeGt: number;
    apparentAiscUsdOz: number;
    payableGoldTonnes: number;
  }[];
  currentPx: number;
}) {
  const W = 580;
  const H = 225;
  const padL = 44;
  const padR = 46;
  const padT = 18;
  const padB = 28;
  const pw = W - padL - padR;
  const ph = H - padT - padB;

  const maxTonnes = Math.max(...sweep.map((s) => s.payableGoldTonnes)) * 1.15;
  const minGrade = Math.min(...sweep.map((s) => s.avgHeadGradeGt)) * 0.85;
  const maxGrade = Math.max(...sweep.map((s) => s.avgHeadGradeGt)) * 1.1;

  const minAisc = Math.min(...sweep.map((s) => s.apparentAiscUsdOz)) * 0.9;
  const maxAisc = Math.max(...sweep.map((s) => s.apparentAiscUsdOz)) * 1.08;

  const xOf = (i: number) => padL + (i / (sweep.length - 1)) * pw;
  const yGrade = (g: number) =>
    padT + ph - ((g - minGrade) / Math.max(0.1, maxGrade - minGrade)) * ph;
  const yAisc = (a: number) =>
    padT + ph - ((a - minAisc) / Math.max(10, maxAisc - minAisc)) * ph;

  const gradePath = sweep
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yGrade(s.avgHeadGradeGt).toFixed(1)}`)
    .join(' ');
  const aiscPath = sweep
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yAisc(s.apparentAiscUsdOz).toFixed(1)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full">
      {/* Payable Gold Tonnes Bars */}
      {sweep.map((s, i) => {
        const cx = xOf(i);
        const bh = (s.payableGoldTonnes / maxTonnes) * ph * 0.72;
        const active = Math.abs(s.px - currentPx) < 105;
        return (
          <g key={s.px}>
            <rect
              x={cx - 8}
              y={padT + ph - bh}
              width="16"
              height={bh}
              fill="#9A742B"
              fillOpacity={active ? 0.48 : 0.2}
            />
            {i % 3 === 0 && (
              <text
                x={cx}
                y={H - 8}
                textAnchor="middle"
                fontSize="9"
                fill="#6E6A61"
              >
                ${s.px}
              </text>
            )}
          </g>
        );
      })}

      {/* Grade Downward Curve */}
      <path d={gradePath} fill="none" stroke="#2F6655" strokeWidth="2.1" />
      {/* Apparent AISC Upward Curve */}
      <path
        d={aiscPath}
        fill="none"
        stroke="#8F3A2F"
        strokeWidth="1.9"
        strokeDasharray="4 2"
      />

      <text x={padL - 5} y={padT + 8} textAnchor="end" fontSize="9" fill="#2F6655">
        {maxGrade.toFixed(1)}g/t
      </text>
      <text
        x={padL - 5}
        y={padT + ph}
        textAnchor="end"
        fontSize="9"
        fill="#2F6655"
      >
        {minGrade.toFixed(1)}g/t
      </text>
      <text x={padL + pw + 5} y={padT + 8} fontSize="9" fill="#8F3A2F">
        ${Math.round(maxAisc)}
      </text>
      <text x={padL + pw + 5} y={padT + ph} fontSize="9" fill="#8F3A2F">
        ${Math.round(minAisc)}
      </text>

      <rect
        x={padL}
        y={padT}
        width={pw}
        height={ph}
        fill="none"
        stroke="#1A1A18"
        strokeWidth="1"
      />
    </svg>
  );
}

function LogGradeReserveScatterSvg({
  mines,
  onHover,
  onSelect,
}: {
  mines: GoldMine[];
  onHover: (m: GoldMine | null) => void;
  onSelect: (m: GoldMine) => void;
}) {
  const W = 980;
  const H = 310;
  const padL = 56;
  const padR = 24;
  const padT = 20;
  const padB = 36;
  const pw = W - padL - padR;
  const ph = H - padT - padB;

  // Include small satellite deposits and low-grade by-products.
  const minLogX = -1;
  const maxLogX = 3.6;
  const minLogY = -1;
  const maxLogY = 1.3;

  const xOf = (resT: number) => {
    const lx = Math.log10(resT);
    return (
      padL +
      ((Math.min(maxLogX, Math.max(minLogX, lx)) - minLogX) /
        (maxLogX - minLogX)) *
        pw
    );
  };
  const yOf = (gt: number) => {
    const ly = Math.log10(gt);
    return (
      padT +
      ph -
      ((Math.min(maxLogY, Math.max(minLogY, ly)) - minLogY) /
        (maxLogY - minLogY)) *
        ph
    );
  };

  return (
    <div className="mt-3 overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full min-w-[700px]"
        onMouseLeave={() => onHover(null)}
      >
        {[0.1, 0.3, 1, 3, 10, 30, 100, 300, 1000, 3000].map((rv) => (
          <g key={rv}>
            <line
              x1={xOf(rv)}
              y1={padT}
              x2={xOf(rv)}
              y2={padT + ph}
              stroke="#E5DFD3"
              strokeWidth="0.9"
            />
            <text
              x={xOf(rv)}
              y={H - 11}
              textAnchor="middle"
              fontSize="10"
              fill="#6E6A61"
            >
              {rv}t
            </text>
          </g>
        ))}

        {[0.1, 0.2, 0.5, 1, 2, 5, 10, 15].map((gv) => (
          <g key={gv}>
            <line
              x1={padL}
              y1={yOf(gv)}
              x2={padL + pw}
              y2={yOf(gv)}
              stroke="#E5DFD3"
              strokeWidth="0.9"
            />
            <text
              x={padL - 7}
              y={yOf(gv) + 3}
              textAnchor="end"
              fontSize="10"
              fill="#6E6A61"
            >
              {gv}g/t
            </text>
          </g>
        ))}

        {/* Iso-Orebody-Mass Reference Diagonal (100Mt Ore: Reserves = 100 * Grade) */}
        <line
          x1={xOf(40)}
          y1={yOf(0.4)}
          x2={xOf(1800)}
          y2={yOf(18)}
          stroke="#9E998E"
          strokeDasharray="4 3"
          strokeWidth="1"
        />
        <text x={xOf(900)} y={yOf(11)} fontSize="9.5" fill="#6E6A61">
          等矿石量斜线 (~1亿吨矿石体量)
        </text>

        {mines.map((m) => {
          if (!isPositive(m.reservesTonnes) || !isPositive(m.gradeGt)) return null;
          const cx = xOf(m.reservesTonnes);
          const cy = yOf(m.gradeGt);
          const r = Math.max(3.8, Math.min(11, 3 + Math.sqrt(Math.max(0, m.outputTonnes ?? 0)) * 0.9));
          const fill =
            m.method === 'Open Pit'
              ? '#9A742B'
              : m.method === 'Underground'
                ? '#2F6655'
                : m.method === 'Combined' ? '#1A1A18' : '#9E998E';
          return (
            <g
              key={m.id}
              className="cursor-pointer"
              onMouseEnter={() => onHover(m)}
              onClick={() => onSelect(m)}
            >
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill={fill}
                fillOpacity="0.8"
                stroke="#FBF9F4"
                strokeWidth="0.9"
              />
              {(m.reservesTonnes >= 650 || m.gradeGt >= 10.5) && (
                <text
                  x={cx}
                  y={cy - r - 2}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="600"
                  fill="#1A1A18"
                >
                  {m.nameCn.replace(/金矿|综合体/g, '')}
                </text>
              )}
            </g>
          );
        })}

        <rect
          x={padL}
          y={padT}
          width={pw}
          height={ph}
          fill="none"
          stroke="#1A1A18"
          strokeWidth="1"
        />
      </svg>
    </div>
  );
}

function ReserveCliffScatterSvg({
  rows,
  onSelect,
}: {
  rows: ReturnType<typeof computeCompanyValuationRows>;
  onSelect: (g: string) => void;
}) {
  const W = 980;
  const H = 250;
  const padL = 56;
  const padR = 24;
  const padT = 18;
  const padB = 34;
  const pw = W - padL - padR;
  const ph = H - padT - padB;

  const minX = 4;
  const maxX = 42;
  const minY = -25;
  const maxY = 65;

  const xOf = (rp: number) =>
    padL +
    ((Math.min(maxX, Math.max(minX, rp)) - minX) / (maxX - minX)) * pw;
  const yOf = (disc: number) =>
    padT +
    ph -
    ((Math.min(maxY, Math.max(minY, disc)) - minY) / (maxY - minY)) * ph;

  return (
    <div className="mt-3 overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[700px]">
        {/* Left Depletion Warning Zone (<12 yrs) */}
        <rect
          x={padL}
          y={padT}
          width={xOf(12) - padL}
          height={ph}
          fill="#8F3A2F"
          fillOpacity="0.06"
        />
        <line
          x1={xOf(12)}
          y1={padT}
          x2={xOf(12)}
          y2={padT + ph}
          stroke="#8F3A2F"
          strokeDasharray="4 3"
          strokeWidth="1.2"
        />
        <text
          x={padL + 6}
          y={padT + 14}
          fontSize="9.5"
          fontWeight="700"
          fill="#8F3A2F"
        >
          储量悬崖补库区 (R/P &lt; 12年)
        </text>

        {/* Top-Right Prime Target Zone */}
        <rect
          x={xOf(16)}
          y={padT}
          width={padL + pw - xOf(16)}
          height={yOf(18) - padT}
          fill="#2F6655"
          fillOpacity="0.07"
        />
        <text
          x={padL + pw - 8}
          y={padT + 14}
          textAnchor="end"
          fontSize="9.5"
          fontWeight="700"
          fill="#2F6655"
        >
          长寿命深度折价并购猎物区 (R/P &gt; 16年 &amp; 高安全垫)
        </text>

        {[10, 15, 20, 25, 30, 35, 40].map((xv) => (
          <g key={xv}>
            <line
              x1={xOf(xv)}
              y1={padT}
              x2={xOf(xv)}
              y2={padT + ph}
              stroke="#EAE5DA"
              strokeWidth="0.8"
            />
            <text
              x={xOf(xv)}
              y={H - 10}
              textAnchor="middle"
              fontSize="9.5"
              fill="#6E6A61"
            >
              {xv}年
            </text>
          </g>
        ))}

        {[0, 20, 40].map((yv) => (
          <g key={yv}>
            <line
              x1={padL}
              y1={yOf(yv)}
              x2={padL + pw}
              y2={yOf(yv)}
              stroke="#EAE5DA"
              strokeWidth="0.8"
            />
            <text
              x={padL - 6}
              y={yOf(yv) + 3}
              textAnchor="end"
              fontSize="9.5"
              fill="#6E6A61"
            >
              +{yv}%
            </text>
          </g>
        ))}

        {rows.map((r) => {
          const rp = r.corpReservesTonnes / Math.max(0.3, r.corpMinedTonnes);
          const cx = xOf(rp);
          const devVal = r.deviationPct !== null ? -r.deviationPct : 0;
          const cy = yOf(devVal);
          const mcap = r.marketCapUsdM ?? 0;
          const rad = Math.max(
            4.5,
            Math.min(13, 3.5 + Math.sqrt(mcap / 1000) * 1.35)
          );
          const isCn =
            r.profile.marketCategory === 'A_SHARE' ||
            r.profile.marketCategory === 'AH_DUAL' ||
            r.profile.marketCategory === 'HK_SHARE';
          return (
            <g
              key={r.profile.companyGroup}
              className="cursor-pointer"
              onClick={() => onSelect(r.profile.companyGroup)}
            >
              <circle
                cx={cx}
                cy={cy}
                r={rad}
                fill={isCn ? '#9A742B' : '#2F6655'}
                fillOpacity="0.82"
                stroke="#1A1A18"
                strokeWidth="0.9"
              />
              {(mcap >= 7500 || devVal >= 38 || rp >= 32) && (
                <text
                  x={cx}
                  y={cy - rad - 2}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="600"
                  fill="#1A1A18"
                >
                  {r.profile.companyGroup}
                </text>
              )}
            </g>
          );
        })}

        <rect
          x={padL}
          y={padT}
          width={pw}
          height={ph}
          fill="none"
          stroke="#1A1A18"
          strokeWidth="1"
        />
      </svg>
    </div>
  );
}
