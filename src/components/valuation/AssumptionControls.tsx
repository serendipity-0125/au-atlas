import { useEffect, useState } from 'react';
import type { GaSensitivityCheck } from '../../utils/valuationEngine';
import type { WaccModeParam } from '../../utils/hashRouter';

interface AssumptionControlsProps {
  referenceGoldUsdOz: number;
  corporateOverheadPct: number;
  waccMode: WaccModeParam;
  respectAiscGaIncluded: boolean;
  gaSensitivity: GaSensitivityCheck | null;
  referenceSourceLabel: string;
  onReferenceChange: (nextVal: number) => void;
  onOverheadChange: (nextVal: number) => void;
  onWaccModeChange: (mode: WaccModeParam) => void;
  onToggleRespectAiscGa: () => void;
}

export function AssumptionControls({
  referenceGoldUsdOz,
  corporateOverheadPct,
  waccMode,
  respectAiscGaIncluded,
  gaSensitivity,
  referenceSourceLabel,
  onReferenceChange,
  onOverheadChange,
  onWaccModeChange,
  onToggleRespectAiscGa,
}: AssumptionControlsProps) {
  // Intermediate editing state so typing never fights controlled re-renders
  const [refDraft, setRefDraft] = useState<string>(String(referenceGoldUsdOz));
  const [refError, setRefError] = useState<string | null>(null);

  useEffect(() => {
    setRefDraft(String(referenceGoldUsdOz));
    setRefError(null);
  }, [referenceGoldUsdOz]);

  const commitRefDraft = () => {
    const trimmed = refDraft.trim();
    if (!trimmed) {
      setRefError('请输入正数比较基准（如 3675.1）');
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 100 || parsed > 99999) {
      setRefError('比较基准需在 100 至 99,999 美元/盎司之间，未更改原参数');
      return;
    }
    setRefError(null);
    onReferenceChange(parsed);
  };

  return (
    <div className="space-y-3 border-t border-[#a6b6b2] pt-3.5">
      <h3 className="text-[14.5px] font-bold text-[var(--atlas-text)]">
        调整全表假设
      </h3>

      <div>
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="atlas-ref-gold"
            className="text-[13px] text-[var(--atlas-text)]"
          >
            比较基准（美元/盎司）
          </label>
          <input
            id="atlas-ref-gold"
            type="text"
            inputMode="decimal"
            value={refDraft}
            onChange={(e) => {
              setRefDraft(e.target.value);
              setRefError(null);
            }}
            onBlur={commitRefDraft}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitRefDraft();
              }
            }}
            className="min-h-[34px] w-[96px] border border-[#bbc7c3] bg-white px-2 py-1 text-right font-mono-num text-[13px] text-[var(--atlas-text)]"
          />
        </div>
        <p className="mt-1 text-[11.5px] text-[var(--atlas-muted)]">
          初值取 {referenceSourceLabel}，非伦敦现货。仅改基准不改变反推隐含价。
        </p>
        {refError && (
          <p
            role="alert"
            className="mt-1 text-[11.5px] font-medium text-[var(--atlas-exception)]"
          >
            {refError}
          </p>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="atlas-ga-slider"
            className="text-[13px] text-[var(--atlas-text)]"
          >
            额外总部费用 / 收入
          </label>
          <output
            htmlFor="atlas-ga-slider"
            className="font-mono-num text-[12.5px] font-semibold text-[var(--atlas-text)]"
          >
            {corporateOverheadPct.toFixed(1)}%
          </output>
        </div>
        <input
          id="atlas-ga-slider"
          type="range"
          min={0}
          max={10}
          step={0.5}
          value={corporateOverheadPct}
          onChange={(e) => onOverheadChange(Number(e.target.value))}
          className="atlas-range mt-1.5 w-full"
        />
        <div className="mt-2 flex flex-wrap gap-1.5 text-[11.5px]">
          <button
            type="button"
            onClick={() => {
              if (!respectAiscGaIncluded) onToggleRespectAiscGa();
            }}
            aria-pressed={respectAiscGaIncluded}
            className={`border px-2 py-1 transition ${
              respectAiscGaIncluded
                ? 'border-[var(--atlas-ink)] bg-[var(--atlas-ink)] font-semibold text-white'
                : 'border-[#bbc7c3] bg-white text-[var(--atlas-muted)] hover:border-[var(--atlas-ink)]'
            }`}
          >
            正式防重复基准
          </button>
          <button
            type="button"
            onClick={() => {
              if (respectAiscGaIncluded) onToggleRespectAiscGa();
              onOverheadChange(7);
            }}
            aria-pressed={!respectAiscGaIncluded && corporateOverheadPct === 7}
            className={`border px-2 py-1 transition ${
              !respectAiscGaIncluded && corporateOverheadPct === 7
                ? 'border-[var(--atlas-exception)] bg-[var(--atlas-exception)] font-semibold text-white'
                : 'border-[#bbc7c3] bg-white text-[var(--atlas-muted)] hover:border-[var(--atlas-ink)]'
            }`}
          >
            旧版统一 7% 情景
          </button>
        </div>
        <label className="mt-2 flex cursor-pointer items-start gap-2 text-[12px] text-[var(--atlas-muted)]">
          <input
            type="checkbox"
            checked={respectAiscGaIncluded}
            onChange={onToggleRespectAiscGa}
            className="mt-0.5 accent-[var(--atlas-focus)]"
          />
          <span>
            按证据免除 WGC 已含总部费矿企的重复扣减（未知口径保留滑杆与 0%↔7% 区间对照）
          </span>
        </label>
      </div>

      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="atlas-wacc-mode"
          className="text-[13px] text-[var(--atlas-text)]"
        >
          折现率模式
        </label>
        <select
          id="atlas-wacc-mode"
          value={waccMode}
          onChange={(e) => onWaccModeChange(e.target.value as WaccModeParam)}
          className="min-h-[34px] border border-[#bbc7c3] bg-white px-2.5 py-1 text-[13px] text-[var(--atlas-text)]"
        >
          <option value="tiered">模型分层 (8/10/13%)</option>
          <option value="uniform9">统一 9%</option>
          <option value="uniform11">统一 11%</option>
        </select>
      </div>

      {gaSensitivity &&
        gaSensitivity.priceAt0 !== null &&
        gaSensitivity.priceAt7 !== null && (
          <div className="border-t border-[#a6b6b2] pt-3">
            <h4 className="text-[14px] font-bold text-[var(--atlas-text)]">
              额外费率敏感性（固定端点）
            </h4>
            <div className="mt-1.5 flex items-baseline justify-between gap-2 text-[13px]">
              <span className="text-[var(--atlas-muted)]">0% ↔ 7%</span>
              <output className="font-mono-num font-semibold text-[var(--atlas-text)]">
                ${gaSensitivity.priceAt0.toLocaleString('en-US')} → $
                {gaSensitivity.priceAt7.toLocaleString('en-US')}
              </output>
            </div>
            {gaSensitivity.devAt0Pct !== null && gaSensitivity.devAt7Pct !== null && (
              <div className="mt-0.5 flex items-baseline justify-between gap-2 font-mono-num text-[11.5px] text-[var(--atlas-muted)]">
                <span>偏离两端</span>
                <span>
                  {gaSensitivity.devAt0Pct > 0 ? '+' : ''}
                  {gaSensitivity.devAt0Pct.toFixed(1)}% ↔{' '}
                  {gaSensitivity.devAt7Pct > 0 ? '+' : ''}
                  {gaSensitivity.devAt7Pct.toFixed(1)}%
                </span>
              </div>
            )}
            {gaSensitivity.flipsDirection && (
              <div className="mt-2 border-l-2 border-[#aa663d] bg-[#efe8dc] px-3 py-2 text-[12px] text-[#76402e]">
                仅费用假设在 0% 与 7% 间切换就会改变相对基准的偏离方向。
              </div>
            )}
            {gaSensitivity.touchesBenchmark && !gaSensitivity.flipsDirection && (
              <div className="mt-2 border-l-2 border-[var(--atlas-focus)] bg-[var(--atlas-selection)] px-3 py-2 text-[12px] text-[var(--atlas-focus)]">
                端点之一恰好触及比较基准。
              </div>
            )}
          </div>
        )}
    </div>
  );
}
