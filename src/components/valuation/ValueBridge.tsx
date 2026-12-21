import { useMemo, useState } from 'react';
import {
  computeSequentialAttribution,
  solveRequiredAnnualOutputTonnes,
  type CompanyValuationRow,
  type ValueBridgeStep,
} from '../../utils/valuationEngine';
import { findEvidenceForMetric } from '../../data/evidenceLayer';
import {
  evidenceToSourcePayload,
  type SourceDrawerPayload,
} from '../research/SourceDrawer';
import type { WaccModeParam } from '../../utils/hashRouter';
import { AssumptionControls } from './AssumptionControls';

interface ValueBridgeProps {
  row: CompanyValuationRow | null;
  referenceGoldUsdOz: number;
  corporateOverheadPct: number;
  waccMode: WaccModeParam;
  effectiveTaxRatePct: number;
  respectAiscGaIncluded: boolean;
  snapshotDate: string;
  referenceSourceLabel: string;
  onReferenceChange: (val: number) => void;
  onOverheadChange: (val: number) => void;
  onWaccModeChange: (mode: WaccModeParam) => void;
  onToggleRespectAiscGa: () => void;
  onInspectSource: (payload: SourceDrawerPayload) => void;
  onOpenCompanyProfile: (companyGroup: string) => void;
  onFilterCompanyOnMap: (companyGroup: string) => void;
  onBackToTable?: () => void;
}

function buildTopUncertaintyNote(row: CompanyValuationRow): string {
  const parts: string[] = [];
  if (row.waccSource === 'uniform_fallback_no_equity_output') {
    parts.push('缺少可加权的矿山权益产量，折现率采用统一假设。');
  }
  if (row.isLifeCapped && row.rawReserveLifeYears !== null && row.rawReserveLifeYears > 25) {
    parts.push('原始储采比超过 25 年，模型寿命触及 25 年上限。');
  }
  if (row.goldPurityPct < 70) {
    parts.push('多金属或冶炼业务占比较高，请核对毛利分摊比例与副产品抵扣口径。');
  }
  if (row.aiscCorporateGaStatus === 'included') {
    parts.push('公司按 WGC 披露 AISC 通常已含总部费用，请留意额外费率是否重复扣减。');
  } else {
    parts.push('请核对 AISC 是否已包含总部费用，再决定是否额外扣减。');
  }
  return parts.join('');
}

function stepToSourcePayload(
  row: CompanyValuationRow,
  step: ValueBridgeStep,
  metricKeyOverride?: string
): SourceDrawerPayload {
  const lookupKey =
    metricKeyOverride ??
    (step.stepId === 'F3'
      ? 'corpMinedGoldTonnes'
      : step.stepId === 'F2'
        ? 'goldPurityPct'
        : step.stepId === 'F1'
          ? 'marketCapUsdM'
          : step.stepId === 'F6'
            ? 'corpAiscUsdOz'
            : '');
  const ev = lookupKey ? findEvidenceForMetric(row.profile.companyGroup, lookupKey) : null;
  if (ev) {
    return {
      ...evidenceToSourcePayload(ev),
      formula: step.formula,
      inputsSummary: step.inputsSummary,
    };
  }
  return {
    title: `${row.profile.companyGroup} · ${step.label} (${step.stepId})`,
    subtitle: step.asOf ?? undefined,
    rawValue: step.inputsSummary,
    normalizedValue: `${step.displayValue} ${step.unit}`,
    formula: step.formula,
    inputsSummary: step.inputsSummary,
    period: step.asOf ?? '当前模型截面',
    disclosedAt: null,
    effectiveAt: null,
    sourceDocument: step.sourceId ?? row.profile.filingSource,
    pageOrTable: '待核原件页码',
    url: null,
    reviewStatus: step.stepId === 'F5' || step.stepId === 'F6' ? 'model_assumption' : 'pending_review',
    method: step.warning ?? '点击“复制带出处单元格”可导出当前计算步骤与口径说明。',
  };
}

