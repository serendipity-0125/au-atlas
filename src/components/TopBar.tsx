import type { SnapshotLoadStatus } from '../types/market';
import type { RouteCommodity, RoutePage } from '../utils/hashRouter';

export type ActiveCommodity = RouteCommodity;
export type ActivePage = RoutePage;

interface TopBarProps {
  activeCommodity: ActiveCommodity;
  activePage: ActivePage;
  snapshotStatus: SnapshotLoadStatus;
  snapshotDate: string | null;
  snapshotAtUtc: string | null;
  isDemoMode: boolean;
  errorMessage: string | null;
  onCommodityChange: (commodity: ActiveCommodity) => void;
  onPageChange: (page: ActivePage) => void;
  onRetrySnapshot: () => void;
  onEnterDemoMode: () => void;
  onOpenSources: () => void;
}

const NAV_ITEMS: { key: ActivePage; label: string }[] = [
  { key: 'valuation', label: '公司比较' },
  { key: 'map', label: '矿山图谱' },
  { key: 'companies', label: '公司档案' },
  { key: 'disruptions', label: '事件与供给' },
  { key: 'tools', label: '研究工具' },
];

const PAGE_BREADCRUMB: Record<ActivePage, string> = {
  valuation: '公司比较 / 反推长期金属价',
  map: '矿山图谱 / 地质与产能分布',
  companies: '公司档案 / 资产与储量库',
  disruptions: '事件与供给 / 披露变更底表',
  tools: '研究工具 / 产业链与宏观实验',
  macro: '研究工具 / 宏观实验',
  chain: '研究工具 / 产业链全解',
};

export function TopBar({
  activeCommodity,
  activePage,
  snapshotStatus,
  snapshotDate,
  snapshotAtUtc,
  isDemoMode,
  errorMessage,
  onCommodityChange,
  onPageChange,
  onRetrySnapshot,
  onEnterDemoMode,
  onOpenSources,
}: TopBarProps) {
  const effectiveNavPage: ActivePage =
    activePage === 'macro' || activePage === 'chain' ? 'tools' : activePage;

  const statusBadge = isDemoMode
    ? { text: '历史样例 2026.12.19 UTC', tone: 'text-[var(--atlas-exception)] font-semibold' }
    : snapshotStatus === 'loading'
      ? { text: '正在校验行情快照...', tone: 'text-[var(--atlas-muted)]' }
      : snapshotStatus === 'error'
        ? { text: '行情加载失败', tone: 'text-[var(--atlas-exception)] font-semibold' }
        : snapshotStatus === 'stale'
          ? { text: `时效待核 · 快照 ${snapshotDate ?? '—'}`, tone: 'text-[var(--atlas-exception)]' }
          : { text: `快照 ${snapshotDate ?? '—'} UTC（时效待核）`, tone: 'text-[var(--atlas-muted)]' };

  return (
    <div className="no-print sticky top-0 z-30">
      {/* Row 1: Deep Institutional Slate Masthead */}
      <header className="bg-[var(--atlas-ink)] text-white">
        <div className="mx-auto flex min-h-[54px] max-w-[1540px] flex-wrap items-center justify-between gap-x-5 gap-y-2 px-[clamp(16px,4vw,64px)] py-1.5">
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <button
              type="button"
              onClick={() => onPageChange('valuation')}
              className="font-serif-editorial text-[22px] leading-none font-bold tracking-tight text-white transition hover:text-[#dfbe85] sm:text-[25px]"
            >
              {activeCommodity === 'Au' ? 'AU · ATLAS' : 'CU · ATLAS'}
            </button>

            {/* Commodity Switcher */}
            <div
              className="flex border border-white/25 text-[12px]"
              role="group"
              aria-label="金属品种切换"
            >
              <button
                type="button"
                onClick={() => onCommodityChange('Au')}
                aria-pressed={activeCommodity === 'Au'}
                className={`min-h-[30px] px-2.5 py-0.5 font-mono-num font-semibold transition ${
                  activeCommodity === 'Au'
                    ? 'bg-[#dfbe85] text-[var(--atlas-ink)]'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                Au 黄金
              </button>
              <button
                type="button"
                onClick={() => onCommodityChange('Cu')}
                aria-pressed={activeCommodity === 'Cu'}
                className={`min-h-[30px] border-l border-white/25 px-2.5 py-0.5 font-mono-num font-semibold transition ${
                  activeCommodity === 'Cu'
                    ? 'bg-[#8ec5b5] text-[var(--atlas-ink)]'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                Cu 铜
              </button>
            </div>
          </div>

          {/* 5 Primary Navigation Links */}
          <nav
            aria-label="主导航"
            className="flex flex-wrap items-center gap-x-1 gap-y-1 text-[13px] sm:gap-x-3"
          >
            {NAV_ITEMS.map((item) => {
              const active = effectiveNavPage === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onPageChange(item.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-[34px] px-2 py-1 whitespace-nowrap transition ${
                    active
                      ? 'border-b-2 border-[#dfbe85] font-semibold text-white'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Row 2: Breadcrumb, Data Status & Source Trigger */}
      <div className="border-b border-[var(--atlas-line)] bg-[var(--atlas-paper)]">
        <div className="mx-auto flex max-w-[1540px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-[clamp(16px,4vw,64px)] py-2 text-[12px]">
          <div className="text-[var(--atlas-muted)]">
            {activeCommodity === 'Au' ? '黄金' : '铜'}　/　
            {PAGE_BREADCRUMB[activePage]}
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono-num text-[11.5px]">
            <span
              className={statusBadge.tone}
              title={snapshotAtUtc ? `快照抓取时间：${snapshotAtUtc}` : errorMessage ?? undefined}
            >
              {statusBadge.text}
            </span>

            {snapshotStatus === 'error' && !isDemoMode && (
              <>
                <button
                  type="button"
                  onClick={onRetrySnapshot}
                  className="border border-[var(--atlas-ink)] px-2 py-0.5 text-[11px] font-semibold text-[var(--atlas-ink)] hover:bg-[var(--atlas-ink)] hover:text-white"
                >
                  重试
                </button>
                <button
                  type="button"
                  onClick={onEnterDemoMode}
                  className="border border-[var(--atlas-exception)] px-2 py-0.5 text-[11px] font-semibold text-[var(--atlas-exception)] hover:bg-[var(--atlas-exception)] hover:text-white"
                >
                  查看历史样例
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onOpenSources}
              className="text-[var(--atlas-focus)] underline decoration-[var(--atlas-focus)]/40 underline-offset-2 hover:text-[var(--atlas-ink)]"
            >
              数据来源
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
