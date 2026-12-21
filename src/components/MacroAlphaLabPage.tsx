import { useMemo, useState } from 'react';
import type { MarketSnapshot } from '../types/market';
import {
  runKalmanGoldDecomposition,
  type CbEtfQuarterRow,
  type CftcCotWeek,
  type KalmanPoint,
  type MacroAlphaPayload,
} from '../utils/kalmanGoldEngine';

type MacroTab = 'kalman' | 'flows';

export function MacroAlphaLabPage({
  snapshot,
  macroData,
}: {
  snapshot: MarketSnapshot | null;
  macroData: MacroAlphaPayload;
}) {
  const [subTab, setSubTab] = useState<MacroTab>('kalman');

  // --- Kalman Filter Hyperparameters ---
  const [regimeBreakYm, setRegimeBreakYm] = useState<'2021-12' | '2019-12'>(
    '2021-12'
  );
  const [driftScaleQ, setDriftScaleQ] = useState<number>(1.0);
  const [obsNoiseStdUsd, setObsNoiseStdUsd] = useState<number>(95);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const kalmanResult = useMemo(
    () =>
      runKalmanGoldDecomposition(macroData.monthlySeries, {
        regimeBreakYm,
        driftScaleQ,
        obsNoiseStdUsd,
      }),
    [macroData.monthlySeries, regimeBreakYm, driftScaleQ, obsNoiseStdUsd]
  );

  const latestPt = kalmanResult.latest;

  // --- Forward Macro Scenario Pricer ---
  const [simTipsPct, setSimTipsPct] = useState<number>(
    latestPt?.tips10yPct ?? 2.15
  );
  const [simDxy, setSimDxy] = useState<number>(latestPt?.broadUsd ?? 104.5);
  const [sovereignRetentionPct, setSovereignRetentionPct] =
    useState<number>(100);

  const scenarioGoldPrice = useMemo(() => {
    const oldP = kalmanResult.oldRegimeParams;
    const oldAnchorAtSim =
      oldP.alpha + oldP.betaTips * simTipsPct + oldP.betaUsd * (simDxy - 100);
    const curSovPrem = latestPt?.sovereignPremiumUsd ?? 1800;
    return Math.round(
      oldAnchorAtSim + curSovPrem * (sovereignRetentionPct / 100)
    );
  }, [
    kalmanResult.oldRegimeParams,
    latestPt,
    simTipsPct,
    simDxy,
    sovereignRetentionPct,
  ]);

  const inspectedIdx =
    hoveredIdx !== null && kalmanResult.points[hoveredIdx]
      ? hoveredIdx
      : kalmanResult.points.length - 1;
  const inspectedPt: KalmanPoint | null = kalmanResult.points[inspectedIdx] ?? latestPt;
  const inspectedObs =
    inspectedIdx >= 0 && macroData.monthlySeries[inspectedIdx]
      ? macroData.monthlySeries[inspectedIdx]
      : null;

  const latestCot: CftcCotWeek | null =
    macroData.cftcWeeklyCot[macroData.cftcWeeklyCot.length - 1] ?? null;
  const latestCbQ: CbEtfQuarterRow | null =
    macroData.centralBankEtfQuarterly[
      macroData.centralBankEtfQuarterly.length - 1
    ] ?? null;

  return (
    <main className="min-h-[calc(100vh-56px)] bg-[var(--atlas-paper)] text-[var(--atlas-text)]">
      {/* Sub-Navigation & Research Experiment Disclaimer */}
      <div className="border-b border-[var(--atlas-line)] bg-[var(--atlas-paper)] px-4 py-3 sm:px-8">
        <div className="mx-auto flex max-w-[1540px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 border border-[var(--atlas-line)] bg-white p-0.5 text-xs">
            {(
              [
                {
                  key: 'kalman',
                  label: '研究实验 · 实际利率脱钩与卡尔曼滤波残差',
                },
                {
                  key: 'flows',
                  label: '研究实验 · 央行购金 / ETF / CFTC 持仓',
                },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setSubTab(t.key)}
                className={`px-3 py-1.5 font-semibold transition ${
                  subTab === t.key
                    ? 'bg-[var(--atlas-ink)] text-white'
                    : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="font-mono-num text-[11px] text-[var(--atlas-muted)]">
            研究实验模块 · 月度序列 {macroData.monthlyCount} 期（
            {macroData.monthlySeries.some((m) => Boolean(m.tipsOrigin))
              ? '已附逐点来源与未来锚点标记'
              : '存量快照缺逐点来源字段，请运行新版 update_macro_alpha.py'}
            ）· CFTC 周报 {macroData.cftcWeeksCount} 周（统计日周二 / 发布日周五）· COMEX 代理{' '}
            <strong className="text-[var(--atlas-ink)]">
              {snapshot && snapshot.benchmarks.spotGoldUsdOz > 0
                ? `$${Math.round(snapshot.benchmarks.spotGoldUsdOz)}/oz`
                : '暂缺'}
            </strong>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1540px] space-y-6 px-4 py-6 pb-12 sm:px-8">
        {/* ==================== SUB-TAB 01: KALMAN FILTER MACRO LAB ==================== */}
        {subTab === 'kalman' && (
          <div className="space-y-6">
            <header className="border-b-2 border-[var(--atlas-ink)] pb-4">
              <div className="font-mono-num text-[11px] font-semibold tracking-wider text-[var(--atlas-exception)]">
                研究实验 · 非方向性交易建议 · 区分先验一步预测与后验状态滤波
              </div>
              <h1 className="font-serif-editorial mt-1 text-2xl font-bold text-[var(--atlas-text)]">
                实际利率定价锚与卡尔曼滤波残差实验（2012–2026）
              </h1>
              <p className="mt-1.5 max-w-4xl text-xs leading-relaxed text-[var(--atlas-muted)]">
                说明：本页用于事后结构诊断。当 FRED 10Y TIPS 原始观测不可达时，历史序列可能采用名义利率减盈亏平衡通胀代理或事后锚点插值，使用未来锚点的插值仅用于事后描述，不可作为样本外预测依据。当期观测参与更新后的滤波值属于后验拟合而非前瞻预测；未经交叉核验的序列均标为研究实验。
              </p>
            </header>

            {/* Hyperparameter Console */}
            <section className="grid gap-4 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 sm:grid-cols-3">
              <div>
                <div className="flex justify-between text-xs">
                  <span className="font-semibold">
                    传统宏观定价范式基准训练期
                  </span>
                  <span className="font-mono-num text-[11px] text-[var(--mineral-gold)]">
                    拟合优度 R² ={' '}
                    {(kalmanResult.oldRegimeParams.rSquared * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 border border-[var(--border-strong)] text-[11px]">
                  <button
                    type="button"
                    onClick={() => setRegimeBreakYm('2021-12')}
                    className={`py-1 font-medium ${
                      regimeBreakYm === '2021-12'
                        ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                        : 'bg-[var(--bg-paper)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    2012–2021.12 (外储冻结前)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegimeBreakYm('2019-12')}
                    className={`border-l border-[var(--border-strong)] py-1 font-medium ${
                      regimeBreakYm === '2019-12'
                        ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                        : 'bg-[var(--bg-paper)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    2012–2019.12 (疫情扩表前)
                  </button>
                </div>
              </div>

              <div>
                <label className="flex justify-between text-xs">
                  <span>状态漂移过程噪声尺度 Q (敏捷度)</span>
                  <strong className="font-mono-num text-[var(--copper-green)]">
                    {driftScaleQ.toFixed(2)}x
                  </strong>
                </label>
                <input
                  type="range"
                  min={0.15}
                  max={3.5}
                  step={0.05}
                  value={driftScaleQ}
                  onChange={(e) => setDriftScaleQ(Number(e.target.value))}
                  className="mt-2.5 w-full accent-[#2F6655]"
                />
                <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                  Q 越小滤波中枢越平滑；Q 越大越快吸收结构性制度跃迁
                </div>
              </div>

              <div>
                <label className="flex justify-between text-xs">
                  <span>观测市场噪音标准差 σ_R ($/oz)</span>
                  <strong className="font-mono-num">${obsNoiseStdUsd}/oz</strong>
                </label>
                <input
                  type="range"
                  min={40}
                  max={220}
                  step={5}
                  value={obsNoiseStdUsd}
                  onChange={(e) => setObsNoiseStdUsd(Number(e.target.value))}
                  className="mt-2.5 w-full accent-[#1A1A18]"
                />
                <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                  决定短期期货投机波动被归类为观测噪音还是趋势漂移
                </div>
              </div>
            </section>

            {/* 4 Key Quantitative Readouts */}
            {latestPt && (
              <section className="grid grid-cols-2 divide-x divide-[var(--border-strong)] border border-[var(--border-strong)] bg-[var(--bg-surface)] sm:grid-cols-4">
                <div className="px-4 py-3">
                  <div className="text-[10.5px] text-[var(--ink-muted)]">
                    传统实际利率模型理论金价 ({latestPt.ym})
                  </div>
                  <div className="mt-0.5 font-mono-num text-2xl font-bold text-[var(--iron-rust)]">
                    ${latestPt.oldRegimeFairGold.toLocaleString()}
                    <span className="text-xs font-normal">/oz</span>
                  </div>
                  <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                    旧斜率: TIPS {kalmanResult.oldRegimeParams.betaTips}$/% · DXY{' '}
                    {kalmanResult.oldRegimeParams.betaUsd}$/pt
                  </div>
                </div>

                <div className="px-4 py-3">
                  <div className="text-[10.5px] text-[var(--ink-muted)]">
                    去美元化与主权购金结构性溢价
                  </div>
                  <div className="mt-0.5 font-mono-num text-2xl font-bold text-[var(--copper-green)]">
                    {latestPt.sovereignPremiumUsd >= 0 ? '+' : ''}$
                    {latestPt.sovereignPremiumUsd.toLocaleString()}
                    <span className="text-xs font-normal">/oz</span>
                  </div>
                  <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                    占当前实盘金价比重{' '}
                    {Math.round(
                      (latestPt.sovereignPremiumUsd /
                        Math.max(1, latestPt.actualGold)) *
                        100
                    )}
                    %
                  </div>
                </div>

                <div className="px-4 py-3">
                  <div className="text-[10.5px] text-[var(--ink-muted)]">
                    卡尔曼滤波动态均衡金价中枢
                  </div>
                  <div className="mt-0.5 font-mono-num text-2xl font-bold text-[var(--mineral-gold)]">
                    ${latestPt.kalmanFilteredGold.toLocaleString()}
                    <span className="text-xs font-normal">/oz</span>
                  </div>
                  <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                    时变截距 α_t=${latestPt.alphaT} · 时变TIPS斜率{' '}
                    {latestPt.betaTipsT}
                  </div>
                </div>

                <div className="px-4 py-3">
                  <div className="text-[10.5px] text-[var(--ink-muted)]">
                    卡尔曼新息短期战术偏离 Z-Score
                  </div>
                  <div
                    className="mt-0.5 font-mono-num text-2xl font-bold"
                    style={{
                      color:
                        Math.abs(latestPt.tacticalZScore) > 1.65
                          ? '#8F3A2F'
                          : '#2F6655',
                    }}
                  >
                    {latestPt.tacticalZScore >= 0 ? '+' : ''}
                    {latestPt.tacticalZScore.toFixed(2)}σ
                  </div>
                  <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                    {latestPt.tacticalZScore > 1.65
                      ? '短期交易过热 (>+1.65σ)'
                      : latestPt.tacticalZScore < -1.35
                        ? '短期超跌回踩买点 (<-1.35σ)'
                        : '处于新均衡合理波动带内'}
                  </div>
                </div>
              </section>
            )}

            {/* Main 3-Line Structural Regime Break SVG */}
            <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--mineral-gold)] uppercase">
                    FIGURE 01 · ACTUAL COMEX GOLD vs. KALMAN FILTERED EQUILIBRIUM vs. PRE-2022 REAL-RATE ANCHOR
                  </div>
                  <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
                    真实金价 vs 卡尔曼动态均衡中枢 vs 传统实际利率+美元模型理论值（悬停任意月份检视参数）
                  </h2>
                </div>

                {inspectedPt && (
                  <div className="border border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3 py-1 font-mono-num text-[11px]">
                    <div>
                      <strong>{inspectedPt.ym}</strong> · 真实{' '}
                      <strong>${inspectedPt.actualGold}</strong> · 卡尔曼{' '}
                      <strong className="text-[var(--mineral-gold)]">
                        ${inspectedPt.kalmanFilteredGold}
                      </strong>{' '}
                      · 旧范式{' '}
                      <strong className="text-[var(--iron-rust)]">
                        ${inspectedPt.oldRegimeFairGold}
                      </strong>{' '}
                      · 主权溢价{' '}
                      <strong className="text-[var(--copper-green)]">
                        {inspectedPt.sovereignPremiumUsd >= 0 ? '+' : ''}$
                        {inspectedPt.sovereignPremiumUsd}
                      </strong>{' '}
                      (TIPS {inspectedPt.tips10yPct.toFixed(2)}%, DXY{' '}
                      {inspectedPt.broadUsd.toFixed(1)})
                    </div>
                    <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                      逐点溯源：TIPS={inspectedObs?.tipsOrigin ?? '存量未标'} · BEI=
                      {inspectedObs?.beiOrigin ?? '存量未标'} · USD=
                      {inspectedObs?.usdOrigin ?? '存量未标'} · 未来锚点=
                      {inspectedObs?.usesFutureAnchor === undefined
                        ? '存量未标'
                        : inspectedObs.usesFutureAnchor
                          ? '是(仅事后描述)'
                          : '否'}
                      {inspectedObs?.availableAt ? ` · 可得日 ${inspectedObs.availableAt}` : ''}
                    </div>
                  </div>
                )}
              </div>

              <KalmanMainChartSvg
                points={kalmanResult.points}
                regimeBreakYm={regimeBreakYm}
                hoveredIdx={hoveredIdx}
                onHoverIdx={setHoveredIdx}
              />
            </section>

            {/* Bottom Dual Row: Sovereign Premium Evolution + Z-Score & Scenario Pricer */}
            <div className="grid gap-6 lg:grid-cols-12">
              <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 lg:col-span-7">
                <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--copper-green)] uppercase">
                  FIGURE 02 · SOVEREIGN DE-DOLLARIZATION STRUCTURAL RESIDUAL & TACTICAL Z-SCORE
                </div>
                <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
                  去美元化主权残差溢价（Actual - 旧范式理论锚, $/oz）十年跃迁轨迹
                </h2>
                <SovereignResidualSvg
                  points={kalmanResult.points}
                  regimeBreakYm={regimeBreakYm}
                />
              </section>

              {/* Forward Macro Scenario Pricer */}
              <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 lg:col-span-5">
                <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--mineral-gold)] uppercase">
                  FORWARD MACRO SCENARIO PRICER · 买方情景推演器
                </div>
                <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
                  若美联储降息或主权购金延续，未来均衡金价几何？
                </h2>

                <div className="mt-3.5 space-y-3.5 text-xs">
                  <div>
                    <div className="flex justify-between">
                      <span>远期 10Y TIPS 实际利率假设</span>
                      <strong className="font-mono-num">
                        {simTipsPct.toFixed(2)}%
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={-1.0}
                      max={3.5}
                      step={0.1}
                      value={simTipsPct}
                      onChange={(e) => setSimTipsPct(Number(e.target.value))}
                      className="mt-1.5 w-full accent-[#1A1A18]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between">
                      <span>远期美元指数 (DXY) 假设</span>
                      <strong className="font-mono-num">
                        {simDxy.toFixed(1)}
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={85}
                      max={120}
                      step={0.5}
                      value={simDxy}
                      onChange={(e) => setSimDxy(Number(e.target.value))}
                      className="mt-1.5 w-full accent-[#1A1A18]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between">
                      <span>当前主权去美元化溢价留存/扩张系数</span>
                      <strong className="font-mono-num text-[var(--copper-green)]">
                        {sovereignRetentionPct}%
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={140}
                      step={5}
                      value={sovereignRetentionPct}
                      onChange={(e) =>
                        setSovereignRetentionPct(Number(e.target.value))
                      }
                      className="mt-1.5 w-full accent-[#2F6655]"
                    />
                    <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                      0% = 完全退回 2021 年前旧范式；100% = 维持当前央行购金溢价；125% = 多极化加速
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-baseline justify-between border border-[var(--ink-primary)] bg-[var(--bg-paper)] px-4 py-3">
                  <span className="text-xs font-bold">
                    模型推演目标均衡金价：
                  </span>
                  <span className="font-mono-num text-2xl font-bold text-[var(--mineral-gold)]">
                    ${scenarioGoldPrice.toLocaleString()} / oz
                  </span>
                </div>

                <div className="mt-2.5 text-[10.5px] leading-relaxed text-[var(--ink-secondary)]">
                  方法论注记：解释了为何在高实际利率期做空黄金频繁止损——除非全球外汇储备体系逆转去美元化趋势（溢价系数归零），否则一旦美联储进入实质降息令实际利率由 +2% 回落至 0.5%，利率因子将从“逆风”转为“顺风”与主权溢价叠加。
                </div>
              </section>
            </div>
          </div>
        )}

        {/* ==================== SUB-TAB 02: 3D INSTITUTIONAL FLOW THERMOMETER ==================== */}
        {subTab === 'flows' && (
          <div className="space-y-6">
            <header className="border-b-2 border-[var(--ink-primary)] pb-4">
              <div className="font-mono-num text-[10.5px] font-semibold tracking-widest text-[var(--copper-green)] uppercase">
                THREE-PILLAR GOLD FLOW THERMOMETER · CENTRAL BANKS × GLOBAL ETFS × CFTC MANAGED MONEY
              </div>
              <h1 className="font-serif-editorial mt-1 text-2xl font-bold">
                黄金买盘三维资金流解构：主权央行锁仓底盘 vs 全球 ETF 配置流 vs CFTC 期货投机拥挤度
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                区分买盘性质是判断金价回撤深度的关键：央行购金具有主权战略锁仓属性（跌时托底、几乎不抛售）；欧美黄金 ETF 跟随美债实际利率周期；而 COMEX 期货管理基金（Managed Money）则是高杠杆动量资金，当其 3 年滚动净多头分位数突破 85% 时往往对应战术震荡洗盘窗口。
              </p>
            </header>

            {/* 3-Pillar Thermometer Strip */}
            <section className="grid gap-4 sm:grid-cols-3">
              <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
                <div className="font-mono-num text-[10px] font-bold text-[var(--copper-green)] uppercase">
                  01 · 主权战略锁仓盘 (WGC & PBOC)
                </div>
                <div className="mt-1 font-mono-num text-2xl font-bold">
                  ~1,045 <span className="text-xs font-normal">吨/年</span>
                </div>
                <div className="mt-1 text-xs text-[var(--ink-secondary)]">
                  2022–2024 连续三年全球央行年净购金突破千吨（2010–2021 均值约 470 吨/年）；中国央行官方黄金储备已升至{' '}
                  <strong className="font-mono-num">
                    {latestCbQ?.pbocTonnes ?? 2300} 吨
                  </strong>
                  ，但占外储比重仍仅 ~5.5%（远低于全球 ~16% 均值）。
                </div>
              </div>

              <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
                <div className="font-mono-num text-[10px] font-bold text-[var(--mineral-gold)] uppercase">
                  02 · 全球实物黄金 ETF 总持仓
                </div>
                <div className="mt-1 font-mono-num text-2xl font-bold text-[var(--mineral-gold)]">
                  {latestCbQ?.globalEtfTonnes.toLocaleString() ?? '3,565'}{' '}
                  <span className="text-xs font-normal">吨</span>
                </div>
                <div className="mt-1 text-xs text-[var(--ink-secondary)]">
                  最近季度净流量{' '}
                  <strong className="font-mono-num text-[var(--copper-green)]">
                    +{latestCbQ?.etfFlowTonnes ?? 120} 吨
                  </strong>
                  。经历 2022–2024H1 欧美高息抽水减仓逾 750 吨后，西方配置盘正处于低配回补初期，而亚洲/中国黄金 ETF 规模创历史峰值。
                </div>
              </div>

              <div className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4">
                <div className="font-mono-num text-[10px] font-bold text-[var(--iron-rust)] uppercase">
                  03 · CFTC 期货投机拥挤度 ({latestCot?.date ?? '实盘'})
                </div>
                <div className="mt-1 flex items-baseline gap-2 font-mono-num">
                  <span className="text-2xl font-bold">
                    {latestCot
                      ? `${(latestCot.mmNetContracts / 10000).toFixed(2)} 万手`
                      : '—'}
                  </span>
                  <span
                    className="text-sm font-bold"
                    style={{
                      color:
                        macroData.latestCotPercentile >= 82
                          ? '#8F3A2F'
                          : macroData.latestCotPercentile <= 25
                            ? '#2F6655'
                            : '#9A742B',
                    }}
                  >
                    (3年 P{macroData.latestCotPercentile.toFixed(0)} 分位)
                  </span>
                </div>
                <div className="mt-1 text-xs text-[var(--ink-secondary)]">
                  管理基金多头{' '}
                  {latestCot
                    ? `${(latestCot.mmLongContracts / 10000).toFixed(1)}万手`
                    : '—'}{' '}
                  / 空头{' '}
                  {latestCot
                    ? `${(latestCot.mmShortContracts / 10000).toFixed(1)}万手`
                    : '—'}
                  ，净多头占总持仓 OI 比重{' '}
                  <strong className="font-mono-num">
                    {latestCot?.mmNetPctOi ?? 0}%
                  </strong>
                  （统计日周二 {latestCot?.reportDate ?? latestCot?.date ?? '—'} · 发布日周五{' '}
                  {latestCot?.releaseDate ?? '存量未标'}）。
                </div>
              </div>
            </section>

            {/* Chart A: Central Bank Net Purchases vs Global Gold ETF Net Flows */}
            <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
              <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--copper-green)] uppercase">
                FIGURE 03 · PRICING POWER HANDOVER · 全球央行季度净购金 vs 黄金 ETF 季度净流入（2019Q1–至今，单位：公吨）
              </div>
              <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
                定价权的历史性交接：2022–2024 央行刚性买盘如何承接欧美 ETF 抛压并改写定价范式
              </h2>
              <CbVsEtfFlowSvg rows={macroData.centralBankEtfQuarterly} />
            </section>

            {/* Chart B: Real 156-Week US CFTC Disaggregated COMEX Gold Managed Money Net Long */}
            <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--iron-rust)] uppercase">
                    FIGURE 04 · OFFICIAL U.S. CFTC DISAGGREGATED COT (CONTRACT 088691 · 近三年 156 周实盘序列)
                  </div>
                  <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
                    COMEX 黄金管理基金（Managed Money）周度净多头持仓与拥挤度走廊（单位：万手，1手=100盎司）
                  </h2>
                </div>
                <span className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                  数据源：美国商品期货交易委员会 (CFTC Public Reporting API)
                </span>
              </div>
              <CftcCotSeriesSvg weeks={macroData.cftcWeeklyCot} />
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

// ==================== Custom Editorial SVG Charts ====================

function KalmanMainChartSvg({
  points,
  regimeBreakYm,
  hoveredIdx,
  onHoverIdx,
}: {
  points: KalmanPoint[];
  regimeBreakYm: string;
  hoveredIdx: number | null;
  onHoverIdx: (idx: number | null) => void;
}) {
  if (points.length < 4) return null;
  const W = 980;
  const H = 310;
  const padL = 56;
  const padR = 24;
  const padT = 22;
  const padB = 34;
  const pw = W - padL - padR;
  const ph = H - padT - padB;

  const allVals = points.flatMap((p) => [
    p.actualGold,
    p.kalmanFilteredGold,
    p.oldRegimeFairGold,
  ]);
  const minY = Math.max(400, Math.floor((Math.min(...allVals) - 120) / 200) * 200);
  const maxY = Math.ceil((Math.max(...allVals) + 150) / 200) * 200;

  const xOf = (i: number) => padL + (i / (points.length - 1)) * pw;
  const yOf = (v: number) =>
    padT + ph - ((Math.min(maxY, Math.max(minY, v)) - minY) / (maxY - minY)) * ph;

  const pathOf = (fn: (p: KalmanPoint) => number) =>
    points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(fn(p)).toFixed(1)}`)
      .join(' ');

  const breakIdx = points.findIndex((p) => p.ym > regimeBreakYm);
  const breakX = breakIdx >= 0 ? xOf(breakIdx) : xOf(Math.floor(points.length * 0.65));

  return (
    <div className="mt-3 overflow-x-auto">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full min-w-[720px]"
        onMouseLeave={() => onHoverIdx(null)}
      >
        {/* Post-Break Structural Regime Shading */}
        <rect
          x={breakX}
          y={padT}
          width={Math.max(0, padL + pw - breakX)}
          height={ph}
          fill="#9A742B"
          fillOpacity="0.06"
        />
        <line
          x1={breakX}
          y1={padT}
          x2={breakX}
          y2={padT + ph}
          stroke="#9A742B"
          strokeWidth="1.2"
          strokeDasharray="4 3"
        />
        <text
          x={breakX + 6}
          y={padT + 14}
          fontSize="9.5"
          fontWeight="700"
          fill="#9A742B"
        >
          结构性断点 ({regimeBreakYm} 后实际利率锚脱钩)
        </text>

        {/* Horizontal Gridlines */}
        {[1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500]
          .filter((v) => v >= minY && v <= maxY)
          .map((yv) => (
            <g key={yv}>
              <line
                x1={padL}
                y1={yOf(yv)}
                x2={padL + pw}
                y2={yOf(yv)}
                stroke="#E5DFD3"
                strokeWidth="0.9"
              />
              <text
                x={padL - 8}
                y={yOf(yv) + 3}
                textAnchor="end"
                fontSize="10"
                fill="#6E6A61"
              >
                ${yv}
              </text>
            </g>
          ))}

        {/* Year X Ticks */}
        {points.map((p, i) => {
          if (!p.ym.endsWith('-01') || Number(p.ym.slice(0, 4)) % 2 !== 0) {
            return null;
          }
          return (
            <text
              key={p.ym}
              x={xOf(i)}
              y={H - 10}
              textAnchor="middle"
              fontSize="10"
              fill="#6E6A61"
            >
              {p.ym.slice(0, 4)}
            </text>
          );
        })}

        {/* 1. Old Regime TIPS+DXY Theoretical Line */}
        <path
          d={pathOf((p) => p.oldRegimeFairGold)}
          fill="none"
          stroke="#8F3A2F"
          strokeWidth="1.5"
          strokeDasharray="5 3"
        />

        {/* 2. Kalman Filtered Dynamic Equilibrium */}
        <path
          d={pathOf((p) => p.kalmanFilteredGold)}
          fill="none"
          stroke="#9A742B"
          strokeWidth="2.2"
        />

        {/* 3. Actual COMEX Gold Price */}
        <path
          d={pathOf((p) => p.actualGold)}
          fill="none"
          stroke="#1A1A18"
          strokeWidth="1.6"
        />

        {/* Legend inside Top-Left */}
        <g transform={`translate(${padL + 10}, ${padT + 14})`}>
          <line x1="0" y1="0" x2="18" y2="0" stroke="#1A1A18" strokeWidth="1.8" />
          <text x="24" y="3.5" fontSize="10" fontWeight="600" fill="#1A1A18">
            真实 COMEX 金价
          </text>
          <line x1="126" y1="0" x2="144" y2="0" stroke="#9A742B" strokeWidth="2.2" />
          <text x="150" y="3.5" fontSize="10" fontWeight="700" fill="#9A742B">
            卡尔曼时变均衡中枢
          </text>
          <line
            x1="272"
            y1="0"
            x2="290"
            y2="0"
            stroke="#8F3A2F"
            strokeWidth="1.6"
            strokeDasharray="4 2"
          />
          <text x="296" y="3.5" fontSize="10" fontWeight="600" fill="#8F3A2F">
            传统 TIPS+美元模型理论锚
          </text>
        </g>

        {hoveredIdx !== null && points[hoveredIdx] && (
          <line
            x1={xOf(hoveredIdx)}
            y1={padT}
            x2={xOf(hoveredIdx)}
            y2={padT + ph}
            stroke="#1A1A18"
            strokeWidth="0.9"
          />
        )}

        {/* Invisible Hover Columns */}
        {points.map((p, i) => (
          <rect
            key={p.ym}
            x={xOf(i) - pw / points.length / 2}
            y={padT}
            width={pw / points.length + 1}
            height={ph}
            fill="transparent"
            onMouseEnter={() => onHoverIdx(i)}
          />
        ))}

        <rect
          x={padL}
          y={padT}
          width={pw}
          height={ph}
          fill="none"
          stroke="#1A1A18"
          strokeWidth="1"
          pointerEvents="none"
        />
      </svg>
    </div>
  );
}

function SovereignResidualSvg({
  points,
  regimeBreakYm,
}: {
  points: KalmanPoint[];
  regimeBreakYm: string;
}) {
  if (points.length < 4) return null;
  const W = 580;
  const H = 225;
  const padL = 48;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const pw = W - padL - padR;
  const ph = H - padT - padB;

  const vals = points.map((p) => p.sovereignPremiumUsd);
  const minY = Math.min(-350, Math.min(...vals) - 80);
  const maxY = Math.max(1200, Math.max(...vals) + 120);

  const xOf = (i: number) => padL + (i / (points.length - 1)) * pw;
  const yOf = (v: number) =>
    padT + ph - ((v - minY) / (maxY - minY)) * ph;
  const zeroY = yOf(0);

  const areaPath =
    `M ${xOf(0).toFixed(1)} ${zeroY.toFixed(1)} ` +
    points
      .map((p, i) => `L ${xOf(i).toFixed(1)} ${yOf(p.sovereignPremiumUsd).toFixed(1)}`)
      .join(' ') +
    ` L ${xOf(points.length - 1).toFixed(1)} ${zeroY.toFixed(1)} Z`;

  const linePath = points
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.sovereignPremiumUsd).toFixed(1)}`
    )
    .join(' ');

  const breakIdx = points.findIndex((p) => p.ym > regimeBreakYm);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2.5 w-full">
      <line
        x1={padL}
        y1={zeroY}
        x2={padL + pw}
        y2={zeroY}
        stroke="#1A1A18"
        strokeWidth="1"
        strokeDasharray="3 3"
      />
      {[0, 1000, 2000, 3000]
        .filter((v) => v <= maxY)
        .map((yv) => (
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
              +${yv}
            </text>
          </g>
        ))}

      {breakIdx >= 0 && (
        <line
          x1={xOf(breakIdx)}
          y1={padT}
          x2={xOf(breakIdx)}
          y2={padT + ph}
          stroke="#9A742B"
          strokeDasharray="3 3"
          strokeWidth="1"
        />
      )}

      <path d={areaPath} fill="#2F6655" fillOpacity="0.18" />
      <path d={linePath} fill="none" stroke="#2F6655" strokeWidth="1.9" />

      {points.map((p, i) =>
        p.ym.endsWith('-01') && Number(p.ym.slice(0, 4)) % 3 === 0 ? (
          <text
            key={p.ym}
            x={xOf(i)}
            y={H - 8}
            textAnchor="middle"
            fontSize="9.5"
            fill="#6E6A61"
          >
            {p.ym.slice(0, 4)}
          </text>
        ) : null
      )}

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

function CbVsEtfFlowSvg({ rows }: { rows: CbEtfQuarterRow[] }) {
  if (rows.length === 0) return null;
  const W = 980;
  const H = 260;
  const padL = 50;
  const padR = 20;
  const padT = 20;
  const padB = 42;
  const pw = W - padL - padR;
  const ph = H - padT - padB;

  const minY = -300;
  const maxY = 520;
  const yOf = (v: number) =>
    padT + ph - ((v - minY) / (maxY - minY)) * ph;
  const zeroY = yOf(0);
  const colW = pw / rows.length;

  return (
    <div className="mt-3 overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[720px]">
        {[-200, 0, 200, 400].map((yv) => (
          <g key={yv}>
            <line
              x1={padL}
              y1={yOf(yv)}
              x2={padL + pw}
              y2={yOf(yv)}
              stroke={yv === 0 ? '#1A1A18' : '#E5DFD3'}
              strokeWidth={yv === 0 ? '1.1' : '0.8'}
            />
            <text
              x={padL - 6}
              y={yOf(yv) + 3}
              textAnchor="end"
              fontSize="9.5"
              fill="#6E6A61"
            >
              {yv}t
            </text>
          </g>
        ))}

        {rows.map((r, i) => {
          const cx = padL + i * colW + colW / 2;
          const bw = Math.max(4, colW * 0.34);

          const cbTop = yOf(Math.max(0, r.cbNetTonnes));
          const cbBot = yOf(Math.min(0, r.cbNetTonnes));

          const etfTop = yOf(Math.max(0, r.etfFlowTonnes));
          const etfBot = yOf(Math.min(0, r.etfFlowTonnes));

          return (
            <g key={r.quarter}>
              {/* Central Bank Bar */}
              <rect
                x={cx - bw - 1}
                y={cbTop}
                width={bw}
                height={Math.max(1.5, cbBot - cbTop)}
                fill="#2F6655"
              />
              {/* Global ETF Flow Bar */}
              <rect
                x={cx + 1}
                y={etfTop}
                width={bw}
                height={Math.max(1.5, etfBot - etfTop)}
                fill={r.etfFlowTonnes >= 0 ? '#9A742B' : '#8F3A2F'}
              />
              {r.quarter.endsWith('Q1') && (
                <text
                  x={cx}
                  y={H - 16}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill="#1A1A18"
                  fontWeight="600"
                >
                  {r.quarter}
                </text>
              )}
            </g>
          );
        })}

        <g transform={`translate(${padL + 12}, ${padT + 10})`}>
          <rect x="0" y="-7" width="10" height="8" fill="#2F6655" />
          <text x="15" y="0" fontSize="10" fontWeight="700" fill="#2F6655">
            全球央行季度净购金 (吨)
          </text>
          <rect x="165" y="-7" width="10" height="8" fill="#9A742B" />
          <text x="180" y="0" fontSize="10" fontWeight="600" fill="#9A742B">
            全球黄金 ETF 季度净流入
          </text>
          <rect x="330" y="-7" width="10" height="8" fill="#8F3A2F" />
          <text x="345" y="0" fontSize="10" fontWeight="600" fill="#8F3A2F">
            黄金 ETF 季度净流出
          </text>
          <line
            x1="0"
            y1={zeroY - padT - 10}
            x2="0"
            y2={zeroY - padT - 10}
            stroke="none"
          />
        </g>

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

function CftcCotSeriesSvg({ weeks }: { weeks: CftcCotWeek[] }) {
  if (weeks.length < 5) {
    return (
      <div className="py-6 text-xs text-[var(--ink-muted)]">
        正在加载 CFTC 周度持仓时间序列...
      </div>
    );
  }

  const W = 980;
  const H = 240;
  const padL = 54;
  const padR = 24;
  const padT = 18;
  const padB = 32;
  const pw = W - padL - padR;
  const ph = H - padT - padB;

  const nets = weeks.map((w) => w.mmNetContracts / 10000); // 万手
  const sorted = [...nets].sort((a, b) => a - b);
  const p85 = sorted[Math.floor(sorted.length * 0.85)] ?? 22;
  const p20 = sorted[Math.floor(sorted.length * 0.2)] ?? 6;

  const minY = Math.min(-2, Math.floor(Math.min(...nets) - 2));
  const maxY = Math.ceil(Math.max(...nets) + 3);

  const xOf = (i: number) => padL + (i / (weeks.length - 1)) * pw;
  const yOf = (v: number) =>
    padT + ph - ((v - minY) / Math.max(1, maxY - minY)) * ph;

  const linePath = weeks
    .map(
      (w, i) =>
        `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(w.mmNetContracts / 10000).toFixed(1)}`
    )
    .join(' ');

  return (
    <div className="mt-3 overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[720px]">
        {/* P85 Crowded Zone */}
        <line
          x1={padL}
          y1={yOf(p85)}
          x2={padL + pw}
          y2={yOf(p85)}
          stroke="#8F3A2F"
          strokeDasharray="4 3"
          strokeWidth="1.2"
        />
        <text
          x={padL + pw - 6}
          y={yOf(p85) - 4}
          textAnchor="end"
          fontSize="9.5"
          fontWeight="700"
          fill="#8F3A2F"
        >
          3年 P85 投机拥挤警戒线 ({p85.toFixed(1)}万手)
        </text>

        {/* P20 Washed-Out Zone */}
        <line
          x1={padL}
          y1={yOf(p20)}
          x2={padL + pw}
          y2={yOf(p20)}
          stroke="#2F6655"
          strokeDasharray="4 3"
          strokeWidth="1.2"
        />
        <text
          x={padL + pw - 6}
          y={yOf(p20) + 12}
          textAnchor="end"
          fontSize="9.5"
          fontWeight="700"
          fill="#2F6655"
        >
          3年 P20 洗盘低拥挤买点 ({p20.toFixed(1)}万手)
        </text>

        {[0, 10, 20, 30]
          .filter((v) => v >= minY && v <= maxY)
          .map((yv) => (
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
                {yv}万
              </text>
            </g>
          ))}

        <path d={linePath} fill="none" stroke="#1A1A18" strokeWidth="1.8" />

        {weeks.map((w, i) =>
          i % 26 === 0 || i === weeks.length - 1 ? (
            <text
              key={w.date}
              x={xOf(i)}
              y={H - 10}
              textAnchor="middle"
              fontSize="9.5"
              fill="#6E6A61"
            >
              {w.date.slice(0, 7)}
            </text>
          ) : null
        )}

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
