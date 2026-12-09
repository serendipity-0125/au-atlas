import { useState } from 'react';
import type { EventCategory, GoldMine } from '../types/mine';
import {
  getCostTier,
  getCostTierColor,
  getMethodLabel,
} from '../data/goldMines';
import { getEnrichedMineSpecs } from '../utils/mineEnrichment';
import { CostCurveChart } from './CostCurveChart';
import { ProductionChart } from './ProductionChart';
import { SensitivityModule } from './SensitivityModule';

interface MineDossierProps {
  mine: GoldMine;
  allMines: GoldMine[];
  onClose: () => void;
  onFlyToPitSatellite: (mine: GoldMine) => void;
  onOpenCompanyProfile?: (companyGroup: string) => void;
}

type DossierTab = 'fundamentals' | 'sensitivity';

function getEventCategoryMeta(category: EventCategory): {
  label: string;
  color: string;
} {
  switch (category) {
    case 'disruption':
      return { label: '供给扰动', color: '#8F3A2F' };
    case 'expansion':
      return { label: '扩产增量', color: '#2F6655' };
    case 'milestone':
      return { label: '里程碑', color: '#9A742B' };
  }
}

export function MineDossier({
  mine,
  allMines,
  onClose,
  onFlyToPitSatellite,
  onOpenCompanyProfile,
}: MineDossierProps) {
  const [activeTab, setActiveTab] = useState<DossierTab>('fundamentals');

  const tierColor = getCostTierColor(getCostTier(mine.aiscUsdPerOz));
  const attributableTonnes = (mine.outputTonnes * mine.equityPct) / 100;
  const reservesMoz = mine.reservesTonnes * 0.0321507;
  const enriched = getEnrichedMineSpecs(mine);

  return (
    <aside className="fixed top-12 right-0 bottom-0 z-20 flex w-[360px] max-w-[92vw] flex-col border-l border-[var(--border-strong)] bg-[var(--bg-surface)]">
      {/* Editorial Header */}
      <div className="relative border-b border-[var(--border-strong)] bg-[var(--bg-paper)] px-5 pt-4 pb-3">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3.5 right-4 font-mono-num text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          title="关闭面板"
        >
          [×]
        </button>

        <div className="pr-8">
          <div className="flex items-center gap-2">
            {onOpenCompanyProfile ? (
              <button
                type="button"
                onClick={() => onOpenCompanyProfile(mine.companyGroup)}
                className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--mineral-gold)] uppercase underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--ink-primary)]"
                title="查看该上市母公司全景基本面档案"
              >
                {mine.companyGroup} · {mine.ticker} →
              </button>
            ) : (
              <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--mineral-gold)] uppercase">
                {mine.companyGroup} · {mine.ticker}
              </div>
            )}
          </div>
          <h2 className="font-serif-editorial mt-1 text-[20px] leading-snug font-bold text-[var(--ink-primary)]">
            {mine.nameCn}
          </h2>
          <div className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
            {mine.nameEn} · {mine.countryCn}
          </div>
        </div>

        {/* Inline Coordinates & Satellite Pit Inspection Trigger */}
        <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5 text-[11px]">
          <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
            {Math.abs(mine.coordinates[1]).toFixed(3)}°
            {mine.coordinates[1] >= 0 ? 'N' : 'S'},{' '}
            {Math.abs(mine.coordinates[0]).toFixed(3)}°
            {mine.coordinates[0] >= 0 ? 'E' : 'W'}
          </span>
          <button
            type="button"
            onClick={() => onFlyToPitSatellite(mine)}
            className="border border-[var(--ink-primary)] bg-[var(--ink-primary)] px-2.5 py-1 text-[10.5px] font-medium text-[var(--bg-surface)] transition hover:border-[var(--mineral-gold)] hover:bg-[var(--mineral-gold)]"
          >
            卫星影像定位矿区
          </button>
        </div>
      </div>

      {/* Research Module Sub-Navigation Tabs */}
      <div className="grid grid-cols-2 border-b border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[11px]">
        <button
          type="button"
          onClick={() => setActiveTab('fundamentals')}
          className={`py-2 font-semibold transition ${
            activeTab === 'fundamentals'
              ? 'border-b-2 border-[var(--ink-primary)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
          }`}
        >
          基本面档案
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('sensitivity')}
          className={`border-l border-[var(--border-hairline)] py-2 font-semibold transition ${
            activeTab === 'sensitivity'
              ? 'border-b-2 border-[var(--ink-primary)] bg-[var(--bg-surface)] text-[var(--ink-primary)]'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
          }`}
        >
          金价敏感性测算
        </button>
      </div>

      {/* Scrollable Research Content */}
      <div className="flex-1 overflow-y-auto px-5">
        {activeTab === 'sensitivity' ? (
          <SensitivityModule mine={mine} />
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {/* Asymmetric Hero Primary Metrics */}
            <section className="grid grid-cols-[1.15fr_1fr] divide-x divide-[var(--border-hairline)] py-4">
              <div className="pr-4">
                <div className="text-[10px] tracking-wide text-[var(--ink-muted)]">
                  年产金量 (100% 口径 · 2024E)
                </div>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="font-mono-num text-[24px] leading-none font-bold text-[var(--ink-primary)]">
                    {mine.outputTonnes.toFixed(1)}
                  </span>
                  <span className="text-xs text-[var(--ink-secondary)]">吨</span>
                </div>
                <div className="mt-1.5 font-mono-num text-[10.5px] text-[var(--ink-secondary)]">
                  权益 {mine.equityPct}% ≈{' '}
                  <strong className="text-[var(--mineral-gold)]">
                    {attributableTonnes.toFixed(1)}t
                  </strong>{' '}
                  ({mine.outputKoz.toLocaleString()} koz)
                </div>
              </div>

              <div className="pl-4">
                <div className="text-[10px] tracking-wide text-[var(--ink-muted)]">
                  全维持成本 (AISC)
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span
                    className="font-mono-num text-[24px] leading-none font-bold"
                    style={{ color: tierColor }}
                  >
                    ${mine.aiscUsdPerOz.toLocaleString()}
                  </span>
                  <span className="text-[11px] text-[var(--ink-muted)]">/oz</span>
                </div>
                <div className="mt-1.5 text-[10.5px] text-[var(--ink-secondary)]">
                  品位{' '}
                  <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                    {mine.gradeGt.toFixed(2)} g/t
                  </span>{' '}
                  · {mine.status}
                </div>
              </div>
            </section>

            {/* Compact Institutional Fundamental Table */}
            <section className="py-3.5">
              <div className="mb-2 flex items-baseline justify-between">
                <span className="text-[11px] font-semibold tracking-wide text-[var(--ink-primary)]">
                  核心基本面与地质选冶参数
                </span>
                <span className="font-mono-num text-[9.5px] text-[var(--ink-muted)]">
                  准则：{enriched.standard}
                </span>
              </div>
              <table className="w-full border-collapse text-[11px]">
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  <tr>
                    <td className="py-1.5 text-[var(--ink-muted)]">权益结构</td>
                    <td className="py-1.5 text-right font-medium text-[var(--ink-primary)]">
                      {mine.ownership}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[var(--ink-muted)]">证实储量 (P&amp;P)</td>
                    <td className="py-1.5 text-right font-mono-num font-semibold text-[var(--ink-primary)]">
                      {mine.reservesTonnes.toLocaleString()} t{' '}
                      <span className="font-normal text-[var(--ink-muted)]">
                        ({reservesMoz.toFixed(1)} Moz)
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[var(--ink-muted)]">总资源量 (M+I+I)</td>
                    <td className="py-1.5 text-right font-mono-num text-[var(--ink-secondary)]">
                      ~{enriched.estimatedResourcesTonnes.toLocaleString()} t{' '}
                      <span className="text-[10px] text-[var(--ink-muted)]">
                        (储量转化率 {enriched.reserveToResourcePct}%)
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[var(--ink-muted)]">所属成矿省</td>
                    <td className="py-1.5 text-right text-[var(--copper-green)] font-medium">
                      {enriched.beltNameCn}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[var(--ink-muted)]">矿床地质类型</td>
                    <td className="py-1.5 text-right text-[var(--ink-primary)]">
                      {mine.depositType}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[var(--ink-muted)]">典型选冶路线</td>
                    <td className="py-1.5 text-right text-[10.5px] text-[var(--ink-primary)]">
                      {enriched.processRoute}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[var(--ink-muted)]">开采方式 / 寿命</td>
                    <td className="py-1.5 text-right text-[var(--ink-primary)]">
                      {getMethodLabel(mine.method)} ·{' '}
                      <span className="font-mono-num">LOM {mine.estimatedLomYears}年</span>
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[var(--ink-muted)]">法域风险 / 伴生</td>
                    <td className="py-1.5 text-right text-[var(--ink-primary)]">
                      <span className="font-mono-num font-medium">{mine.jurisdictionRisk}</span>
                      {' · '}
                      {mine.byProducts.length > 0 ? mine.byProducts.join('/') : '纯金为主'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>

            {/* Real Cumulative Production AISC Cost Curve */}
            <section className="py-4">
              <CostCurveChart allMines={allMines} selectedMine={mine} />
            </section>

            {/* Thin-Bar Historical Production Chart */}
            <section className="py-4">
              <ProductionChart history={mine.history} />
            </section>

            {/* Editorial Asset Thesis */}
            <section className="py-4">
              <h3 className="text-[11px] font-semibold tracking-wide text-[var(--ink-primary)]">
                研究摘要
              </h3>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--ink-secondary)]">
                {mine.thesis}
              </p>
            </section>

            {/* Chronological Events */}
            <section className="py-4">
              <h3 className="mb-2.5 text-[11px] font-semibold tracking-wide text-[var(--ink-primary)]">
                关键事件与供给扰动记录
              </h3>
              <div className="space-y-3">
                {mine.events.map((ev, index) => {
                  const meta = getEventCategoryMeta(ev.category);
                  return (
                    <div
                      key={`${ev.year}-${index}`}
                      className="border-l border-[var(--border-strong)] pl-3"
                    >
                      <div className="flex items-baseline gap-2 text-[10.5px]">
                        <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                          {ev.year}
                        </span>
                        <span className="font-semibold" style={{ color: meta.color }}>
                          {meta.label}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11.5px] font-semibold text-[var(--ink-primary)]">
                        {ev.title}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                        {ev.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Institutional Data Provenance Footnote */}
            <footer className="py-3.5 text-[10px] leading-relaxed text-[var(--ink-muted)]">
              文献溯源：{enriched.filingSource}。历史产量 2020–2023 为报告实际值 (A)，2024E 为年化或指引估算值 (E)；证实储量 (P&amp;P) 包含于总资源量 (M+I+I) 之内。
            </footer>
          </div>
        )}
      </div>
    </aside>
  );
}
