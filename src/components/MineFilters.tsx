import { MINE_STATUSES } from '../data/goldMines';
import type { MineStatusFilter } from '../types/mine';

export interface MineFilterProps {
  onlyFlagship: boolean;
  selectedStatus: MineStatusFilter;
  onFlagshipChange: (value: boolean) => void;
  onStatusChange: (value: MineStatusFilter) => void;
}

export function MineFilters({
  onlyFlagship, selectedStatus, onFlagshipChange, onStatusChange,
}: MineFilterProps) {
  return (
    <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--ink-secondary)]">
      <button
        type="button"
        aria-pressed={onlyFlagship}
        onClick={() => onFlagshipChange(!onlyFlagship)}
        className="shrink-0 border border-[var(--border-strong)] px-1.5 py-1 font-medium hover:border-[var(--ink-primary)] aria-pressed:bg-[var(--ink-primary)] aria-pressed:text-[var(--bg-surface)]"
      >
        仅看主力矿山
      </button>
      <label className="flex min-w-0 flex-1 items-center gap-1 whitespace-nowrap">
        矿山状态
        <select
          value={selectedStatus}
          onChange={(event) => onStatusChange(event.target.value as MineStatusFilter)}
          className="w-32 min-w-0 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1 py-1 text-[var(--ink-primary)]"
        >
          <option value="ALL">全部状态</option>
          <optgroup label="快速分组">
            <option value="GROUP_OPERATING">正在开采 (在产/扩建/复产)</option>
            <option value="GROUP_DEVELOPMENT">建设与规划 (建设/可研)</option>
            <option value="GROUP_EXPLORATION">勘探 / 探矿权</option>
            <option value="GROUP_INACTIVE">停产维护 / 已闭矿过期</option>
          </optgroup>
          <optgroup label="具体状态">
            {MINE_STATUSES.map((status) => <option key={status}>{status}</option>)}
          </optgroup>
        </select>
      </label>
    </div>
  );
}
