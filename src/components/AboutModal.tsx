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
              AU·ATLAS / RESEARCH TERMINAL SPECIFICATION
            </div>
            <h2 className="font-serif-editorial mt-1 text-lg font-bold text-[var(--ink-primary)]">
              侯锦炜 · 有色金属研究主页
            </h2>
            <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
              Non-Ferrous Metals Research · Quantitative &amp; Geospatial Commodity Intelligence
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
              AU·ATLAS 面向矿业分析师、机构投资者与大宗商品研究人员，将全球主要上市黄金矿企的
              <strong className="font-semibold text-[var(--ink-primary)]">
                空间分布、证实储量、累计产量 AISC 成本曲线、历史供给扰动与金价敏感性测算
              </strong>
              整合在同一地理研究终端中，弥补传统行情软件缺乏空间资产视角与开源研究框架的空白。
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 py-4 sm:grid-cols-2">
            <div>
              <div className="font-mono-num text-[10.5px] font-bold tracking-wide text-[var(--ink-primary)]">
                01 / 研究聚焦
              </div>
              <ul className="mt-2 space-y-1 text-[11.5px] text-[var(--ink-secondary)]">
                <li>贵金属与基本金属基本面与供给扰动追踪</li>
                <li>全球矿企成本曲线（C1 / AISC）与盈利弹性建模</li>
                <li>量化因子回测与开源矿业地理数据工具开发</li>
              </ul>
            </div>

            <div>
              <div className="font-mono-num text-[10.5px] font-bold tracking-wide text-[var(--ink-primary)]">
                02 / 专题图层与版本规划
              </div>
              <ul className="mt-2 space-y-1 text-[11.5px] text-[var(--ink-secondary)]">
                <li>[v1.2] 全球及 A/H 股主要上市金企完整矿山图谱</li>
                <li>[预留] 全球成矿带地质构造与精矿贸易流专题层</li>
                <li>[规划] 全球核心铜矿带、锂矿与矿企估值横评</li>
              </ul>
            </div>
          </div>

          <div className="py-3.5 text-[10.5px] text-[var(--ink-muted)]">
            数据口径说明：本站所有矿山坐标、年产量（100% 口径及权益口径）、证实储量（P&amp;P Reserves）、AISC 及历史事件均整理自上市公司公开年报、季报与 NI 43-101 / JORC 公开报告。历史产量 2020–2023 为实际值 (A)，2024E 为估算/指引值 (E)，不构成任何投资建议。
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-[11px]">
            <div className="flex items-center gap-4">
              <a
                href="https://github.com/serendipity-0125"
                target="_blank"
                rel="noreferrer"
                className="font-mono-num font-semibold text-[var(--ink-primary)] underline underline-offset-4 hover:text-[var(--mineral-gold)]"
              >
                GitHub: serendipity-0125
              </a>
              <a
                href="mailto:2063377288@qq.com"
                className="font-semibold text-[var(--ink-primary)] underline underline-offset-4 hover:text-[var(--mineral-gold)]"
              >
                邮件联系
              </a>
            </div>
            <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
              WGS84 · MapLibre GL · React
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
