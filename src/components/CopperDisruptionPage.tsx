import { useMemo, useState } from 'react';
import type {
  CopperDisruptionDriver,
  CopperMine,
} from '../types/copper';
import { COPPER_MINES } from '../data/copperMines';
import {
  COPPER_SUPPLY_SHOCK_EVENTS,
  getCopperDriverLabel,
  GLOBAL_BASELINE_COPPER_SUPPLY_KT,
  UNTRACKED_PORPHYRY_DECAY_KT,
} from '../data/copperDisruptions';

interface CopperDisruptionPageProps {
  onSelectMineOnMap: (mine: CopperMine) => void;
  onOpenCompanyProfile: (companyGroup: string) => void;
}

export function CopperDisruptionPage({
  onSelectMineOnMap,
  onOpenCompanyProfile,
}: CopperDisruptionPageProps) {
  const [activeIds, setActiveIds] = useState<Set<string>>(
    () =>
      new Set(
        COPPER_SUPPLY_SHOCK_EVENTS.filter((e) => e.defaultActive).map((e) => e.id)
      )
  );
  const [includeNaturalDecay, setIncludeNaturalDecay] = useState<boolean>(true);
  const [driverFilter, setDriverFilter] = useState<
    CopperDisruptionDriver | 'ALL'
  >('ALL');

  const toggleEvent = (id: string) => {
    setActiveIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const applyPreset = (
    mode: 'base' | 'panamaRestartBull' | 'extremeShortage' | 'chinaOnly'
  ) => {
    if (mode === 'base') {
      setActiveIds(
        new Set(
          COPPER_SUPPLY_SHOCK_EVENTS.filter((e) => e.defaultActive).map(
            (e) => e.id
          )
        )
      );
      setIncludeNaturalDecay(true);
    } else if (mode === 'panamaRestartBull') {
      // Cobre Panama restarts (unchecked negative shock) + all pipeline expansions realized
      setActiveIds(
        new Set(
          COPPER_SUPPLY_SHOCK_EVENTS.filter((e) => e.annualDeltaKt > 0).map(
            (e) => e.id
          )
        )
      );
      setIncludeNaturalDecay(true);
    } else if (mode === 'extremeShortage') {
      // All negative disruptions active + only currently ramping expansions
      setActiveIds(
        new Set(
          COPPER_SUPPLY_SHOCK_EVENTS.filter(
            (e) => e.annualDeltaKt < 0 || e.status === '爬坡兑现中'
          ).map((e) => e.id)
        )
      );
      setIncludeNaturalDecay(true);
    } else {
      const cnMineIds = new Set(
        COPPER_MINES.filter((m) => m.isChineseBacked).map((m) => m.id)
      );
      setActiveIds(
        new Set(
          COPPER_SUPPLY_SHOCK_EVENTS.filter((e) => cnMineIds.has(e.mineId)).map(
            (e) => e.id
          )
        )
      );
      setIncludeNaturalDecay(false);
    }
  };

  const waterfallData = useMemo(() => {
    const activeEvents = COPPER_SUPPLY_SHOCK_EVENTS.filter((e) =>
      activeIds.has(e.id)
    );
    const sumBy = (d: CopperDisruptionDriver) =>
      activeEvents
        .filter((e) => e.driver === d)
        .reduce((acc, e) => acc + e.annualDeltaKt, 0);

    const greenfield = sumBy('MEGA_GREENFIELD_RAMPUP');
    const brownfield = sumBy('BROWNFIELD_UNDERGROUND');
    const nationalism = sumBy('CONSTITUTIONAL_RESOURCE_NATIONALISM');
    const drought = sumBy('HYDRO_POWER_WATER_DROUGHT');
    const labor = sumBy('COMMUNITY_LABOR_LOGISTICS');
    const aging = sumBy('AGING_GRADE_GEOTECHNICAL');
    const untracked = includeNaturalDecay ? UNTRACKED_PORPHYRY_DECAY_KT : 0;

    const totalPos = activeEvents
      .filter((e) => e.annualDeltaKt > 0)
      .reduce((a, b) => a + b.annualDeltaKt, 0);
    const totalNeg =
      activeEvents
        .filter((e) => e.annualDeltaKt < 0)
        .reduce((a, b) => a + b.annualDeltaKt, 0) + untracked;
    const impliedSupplyKt =
      GLOBAL_BASELINE_COPPER_SUPPLY_KT + totalPos + totalNeg;
    const netDeltaKt = impliedSupplyKt - GLOBAL_BASELINE_COPPER_SUPPLY_KT;

    const steps = [
      { label: '绿地/选厂扩能', deltaKt: greenfield },
      { label: '深井崩落与复产', deltaKt: brownfield },
      { label: '违宪与民族主义', deltaKt: nationalism },
      { label: '干旱缺水限电', deltaKt: drought },
      { label: '罢工与路权阻断', deltaKt: labor },
      { label: '老矿岩爆与硬岩', deltaKt: aging },
      { label: '未单列品位衰减', deltaKt: untracked },
    ];

    return {
      totalPos,
      totalNeg,
      netDeltaKt,
      impliedSupplyKt,
      steps,
    };
  }, [activeIds, includeNaturalDecay]);

  const filteredEvents = useMemo(() => {
    return COPPER_SUPPLY_SHOCK_EVENTS.filter((e) =>
      driverFilter === 'ALL' ? true : e.driver === driverFilter
    );
  }, [driverFilter]);

  const handleJumpMine = (mineId: string) => {
    const found = COPPER_MINES.find((m) => m.id === mineId);
    if (found) onSelectMineOnMap(found);
  };

  return (
    <main className="fixed top-12 right-0 bottom-0 left-0 z-20 overflow-y-auto bg-[var(--bg-paper)] px-6 py-6 text-[var(--ink-primary)]">
      <div className="mx-auto max-w-[1220px] space-y-6">
        {/* Header */}
        <header className="border-b-2 border-[var(--ink-primary)] pb-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="font-mono-num text-[10.5px] font-semibold tracking-widest text-[var(--copper-green)] uppercase">
                GLOBAL COPPER MARGINAL SUPPLY DISRUPTION LEDGER & WATERFALL
              </div>
              <h1 className="font-serif-editorial mt-1 text-2xl font-bold">
                全球矿产铜边际供给扰动台账与供需平衡瀑布推演（基准 2,280 万吨）
              </h1>
              <p className="mt-1 max-w-4xl text-xs leading-relaxed text-[var(--ink-secondary)]">
                铜是全球大宗商品中供给扰动率最高（常年高达 5%–7% 指引落空率）的品种。勾选或取消任意矿山级扩产或停产黑天鹅（如科布雷巴拿马 35 万吨违宪封存、智利国铜百年老矿岩爆、非洲水电大旱 vs 卡莫阿/西藏巨龙/奥尤陶勒盖三大超级增量），实时推演全球矿产铜净供给弹性。
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => applyPreset('base')}
                className="border border-[var(--ink-primary)] bg-[var(--ink-primary)] px-2.5 py-1 font-semibold text-[var(--bg-surface)]"
              >
                基准现实情景
              </button>
              <button
                type="button"
                onClick={() => applyPreset('panamaRestartBull')}
                className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
              >
                巴拿马复产 + 扩建全兑现
              </button>
              <button
                type="button"
                onClick={() => applyPreset('extremeShortage')}
                className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
              >
                罢工堵路极端短缺压力测试
              </button>
              <button
                type="button"
                onClick={() => applyPreset('chinaOnly')}
                className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
              >
                仅看中资境内外矿山增量
              </button>
            </div>
          </div>
        </header>

        {/* KPI Summary Strip */}
        <section className="grid grid-cols-2 divide-x divide-[var(--border-strong)] border border-[var(--border-strong)] bg-[var(--bg-surface)] sm:grid-cols-4">
          <div className="px-4 py-3">
            <div className="text-[11px] text-[var(--ink-muted)]">
              ICSG 全球矿产铜年基准
            </div>
            <div className="mt-0.5 font-mono-num text-2xl font-bold">
              {(GLOBAL_BASELINE_COPPER_SUPPLY_KT / 10).toFixed(0)}{' '}
              <span className="text-xs font-normal">万吨</span>
            </div>
            <div className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
              22,800 kt Cu Metal
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[11px] text-[var(--ink-muted)]">
              已激活新建/扩产边际增量
            </div>
            <div className="mt-0.5 font-mono-num text-2xl font-bold text-[var(--copper-green)]">
              +{(waterfallData.totalPos / 10).toFixed(1)}{' '}
              <span className="text-xs font-normal">万吨</span>
            </div>
            <div className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
              +{waterfallData.totalPos} kt (卡莫阿/巨龙/OT领衔)
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[11px] text-[var(--ink-muted)]">
              停产冲击与老矿品位衰减合计
            </div>
            <div className="mt-0.5 font-mono-num text-2xl font-bold text-[var(--iron-rust)]">
              {(waterfallData.totalNeg / 10).toFixed(1)}{' '}
              <span className="text-xs font-normal">万吨</span>
            </div>
            <label className="mt-0.5 flex cursor-pointer items-center gap-1.5 text-[10.5px] text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={includeNaturalDecay}
                onChange={(e) => setIncludeNaturalDecay(e.target.checked)}
                className="accent-[#8F3A2F]"
              />
              <span>含未单列老矿品位衰减 (-27.5万t)</span>
            </label>
          </div>

          <div className="px-4 py-3">
            <div className="text-[11px] text-[var(--ink-muted)]">
              推演全球矿产铜净供给
            </div>
            <div className="mt-0.5 font-mono-num text-2xl font-bold">
              {(waterfallData.impliedSupplyKt / 10).toFixed(1)}{' '}
              <span className="text-xs font-normal">万吨</span>
            </div>
            <div
              className="font-mono-num text-[11px] font-bold"
              style={{
                color: waterfallData.netDeltaKt >= 0 ? '#2F6655' : '#8F3A2F',
              }}
            >
              净变动 {waterfallData.netDeltaKt >= 0 ? '+' : ''}
              {(waterfallData.netDeltaKt / 10).toFixed(1)} 万吨 (
              {waterfallData.netDeltaKt >= 0 ? '+' : ''}
              {(
                (waterfallData.netDeltaKt / GLOBAL_BASELINE_COPPER_SUPPLY_KT) *
                100
              ).toFixed(2)}
              %)
            </div>
          </div>
        </section>

        {/* Interactive SVG Waterfall Chart */}
        <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
          <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--copper-green)] uppercase">
            MARGINAL COPPER SUPPLY BRIDGE · 矿山级归因瀑布图（单位：万吨铜金属）
          </div>
          <CopperWaterfallSvg waterfall={waterfallData} />
        </section>

        {/* Event Ledger Table */}
        <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif-editorial text-base font-bold">
              24 项矿山级供给扩张与停产黑天鹅事件台账（勾选联动上方瀑布图）
            </h2>

            <select
              value={driverFilter}
              onChange={(e) =>
                setDriverFilter(
                  e.target.value as CopperDisruptionDriver | 'ALL'
                )
              }
              className="border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2.5 py-1 text-xs"
            >
              <option value="ALL">全部驱动因子 ({COPPER_SUPPLY_SHOCK_EVENTS.length})</option>
              <option value="MEGA_GREENFIELD_RAMPUP">世界级绿地新矿与选厂扩建</option>
              <option value="BROWNFIELD_UNDERGROUND">棕地深井崩落与尾矿技改复产</option>
              <option value="CONSTITUTIONAL_RESOURCE_NATIONALISM">
                违宪关停与资源民族主义封锁
              </option>
              <option value="HYDRO_POWER_WATER_DROUGHT">
                极端干旱缺水与水电电网限电
              </option>
              <option value="COMMUNITY_LABOR_LOGISTICS">
                社区堵路、工会罢工与港口火灾
              </option>
              <option value="AGING_GRADE_GEOTECHNICAL">
                百年老矿品位衰减与深部岩爆
              </option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-y border-[var(--border-strong)] bg-[var(--bg-subtle)] text-left text-[10.5px] text-[var(--ink-muted)]">
                  <th className="w-9 py-2 text-center">纳入</th>
                  <th className="py-2 pr-2">矿山 / 所在国</th>
                  <th className="px-2 py-2">主导矿企</th>
                  <th className="px-2 py-2">归因类别</th>
                  <th className="px-2 py-2">窗口 / 状态</th>
                  <th className="px-2 py-2 text-right">年化边际影响</th>
                  <th className="py-2 pl-3">事件核心微观机理与溯源</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredEvents.map((ev) => {
                  const checked = activeIds.has(ev.id);
                  const isPos = ev.annualDeltaKt >= 0;
                  return (
                    <tr
                      key={ev.id}
                      className={`${checked ? '' : 'opacity-50'} hover:bg-[var(--bg-paper)]`}
                    >
                      <td className="py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEvent(ev.id)}
                          className="accent-[#2F6655]"
                        />
                      </td>
                      <td className="py-2.5 pr-2">
                        <button
                          type="button"
                          onClick={() => handleJumpMine(ev.mineId)}
                          className="text-left font-bold text-[var(--ink-primary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--copper-green)]"
                        >
                          {ev.mineNameCn} →
                        </button>
                        <div className="text-[10.5px] text-[var(--ink-muted)]">
                          {ev.countryCn}
                        </div>
                      </td>
                      <td className="px-2 py-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenCompanyProfile(ev.companyGroup)}
                          className="text-left font-medium hover:underline"
                        >
                          {ev.companyGroup}
                        </button>
                        <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                          {ev.ticker}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-[11px] text-[var(--ink-secondary)]">
                        {getCopperDriverLabel(ev.driver)}
                      </td>
                      <td className="px-2 py-2.5 font-mono-num text-[11px]">
                        <div>{ev.period}</div>
                        <div className="text-[10px] text-[var(--ink-muted)]">
                          {ev.status}
                        </div>
                      </td>
                      <td
                        className="px-2 py-2.5 text-right font-mono-num font-bold whitespace-nowrap"
                        style={{ color: isPos ? '#2F6655' : '#8F3A2F' }}
                      >
                        {isPos ? '+' : ''}
                        {(ev.annualDeltaKt / 10).toFixed(1)} 万t
                        <div className="text-[10px] font-normal text-[var(--ink-muted)]">
                          ({isPos ? '+' : ''}
                          {ev.annualDeltaKt} kt)
                        </div>
                      </td>
                      <td className="py-2.5 pl-3 text-[11.5px] leading-snug text-[var(--ink-secondary)]">
                        <div className="text-[var(--ink-primary)]">
                          {ev.headline}
                        </div>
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
    </main>
  );
}

function CopperWaterfallSvg({
  waterfall,
}: {
  waterfall: {
    impliedSupplyKt: number;
    steps: { label: string; deltaKt: number }[];
  };
}) {
  const W = 980;
  const H = 260;
  const padL = 58;
  const padR = 24;
  const padT = 28;
  const padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  // Build bars: Baseline + 7 steps + Final Implied
  const bars: {
    label: string;
    startKt: number;
    endKt: number;
    deltaKt: number;
    isTotal?: boolean;
  }[] = [];

  let running = GLOBAL_BASELINE_COPPER_SUPPLY_KT;
  bars.push({
    label: '基准总产铜',
    startKt: 21000,
    endKt: running,
    deltaKt: running,
    isTotal: true,
  });

  for (const s of waterfall.steps) {
    const next = running + s.deltaKt;
    bars.push({
      label: s.label,
      startKt: running,
      endKt: next,
      deltaKt: s.deltaKt,
    });
    running = next;
  }

  bars.push({
    label: '推演净供给',
    startKt: 21000,
    endKt: running,
    deltaKt: running,
    isTotal: true,
  });

  const minVal = Math.min(21000, ...bars.map((b) => Math.min(b.startKt, b.endKt)) ) - 150;
  const maxVal = Math.max(24200, ...bars.map((b) => Math.max(b.startKt, b.endKt))) + 180;

  const yOf = (v: number) =>
    padT + plotH - ((v - minVal) / (maxVal - minVal)) * plotH;

  const colW = plotW / bars.length;
  const barW = Math.min(58, colW * 0.62);

  return (
    <div className="mt-3 overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[720px]">
        {[21500, 22000, 22800, 23500, 24000]
          .filter((v) => v >= minVal && v <= maxVal)
          .map((yv) => (
            <g key={yv}>
              <line
                x1={padL}
                y1={yOf(yv)}
                x2={padL + plotW}
                y2={yOf(yv)}
                stroke={yv === 22800 ? '#9A742B' : '#E3DDD1'}
                strokeDasharray={yv === 22800 ? '4 3' : undefined}
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={yOf(yv) + 3}
                textAnchor="end"
                fontSize="10"
                fill="#6E6A61"
              >
                {(yv / 10).toFixed(0)}万t
              </text>
            </g>
          ))}

        {bars.map((b, idx) => {
          const cx = padL + idx * colW + colW / 2;
          const x = cx - barW / 2;
          const topVal = Math.max(b.startKt, b.endKt);
          const botVal = Math.min(b.startKt, b.endKt);
          const yTop = yOf(topVal);
          const yBot = yOf(botVal);
          const h = Math.max(2.5, yBot - yTop);
          const fill = b.isTotal
            ? '#1A1A18'
            : b.deltaKt >= 0
              ? '#2F6655'
              : '#8F3A2F';

          return (
            <g key={b.label}>
              {idx > 0 && !b.isTotal && (
                <line
                  x1={cx - colW + barW / 2}
                  y1={yOf(b.startKt)}
                  x2={x}
                  y2={yOf(b.startKt)}
                  stroke="#9E998E"
                  strokeDasharray="2 2"
                  strokeWidth="1"
                />
              )}
              <rect x={x} y={yTop} width={barW} height={h} fill={fill} />
              <text
                x={cx}
                y={yTop - 6}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill={fill}
              >
                {b.isTotal
                  ? `${(b.endKt / 10).toFixed(1)}万t`
                  : `${b.deltaKt >= 0 ? '+' : ''}${(b.deltaKt / 10).toFixed(1)}`}
              </text>
              <text
                x={cx}
                y={H - 18}
                textAnchor="middle"
                fontSize="10"
                fill="#1A1A18"
                fontWeight={b.isTotal ? '700' : '500'}
              >
                {b.label}
              </text>
            </g>
          );
        })}

        <line
          x1={padL}
          y1={padT + plotH}
          x2={padL + plotW}
          y2={padT + plotH}
          stroke="#1A1A18"
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
}
