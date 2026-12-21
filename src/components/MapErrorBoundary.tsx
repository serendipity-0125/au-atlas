import { Component, type ErrorInfo, type ReactNode } from 'react';

export function detectWebGLSupport(): { supported: boolean; reason: string | null } {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { supported: false, reason: '非浏览器运行环境' };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl2 = canvas.getContext('webgl2');
    const gl1 =
      gl2 ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    if (!gl1) {
      return {
        supported: false,
        reason: '当前浏览器或设备未启用 WebGL 渲染上下文',
      };
    }
    return { supported: true, reason: null };
  } catch (err) {
    return {
      supported: false,
      reason: err instanceof Error ? err.message : 'WebGL 检测异常',
    };
  }
}

export function MapFallbackNotice({
  detail,
  onRetry,
  onOpenValuation,
}: {
  detail?: string | null;
  onRetry?: () => void;
  onOpenValuation?: () => void;
}) {
  return (
    <div
      role="status"
      className="flex h-full w-full items-center justify-center bg-[var(--atlas-paper)] p-6"
    >
      <div className="max-w-md border border-[var(--atlas-line)] border-t-2 border-t-[var(--atlas-ink)] bg-[var(--bg-surface)] p-5 text-left">
        <div className="font-mono-num text-[11px] font-semibold text-[var(--atlas-exception)]">
          地图画布降级模式
        </div>
        <h2 className="font-serif-editorial mt-1 text-lg font-bold text-[var(--atlas-text)]">
          此设备暂时无法显示地图，可继续查阅矿山列表
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-[var(--atlas-muted)]">
          左侧矿山筛选、公司名单、矿山基本面详情与估值比较功能不受影响，均可正常使用。
        </p>
        {detail && (
          <p className="mt-2 border-l-2 border-[var(--atlas-line)] pl-2.5 font-mono-num text-[11px] text-[var(--atlas-muted)]">
            诊断信息：{detail}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[36px] border border-[var(--atlas-ink)] bg-[var(--atlas-ink)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--atlas-focus)]"
            >
              重试地图
            </button>
          )}
          {onOpenValuation && (
            <button
              type="button"
              onClick={onOpenValuation}
              className="min-h-[36px] border border-[var(--atlas-line)] bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--atlas-text)] transition hover:border-[var(--atlas-ink)]"
            >
              返回公司比较
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface MapErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string | number;
  onOpenValuation?: () => void;
}

interface MapErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
  retryCount: number;
}

export class MapErrorBoundary extends Component<
  MapErrorBoundaryProps,
  MapErrorBoundaryState
> {
  state: MapErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
    retryCount: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<MapErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || '地图组件渲染异常',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('[AU·ATLAS] Map canvas isolated error:', error, info.componentStack);
  }

  componentDidUpdate(prevProps: MapErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: null });
    }
  }

  handleRetry = () => {
    this.setState((prev) => ({
      hasError: false,
      errorMessage: null,
      retryCount: prev.retryCount + 1,
    }));
  };

  render() {
    if (this.state.hasError) {
      return (
        <MapFallbackNotice
          detail={this.state.errorMessage}
          onRetry={this.handleRetry}
          onOpenValuation={this.props.onOpenValuation}
        />
      );
    }
    return <div key={this.state.retryCount} className="h-full w-full">{this.props.children}</div>;
  }
}
