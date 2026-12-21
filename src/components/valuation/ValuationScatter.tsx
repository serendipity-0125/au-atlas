import { useMemo, useState } from 'react';
import type { CompanyValuationRow } from '../../utils/valuationEngine';

interface ValuationScatterProps {
  rows: CompanyValuationRow[];
  referenceGoldUsdOz: number;
  benchmarkReliable?: boolean;
  selectedCompanyId: string | null;
  pinnedCompanyIds: string[];
  onSelectCompany: (row: CompanyValuationRow) => void;
}

const CORE_Y_CAP = 6500;

export function ValuationScatter({
  rows,
  referenceGoldUsdOz,
  benchmarkReliable = true,
  selectedCompanyId,
  pinnedCompanyIds,
  onSelectCompany,
}: ValuationScatterProps) {
  // Defaults to full domain (no silent clipping!); user can switch to "主体范围 (≤$6,500)"
  const [zoomMode, setZoomMode] = useState<'full' | 'core'>('full');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [showOutlierList, setShowOutlierList] = useState(false);

  const validRows = useMemo(
    () => rows.filter((r) => r.impliedGoldUsdOz !== null && r.impliedGoldUsdOz > 0),
    [rows]
  );

  const maxImplied = useMemo(
    () =>
      validRows.reduce(
        (m, r) => Math.max(m, r.impliedGoldUsdOz ?? 0),
        Math.max(referenceGoldUsdOz * 1.2, 5000)
      ),
    [validRows, referenceGoldUsdOz]
  );

  const yMin = 1000;
  const yMax = zoomMode === 'core' ? CORE_Y_CAP : Math.ceil((maxImplied * 1.08) / 500) * 500;
  const xMin = 500;
  const xMax = 1750;

  const inRangeRows = useMemo(
    () =>
      zoomMode === 'full'
        ? validRows
        : validRows.filter((r) => (r.impliedGoldUsdOz ?? 0) <= CORE_Y_CAP),
    [validRows, zoomMode]
  );

  const outlierRows = useMemo(
    () =>
      zoomMode === 'full'
        ? []
        : validRows
            .filter((r) => (r.impliedGoldUsdOz ?? 0) > CORE_Y_CAP)
            .sort((a, b) => (b.impliedGoldUsdOz ?? 0) - (a.impliedGoldUsdOz ?? 0)),
    [validRows, zoomMode]
  );

  const W = 760;
  const H = 370;
  const padL = 62;
  const padR = 26;
  const padT = 22;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const toX = (aisc: number) =>
    padL + ((Math.min(xMax, Math.max(xMin, aisc)) - xMin) / (xMax - xMin)) * plotW;
  const toY = (price: number) =>
    padT + (1 - (price - yMin) / (yMax - yMin)) * plotH;

  // Tiered discrete radius buckets (explicitly labeled "分档示意" — never falsely claiming exact area mapping!)
  const getRadius = (tonnes: number) => {
    if (tonnes >= 80) return 10;
    if (tonnes >= 30) return 7.5;
    if (tonnes >= 10) return 5.5;
    return 4;
  };

  const refInDomain =
    benchmarkReliable && referenceGoldUsdOz >= yMin && referenceGoldUsdOz <= yMax;
  const refY = refInDomain ? toY(referenceGoldUsdOz) : null;
  const yTicks = Array.from({ length: 5 }, (_, i) =>
    Math.round(yMin + ((yMax - yMin) * i) / 4)
  );
  const xTicks = [600, 900, 1200, 1500, 1700];

  return (
    <div className="space-y-3 border border-[var(--atlas-line)] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--atlas-line)] pb-2.5">
        <div>
          <h3 className="font-serif-editorial text-base font-bold text-[var(--atlas-text)]">
            AISC 成本 vs 市场隐含长期金价分布（{validRows.length} 家有效公司）
          </h3>
          <p className="text-xs text-[var(--atlas-muted)]">
            圆点大小仅按年产量分档示意（&lt;10t / 10–30t / 30–80t / ≥80t）；仅显示当前选中、固定同业及悬停标签。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex border border-[#bbc7c3]">
            <button
              type="button"
              onClick={() => setZoomMode('full')}
              aria-pressed={zoomMode === 'full'}
              className={`min-h-[32px] px-2.5 py-1 ${
                zoomMode === 'full'
                  ? 'bg-[var(--atlas-ink)] text-white'
                  : 'text-[var(--atlas-muted)]'
              }`}
            >
              全域展示
            </button>
            <button
              type="button"
              onClick={() => setZoomMode('core')}
              aria-pressed={zoomMode === 'core'}
              className={`min-h-[32px] border-l border-[#bbc7c3] px-2.5 py-1 ${
                zoomMode === 'core'
                  ? 'bg-[var(--atlas-ink)] text-white'
                  : 'text-[var(--atlas-muted)]'
              }`}
            >
              主体范围 (≤$6,500)
            </button>
          </div>

          {outlierRows.length > 0 && (
            <button
              type="button"
              onClick={() => setShowOutlierList((v) => !v)}
              className="min-h-[32px] border border-[var(--atlas-exception)] bg-[#efe8dc] px-2.5 py-1 font-mono-num text-xs font-semibold text-[var(--atlas-exception)]"
            >
              ↗ {outlierRows.length} 家高于 $6,500（不压顶，点此查看原值）
            </button>
          )}
        </div>
      </div>

      {/* Clickable out-of-range real values list (U04: never clamp to top axis!) */}
      {showOutlierList && outlierRows.length > 0 && (
        <div className="border-l-2 border-[var(--atlas-exception)] bg-[#efe8dc] p-3 text-xs">
          <div className="font-semibold text-[#76402e]">
            高于 $6,500/oz 主体视窗的真实记录（共 {outlierRows.length} 家，点击可在右侧复核）：
          </div>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {outlierRows.map((r) => (
              <button
                key={r.companyId}
                type="button"
                onClick={() => onSelectCompany(r)}
                className="border border-[#aa663d] bg-white px-2 py-1 font-mono-num text-[11.5px] text-[var(--atlas-text)] hover:border-[var(--atlas-focus)] hover:text-[var(--atlas-focus)]"
              >
                {r.profile.companyGroup}: ${r.impliedGoldUsdOz?.toLocaleString('en-US')}/oz
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full min-w-[560px]"
          role="img"
          aria-label="矿企 AISC 与市场隐含金价散点分布图"
        >
          {/* Horizontal gridlines */}
          {yTicks.map((t) => {
            const y = toY(t);
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="#e3e7e5"
                  strokeWidth={1}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize={11}
                  fill="#526462"
                  className="font-mono-num"
                >
                  ${t.toLocaleString('en-US')}
                </text>
              </g>
            );
          })}

          {/* Vertical gridlines */}
          {xTicks.map((t) => {
            const x = toX(t);
            return (
              <g key={t}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={H - padB}
                  stroke="#edf0ee"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={H - padB + 16}
                  textAnchor="middle"
                  fontSize={11}
                  fill="#526462"
                  className="font-mono-num"
                >
                  ${t}
                </text>
              </g>
            );
          })}

          {/* Reference Gold Price Horizontal Line */}
          {refY !== null && (
            <g>
              <line
                x1={padL}
                y1={refY}
                x2={W - padR}
                y2={refY}
                stroke="#112e34"
                strokeWidth={1.4}
                strokeDasharray="5 3"
              />
              <text
                x={W - padR - 4}
                y={refY - 6}
                textAnchor="end"
                fontSize={11}
                fontWeight={600}
                fill="#112e34"
                className="font-mono-num"
              >
                比较基准 ${referenceGoldUsdOz.toFixed(1)}/oz
              </text>
            </g>
          )}

          {/* Plot border */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            fill="none"
            stroke="#b6c0bd"
            strokeWidth={1}
          />

          {/* Data points (strictly in-range only; outliers listed above, NEVER clamped to top!) */}
          {inRangeRows.map((r) => {
            const cx = toX(r.corpAiscUsdOz);
            const cy = toY(r.impliedGoldUsdOz!);
            const rad = getRadius(r.corpMinedTonnes);
            const isSelected = r.companyId === selectedCompanyId;
            const isPinned = pinnedCompanyIds.includes(r.companyId);
            const isHovered = r.companyId === hoveredId;
            const isAbove = (r.deviationPct ?? 0) > 0;
            const fill = isAbove ? '#9f4327' : '#17499a';
            const showLabel = isSelected || isPinned || isHovered;
            const labelOnLeft = cx > W - 150;

            return (
              <g
                key={r.companyId}
                className="cursor-pointer"
                onClick={() => onSelectCompany(r)}
                onMouseEnter={() => setHoveredId(r.companyId)}
                onMouseLeave={() => setHoveredId(null)}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? rad + 2.5 : rad}
                  fill={fill}
                  fillOpacity={isSelected || isHovered ? 0.95 : 0.72}
                  stroke={isSelected ? '#112e34' : '#ffffff'}
                  strokeWidth={isSelected ? 2 : 1}
                />
                {showLabel && (
                  <text
                    x={labelOnLeft ? cx - rad - 6 : cx + rad + 6}
                    y={cy + 4}
                    textAnchor={labelOnLeft ? 'end' : 'start'}
                    fontSize={11.5}
                    fontWeight={isSelected ? 700 : 500}
                    fill="#112e34"
                  >
                    {r.profile.companyGroup} (${r.impliedGoldUsdOz?.toLocaleString('en-US')})
                  </text>
                )}
              </g>
            );
          })}

          {/* Axis labels */}
          <text
            x={padL + plotW / 2}
            y={H - 6}
            textAnchor="middle"
            fontSize={11.5}
            fill="#526462"
          >
            公司全维持成本 AISC（美元/盎司）
          </text>
        </svg>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--atlas-muted)]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 bg-[#17499a]" />
            低于比较基准（负偏离）
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 bg-[#9f4327]" />
            高于比较基准（正偏离）
          </span>
        </div>
        <span className="font-mono-num">
          图内展示 {inRangeRows.length} 家{outlierRows.length > 0 ? ` · 超视窗 ${outlierRows.length} 家` : ''}
        </span>
      </div>
    </div>
  );
}
