import { useMemo } from 'react';
import type { GoldMine } from '../types/mine';

interface CostCurveChartProps {
  allMines: GoldMine[];
  selectedMine: GoldMine;
}

interface CurveSegment {
  mine: GoldMine;
  xStart: number;
  xEnd: number;
  midPercentile: number;
}

/**
 * Real cumulative production AISC cost curve (WoodMac / Metals Focus convention).
 * Computed strictly from valid dataset entries; never fabricates percentiles or curves.
 */
export function CostCurveChart({ allMines, selectedMine }: CostCurveChartProps) {
  const curveData = useMemo(() => {
    const valid = allMines
      .filter(
        (m) =>
          Number.isFinite(m.aiscUsdPerOz) &&
          m.aiscUsdPerOz > 0 &&
          Number.isFinite(m.outputTonnes) &&
          m.outputTonnes > 0
      )
      .sort((a, b) => a.aiscUsdPerOz - b.aiscUsdPerOz);

    const totalOutput = valid.reduce((acc, m) => acc + m.outputTonnes, 0);
    if (valid.length === 0 || totalOutput <= 0) {
      return null;
    }

    let cursor = 0;
    const segments: CurveSegment[] = valid.map((mine) => {
      const xStart = cursor;
      const xEnd = cursor + mine.outputTonnes;
      const midPercentile = ((xStart + mine.outputTonnes / 2) / totalOutput) * 100;
      cursor = xEnd;
      return { mine, xStart, xEnd, midPercentile };
    });

    const maxAisc = Math.max(...valid.map((m) => m.aiscUsdPerOz), 1600);
    const yMax = Math.ceil(maxAisc / 200) * 200 + 200;

    // Real cumulative production-weighted median (P50)
    const p50Segment =
      segments.find((s) => s.xEnd >= totalOutput * 0.5) ?? segments[segments.length - 1];

    const selectedSegment = segments.find((s) => s.mine.id === selectedMine.id) ?? null;

    return {
      segments,
      totalOutput,
      sampleCount: valid.length,
      yMax,
      p50Aisc: p50Segment.mine.aiscUsdPerOz,
      selectedSegment,
    };
  }, [allMines, selectedMine.id]);

  if (!curveData || !curveData.selectedSegment) {
    return (
      <div className="py-3 text-[11px] text-[var(--ink-muted)]">
        暂无该矿山的有效 AISC 或产量样本数据，不绘制累计产量成本曲线。
      </div>
    );
  }

  const { segments, totalOutput, sampleCount, yMax, p50Aisc, selectedSegment } = curveData;

  const width = 312;
  const height = 132;
  const padLeft = 34;
  const padRight = 8;
  const padTop = 14;
  const padBottom = 22;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xScale = (tonnes: number) => padLeft + (tonnes / totalOutput) * plotW;
  const yScale = (aisc: number) => padTop + plotH - (aisc / yMax) * plotH;

  const yTicks = [0, 500, 1000, 1500, 2000].filter((t) => t <= yMax);
  const selMidX = xScale((selectedSegment.xStart + selectedSegment.xEnd) / 2);
  const selY = yScale(selectedMine.aiscUsdPerOz);

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <div className="text-[11px] font-semibold tracking-wide text-[var(--ink-primary)]">
          累计产量 AISC 成本曲线
        </div>
        <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
          样本 n={sampleCount} · 合计 {Math.round(totalOutput)}t
        </div>
      </div>

      {/* Summary metric row */}
      <div className="mb-2 flex items-baseline justify-between border-y border-[var(--border-hairline)] py-1.5 text-[11px]">
        <span className="text-[var(--ink-secondary)]">
          样本累计产量分位{' '}
          <strong className="font-mono-num text-[var(--mineral-gold)]">
            P{Math.round(selectedSegment.midPercentile)}
          </strong>
        </span>
        <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
          样本 P50 = ${p50Aisc.toLocaleString()}/oz
        </span>
      </div>

      {/* Precision SVG Cumulative Step Curve */}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label="累计产量 AISC 成本曲线"
      >
        {/* Horizontal weak dashed gridlines */}
        {yTicks.map((tick) => {
          const y = yScale(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="#DED7C9"
                strokeWidth="0.75"
                strokeDasharray={tick === 0 ? undefined : '2 2'}
              />
              <text
                x={padLeft - 5}
                y={y + 3}
                textAnchor="end"
                fill="#7C786E"
                fontSize="8.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {tick === 0 ? '0' : `$${tick}`}
              </text>
            </g>
          );
        })}

        {/* Vertical quartile guides (P25, P50, P75) */}
        {[0.25, 0.5, 0.75].map((q) => {
          const x = xScale(totalOutput * q);
          return (
            <g key={q}>
              <line
                x1={x}
                x2={x}
                y1={padTop}
                y2={padTop + plotH}
                stroke="#DED7C9"
                strokeWidth="0.75"
                strokeDasharray="2 3"
              />
              <text
                x={x}
                y={height - 6}
                textAnchor="middle"
                fill="#7C786E"
                fontSize="8.5"
                fontFamily="JetBrains Mono, monospace"
              >
                P{q * 100}
              </text>
            </g>
          );
        })}

        {/* Cumulative mine cost bars */}
        {segments.map((seg) => {
          const x = xScale(seg.xStart);
          const w = Math.max(0.8, xScale(seg.xEnd) - x);
          const y = yScale(seg.mine.aiscUsdPerOz);
          const h = padTop + plotH - y;
          const isSelected = seg.mine.id === selectedMine.id;

          return (
            <rect
              key={seg.mine.id}
              x={x}
              y={y}
              width={w}
              height={h}
              fill={isSelected ? '#9A742B' : '#2F6655'}
              fillOpacity={isSelected ? 1 : 0.28}
              stroke={isSelected ? '#1A1A18' : 'none'}
              strokeWidth={isSelected ? 0.8 : 0}
            />
          );
        })}

        {/* Top step outline for crisp readability */}
        <path
          d={
            segments
              .map((seg, i) => {
                const x1 = xScale(seg.xStart);
                const x2 = xScale(seg.xEnd);
                const y = yScale(seg.mine.aiscUsdPerOz);
                return `${i === 0 ? 'M' : 'L'} ${x1.toFixed(1)} ${y.toFixed(1)} L ${x2.toFixed(1)} ${y.toFixed(1)}`;
              })
              .join(' ')
          }
          fill="none"
          stroke="#2F6655"
          strokeWidth="1.1"
        />

        {/* Selected mine vertical crosshair & dot */}
        <line
          x1={selMidX}
          x2={selMidX}
          y1={padTop - 2}
          y2={padTop + plotH}
          stroke="#1A1A18"
          strokeWidth="0.9"
          strokeDasharray="2 1.5"
        />
        <circle
          cx={selMidX}
          cy={selY}
          r={3}
          fill="#9A742B"
          stroke="#1A1A18"
          strokeWidth="1"
        />

        {/* Axis labels */}
        <text
          x={padLeft}
          y={height - 6}
          textAnchor="start"
          fill="#7C786E"
          fontSize="8.5"
          fontFamily="JetBrains Mono, monospace"
        >
          0t
        </text>
        <text
          x={width - padRight}
          y={height - 6}
          textAnchor="end"
          fill="#7C786E"
          fontSize="8.5"
          fontFamily="JetBrains Mono, monospace"
        >
          {Math.round(totalOutput)}t
        </text>
      </svg>

      <div className="mt-1 text-[10px] text-[var(--ink-muted)]">
        注：横轴为本库有效样本按 AISC 升序排列的累计年产金量（100% 口径），纵轴为全维持成本（$/oz）。
      </div>
    </div>
  );
}
