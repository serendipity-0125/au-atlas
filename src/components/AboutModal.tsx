import { GOLD_MINES } from '../data/goldMines';
interface AboutModalProps {
  open: boolean;
  onClose: () => void;
}

export function AboutModal({ open, onClose }: AboutModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1A18]/45 p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl border border-[var(--ink-primary)] bg-[var(--bg-surface)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Masthead */}
        <div className="flex items-start justify-between border-b border-[var(--border-strong)] bg-[var(--bg-paper)] px-6 py-4">
          <div>
            <div className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)] uppercase">
              AU·ATLAS &amp; CU·ATLAS / RESEARCH TERMINAL SPECIFICATION
            </div>
            <h2 className="font-serif-editorial mt-1 text-lg font-bold text-[var(--ink-primary)]">
              侯锦炜 · 有色金属空间与定量投研终端
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
              Non-Ferrous Metals Research · Geospatial Asset Intelligence &amp; Buy-Side Valuation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="font-mono-num text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          >
            [×]
          </button>
        </div>

        {/* Body */}
        <div className="divide-y divide-[var(--border-hairline)] px-6 text-xs leading-relaxed text-[var(--ink-secondary)]">
          <div className="py-4">
            <h3 className="text-[11px] font-bold tracking-wide text-[var(--ink-primary)]">
              研究定位
            </h3>
            <p className="mt-1.5">
              本终端面向有色金属买方/卖方研究员与矿业投资者，将全球及中国上市黄金（Au）与铜（Cu）矿企的
              <strong className="font-semibold text-[var(--ink-primary)]">
                矿山空间分布、成矿省地质边界、分部毛利纯度剥离（SOTP 隐含金属价格反推）、动态累计成本曲线（C1 / AISC）、矿山级边际供给冲击瀑布图与冶炼加工费博弈沙盘
              </strong>
              统一整合在同一机构级编辑式研究终端中。
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 py-4 sm:grid-cols-2">
            <div>
              <div className="font-mono-num text-[10.5px] font-bold tracking-wide text-[var(--mineral-gold)]">
                01 / AU·ATLAS 黄金板块
              </div>
              <ul className="mt-2 space-y-1 text-[11.5px] text-[var(--ink-secondary)]">
                <li>{GOLD_MINES.length} 条金矿与矿权记录 + 9 大成矿省图层</li>
                <li>39 家中外金企库 + SOTP 隐含金价四象限矩阵</li>
                <li>20 家 A/H 金企季报前瞻、克金净利与吨金市值选股器</li>
                <li>22 项边际供给冲击瀑布图 + 6 幅产业链全解图</li>
              </ul>
            </div>

            <div>
              <div className="font-mono-num text-[10.5px] font-bold tracking-wide text-[var(--copper-green)]">
                02 / CU·ATLAS 铜矿板块
              </div>
              <ul className="mt-2 space-y-1 text-[11.5px] text-[var(--ink-secondary)]">
                <li>65 座境内外主力铜矿 + 6 大斑岩/层控铜带图层</li>
                <li>28 家中外铜企库 + SOTP 隐含铜价与动态 C1 曲线</li>
                <li>24 项供给黑天鹅台账 + 火法 TC/RC 与硫酸利润沙盘</li>
              </ul>
            </div>
          </div>

          <div className="py-3.5 text-[10.5px] text-[var(--ink-muted)]">
            金矿图层覆盖在产、建设、勘探及历史矿区，部分坐标为矿区附近示意点。单矿数据缺失以 — 表示，产量加权成本仅覆盖同时具备产量和成本的样本。市值与商品基准报价由每日自动化数据管线同步更新，仅供学术与投研方法论交流，不构成任何投资建议。
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-[11px]">
            <div className="flex items-center gap-4">
              <a
                href="https://github.com/serendipity-0125/au-atlas"
                target="_blank"
                rel="noreferrer"
                className="font-mono-num font-semibold text-[var(--ink-primary)] underline underline-offset-4 hover:text-[var(--mineral-gold)]"
              >
                GitHub: serendipity-0125/au-atlas
              </a>
              <a
                href="mailto:2063377288@qq.com"
                className="font-semibold text-[var(--ink-primary)] underline underline-offset-4 hover:text-[var(--mineral-gold)]"
              >
                邮件联系
              </a>
            </div>
            <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
              WGS84 · MapLibre GL · Automated Daily Sync
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
