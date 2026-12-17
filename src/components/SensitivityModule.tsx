import { isPositive } from '../data/goldMines';
import { useState } from 'react';
import type { GoldMine } from '../types/mine';

interface SensitivityModuleProps {
  mine: GoldMine;
}

const SCENARIO_PRICES = [2200, 2500, 2800, 3100, 3400];

/**
 * Dedicated Gold Price Sensitivity Research Module.
 * Isolated from core fundamental summary so interactive controls never clutter primary facts.
 */
export function SensitivityModule({ mine }: SensitivityModuleProps) {
  const [spotGoldUsd, setSpotGoldUsd] = useState<number>(2750);

  const { aiscUsdPerOz, outputKoz, equityPct } = mine;
  if (!isPositive(aiscUsdPerOz) || !isPositive(outputKoz) || equityPct === null) {
    return (
      <p className="py-4 text-[11px] leading-relaxed text-[var(--ink-muted)]">
        {mine.status} · 缺少有效的单矿年产量、AISC 或权益比例，无法测算稳态现金毛利对金价的敏感性。
      </p>
    );
  }

  const unitMarginUsd = spotGoldUsd - aiscUsdPerOz;
  const marginPct = spotGoldUsd > 0 ? (unitMarginUsd / spotGoldUsd) * 100 : 0;
  const fullMarginUsdM = (unitMarginUsd * outputKoz) / 1000;
  const equityMarginUsdM = (fullMarginUsdM * equityPct) / 100;

  // Sensitivity per +$100/oz spot move
  const delta100FullM = (100 * outputKoz) / 1000;
  const delta100EquityM = (delta100FullM * equityPct) / 100;

  return (
    <div className="divide-y divide-[var(--border-hairline)]">
      {/* Interactive Spot Assumption */}
      <section className="py-4">
        <div className="flex items-baseline justify-between">
          <span className="text-[11px] font-semibold tracking-wide text-[var(--ink-primary)]">
            自定义金价假设
          </span>
          <span className="font-mono-num text-sm font-bold text-[var(--mineral-gold)]">
            ${spotGoldUsd.toLocaleString()} /oz
          </span>
        </div>

        <input
          type="range"
          min={2000}
          max={3800}
          step={50}
          value={spotGoldUsd}
          onChange={(e) => setSpotGoldUsd(Number(e.target.value))}
          className="atlas-range mt-3 w-full cursor-pointer"
        />

        <div className="mt-1.5 flex justify-between font-mono-num text-[10px] text-[var(--ink-muted)]">
          <span>$2,000</span>
          <span>$2,600</span>
          <span>$3,200</span>
          <span>$3,800</span>
        </div>

        {/* Key output summary */}
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-[var(--border-hairline)] pt-3">
          <div>
            <div className="text-[10px] text-[var(--ink-muted)]">单盎司税前现金毛利</div>
            <div
              className="mt-0.5 font-mono-num text-base font-bold"
              style={{
                color: unitMarginUsd >= 0 ? 'var(--copper-green)' : 'var(--iron-rust)',
              }}
            >
              ${unitMarginUsd.toLocaleString()}/oz
            </div>
            <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
              毛利率 {marginPct.toFixed(1)}%
            </div>
          </div>

          <div>
            <div className="text-[10px] text-[var(--ink-muted)]">
              权益年现金利润 ({equityPct}%)
            </div>
            <div className="mt-0.5 font-mono-num text-base font-bold text-[var(--ink-primary)]">
              ${equityMarginUsdM.toFixed(1)}M
            </div>
            <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
              100% 口径 ${fullMarginUsdM.toFixed(1)}M
            </div>
          </div>
        </div>
      </section>

      {/* Unit Price Elasticity */}
      <section className="py-3.5">
        <div className="flex items-baseline justify-between text-[11px]">
          <span className="text-[var(--ink-secondary)]">金价每变动 +$100/oz 利润弹性</span>
          <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
            权益 +${delta100EquityM.toFixed(1)}M / 全口径 +${delta100FullM.toFixed(1)}M
          </span>
        </div>
      </section>

      {/* Multi-Scenario Matrix Table */}
      <section className="py-4">
        <div className="mb-2.5 flex items-baseline justify-between">
          <h3 className="text-[11px] font-semibold tracking-wide text-[var(--ink-primary)]">
            多情景盈利敏感性矩阵
          </h3>
          <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
            基准 AISC ${aiscUsdPerOz}
          </span>
        </div>

        <table className="w-full border-collapse text-right font-mono-num text-[11px]">
          <thead>
            <tr className="border-y border-[var(--border-strong)] text-[10px] text-[var(--ink-muted)]">
              <th className="py-1.5 text-left font-medium">现货金价</th>
              <th className="py-1.5 font-medium">单盎司毛利</th>
              <th className="py-1.5 font-medium">全口径 ($M)</th>
              <th className="py-1.5 font-medium">权益 ($M)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {SCENARIO_PRICES.map((price) => {
              const unit = price - aiscUsdPerOz;
              const full = (unit * outputKoz) / 1000;
              const eq = (full * equityPct) / 100;
              const isClosest = Math.abs(price - spotGoldUsd) <= 150;

              return (
                <tr
                  key={price}
                  onClick={() => setSpotGoldUsd(price)}
                  className={`cursor-pointer transition ${
                    isClosest
                      ? 'bg-[var(--bg-subtle)] font-semibold text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-paper)]'
                  }`}
                >
                  <td className="py-1.5 text-left text-[var(--ink-primary)]">
                    ${price.toLocaleString()}
                  </td>
                  <td
                    className="py-1.5"
                    style={{ color: unit >= 0 ? 'var(--copper-green)' : 'var(--iron-rust)' }}
                  >
                    ${unit.toLocaleString()}
                  </td>
                  <td className="py-1.5">{full.toFixed(0)}</td>
                  <td className="py-1.5 text-[var(--mineral-gold)]">{eq.toFixed(0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Methodology Note */}
      <section className="py-3.5 text-[10px] leading-relaxed text-[var(--ink-muted)]">
        <div className="font-semibold text-[var(--ink-secondary)]">测算口径说明</div>
        <p className="mt-1">
          矿山级税前现金利润 = (假设现货金价 − 矿山 AISC) × 年产金千盎司 ÷ 1000。权益口径按当前上市主体持股比例（{equityPct}%）折算，未扣除企业所得税、总部管理费及非经常性套保损益。点击矩阵任意情景行可快速切换假设金价。
        </p>
      </section>
    </div>
  );
}
