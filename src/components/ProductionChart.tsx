import type { AnnualProductionPoint, MineStatus } from '../types/mine';

interface ProductionChartProps {
  history: AnnualProductionPoint[];
  status: MineStatus;
  reported?: boolean;
}

/**
 * Editorial thin-bar production history chart with weak gridlines,
 * precise value labels, and explicit visual distinction between Actuals (2020-2023)
 * and Estimate (2024E).
 */
export function ProductionChart({ history, status, reported }: ProductionChartProps) {
  if (!history.length) {
    return (
      <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
        该矿山处于{status}阶段，暂无独立历史年产量序列。
      </p>
    );
  }
  const maxVal = Math.max(...history.map((p) => p.tonnes), 1);
  const yMax = Math.ceil(maxVal / 5) * 5 || Math.ceil(maxVal) || 1;

  const width = 312;
  const height = 122;
  const padLeft = 28;
  const padRight = 8;
  const padTop = 18;
  const padBottom = 22;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yScale = (v: number) => padTop + plotH - (v / yMax) * plotH;
  const gridLevels = [0, 0.5, 1];
  const slotW = plotW / Math.max(history.length, 1);
  const barW = Math.min(18, slotW * 0.34);

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between">
        <div className="text-[11px] font-semibold tracking-wide text-[var(--ink-primary)]">
          历史年产金走势 (100% 口径 / 吨)
        </div>
        <div className="flex items-center gap-3 text-[10px] text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 bg-[#1A1A18]" />
            <span>实际 (A)</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 border border-[#9A742B] bg-[#EFE4CE]" />
            <span>估算 (E)</span>
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label="历史年产金走势"
      >
        <defs>
          <pattern
            id="estimate-hatch"
            width="4"
            height="4"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="4" height="4" fill="#EFE4CE" />
            <line x1="0" y1="0" x2="0" y2="4" stroke="#9A742B" strokeWidth="1.2" />
          </pattern>
        </defs>

        {/* Weak horizontal gridlines */}
        {gridLevels.map((ratio) => {
          const val = yMax * ratio;
          const y = yScale(val);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke={ratio === 0 ? '#B9B0A0' : '#DED7C9'}
                strokeWidth={ratio === 0 ? 0.9 : 0.7}
                strokeDasharray={ratio === 0 ? undefined : '2 2'}
              />
              <text
                x={padLeft - 5}
                y={y + 3}
                textAnchor="end"
                fill="#7C786E"
                fontSize="8.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)}
              </text>
            </g>
          );
        })}

        {/* Slender bars */}
        {history.map((pt, idx) => {
          const isEstimate = !reported && pt.year >= 2024;
          const cx = padLeft + slotW * idx + slotW / 2;
          const x = cx - barW / 2;
          const barH = pt.tonnes > 0 ? Math.max(2, (pt.tonnes / yMax) * plotH) : 0;
          const y = padTop + plotH - barH;

          return (
            <g key={pt.year}>
              {pt.tonnes > 0 ? (
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  fill={isEstimate ? 'url(#estimate-hatch)' : '#1A1A18'}
                  stroke={isEstimate ? '#9A742B' : 'none'}
                  strokeWidth={isEstimate ? 1 : 0}
                />
              ) : (
                <line
                  x1={x}
                  x2={x + barW}
                  y1={padTop + plotH - 0.5}
                  y2={padTop + plotH - 0.5}
                  stroke="#8F3A2F"
                  strokeWidth="1.5"
                />
              )}

              {/* Exact numeric value label */}
              <text
                x={cx}
                y={pt.tonnes > 0 ? y - 4 : padTop + plotH - 5}
                textAnchor="middle"
                fill={pt.tonnes > 0 ? (isEstimate ? '#9A742B' : '#1A1A18') : '#8F3A2F'}
                fontSize="8.5"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                {pt.tonnes > 0 ? pt.tonnes.toFixed(pt.tonnes < 0.1 ? 2 : 1) : '0.0'}
              </text>

              {/* Year label */}
              <text
                x={cx}
                y={height - 6}
                textAnchor="middle"
                fill={isEstimate ? '#9A742B' : '#4D4B45'}
                fontSize="8.5"
                fontWeight={isEstimate ? '600' : '400'}
                fontFamily="JetBrains Mono, monospace"
              >
                {isEstimate ? `${pt.year}E` : pt.year}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
