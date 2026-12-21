import type {
  CostTier,
  GoldMine,
  JurisdictionRisk,
  MarketSegment,
  MiningMethod,
  Region,
} from '../types/mine';
import {
  COMPANY_GROUPS,
  getCostTier,
  getCostTierColor,
  getMethodLabel,
  isFlagshipMine,
  getMineStatusColor,
  getRegionLabel,
} from '../data/goldMines';

import { MineFilters, type MineFilterProps } from './MineFilters';

export type SortKey = 'output' | 'aisc' | 'reserves';

interface SidebarProps extends MineFilterProps {
  mines: GoldMine[];
  selectedMineId: string | null;
  collapsed: boolean;
  searchQuery: string;
  selectedSegment: MarketSegment | 'ALL';
  selectedCompany: string;
  selectedRegion: Region | 'ALL';
  selectedMethod: MiningMethod | 'ALL';
  selectedCostTier: CostTier | 'ALL';
  selectedRisk: JurisdictionRisk | 'ALL';
  sortBy: SortKey;
  onToggleCollapse: () => void;
  onSearchChange: (q: string) => void;
  onSegmentChange: (s: MarketSegment | 'ALL') => void;
  onCompanyChange: (c: string) => void;
  onRegionChange: (r: Region | 'ALL') => void;
  onMethodChange: (m: MiningMethod | 'ALL') => void;
  onCostTierChange: (c: CostTier | 'ALL') => void;
  onRiskChange: (r: JurisdictionRisk | 'ALL') => void;
  onSortChange: (s: SortKey) => void;
  onResetFilters: () => void;
  onSelectMine: (mine: GoldMine) => void;
}

const REGIONS: (Region | 'ALL')[] = [
  'ALL',
  'Asia-Pacific',
  'North America',
  'Africa',
  'Oceania',
  'Latin America',
  'Eurasia',
];

const METHODS: (MiningMethod | 'ALL')[] = ['ALL', 'Open Pit', 'Underground', 'Combined', 'Undisclosed'];

const COST_TIERS: { key: CostTier | 'ALL'; label: string }[] = [
  { key: 'ALL', label: 'AISC 全部' },
  { key: 'low', label: 'AISC <$1000' },
  { key: 'mid', label: 'AISC $1000–1300' },
  { key: 'unknown', label: 'AISC 未披露' },
  { key: 'high', label: 'AISC >$1300' },
];