export function ValueBridge({
  row,
  referenceGoldUsdOz,
  corporateOverheadPct,
  waccMode,
  effectiveTaxRatePct,
  respectAiscGaIncluded,
  snapshotDate,
  referenceSourceLabel,
  onReferenceChange,
  onOverheadChange,
  onWaccModeChange,
  onToggleRespectAiscGa,
  onInspectSource,
  onOpenCompanyProfile,
  onFilterCompanyOnMap,
  onBackToTable,
}: ValueBridgeProps) {
  const [showBuySideTools, setShowBuySideTools] = useState(false);
  const [reversePriceDraft, setReversePriceDraft] = useState<string>('');
  const [nextCheckNote, setNextCheckNote] = useState<string>(
    '下次核对：下期季报自产矿产金产量、WGC AISC 调节表及有息负债变动'
  );
  const [memoCopied, setMemoCopied] = useState(false);
  const [memoFallbackText, setMemoFallbackText] = useState<string | null>(null);

  const effectiveTargetGold = useMemo(() => {
    const parsed = Number(reversePriceDraft);
    return reversePriceDraft.trim() !== '' && Number.isFinite(parsed) && parsed > 0
      ? parsed
      : referenceGoldUsdOz;
  }, [reversePriceDraft, referenceGoldUsdOz]);

  const reverseOutput = useMemo(() => {
    if (!row) return null;
    return solveRequiredAnnualOutputTonnes({
      targetGoldUsdOz: effectiveTargetGold,
      corpAiscUsdOz: row.corpAiscUsdOz,
      evGoldUsdM: row.evGoldUsdM,
      reserveLifeYears: row.reserveLifeYears,
      appliedWaccPct: row.appliedWaccPct,
      effectiveTaxRatePct,
      corporateOverheadPct: row.appliedOverheadPct,
      currentTonnesPerYear: row.corpMinedTonnes,
    });
  }, [row, effectiveTargetGold, effectiveTaxRatePct]);

  const attribution = useMemo(() => {
    if (!row) return null;
    return computeSequentialAttribution({
      row,
      targetWaccPct: 9.0,
      targetGaPct: 0,
      targetLifeYears: 15,
      effectiveTaxRatePct,
    });
  }, [row, effectiveTaxRatePct]);

  if (!row) {
    return (
      <aside className="border-t border-[var(--atlas-line)] py-4 text-[13px] text-[var(--atlas-muted)] lg:border-t-0 lg:border-l lg:pl-6">
        <p>请从左侧列表选择一家公司查看估值拆解与假设复核。</p>
      </aside>
    );
  }

  const devText =
    row.deviationPct !== null
      ? `偏离 ${row.deviationPct > 0 ? '+' : ''}${row.deviationPct.toFixed(1)}%`
      : '偏离待核';

  const buildResearchMemo = () => {
    const lines = [
      `AU·ATLAS 研究记录｜${row.profile.companyGroup} (${row.securityId ?? row.profile.primaryTicker})`,
      `截面日期：${snapshotDate} ｜ 比较基准：$${referenceGoldUsdOz.toFixed(1)}/oz (${referenceSourceLabel})`,
      `模型输入：WACC ${row.appliedWaccPct.toFixed(2)}% (${row.waccSource}) ｜ 额外总部费 ${row.appliedOverheadPct.toFixed(1)}% ｜ 税率 ${effectiveTaxRatePct}% ｜ 模型寿命 ${row.reserveLifeYears ?? '—'} 年`,
      `反推隐含长期金价：${row.impliedGoldUsdOz !== null ? `$${row.impliedGoldUsdOz.toLocaleString('en-US')}/oz` : '不适用'}（${devText}）`,
      `费用敏感性 0% ↔ 7%：${row.gaSensitivity.priceAt0 !== null ? `$${row.gaSensitivity.priceAt0} → $${row.gaSensitivity.priceAt7}` : '—'}${row.gaSensitivity.flipsDirection ? '（结论方向翻转）' : ''}`,
      reverseOutput?.valid && reverseOutput.requiredTonnesPerYear !== null
        ? `反推所需年产量（固定寿命 ${row.reserveLifeYears} 年 @ $${effectiveTargetGold.toFixed(0)}/oz）：${reverseOutput.requiredTonnesPerYear.toFixed(2)} 吨/年（较现口径 ${row.corpMinedTonnes.toFixed(2)} 吨变化 ${reverseOutput.deltaPct !== null ? `${reverseOutput.deltaPct > 0 ? '+' : ''}${reverseOutput.deltaPct.toFixed(1)}%` : '—'}）`
        : null,
      `核对清单：${nextCheckNote}`,
      `披露来源：${row.profile.filingSource}`,
      `风险说明：相对基准偏离同时受产量、成本、寿命与业务分摊影响，不构成目标价或投资建议。`,
    ].filter(Boolean);
    return lines.join('\n');
  };

  const handleCopyMemo = async () => {
    const text = buildResearchMemo();
    try {
      await navigator.clipboard.writeText(text);
      setMemoCopied(true);
      setMemoFallbackText(null);
    } catch {
      setMemoFallbackText(text);
    }
  };

  const handleDownloadMemo = () => {
    const text = buildResearchMemo();
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `au-atlas-note-${row.companyId}-${snapshotDate}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const openMetricClick = (step: ValueBridgeStep, metricKey?: string) => {
    onInspectSource(stepToSourcePayload(row, step, metricKey));
  };

  return (
    <aside
      id="atlas-evidence-panel"
      className="space-y-4 py-4 lg:border-l lg:border-[var(--atlas-line)] lg:pl-6"
    >
      {/* Top header */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono-num text-[11.5px] text-[var(--atlas-muted)]">
            假设复核　/　USD·oz⁻¹
          </span>
          {onBackToTable && (
            <button
              type="button"
              onClick={onBackToTable}
              className="min-h-[32px] font-mono-num text-xs font-semibold text-[var(--atlas-focus)] underline lg:hidden"
            >
              回到表格
            </button>
          )}
        </div>

        <div className="mt-1 flex items-baseline justify-between gap-2">
          <h2 className="font-serif-editorial text-[26px] leading-tight font-bold text-[var(--atlas-text)]">
            {row.profile.companyGroup}
          </h2>
          <span className="font-mono-num text-[11.5px] text-[var(--atlas-muted)]">
            {row.securityId ?? row.profile.primaryTicker}
          </span>
        </div>

        <div className="mt-1.5 flex items-baseline justify-between gap-3">
          <span className="font-serif-editorial text-[34px] leading-none font-normal text-[var(--atlas-focus)]">
            {row.impliedGoldUsdOz !== null
              ? `$${row.impliedGoldUsdOz.toLocaleString('en-US')}`
              : '不适用'}
          </span>
          <output
            className={`font-mono-num text-[13px] font-semibold ${
              row.deviationPct !== null && row.deviationPct > 0
                ? 'text-[var(--atlas-exception)]'
                : 'text-[var(--atlas-focus)]'
            }`}
          >
            {devText}
          </output>
        </div>

        <p className="mt-2.5 border-l-2 border-[#aa663d] bg-[#efe8dc] px-3 py-2 text-[12px] leading-relaxed text-[#76402e]">
          {buildTopUncertaintyNote(row)}
        </p>

        <div className="no-print mt-2 flex flex-wrap gap-2 text-[11.5px]">
          <button
            type="button"
            onClick={() => onOpenCompanyProfile(row.profile.companyGroup)}
            className="text-[var(--atlas-focus)] underline hover:text-[var(--atlas-ink)]"
          >
            公司档案
          </button>
          <span className="text-[var(--atlas-line)]">·</span>
          <button
            type="button"
            onClick={() => onFilterCompanyOnMap(row.profile.companyGroup)}
            className="text-[var(--atlas-focus)] underline hover:text-[var(--atlas-ink)]"
          >
            查看旗下矿山地图
          </button>
        </div>
      </div>

      {/* Clickable 7-step Value Bridge */}
      <div className="border-t border-[#a6b6b2] pt-3">
        <div className="flex items-baseline justify-between">
          <h3 className="text-[14.5px] font-bold text-[var(--atlas-text)]">
            从企业价值到黄金业务
          </h3>
          <span className="text-[11px] text-[var(--atlas-muted)]">
            点击数字查来源
          </span>
        </div>

        <div className="mt-2 space-y-1.5 text-[13px]">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[var(--atlas-muted)]">市值 / 百万美元</span>
            <button
              type="button"
              onClick={() => openMetricClick(row.bridge[0], 'marketCapUsdM')}
              className="font-mono-num font-medium text-[var(--atlas-text)] underline decoration-[var(--atlas-line)] underline-offset-2 hover:text-[var(--atlas-focus)]"
            >
              {row.marketCapUsdM !== null
                ? Math.round(row.marketCapUsdM).toLocaleString('en-US')
                : '待核'}
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[var(--atlas-muted)]">净债务 / 百万美元</span>
            <button
              type="button"
              onClick={() => openMetricClick(row.bridge[0])}
              className="font-mono-num font-medium text-[var(--atlas-text)] underline decoration-[var(--atlas-line)] underline-offset-2 hover:text-[var(--atlas-focus)]"
            >
              {row.netDebtUsdM !== null
                ? Math.round(row.netDebtUsdM).toLocaleString('en-US')
                : '待核'}
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[var(--atlas-muted)]">自产金毛利占比（分摊）</span>
            <button
              type="button"
              onClick={() => openMetricClick(row.bridge[1], 'goldPurityPct')}
              className="font-mono-num font-medium text-[var(--atlas-text)] underline decoration-[var(--atlas-line)] underline-offset-2 hover:text-[var(--atlas-focus)]"
            >
              {row.goldPurityPct}%
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[var(--atlas-muted)]">分配至黄金的 EV / 百万美元</span>
            <button
              type="button"
              onClick={() => openMetricClick(row.bridge[1])}
              className="font-mono-num font-semibold text-[var(--atlas-text)] underline decoration-[var(--atlas-line)] underline-offset-2 hover:text-[var(--atlas-focus)]"
            >
              {row.evGoldUsdM !== null
                ? Math.round(row.evGoldUsdM).toLocaleString('en-US')
                : '—'}
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[var(--atlas-muted)]">年产量 / 吨</span>
            <button
              type="button"
              onClick={() => openMetricClick(row.bridge[2], 'corpMinedGoldTonnes')}
              className="font-mono-num font-semibold text-[var(--atlas-focus)] underline decoration-[var(--atlas-focus)]/40 underline-offset-2 hover:text-[var(--atlas-ink)]"
            >
              {row.corpMinedTonnes.toFixed(3)} 吨
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[var(--atlas-muted)]">储采比 → 模型年限</span>
            <button
              type="button"
              onClick={() => openMetricClick(row.bridge[3])}
              className="font-mono-num font-medium text-[var(--atlas-text)] underline decoration-[var(--atlas-line)] underline-offset-2 hover:text-[var(--atlas-focus)]"
            >
              {row.rawReserveLifeYears !== null && row.reserveLifeYears !== null
                ? `${row.rawReserveLifeYears.toFixed(1)} → ${row.reserveLifeYears}`
                : '待核'}
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[var(--atlas-muted)]">AISC / 美元每盎司</span>
            <button
              type="button"
              onClick={() => openMetricClick(row.bridge[5], 'corpAiscUsdOz')}
              className="font-mono-num font-medium text-[var(--atlas-text)] underline decoration-[var(--atlas-line)] underline-offset-2 hover:text-[var(--atlas-focus)]"
            >
              {row.corpAiscUsdOz.toLocaleString('en-US')}
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-2 pt-1 text-[11.5px] text-[var(--atlas-muted)]">
            <span>正向 EV 验算误差</span>
            <span className="font-mono-num">
              {row.forwardCheckRelError !== null
                ? row.forwardCheckRelError < 1e-6
                  ? `< 1e-6 (通过)`
                  : row.forwardCheckRelError.toExponential(2)
                : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Global assumption sliders & fixed 0%<->7% check */}
      <AssumptionControls
        referenceGoldUsdOz={referenceGoldUsdOz}
        corporateOverheadPct={corporateOverheadPct}
        waccMode={waccMode}
        respectAiscGaIncluded={respectAiscGaIncluded}
        gaSensitivity={row.gaSensitivity}
        referenceSourceLabel={referenceSourceLabel}
        onReferenceChange={onReferenceChange}
        onOverheadChange={onOverheadChange}
        onWaccModeChange={onWaccModeChange}
        onToggleRespectAiscGa={onToggleRespectAiscGa}
      />

      {/* M5.A Buy-Side 3-Step Deep Diagnostics (Attribution, Reverse Output, Research Note) */}
      <div className="no-print border-t border-[#a6b6b2] pt-3">
        <button
          type="button"
          onClick={() => setShowBuySideTools((v) => !v)}
          aria-expanded={showBuySideTools}
          className="flex w-full items-center justify-between text-left text-[13.5px] font-bold text-[var(--atlas-text)] hover:text-[var(--atlas-focus)]"
        >
          <span>买方诊断：归因 / 反推产量 / 研究记录</span>
          <span className="font-mono-num text-xs text-[var(--atlas-muted)]">
            {showBuySideTools ? '收起 −' : '展开 +'}
          </span>
        </button>

        {showBuySideTools && (
          <div className="mt-3 space-y-4 text-[12.5px]">
            {/* 1. Sequential Attribution */}
            {attribution && (
              <div className="space-y-1.5 border border-[var(--atlas-line)] bg-white p-3">
                <div className="font-semibold text-[var(--atlas-text)]">
                  为什么有差异（切向统一 9% WACC / 0% 费用 / 15 年寿命）
                </div>
                <div className="text-[11px] text-[var(--atlas-muted)]">
                  {attribution.orderLabel}
                </div>
                <div className="divide-y divide-[var(--atlas-line)] font-mono-num text-[11.5px]">
                  <div className="flex justify-between py-1">
                    <span>当前假设隐含价</span>
                    <strong>${Math.round(attribution.basePriceUsdOz).toLocaleString('en-US')}</strong>
                  </div>
                  {attribution.steps.map((s) => (
                    <div key={s.id} className="flex justify-between py-1">
                      <span className="text-[var(--atlas-muted)]">
                        {s.label} ({s.fromValue} → {s.toValue})
                      </span>
                      <span
                        className={
                          s.deltaUsdOz > 0
                            ? 'text-[var(--atlas-exception)]'
                            : 'text-[var(--atlas-focus)]'
                        }
                      >
                        {s.deltaUsdOz > 0 ? '+' : ''}
                        {Math.round(s.deltaUsdOz).toLocaleString('en-US')}
                      </span>
                    </div>
                  ))}
                  <div className="flex justify-between py-1">
                    <span className="text-[var(--atlas-muted)]">顺序切换交叉交互项</span>
                    <span>
                      {attribution.interactionResidualUsdOz > 0 ? '+' : ''}
                      {Math.round(attribution.interactionResidualUsdOz)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 font-bold text-[var(--atlas-text)]">
                    <span>统一口径隐含价</span>
                    <span>${Math.round(attribution.targetPriceUsdOz).toLocaleString('en-US')}</span>
                  </div>
                </div>
              </div>
            )}

            {/* 2. Reverse Required Output Solver */}
            <div className="space-y-2 border border-[var(--atlas-line)] bg-white p-3">
              <div className="font-semibold text-[var(--atlas-text)]">
                反推支撑当前 EV 所需的年产量
              </div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="atlas-reverse-gold"
                  className="text-[12px] text-[var(--atlas-muted)]"
                >
                  假设长期金价 (USD/oz)
                </label>
                <input
                  id="atlas-reverse-gold"
                  type="text"
                  inputMode="decimal"
                  placeholder={String(referenceGoldUsdOz)}
                  value={reversePriceDraft}
                  onChange={(e) => setReversePriceDraft(e.target.value)}
                  className="min-h-[32px] w-[92px] border border-[#bbc7c3] px-2 py-0.5 text-right font-mono-num text-xs"
                />
              </div>
              {reverseOutput?.valid && reverseOutput.requiredTonnesPerYear !== null ? (
                <div className="space-y-1 font-mono-num text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--atlas-muted)]">所需年矿产金</span>
                    <strong className="text-[var(--atlas-focus)]">
                      {reverseOutput.requiredTonnesPerYear.toFixed(2)} 吨/年
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--atlas-muted)]">较当前披露产量</span>
                    <span>
                      {reverseOutput.deltaTonnesPerYear! > 0 ? '+' : ''}
                      {reverseOutput.deltaTonnesPerYear!.toFixed(2)} 吨 (
                      {reverseOutput.deltaPct !== null
                        ? `${reverseOutput.deltaPct > 0 ? '+' : ''}${reverseOutput.deltaPct.toFixed(1)}%`
                        : '—'}
                      )
                    </span>
                  </div>
                  <p className="font-sans text-[11px] leading-snug text-[var(--atlas-muted)]">
                    {reverseOutput.disclosure}
                  </p>
                </div>
              ) : (
                <p className="text-[11.5px] text-[var(--atlas-exception)]">
                  {reverseOutput?.reason ?? '当前参数下无有效正产量解。'}
                </p>
              )}
            </div>

            {/* 3. Local Copyable / Downloadable Research Record */}
            <div className="space-y-2 border border-[var(--atlas-line)] bg-white p-3">
              <div className="font-semibold text-[var(--atlas-text)]">
                保存本地研究记录
              </div>
              <input
                type="text"
                value={nextCheckNote}
                onChange={(e) => setNextCheckNote(e.target.value)}
                aria-label="下次核对的公告或指标"
                className="w-full border border-[#bbc7c3] px-2 py-1.5 text-xs"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopyMemo}
                  className="min-h-[34px] border border-[var(--atlas-ink)] bg-[var(--atlas-ink)] px-3 py-1 text-xs font-semibold text-white hover:bg-[var(--atlas-focus)]"
                >
                  {memoCopied ? '已复制研究记录' : '复制研究记录'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMemo}
                  className="min-h-[34px] border border-[#bbc7c3] px-3 py-1 text-xs text-[var(--atlas-text)] hover:border-[var(--atlas-ink)]"
                >
                  下载 TXT
                </button>
              </div>
              {memoFallbackText && (
                <textarea
                  readOnly
                  rows={5}
                  value={memoFallbackText}
                  className="w-full border border-[var(--atlas-line)] p-2 font-mono-num text-[11px]"
                />
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
