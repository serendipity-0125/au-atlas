import type { CompanyValuationRow } from '../../utils/valuationEngine';
import { translateQualityReason } from '../../utils/marketQuality';
import { findEvidenceForMetric } from '../../data/evidenceLayer';
import {
  evidenceToSourcePayload,
  type SourceDrawerPayload,
} from '../research/SourceDrawer';

interface QualityDrawerProps {
  excludedRows: CompanyValuationRow[];
  scenarioRows: CompanyValuationRow[];
  reasonCounts: Record<string, number>;
  onInspectSource: (payload: SourceDrawerPayload) => void;
  onOpenCompanyProfile: (companyGroup: string) => void;
}

const STATE_LABELS: Record<string, string> = {
  listed: '在市交易',
  suspended: '停牌',
  delisted: '已公告终止上市',
  private: '非上市 / 国有',
  unknown: '状态待核',
};

export function QualityDrawer({
  excludedRows,
  scenarioRows,
  reasonCounts,
  onInspectSource,
  onOpenCompanyProfile,
}: QualityDrawerProps) {
  return (
    <details
      open
      className="border-t border-[var(--atlas-line)] py-3 text-[13px] text-[var(--atlas-text)]"
    >
      <summary className="cursor-pointer font-semibold select-none">
        排除记录与研究样本　/　{excludedRows.length} 家隔离 · {scenarioRows.length} 家缓存样本
      </summary>

      <div className="mt-2.5 space-y-2.5">
        {excludedRows.length === 0 && scenarioRows.length === 0 ? (
          <p className="text-xs text-[var(--atlas-muted)]">
            当前截面无被排除记录。
          </p>
        ) : (
          <div className="overflow-x-auto border border-[var(--atlas-line)] bg-white">
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-[var(--atlas-line)] bg-[#edefe9] text-[11.5px] text-[#405652]">
                  <th className="px-2.5 py-1.5">公司 / 代码</th>
                  <th className="px-2.5 py-1.5">证券状态</th>
                  <th className="px-2.5 py-1.5">隔离或降级原因</th>
                  <th className="px-2.5 py-1.5">观测 / 抓取时点</th>
                  <th className="px-2.5 py-1.5 text-right">核查</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--atlas-line)]">
                {[...excludedRows, ...scenarioRows].map((r) => {
                  const delistEv =
                    r.listingStatus === 'delisted'
                      ? findEvidenceForMetric(r.profile.companyGroup, 'listingStatus')
                      : null;
                  return (
                    <tr key={r.companyId}>
                      <td className="px-2.5 py-2 font-semibold">
                        {r.profile.companyGroup}
                        <span className="ml-1.5 font-mono-num text-[11px] font-normal text-[var(--atlas-muted)]">
                          {r.securityId ?? r.profile.primaryTicker}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 font-mono-num text-[11.5px]">
                        {STATE_LABELS[r.listingStatus] ?? r.listingStatus}
                      </td>
                      <td className="px-2.5 py-2 text-[12px] text-[var(--atlas-muted)]">
                        {r.quality.reasons.map(translateQualityReason).join('；') ||
                          '缺少可核验当期估值输入'}
                      </td>
                      <td className="px-2.5 py-2 font-mono-num text-[11px] text-[var(--atlas-muted)]">
                        {r.quality.observedAt ?? r.quality.fetchedAt ?? '—'}
                      </td>
                      <td className="px-2.5 py-2 text-right whitespace-nowrap">
                        {delistEv && (
                          <button
                            type="button"
                            onClick={() =>
                              onInspectSource(evidenceToSourcePayload(delistEv))
                            }
                            className="mr-2 text-xs text-[var(--atlas-focus)] underline"
                          >
                            查公告证据
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenCompanyProfile(r.profile.companyGroup)}
                          className="text-xs text-[var(--atlas-muted)] underline hover:text-[var(--atlas-ink)]"
                        >
                          历史档案
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {Object.keys(reasonCounts).length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono-num text-[11.5px] text-[var(--atlas-muted)]">
            <span>原因计数：</span>
            {Object.entries(reasonCounts).map(([code, count]) => (
              <span key={code}>
                {translateQualityReason(code)} ({count})
              </span>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}
