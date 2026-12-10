import { useMemo, useState } from 'react';
import type { GoldMine } from '../types/mine';
import { GOLD_MINES } from '../data/goldMines';
import {
   getDriverLabel,
  GLOBAL_BASELINE_MINE_SUPPLY_TONNES,
  SUPPLY_SHOCK_EVENTS,
  UNTRACKED_NATURAL_DEPLETION_TONNES,
  type DisruptionDriver,
  type SupplyShockEvent,
} from '../data/supplyDisruptions';

interface SupplyDisruptionPageProps {
  onSelectMineOnMap: (mine: GoldMine) => void;
  onOpenCompanyProfile: (companyGroup: string) => void;
}

export function SupplyDisruptionPage({
  onSelectMineOnMap,
  onOpenCompanyProfile,
}: SupplyDisruptionPageProps) {
  const [activeIds, setActiveIds] = useState<Set<string>>(
    () =>
      new Set(
        SUPPLY_SHOCK_EVENTS.filter((e) => e.defaultActive).map((e) => e.id)
      )
  );
  const [driverFilter, setDriverFilter] = useState<DisruptionDriver | 'ALL'>('ALL');
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'POS' | 'NEG'>('ALL');
  const [includeNaturalDecay, setIncludeNaturalDecay] = useState<boolean>(true);

  const toggleEvent = (id: string) => {
    setActiveIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const applyPreset = (mode: 'base' | 'bullSupply' | 'tightDisruption') => {
    if (mode === 'base') {
      setActiveIds(
        new Set(SUPPLY_SHOCK_EVENTS.filter((e) => e.defaultActive).map((e) => e.id))
      );
      setIncludeNaturalDecay(true);
    } else if (mode === 'bullSupply') {
      // All expansions active, minimal disruptions
      setActiveIds(
        new Set(
          SUPPLY_SHOCK_EVENTS.filter((e) => e.annualDeltaTonnes > 0).map((e) => e.id)
        )
      );
      setIncludeNaturalDecay(true);
    } else {
      // Delayed expansions + all negative disruptions hit simultaneously
      setActiveIds(
        new Set(
          SUPPLY_SHOCK_EVENTS.filter(
            (e) => e.annualDeltaTonnes < 0 || e.status === '爬坡兑现中'
          ).map((e) => e.id)
        )
      );
      setIncludeNaturalDecay(true);
    }
  };

  const summary = useMemo(() => {
    let posAdditions = 0;
    let negDisruptions = 0;

    for (const ev of SUPPLY_SHOCK_EVENTS) {
      if (!activeIds.has(ev.id)) continue;
      if (ev.annualDeltaTonnes > 0) posAdditions += ev.annualDeltaTonnes;
      else negDisruptions += ev.annualDeltaTonnes;
    }

    const naturalDecay = includeNaturalDecay ? UNTRACKED_NATURAL_DEPLETION_TONNES : 0;
    const netDelta = posAdditions + negDisruptions + naturalDecay;
    const projectedSupply = GLOBAL_BASELINE_MINE_SUPPLY_TONNES + netDelta;
    const growthPct = (netDelta / GLOBAL_BASELINE_MINE_SUPPLY_TONNES) * 100;

    return {
      posAdditions,
      negDisruptions,
      naturalDecay,
      netDelta,
      projectedSupply,
      growthPct,
    };
  }, [activeIds, includeNaturalDecay]);

  const filteredEvents = useMemo(() => {
    return SUPPLY_SHOCK_EVENTS.filter((ev) => {
      if (driverFilter !== 'ALL' && ev.driver !== driverFilter) return false;
      if (directionFilter === 'POS' && ev.annualDeltaTonnes <= 0) return false;
      if (directionFilter === 'NEG' && ev.annualDeltaTonnes >= 0) return false;
      return true;
    }).sort((a, b) => Math.abs(b.annualDeltaTonnes) - Math.abs(a.annualDeltaTonnes));
  }, [driverFilter, directionFilter]);

  const handleJumpToMine = (ev: SupplyShockEvent) => {
    const found = GOLD_MINES.find((m) => m.id === ev.mineId);
    if (found) onSelectMineOnMap(found);
  };

  return (
    <div className="fixed top-12 right-0 bottom-0 left-0 overflow-y-auto bg-[var(--bg-paper)]">
      <div className="mx-auto max-w-[1200px] px-6 py-6">
        {/* Masthead */}
        <header className="border-b-2 border-[var(--ink-primary)] pb-5">
          <div className="font-mono-num text-[10.5px] font-semibold tracking-widest text-[var(--mineral-gold)] uppercase">
            MARGINAL SUPPLY LEDGER &amp; BALANCE WATERFALL SIMULATOR
          </div>
          <div className="mt-1.5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-serif-editorial text-[24px] font-bold text-[var(--ink-primary)]">
                全球矿山扩产管线与边际供给扰动台账
              </h1>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[var(--ink-secondary)]">
                大宗商品在边际上定价：每年初矿企产量指引往往隐含 +3%~+4% 的理想增长，但资源民族主义增税封锁、选厂调试故障、劳工罢工与老矿品位自然衰减通常吞噬大半增量。勾选下方具体矿山事件，实时推演全球矿产金有效供给平衡表。
              </p>
            </div>

            {/* Scenario Presets */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-[var(--ink-muted)]">情景预设：</span>
              <button
                type="button"
                onClick={() => applyPreset('base')}
                className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
              >
                中性基准情景
              </button>
              <button
                type="button"
                onClick={() => applyPreset('tightDisruption')}
                className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--iron-rust)] hover:bg-[var(--iron-rust)] hover:text-white"
              >
                供给紧缩冲击
              </button>
              <button
                type="button"
                onClick={() => applyPreset('bullSupply')}
                className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--copper-green)] hover:bg-[var(--copper-green)] hover:text-white"
              >
                新矿全满产兑现
              </button>
            </div>
          </div>

          {/* 4 Headline Balance Metrics */}
          <div className="mt-5 grid grid-cols-2 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-strong)] pt-3.5 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="pr-4">
              <div className="text-[10.5px] text-[var(--ink-muted)]">全球基准年矿产金</div>
              <div className="mt-0.5 font-mono-num text-xl font-bold text-[var(--ink-primary)]">
                {GLOBAL_BASELINE_MINE_SUPPLY_TONNES.toLocaleString()} t
              </div>
              <div className="text-[10px] text-[var(--ink-muted)]">WGC 年度矿产金基准</div>
            </div>
            <div className="px-4">
              <div className="text-[10.5px] text-[var(--ink-muted)]">已勾选新矿/复产增量</div>
              <div className="mt-0.5 font-mono-num text-xl font-bold text-[var(--copper-green)]">
                +{summary.posAdditions.toFixed(1)} t
              </div>
              <div className="text-[10px] text-[var(--ink-secondary)]">
                海域 / 纱岭 / 波格拉 / 卡蒂诺等
              </div>
            </div>
            <div className="px-4">
              <div className="text-[10.5px] text-[var(--ink-muted)]">
                扰动减量 + 存量老矿衰减
              </div>
              <div className="mt-0.5 font-mono-num text-xl font-bold text-[var(--iron-rust)]">
                {(summary.negDisruptions + summary.naturalDecay).toFixed(1)} t
              </div>
              <div className="text-[10px] text-[var(--ink-secondary)]">
                显性事故 {summary.negDisruptions.toFixed(1)}t · 自然衰减 {summary.naturalDecay}t
              </div>
            </div>
            <div className="pl-4">
              <div className="text-[10.5px] text-[var(--ink-muted)]">推演有效供给 &amp; 净增速</div>
              <div className="mt-0.5 font-mono-num text-xl font-bold text-[var(--mineral-gold)]">
                {summary.projectedSupply.toFixed(0)} t{' '}
                <span className="text-xs">
                  ({summary.growthPct >= 0 ? '+' : ''}
                  {summary.growthPct.toFixed(2)}%)
                </span>
              </div>
              <div className="text-[10px] text-[var(--ink-secondary)]">
                净边际变化 {summary.netDelta >= 0 ? '+' : ''}
                {summary.netDelta.toFixed(1)} 吨
              </div>
            </div>
          </div>
        </header>

        {/* SVG Marginal Supply Waterfall Chart */}
        <section className="mt-6 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
                SUPPLY WATERFALL BRIDGE (TONNES)
              </span>
              <h2 className="font-serif-editorial text-base font-bold text-[var(--ink-primary)]">
                全球矿产金年度边际变化瀑布图（动态响应下方台账勾选）
              </h2>
            </div>

            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={includeNaturalDecay}
                onChange={(e) => setIncludeNaturalDecay(e.target.checked)}
                className="accent-[var(--ink-primary)]"
              />
              <span>计入全球未单列存量老矿年均 ~1.1% 品位自然衰减 (-42t)</span>
            </label>
          </div>

          <SupplyWaterfallSvg
            base={GLOBAL_BASELINE_MINE_SUPPLY_TONNES}
            pos={summary.posAdditions}
            neg={summary.negDisruptions}
            decay={summary.naturalDecay}
            finalVal={summary.projectedSupply}
          />
        </section>

        {/* Filter Bar + Structured Fact Ledger Table */}
        <section className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[var(--ink-muted)]">冲击方向：</span>
              {(
                [
                  { key: 'ALL', label: '全部事件 (22)' },
                  { key: 'POS', label: '扩产与复产增量 (+)' },
                  { key: 'NEG', label: '停产与衰减扰动 (−)' },
                ] as const
              ).map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setDirectionFilter(d.key)}
                  className={`px-2 py-0.5 transition ${
                    directionFilter === d.key
                      ? 'bg-[var(--ink-primary)] font-semibold text-[var(--bg-surface)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[var(--ink-muted)]">归因分类：</span>
              <select
                value={driverFilter}
                onChange={(e) =>
                  setDriverFilter(e.target.value as DisruptionDriver | 'ALL')
                }
                className="border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-1 text-[11px] outline-none"
              >
                <option value="ALL">全部六大归因类型</option>
                <option value="GREENFIELD_EXPANSION">绿地新建与深井扩能</option>
                <option value="RESTART_RAMPUP">停产复产与技改修复</option>
                <option value="RESOURCE_NATIONALISM">资源民族主义与税改封锁</option>
                <option value="TECHNICAL_WEATHER">选冶工程故障与极端气候</option>
                <option value="SECURITY_LABOR">劳工罢工与矿区安保袭扰</option>
                <option value="GRADE_DEPLETION">老矿品位衰减与露转地过渡</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto border border-[var(--border-strong)] bg-[var(--bg-surface)]">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[10.5px] text-[var(--ink-secondary)]">
                  <th className="w-12 px-3 py-2 text-center font-semibold">纳入</th>
                  <th className="px-3 py-2 font-semibold">关联矿山 / 国家</th>
                  <th className="px-3 py-2 font-semibold">归属上市矿企</th>
                  <th className="px-3 py-2 font-semibold">归因分类 / 窗口期</th>
                  <th className="px-3 py-2 text-right font-semibold">年化边际影响</th>
                  <th className="px-3 py-2 text-right font-semibold">全球供给占比</th>
                  <th className="px-3.5 py-2 font-semibold">事件事实摘要与公告来源</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] text-[11.5px]">
                {filteredEvents.map((ev) => {
                  const checked = activeIds.has(ev.id);
                  const isPos = ev.annualDeltaTonnes > 0;
                  const bps = Math.round(
                    (ev.annualDeltaTonnes / GLOBAL_BASELINE_MINE_SUPPLY_TONNES) * 10000
                  );

                  return (
                    <tr
                      key={ev.id}
                      className={`transition ${
                        checked ? 'bg-[var(--bg-surface)]' : 'bg-[var(--bg-paper)] opacity-60'
                      } hover:bg-[var(--bg-subtle)]`}
                    >
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEvent(ev.id)}
                          className="cursor-pointer accent-[var(--ink-primary)]"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleJumpToMine(ev)}
                          className="font-semibold text-[var(--ink-primary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--mineral-gold)]"
                        >
                          {ev.mineNameCn}
                        </button>
                        <div className="text-[10px] text-[var(--ink-muted)]">
                          {ev.countryCn} · {ev.status}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenCompanyProfile(ev.companyGroup)}
                          className="font-medium text-[var(--ink-primary)] hover:text-[var(--mineral-gold)] hover:underline"
                        >
                          {ev.companyGroup}
                        </button>
                        <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                          {ev.ticker}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-[var(--ink-secondary)]">
                          {getDriverLabel(ev.driver)}
                        </div>
                        <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                          {ev.period}
                        </div>
                      </td>
                      <td
                        className="px-3 py-2.5 text-right font-mono-num font-bold"
                        style={{ color: isPos ? '#2F6655' : '#8F3A2F' }}
                      >
                        {isPos ? '+' : ''}
                        {ev.annualDeltaTonnes.toFixed(1)} t
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[11px] text-[var(--ink-secondary)]">
                        {bps >= 0 ? '+' : ''}
                        {bps} bps
                      </td>
                      <td className="max-w-[340px] px-3.5 py-2.5">
                        <div className="text-[var(--ink-primary)]">{ev.headline}</div>
                        <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                          来源：{ev.sourceNote}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

function SupplyWaterfallSvg({
  base,
  pos,
  neg,
  decay,
  finalVal,
}: {
  base: number;
  pos: number;
  neg: number;
  decay: number;
  finalVal: number;
}) {
  // Zoomed axis from 3,450t to 3,850t so marginal 10-80t bars are crisp and readable
  const yMin = 3450;
  const yMax = 3850;
  const width = 960;
  const height = 195;
  const padL = 56;
  const padR = 24;
  const padT = 24;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const clampY = (val: number) =>
    padT +
    plotH -
    Math.min(1, Math.max(0, (val - yMin) / (yMax - yMin))) * plotH;

  const afterPos = base + pos;
  const afterNeg = afterPos + neg;

  const steps = [
    {
      label: '1. 全球存量基准供给',
      from: yMin,
      to: base,
      display: `${base.toFixed(0)}t`,
      color: '#4D4B45',
    },
    {
      label: '2. 新建与复产项目爬坡',
      from: base,
      to: afterPos,
      display: `+${pos.toFixed(1)}t`,
      color: '#2F6655',
    },
    {
      label: '3. 显性停产/政策/工程扰动',
      from: afterPos,
      to: afterNeg,
      display: `${neg.toFixed(1)}t`,
      color: '#8F3A2F',
    },
    {
      label: '4. 未单列老矿自然品位衰减',
      from: afterNeg,
      to: finalVal,
      display: `${decay.toFixed(1)}t`,
      color: '#7C786E',
    },
    {
      label: '5. 推演有效矿产金总供给',
      from: yMin,
      to: finalVal,
      display: `${finalVal.toFixed(1)}t`,
      color: '#9A742B',
    },
  ];

  const slotW = plotW / steps.length;
  const barW = 72;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[680px]">
      {[3500, 3600, 3650, 3700, 3800].map((yt) => {
        const y = clampY(yt);
        return (
          <g key={yt}>
            <line
              x1={padL}
              x2={width - padR}
              y1={y}
              y2={y}
              stroke={yt === 3650 ? '#B9B0A0' : '#DED7C9'}
              strokeWidth={yt === 3650 ? 1 : 0.75}
              strokeDasharray="3 2"
            />
            <text
              x={padL - 8}
              y={y + 3}
              textAnchor="end"
              fill="#7C786E"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
            >
              {yt}t
            </text>
          </g>
        );
      })}

      {steps.map((st, idx) => {
        const cx = padL + slotW * idx + slotW / 2;
        const x = cx - barW / 2;
        const yTop = Math.min(clampY(st.from), clampY(st.to));
        const yBot = Math.max(clampY(st.from), clampY(st.to));
        const h = Math.max(3, yBot - yTop);

        // Connector line to next floating bar
        const nextCx = padL + slotW * (idx + 1) + slotW / 2;
        const connectY = clampY(st.to);

        return (
          <g key={st.label}>
            <rect x={x} y={yTop} width={barW} height={h} fill={st.color} />
            {idx < steps.length - 1 && (
              <line
                x1={x + barW}
                x2={nextCx - barW / 2}
                y1={connectY}
                y2={connectY}
                stroke="#4D4B45"
                strokeWidth="0.9"
                strokeDasharray="2 2"
              />
            )}
            <text
              x={cx}
              y={yTop - 6}
              textAnchor="middle"
              fill={st.color}
              fontSize="10.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {st.display}
            </text>
            <text
              x={cx}
              y={height - 10}
              textAnchor="middle"
              fill="#1A1A18"
              fontSize="10.5"
              fontWeight="600"
            >
              {st.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
