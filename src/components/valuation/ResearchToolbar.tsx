import { useState } from 'react';

export type ComparisonSortKey =
  | 'raw'
  | 'impliedAsc'
  | 'impliedDesc'
  | 'deviationAsc'
  | 'aiscAsc'
  | 'mcapDesc';

export type MarketScopeFilter = 'ALL' | 'CN' | 'GLOBAL';
export type ViewMode = 'table' | 'scatter';

interface ResearchToolbarProps {
  searchQuery: string;
  marketScope: MarketScopeFilter;
  onlyPureGold: boolean;
  onlyFlips: boolean;
  sortKey: ComparisonSortKey;
  viewMode: ViewMode;
  includeScenarioSamples: boolean;
  scenarioSampleCount: number;
  onSearchChange: (q: string) => void;
  onMarketScopeChange: (scope: MarketScopeFilter) => void;
  onTogglePureGold: () => void;
  onToggleFlips: () => void;
  onSortChange: (sort: ComparisonSortKey) => void;
  onViewModeChange: (mode: ViewMode) => void;
  onToggleScenarioSamples: () => void;
  onResetAll: () => void;
  onExportCsv: () => void;
  onCopyLink: () => void;
  onPrintReport: () => void;
  linkCopied: boolean;
}

export function ResearchToolbar({
  searchQuery,
  marketScope,
  onlyPureGold,
  onlyFlips,
  sortKey,
  viewMode,
  includeScenarioSamples,
  scenarioSampleCount,
  onSearchChange,
  onMarketScopeChange,
  onTogglePureGold,
  onToggleFlips,
  onSortChange,
  onViewModeChange,
  onToggleScenarioSamples,
  onResetAll,
  onExportCsv,
  onCopyLink,
  onPrintReport,
  linkCopied,
}: ResearchToolbarProps) {
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  return (
    <div className="no-print space-y-2 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        {/* Primary filter controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="搜索公司/代码"
            aria-label="搜索公司名称或证券代码"
            className="min-h-[34px] w-[148px] border border-[#bbc7c3] bg-transparent px-2 py-1 text-[12.5px] text-[var(--atlas-text)] placeholder:text-[var(--atlas-muted)] focus:border-[var(--atlas-focus)]"
          />

          <select
            value={sortKey}
            onChange={(e) => onSortChange(e.target.value as ComparisonSortKey)}
            aria-label="排序方式"
            className="min-h-[34px] border border-[#bbc7c3] bg-transparent px-2 py-1 text-[12.5px] text-[var(--atlas-text)]"
          >
            <option value="raw">原档案顺序</option>
            <option value="impliedAsc">隐含价由低到高</option>
            <option value="impliedDesc">隐含价由高到低</option>
            <option value="deviationAsc">偏离由低到高</option>
            <option value="aiscAsc">AISC 由低到高</option>
            <option value="mcapDesc">市值由高到低</option>
          </select>

          <button
            type="button"
            onClick={() => setMobileFilterOpen((v) => !v)}
            className="min-h-[34px] border border-[#bbc7c3] px-2.5 py-1 text-[12.5px] text-[var(--atlas-text)] md:hidden"
            aria-expanded={mobileFilterOpen}
          >
            {mobileFilterOpen ? '收起筛选' : '筛选与视图'}
          </button>

          <div className="hidden flex-wrap items-center gap-1.5 md:flex">
            <select
              value={marketScope}
              onChange={(e) =>
                onMarketScopeChange(e.target.value as MarketScopeFilter)
              }
              aria-label="市场范围"
              className="min-h-[34px] border border-[#bbc7c3] bg-transparent px-2 py-1 text-[12.5px] text-[var(--atlas-text)]"
            >
              <option value="ALL">全部市场</option>
              <option value="CN">中资 A/H</option>
              <option value="GLOBAL">海外上市</option>
            </select>

            <button
              type="button"
              onClick={onTogglePureGold}
              aria-pressed={onlyPureGold}
              className={`min-h-[34px] border px-2 py-1 text-[12.5px] transition ${
                onlyPureGold
                  ? 'border-[var(--atlas-ink)] bg-[var(--atlas-ink)] text-white'
                  : 'border-[#bbc7c3] bg-transparent text-[var(--atlas-text)] hover:border-[var(--atlas-ink)]'
              }`}
            >
              自产金 ≥70%
            </button>

            <button
              type="button"
              onClick={onToggleFlips}
              aria-pressed={onlyFlips}
              className={`min-h-[34px] border px-2 py-1 text-[12.5px] transition ${
                onlyFlips
                  ? 'border-[var(--atlas-ink)] bg-[var(--atlas-ink)] text-white'
                  : 'border-[#bbc7c3] bg-transparent text-[var(--atlas-text)] hover:border-[var(--atlas-ink)]'
              }`}
            >
              仅看方向翻转
            </button>

            {scenarioSampleCount > 0 && (
              <button
                type="button"
                onClick={onToggleScenarioSamples}
                aria-pressed={includeScenarioSamples}
                className={`min-h-[34px] border px-2 py-1 text-[12.5px] transition ${
                  includeScenarioSamples
                    ? 'border-[var(--atlas-exception)] bg-[var(--atlas-exception)] text-white'
                    : 'border-[#bbc7c3] bg-transparent text-[var(--atlas-muted)] hover:border-[var(--atlas-ink)]'
                }`}
              >
                含研究样本 ({scenarioSampleCount})
              </button>
            )}

            <button
              type="button"
              onClick={onResetAll}
              className="min-h-[34px] border border-[#bbc7c3] px-2 py-1 text-[12.5px] text-[var(--atlas-text)] transition hover:bg-[var(--atlas-ink)] hover:text-white"
            >
              复位
            </button>
          </div>
        </div>

        {/* Right: Table / Scatter switch + Export / Link / Print */}
        <div className="hidden flex-wrap items-center gap-1.5 md:flex">
          <div className="flex border border-[#bbc7c3]">
            <button
              type="button"
              onClick={() => onViewModeChange('table')}
              aria-pressed={viewMode === 'table'}
              className={`min-h-[32px] px-2 py-1 text-[12px] font-medium transition ${
                viewMode === 'table'
                  ? 'bg-[var(--atlas-ink)] text-white'
                  : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text)]'
              }`}
            >
              表格
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('scatter')}
              aria-pressed={viewMode === 'scatter'}
              className={`min-h-[32px] border-l border-[#bbc7c3] px-2 py-1 text-[12px] font-medium transition ${
                viewMode === 'scatter'
                  ? 'bg-[var(--atlas-ink)] text-white'
                  : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text)]'
              }`}
            >
              分布图
            </button>
          </div>

          <button
            type="button"
            onClick={onExportCsv}
            className="min-h-[34px] border border-[#bbc7c3] px-2 py-1 text-[12px] text-[var(--atlas-text)] transition hover:border-[var(--atlas-ink)]"
          >
            导出 CSV
          </button>

          <button
            type="button"
            onClick={onCopyLink}
            className="min-h-[34px] border border-[#bbc7c3] px-2 py-1 text-[12px] text-[var(--atlas-text)] transition hover:border-[var(--atlas-ink)]"
          >
            {linkCopied ? '已复制' : '复制深链'}
          </button>

          <button
            type="button"
            onClick={onPrintReport}
            className="min-h-[34px] border border-[#bbc7c3] px-2 py-1 text-[12px] text-[var(--atlas-text)] transition hover:border-[var(--atlas-ink)]"
          >
            打印
          </button>
        </div>
      </div>

      {/* Mobile collapsible filter drawer */}
      {mobileFilterOpen && (
        <div className="space-y-2 border border-[var(--atlas-line)] bg-white p-3 md:hidden">
          <div className="flex flex-wrap gap-2">
            <select
              value={marketScope}
              onChange={(e) =>
                onMarketScopeChange(e.target.value as MarketScopeFilter)
              }
              aria-label="市场范围"
              className="min-h-[40px] border border-[#bbc7c3] px-2.5 text-[13px]"
            >
              <option value="ALL">全部市场</option>
              <option value="CN">中资 A/H</option>
              <option value="GLOBAL">海外上市</option>
            </select>
            <button
              type="button"
              onClick={onTogglePureGold}
              className={`min-h-[40px] border px-3 text-[13px] ${
                onlyPureGold
                  ? 'border-[var(--atlas-ink)] bg-[var(--atlas-ink)] text-white'
                  : 'border-[#bbc7c3]'
              }`}
            >
              自产金毛利 ≥70%
            </button>
            <button
              type="button"
              onClick={onToggleFlips}
              className={`min-h-[40px] border px-3 text-[13px] ${
                onlyFlips
                  ? 'border-[var(--atlas-ink)] bg-[var(--atlas-ink)] text-white'
                  : 'border-[#bbc7c3]'
              }`}
            >
              仅看方向翻转
            </button>
            <button
              type="button"
              onClick={onResetAll}
              className="min-h-[40px] border border-[#bbc7c3] px-3 text-[13px]"
            >
              复位
            </button>
          </div>
          <div className="flex flex-wrap gap-2 border-t border-[var(--atlas-line)] pt-2">
            <button
              type="button"
              onClick={() => onViewModeChange(viewMode === 'table' ? 'scatter' : 'table')}
              className="min-h-[40px] border border-[#bbc7c3] px-3 text-[12.5px]"
            >
              切换至{viewMode === 'table' ? '分布图' : '表格'}
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="min-h-[40px] border border-[#bbc7c3] px-3 text-[12.5px]"
            >
              导出 CSV
            </button>
            <button
              type="button"
              onClick={onCopyLink}
              className="min-h-[40px] border border-[#bbc7c3] px-3 text-[12.5px]"
            >
              {linkCopied ? '已复制' : '复制深链'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
