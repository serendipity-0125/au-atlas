import type { CompanyValuationRow } from '../../utils/valuationEngine';
import type { ComparisonSortKey } from './ResearchToolbar';

interface CompanyComparisonProps {
  rows: CompanyValuationRow[];
  totalValidCount: number;
  selectedCompanyId: string | null;
  pinnedCompanyIds: string[];
  sortKey: ComparisonSortKey;
  onSelectCompany: (row: CompanyValuationRow) => void;
  onTogglePinPeer: (companyId: string) => void;
  onSortChange: (sort: ComparisonSortKey) => void;
  onResetFilters: () => void;
}

function formatSignedPct(val: number | null): string {
  if (val === null) return '—';
  return `${val > 0 ? '+' : ''}${val.toFixed(1)}%`;
}

export function CompanyComparison({
  rows,
  totalValidCount,
  selectedCompanyId,
  pinnedCompanyIds,
  sortKey,
  onSelectCompany,
  onTogglePinPeer,
  onSortChange,
  onResetFilters,
}: CompanyComparisonProps) {
  if (rows.length === 0) {
    return (
      <div className="border-y border-[var(--atlas-line)] bg-white px-4 py-8 text-center text-[13px] text-[var(--atlas-muted)]">
        <p>当前筛选条件下没有匹配的可比公司。</p>
        <p className="mt-1 text-xs">
          请放宽搜索词、自产金毛利阈值或方向翻转过滤条件。
        </p>
        <button
          type="button"
          onClick={onResetFilters}
          className="mt-3 min-h-[36px] border border-[var(--atlas-ink)] px-3.5 py-1.5 text-xs font-semibold text-[var(--atlas-ink)] transition hover:bg-[var(--atlas-ink)] hover:text-white"
        >
          清空全部筛选条件
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="max-h-[560px] overflow-auto border-b border-[var(--atlas-line)]">
        <table className="w-full border-collapse text-right whitespace-nowrap">
          <thead>
            <tr className="border-y border-[#b6c0bd] bg-[#edefe9] text-[12px] font-medium text-[#405652]">
              <th className="sticky top-0 left-0 z-20 bg-[#edefe9] px-2 py-2 text-left">
                公司 / 口径
              </th>
              <th className="sticky top-0 z-10 hidden bg-[#edefe9] px-2 py-2 md:table-cell">
                <button
                  type="button"
                  onClick={() => onSortChange('aiscAsc')}
                  className={`hover:text-[var(--atlas-ink)] ${sortKey === 'aiscAsc' ? 'font-bold text-[var(--atlas-ink)] underline' : ''}`}
                >
                  AISC (USD/oz)
                </button>
              </th>
              <th className="sticky top-0 z-10 hidden bg-[#edefe9] px-2 py-2 sm:table-cell">
                折现率
              </th>
              <th className="sticky top-0 z-10 bg-[#edefe9] px-2 py-2">
                <button
                  type="button"
                  onClick={() =>
                    onSortChange(sortKey === 'impliedAsc' ? 'impliedDesc' : 'impliedAsc')
                  }
                  className={`hover:text-[var(--atlas-ink)] ${
                    sortKey === 'impliedAsc' || sortKey === 'impliedDesc'
                      ? 'font-bold text-[var(--atlas-ink)] underline'
                      : ''
                  }`}
                >
                  隐含价 (USD/oz)
                </button>
              </th>
              <th className="sticky top-0 z-10 hidden w-[21%] bg-[#edefe9] px-2 py-2 text-center lg:table-cell">
                低于 ← 基准 → 高于
              </th>
              <th className="sticky top-0 z-10 bg-[#edefe9] px-2 py-2">
                <button
                  type="button"
                  onClick={() => onSortChange('deviationAsc')}
                  className={`hover:text-[var(--atlas-ink)] ${sortKey === 'deviationAsc' ? 'font-bold text-[var(--atlas-ink)] underline' : ''}`}
                >
                  偏离 (%)
                </button>
              </th>
              <th className="sticky top-0 z-10 hidden bg-[#edefe9] px-2 py-2 text-center xl:table-cell">
                同业
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#d9dedb] text-[13.5px]">
            {rows.map((row) => {
              const isSelected = row.companyId === selectedCompanyId;
              const isPinned = pinnedCompanyIds.includes(row.companyId);
              const dev = row.deviationPct;
              const ratio = dev !== null ? dev / 100 : 0;
              const barPct = Math.min(1, Math.abs(ratio)) * 50;
              const isAbove = ratio > 0;
              const isOverflow = Math.abs(ratio) > 1;
              const usesFallbackWacc =
                row.waccSource === 'uniform_fallback_no_equity_output';
              const isScenarioOnly = row.quality.eligibility === 'scenarioOnly';

              return (
                <tr
                  key={row.companyId}
                  tabIndex={0}
                  aria-selected={isSelected}
                  onClick={() => onSelectCompany(row)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectCompany(row);
                    }
                  }}
                  className={`h-[39px] cursor-pointer transition ${
                    isSelected
                      ? 'bg-[var(--atlas-selection)]'
                      : 'bg-transparent hover:bg-[#edf1f7]'
                  }`}
                >
                  <td
                    className={`sticky left-0 z-10 px-2 py-2 text-left font-semibold ${
                      isSelected
                        ? 'bg-[var(--atlas-selection)] text-[var(--atlas-focus)] shadow-[inset_3px_0_0_var(--atlas-focus)]'
                        : 'bg-[var(--atlas-paper)] text-[var(--atlas-text)]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>{row.profile.companyGroup}</span>
                      {usesFallbackWacc && (
                        <span
                          className="font-mono-num text-[11px] font-normal text-[var(--atlas-muted)]"
                          title={row.waccExplanationCn}
                        >
                          *
                        </span>
                      )}
                      {isScenarioOnly && (
                        <span className="border border-[var(--atlas-exception)] px-1 font-mono-num text-[10px] font-normal text-[var(--atlas-exception)]">
                          缓存样本
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="hidden px-2 py-2 font-mono-num text-[13px] text-[var(--atlas-text)] md:table-cell">
                    {row.corpAiscUsdOz.toLocaleString('en-US')}
                  </td>

                  <td className="hidden px-2 py-2 font-mono-num text-[13px] text-[var(--atlas-text)] sm:table-cell">
                    {row.appliedWaccPct.toFixed(2)}%
                  </td>

                  <td className="px-2 py-2 font-mono-num text-[13.5px] font-bold text-[var(--atlas-text)]">
                    {row.impliedGoldUsdOz !== null
                      ? row.impliedGoldUsdOz.toLocaleString('en-US')
                      : '—'}
                  </td>

                  <td className="hidden px-2 py-2 lg:table-cell">
                    {dev !== null ? (
                      <div
                        className="relative h-3.5 w-full"
                        style={{
                          background:
                            'linear-gradient(90deg, transparent 49.4%, #68807e 49.4% 50.6%, transparent 50.6%)',
                        }}
                        aria-hidden="true"
                      >
                        <span
                          className="absolute top-1 h-1.5"
                          style={{
                            backgroundColor: isAbove ? '#9f4327' : '#17499a',
                            width: `${barPct}%`,
                            left: isAbove ? '50%' : `${50 - barPct}%`,
                          }}
                        />
                      </div>
                    ) : (
                      <span className="text-xs text-[var(--atlas-muted)]">—</span>
                    )}
                  </td>

                  <td
                    className={`px-2 py-2 font-mono-num text-[13px] font-medium ${
                      dev === null
                        ? 'text-[var(--atlas-muted)]'
                        : dev > 0
                          ? 'text-[var(--atlas-exception)]'
                          : 'text-[var(--atlas-focus)]'
                    }`}
                  >
                    {isOverflow && dev !== null ? (dev > 0 ? '↗ ' : '↙ ') : ''}
                    {formatSignedPct(dev)}
                  </td>

                  <td
                    className="hidden px-2 py-2 text-center xl:table-cell"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onTogglePinPeer(row.companyId)}
                      aria-pressed={isPinned}
                      className={`min-h-[26px] border px-1.5 font-mono-num text-[11px] transition ${
                        isPinned
                          ? 'border-[var(--atlas-focus)] bg-[var(--atlas-focus)] text-white'
                          : 'border-[var(--atlas-line)] text-[var(--atlas-muted)] hover:border-[var(--atlas-ink)] hover:text-[var(--atlas-text)]'
                      }`}
                      title="固定 2–3 家同业进行假设对比"
                    >
                      {isPinned ? '已固定' : '+对比'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="py-2.5 font-mono-num text-[12px] text-[var(--atlas-muted)]">
        {rows.length} / {totalValidCount} 家　·　单位：美元/盎司　·　偏离 = 隐含价 ÷ 基准 − 1　·　* 表示缺少可加权矿山权益产量，采用统一折现率
      </div>
    </div>
  );
}
