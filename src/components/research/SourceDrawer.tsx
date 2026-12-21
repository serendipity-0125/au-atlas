import { useEffect, useRef, useState } from 'react';
import type { EvidenceRecord, ReviewStatus } from '../../data/evidenceLayer';

export interface SourceDrawerPayload {
  title: string;
  subtitle?: string;
  rawValue: string;
  rawUnit?: string;
  normalizedValue: string;
  formula?: string;
  inputsSummary?: string;
  period?: string;
  disclosedAt?: string | null;
  effectiveAt?: string | null;
  sourceDocument: string;
  pageOrTable?: string;
  url?: string | null;
  reviewStatus: ReviewStatus;
  method?: string;
  notes?: string;
}

const REVIEW_LABEL: Record<ReviewStatus, string> = {
  verified_filing: '已核对公开原件',
  cross_checked: '已交叉核对（口径说明见下）',
  pending_review: '待核公开原件',
  model_assumption: '模型研究假设',
};

export function evidenceToSourcePayload(rec: EvidenceRecord): SourceDrawerPayload {
  return {
    title: `${rec.entityKey} · ${rec.metricLabelCn}`,
    subtitle: rec.period,
    rawValue: rec.rawValue,
    rawUnit: rec.rawUnit,
    normalizedValue: `${rec.normalizedValue} ${rec.normalizedUnit}`,
    period: rec.period,
    disclosedAt: rec.disclosedAt,
    effectiveAt: rec.effectiveAt,
    sourceDocument: rec.sourceDocument,
    pageOrTable: rec.pageOrTable,
    url: rec.url,
    reviewStatus: rec.reviewStatus,
    method: rec.method,
    notes: rec.notes,
  };
}

interface SourceDrawerProps {
  payload: SourceDrawerPayload | null;
  onClose: () => void;
}

export function SourceDrawer({ payload, onClose }: SourceDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyFallbackText, setCopyFallbackText] = useState<string | null>(null);

  useEffect(() => {
    if (!payload) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();
    setCopied(false);
    setCopyFallbackText(null);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [payload, onClose]);

  if (!payload) return null;

  const citationText = [
    `${payload.title}`,
    `标准化值：${payload.normalizedValue}`,
    `原始披露：${payload.rawValue}${payload.rawUnit ? ` ${payload.rawUnit}` : ''}`,
    payload.formula ? `计算公式：${payload.formula}` : null,
    `来源：${payload.sourceDocument}${payload.pageOrTable ? `（${payload.pageOrTable}）` : ''}`,
    `复核状态：${REVIEW_LABEL[payload.reviewStatus]}`,
    payload.url ? `链接：${payload.url}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(citationText);
      setCopied(true);
      setCopyFallbackText(null);
    } catch {
      setCopyFallbackText(citationText);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#112e34]/35"
      role="dialog"
      aria-modal="true"
      aria-label="数据来源与公式审计抽屉"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-[460px] flex-col border-l-2 border-[var(--atlas-ink)] bg-[var(--atlas-paper)] text-[var(--atlas-text)]">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--atlas-line)] bg-[var(--atlas-ink)] px-5 py-4 text-white">
          <div className="min-w-0">
            <div className="font-mono-num text-[11px] text-[#dfbe85]">
              来源审计 / {REVIEW_LABEL[payload.reviewStatus]}
            </div>
            <h2 className="font-serif-editorial mt-1 text-lg leading-snug font-bold">
              {payload.title}
            </h2>
            {payload.subtitle && (
              <div className="mt-0.5 text-xs text-white/75">{payload.subtitle}</div>
            )}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] border border-white/30 px-2.5 py-1 font-mono-num text-xs text-white transition hover:bg-white hover:text-[var(--atlas-ink)]"
            aria-label="关闭来源抽屉"
          >
            Esc
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-[13px]">
          <dl className="divide-y divide-[var(--atlas-line)] border-y border-[var(--atlas-line)] bg-white px-3.5">
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-[var(--atlas-muted)]">标准化展示值</dt>
              <dd className="text-right font-mono-num font-bold text-[var(--atlas-text)]">
                {payload.normalizedValue}
              </dd>
            </div>
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-[var(--atlas-muted)]">原文值与原单位</dt>
              <dd className="text-right font-mono-num text-[var(--atlas-text)]">
                {payload.rawValue}
                {payload.rawUnit ? ` ${payload.rawUnit}` : ''}
              </dd>
            </div>
            {payload.period && (
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-[var(--atlas-muted)]">适用期间</dt>
                <dd className="text-right text-[var(--atlas-text)]">{payload.period}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-[var(--atlas-muted)]">披露日 / 生效日</dt>
              <dd className="text-right font-mono-num text-[var(--atlas-text)]">
                {payload.disclosedAt ?? '待核'} / {payload.effectiveAt ?? '待核'}
              </dd>
            </div>
            <div className="flex justify-between gap-3 py-2.5">
              <dt className="text-[var(--atlas-muted)]">复核状态</dt>
              <dd className="text-right font-semibold text-[var(--atlas-focus)]">
                {REVIEW_LABEL[payload.reviewStatus]}
              </dd>
            </div>
          </dl>

          {payload.formula && (
            <div className="border-t border-[var(--atlas-line)] pt-3">
              <div className="text-xs font-semibold text-[var(--atlas-text)]">计算公式与代入</div>
              <div className="mt-1.5 border border-[var(--atlas-line)] bg-white p-2.5 font-mono-num text-xs text-[var(--atlas-text)]">
                {payload.formula}
              </div>
              {payload.inputsSummary && (
                <div className="mt-1.5 font-mono-num text-xs text-[var(--atlas-muted)]">
                  代入项：{payload.inputsSummary}
                </div>
              )}
            </div>
          )}

          <div className="border-t border-[var(--atlas-line)] pt-3">
            <div className="text-xs font-semibold text-[var(--atlas-text)]">来源文献与定位</div>
            <div className="mt-1 text-[13px] text-[var(--atlas-text)]">
              {payload.sourceDocument}
            </div>
            {payload.pageOrTable && (
              <div className="mt-0.5 text-xs text-[var(--atlas-muted)]">
                页码或表名：{payload.pageOrTable}
              </div>
            )}
          </div>

          {payload.method && (
            <div className="border-l-2 border-[#aa663d] bg-[#efe8dc] px-3 py-2.5 text-xs leading-relaxed text-[#76402e]">
              {payload.method}
            </div>
          )}

          {payload.notes && (
            <div className="text-xs leading-relaxed text-[var(--atlas-muted)]">
              备注：{payload.notes}
            </div>
          )}

          {copyFallbackText && (
            <div className="space-y-1">
              <div className="text-xs text-[var(--atlas-exception)]">
                浏览器剪贴板受限，请手动全选下方引用文本复制：
              </div>
              <textarea
                readOnly
                rows={5}
                value={copyFallbackText}
                className="w-full border border-[var(--atlas-line)] bg-white p-2 font-mono-num text-xs"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--atlas-line)] bg-white px-5 py-3">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[38px] border border-[var(--atlas-line)] px-3 py-1.5 text-xs font-semibold text-[var(--atlas-text)] transition hover:border-[var(--atlas-ink)] hover:bg-[var(--atlas-ink)] hover:text-white"
          >
            {copied ? '已复制带出处文本' : '复制带出处单元格'}
          </button>

          {payload.url && (
            <a
              href={payload.url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] inline-flex items-center border border-[var(--atlas-focus)] bg-[var(--atlas-focus)] px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
            >
              打开原始披露链接 ↗
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