export function Sidebar({
  mines,
  selectedMineId,
  collapsed,
  searchQuery,
  selectedSegment,
  selectedCompany,
  selectedRegion,
  selectedMethod,
  selectedCostTier,
  selectedRisk,
  sortBy,
  onToggleCollapse,
  onSearchChange,
  onSegmentChange,
  onCompanyChange,
  onRegionChange,
  onMethodChange,
  onCostTierChange,
  onRiskChange,
  onSortChange,
  onResetFilters,
  onSelectMine,
  ...mineFilters
}: SidebarProps) {
  const hasActiveFilter =
    mineFilters.onlyFlagship || mineFilters.selectedStatus !== 'ALL' ||
    searchQuery.trim() !== '' ||
    selectedSegment !== 'ALL' ||
    selectedCompany !== 'ALL' ||
    selectedRegion !== 'ALL' ||
    selectedMethod !== 'ALL' ||
    selectedCostTier !== 'ALL' ||
    selectedRisk !== 'ALL';

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onToggleCollapse}
        className="fixed top-[60px] left-3 z-20 border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-num text-[11px] font-semibold text-[var(--ink-primary)] transition hover:border-[var(--ink-primary)]"
      >
        + 矿山索引 ({mines.length})
      </button>
    );
  }

  return (
    <aside className="absolute top-0 bottom-0 left-0 z-20 flex w-[288px] max-w-[85vw] flex-col border-r border-[var(--border-strong)] bg-[var(--bg-surface)]">
      {/* Compact Terminal Filter Header */}
      <div className="space-y-2 border-b border-[var(--border-strong)] bg-[var(--bg-paper)] px-3 py-2.5">
        {/* Segment Tabs + Collapse */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-1.5 text-[11px]">
          <div className="flex items-center gap-3">
            {[
              { key: 'ALL' as const, label: '全部' },
              { key: 'CN_LISTED' as const, label: '中资上市' },
              { key: 'GLOBAL_LISTED' as const, label: '海外上市' },
            ].map((seg) => {
              const active = selectedSegment === seg.key;
              return (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() => onSegmentChange(seg.key)}
                  className={`pb-0.5 transition ${
                    active
                      ? 'border-b-[1.5px] border-[var(--ink-primary)] font-semibold text-[var(--ink-primary)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {seg.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {hasActiveFilter && (
              <button
                type="button"
                onClick={onResetFilters}
                className="text-[10px] font-medium text-[var(--mineral-gold)] hover:underline"
              >
                重置
              </button>
            )}
            <button
              type="button"
              onClick={onToggleCollapse}
              className="font-mono-num text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              title="收起索引"
            >
              [−]
            </button>
          </div>
        </div>

        {/* Search Input */}
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="检索矿山 / 上市公司 / 代码..."
          className="w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-[var(--ink-primary)] placeholder-[var(--ink-faint)] outline-none transition focus:border-[var(--ink-primary)]"
        />

        {/* Compact 2x2 Filter Selects */}
        <div className="grid grid-cols-2 gap-1.5">
          <select
            value={selectedCompany}
            onChange={(e) => onCompanyChange(e.target.value)}
            className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-1 text-[10.5px] font-medium text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
          >
            <option value="ALL">全部矿企 ({COMPANY_GROUPS.length})</option>
            {COMPANY_GROUPS.map((group) => (
              <option key={group} value={group}>
                {group}
              </option>
            ))}
          </select>

          <select
            value={selectedRisk}
            onChange={(e) => onRiskChange(e.target.value as JurisdictionRisk | 'ALL')}
            className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-1 text-[10.5px] text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
          >
            <option value="ALL">法域: 全部</option>
            <option value="Tier-1">Tier-1 低风险</option>
            <option value="Tier-2">Tier-2 中等</option>
            <option value="Tier-3">Tier-3 高风险</option>
          </select>

          <select
            value={selectedMethod}
            onChange={(e) => onMethodChange(e.target.value as MiningMethod | 'ALL')}
            className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-1 text-[10.5px] text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m === 'ALL' ? '方式: 全部' : getMethodLabel(m)}
              </option>
            ))}
          </select>

          <select
            value={selectedCostTier}
            onChange={(e) => onCostTierChange(e.target.value as CostTier | 'ALL')}
            className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-1 text-[10.5px] text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
          >
            {COST_TIERS.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <MineFilters {...mineFilters} />

        {/* Region Inline Filter */}
        <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10.5px]">
          {REGIONS.map((region) => {
            const active = selectedRegion === region;
            return (
              <button
                key={region}
                type="button"
                onClick={() => onRegionChange(region)}
                className={
                  active
                    ? 'font-semibold text-[var(--ink-primary)] underline underline-offset-3'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }
              >
                {region === 'ALL' ? '全球' : getRegionLabel(region)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bloomberg-style Sticky Terminal Table Header */}
      <div className="grid grid-cols-[1fr_52px_54px] items-center border-b border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[10px] font-semibold text-[var(--ink-secondary)]">
        <span>矿山 / 状态 ({mines.length})</span>
        <button
          type="button"
          onClick={() => onSortChange(sortBy === 'output' ? 'reserves' : 'output')}
          className={`text-right transition hover:text-[var(--ink-primary)] ${
            sortBy === 'output' || sortBy === 'reserves'
              ? 'text-[var(--ink-primary)] underline underline-offset-2'
              : ''
          }`}
          title="点击切换按年产/储量排序"
        >
          {sortBy === 'reserves' ? '储量(t)' : '年产(t)'}
        </button>
        <button
          type="button"
          onClick={() => onSortChange('aisc')}
          className={`text-right transition hover:text-[var(--ink-primary)] ${
            sortBy === 'aisc'
              ? 'text-[var(--ink-primary)] underline underline-offset-2'
              : ''
          }`}
          title="点击按 AISC 升序排列"
        >
          AISC
        </button>
      </div>

      {/* High-Density Financial Terminal Rows */}
      <div className="flex-1 divide-y divide-[var(--border-hairline)] overflow-y-auto">
        {mines.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-[11px] text-[var(--ink-muted)]">无匹配矿山记录</p>
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-2.5 border border-[var(--ink-primary)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-primary)] hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
            >
              清空筛选
            </button>
          </div>
        ) : (
          mines.map((mine, idx) => {
            const isSelected = mine.id === selectedMineId;
            const tierColor = getCostTierColor(getCostTier(mine.aiscUsdPerOz));

            return (
              <button
                key={mine.id}
                type="button"
                onClick={() => onSelectMine(mine)}
                className={`group relative grid w-full grid-cols-[1fr_52px_54px] items-center gap-1 px-3 py-1.5 text-left transition ${
                  isSelected
                    ? 'bg-[var(--bg-active)]'
                    : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-paper)]'
                }`}
              >
                {/* Crisp 2px semantic bar on left edge */}
                <span
                  className="absolute top-0 bottom-0 left-0 w-[2px]"
                  style={{
                    backgroundColor: isSelected ? '#1A1A18' : tierColor,
                    opacity: isSelected ? 1 : 0.65,
                  }}
                />

                <div className="min-w-0 pr-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono-num text-[9.5px] text-[var(--ink-faint)]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="truncate text-[11.5px] font-semibold text-[var(--ink-primary)] group-hover:text-[var(--mineral-gold)]">
                      {mine.nameCn}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-0.5 pl-4 text-[10px] whitespace-nowrap text-[var(--ink-muted)]">
                    <span className="truncate">{mine.companyGroup}{mine.groupOnly && '（集团）'}</span> ·{' '}
                    <span style={{ color: getMineStatusColor(mine.status) }}>{mine.status}</span>
                    {isFlagshipMine(mine) && ' · 主力'}
                  </div>
                </div>

                <div className="text-right font-mono-num text-[11px] font-semibold text-[var(--ink-primary)]">
                  {sortBy === 'reserves'
                    ? mine.reservesTonnes?.toLocaleString() ?? '—'
                    : mine.outputTonnes === null ? '—' : mine.outputTonnes.toFixed(mine.outputTonnes < 0.1 ? 2 : 1)}
                </div>

                <div
                  className="text-right font-mono-num text-[10.5px] font-semibold"
                  style={{ color: tierColor }}
                >
                  {mine.aiscUsdPerOz == null ? '—' : `$${mine.aiscUsdPerOz}`}
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
