import { GOLD_MINES, hasCostSample, isPositive } from '../data/goldMines';
import { COPPER_MINES } from '../data/copperMines';
import { COMPANY_PROFILES } from '../data/companyProfiles';
import { COPPER_COMPANY_PROFILES } from '../data/copperCompanies';

interface AboutModalProps {
  open: boolean;
  onClose: () => void;
}

export function AboutModal({ open, onClose }: AboutModalProps) {
  if (!open) return null;

  const goldWithOutput = GOLD_MINES.filter((m) => isPositive(m.outputTonnes)).length;
  const goldWithCost = GOLD_MINES.filter(hasCostSample).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#112e34]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="数据来源与方法说明"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto border-2 border-[var(--atlas-ink)] bg-[var(--atlas-paper)] text-[var(--atlas-text)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[var(--atlas-line)] bg-[var(--atlas-ink)] px-6 py-4 text-white">
          <div>
            <div className="font-mono-num text-[11px] text-[#dfbe85]">
              AU·ATLAS &amp; CU·ATLAS / 数据来源与方法边界
            </div>
            <h2 className="font-serif-editorial mt-1 text-lg font-bold">
              有色金属矿山与估值研究工作台说明
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[32px] border border-white/30 px-2.5 font-mono-num text-xs text-white hover:bg-white hover:text-[var(--atlas-ink)]"
          >
            关闭
          </button>
        </div>

        <div className="divide-y divide-[var(--atlas-line)] px-6 text-[13px] leading-relaxed">
          <div className="py-4">
            <h3 className="font-bold text-[var(--atlas-text)]">样本口径与实时统计</h3>
            <ul className="mt-2 space-y-1 text-xs text-[var(--atlas-muted)]">
              <li>
                黄金矿山库：共 {GOLD_MINES.length} 条记录（含在产、建设、勘探及历史矿区），其中具备正产量记录 {goldWithOutput} 条、具备成本样本 {goldWithCost} 条；覆盖 {COMPANY_PROFILES.length} 家公司主体（退市与非上市主体在估值横评中按规则隔离）。
              </li>
              <li>
                铜矿山库：共 {COPPER_MINES.length} 条记录，覆盖 {COPPER_COMPANY_PROFILES.length} 家公司主体。
              </li>
              <li>
                行情与价格代理：外盘黄金/铜基准取自公开免费期货代理（Yahoo `GC=F` / `HG=F`），非伦敦金现货（LBMA）或 LME 官方现货价；未接入独立境内沪铜报价时不自动反推盈亏。
              </li>
              <li>
                估值方法：隐含长期金属价采用稳态年金现金流反推，按自产金属毛利占比分摊企业价值（毛利占比分摊估算，非严格分部 NAV SOTP）。相对基准偏离同时受产量、成本、寿命与业务分摊影响，不能直接换算为股价涨幅，不构成任何投资建议。
              </li>
            </ul>
          </div>

          <div className="py-4">
            <h3 className="font-bold text-[var(--atlas-text)]">公开核验参考入口</h3>
            <ul className="mt-2 space-y-1.5 text-xs">
              <li>
                <a
                  href="https://www.sse.com.cn/assortment/stock/list/info/announcement/index.shtml?productId=601028"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--atlas-focus)] underline"
                >
                  上海证券交易所 601028 公告索引（玉龙股份终止上市公告）↗
                </a>
              </li>
              <li>
                <a
                  href="https://www.zijinmining.com/upload/file/2025/04/25/82a3a18e2e544232ae7fbe2825fa9308.pdf#page=38"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--atlas-focus)] underline"
                >
                  紫金矿业 2024 年年度报告（印刷页 36，矿产金 72,938 千克）↗
                </a>
              </li>
              <li>
                <a
                  href="https://www.gold.org/sites/default/files/downloads/2018-11/2018-updated-guidance-note.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--atlas-focus)] underline"
                >
                  世界黄金协会 WGC AISC / AIC 核算指引（2018 修订版）↗
                </a>
              </li>
              <li>
                <a
                  href="https://crirsco.com/wp-content/uploads/2024/04/crirsco_template_v2.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--atlas-focus)] underline"
                >
                  CRIRSCO 矿产资源量与储量国际报告模板（v2）↗
                </a>
              </li>
              <li>
                <a
                  href="https://www.cmegroup.com/market-regulation/files/gold-futures-and-options-fact-card.pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--atlas-focus)] underline"
                >
                  CME COMEX 黄金期货合约规范说明（GC）↗
                </a>
              </li>
            </ul>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 py-3.5 text-xs text-[var(--atlas-muted)]">
            <a
              href="https://github.com/serendipity-0125/au-atlas"
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono-num font-semibold text-[var(--atlas-focus)] underline"
            >
              源代码：github.com/serendipity-0125/au-atlas
            </a>
            <span className="font-mono-num">
              底图署名：Esri, Maxar, USGS, NOAA · MapLibre GL
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
