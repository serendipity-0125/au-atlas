import { useEffect, useMemo, useState } from 'react';
import type { BusinessModelType } from '../types/company';
import { MineFilters } from './MineFilters';
import { getMineStatusColor, isFlagshipMine, matchesMineStatusFilter } from '../data/goldMines';
import type { GoldMine, MineStatusFilter } from '../types/mine';
import {
  buildCompanyAggregates,
  BUSINESS_MODEL_OPTIONS,
  getMarketCategoryLabel,
} from '../data/companyProfiles';
import { resolveSecurityMaster } from '../data/securityMaster';
import {
  getCompanyEvidenceList,
  getCompanyOwnershipRecords,
} from '../data/evidenceLayer';

interface CompanyDirectoryPageProps {
  initialCompanyGroup?: string | null;
  onSelectMineOnMap: (mine: GoldMine) => void;
  onFilterCompanyOnMap: (companyGroup: string) => void;
}

type MarketFilter = 'ALL' | 'CN_A_AH' | 'CN_HK' | 'OVERSEAS_ALL';
type CompanySortKey = 'minedGold' | 'reserves' | 'resources' | 'purity' | 'aisc';

export function CompanyDirectoryPage({
  initialCompanyGroup,
  onSelectMineOnMap,
  onFilterCompanyOnMap,
}: CompanyDirectoryPageProps) {
  const allCompanies = useMemo(() => buildCompanyAggregates(), []);

  const [onlyFlagship, setOnlyFlagship] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<MineStatusFilter>('ALL');
  const [marketFilter, setMarketFilter] = useState<MarketFilter>('ALL');
  const [businessFilter, setBusinessFilter] = useState<BusinessModelType | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<CompanySortKey>('minedGold');
  const [selectedGroup, setSelectedGroup] = useState<string>(
    initialCompanyGroup ?? '紫金矿业'
  );

  useEffect(() => {
    if (initialCompanyGroup) {
      setSelectedGroup(initialCompanyGroup);
    }
  }, [initialCompanyGroup]);

  const filteredCompanies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allCompanies.filter(({ profile }) => {
      if (marketFilter === 'CN_A_AH') {
        if (
          profile.marketCategory !== 'A_SHARE' &&
          profile.marketCategory !== 'AH_DUAL'
        ) {
          return false;
        }
      } else if (marketFilter === 'CN_HK') {
        if (profile.marketCategory !== 'HK_SHARE') return false;
      } else if (marketFilter === 'OVERSEAS_ALL') {
        if (
          profile.marketCategory !== 'OVERSEAS' &&
          profile.marketCategory !== 'STATE_UNLISTED'
        ) {
          return false;
        }
      }

      if (businessFilter !== 'ALL' && profile.businessModel !== businessFilter) {
        return false;
      }

      if (q) {
        const pipelineNames = profile.pipeline.map((p) => p.projectName).join(' ');
        const hay = `${profile.companyGroup} ${profile.fullNameCn} ${profile.fullNameEn} ${profile.listings.join(' ')} ${profile.headquarters} ${profile.ownershipType} ${pipelineNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      const pa = a.profile;
      const pb = b.profile;
      if (sortBy === 'minedGold') {
        return (
          pb.annualReportGold.corpMinedGoldTonnes -
          pa.annualReportGold.corpMinedGoldTonnes
        );
      }
      if (sortBy === 'reserves') {
        return (
          pb.annualReportGold.totalReservesTonnes -
          pa.annualReportGold.totalReservesTonnes
        );
      }
      if (sortBy === 'resources') {
        return (
          pb.annualReportGold.totalResourcesTonnes -
          pa.annualReportGold.totalResourcesTonnes
        );
      }
      if (sortBy === 'purity') {
        return pb.grossProfitMix.minedGoldPct - pa.grossProfitMix.minedGoldPct;
      }
      return pa.annualReportGold.corpAiscUsdOz - pb.annualReportGold.corpAiscUsdOz;
    });
  }, [allCompanies, marketFilter, businessFilter, searchQuery, sortBy]);

  const activeCompany = useMemo(() => {
    return (
      allCompanies.find((c) => c.profile.companyGroup === selectedGroup) ??
      filteredCompanies[0] ??
      allCompanies[0]
    );
  }, [allCompanies, filteredCompanies, selectedGroup]);

  // Aggregate summary across currently filtered companies
  const totalCorpMined = filteredCompanies.reduce(
    (acc, c) => acc + c.profile.annualReportGold.corpMinedGoldTonnes,
    0
  );
  const totalCorpReserves = filteredCompanies.reduce(
    (acc, c) => acc + c.profile.annualReportGold.totalReservesTonnes,
    0
  );
  const totalCorpResources = filteredCompanies.reduce(
    (acc, c) => acc + c.profile.annualReportGold.totalResourcesTonnes,
    0
  );
  const totalPipelineProjects = filteredCompanies.reduce(
    (acc, c) => acc + c.profile.pipeline.length,
    0
  );

  const visibleMines = activeCompany.trackedMines.filter((mine) =>
    (!onlyFlagship || isFlagshipMine(mine)) && matchesMineStatusFilter(mine.status, selectedStatus)
  );
  const p = activeCompany.profile;
  const g = p.annualReportGold;
  const mix = p.grossProfitMix;
  const ownershipRecords = useMemo(
    () => getCompanyOwnershipRecords(p.companyGroup),
    [p.companyGroup]
  );
  const evidenceRecords = useMemo(
    () => getCompanyEvidenceList(p.companyGroup),
    [p.companyGroup]
  );

  const countA = allCompanies.filter(
    ({ profile }) =>
      profile.marketCategory === 'A_SHARE' || profile.marketCategory === 'AH_DUAL'
  ).length;
  const countHk = allCompanies.filter(
    ({ profile }) => profile.marketCategory === 'HK_SHARE'
  ).length;
  const countGlobal = allCompanies.filter(
    ({ profile }) =>
      profile.marketCategory === 'OVERSEAS' ||
      profile.marketCategory === 'STATE_UNLISTED'
  ).length;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] max-w-[1540px] flex-col bg-[var(--atlas-paper)] lg:flex-row">
      {/* ====================================================================
          LEFT PANE: High-Density Institutional Company Index Table
          ==================================================================== */}
      <div className="flex max-h-[55vh] w-full flex-col border-b border-[var(--atlas-line)] bg-[var(--bg-surface)] lg:max-h-[calc(100vh-92px)] lg:w-[46%] lg:border-r lg:border-b-0">
        {/* Filter & Summary Header */}
        <div className="space-y-2.5 border-b border-[var(--atlas-line)] bg-[var(--atlas-paper)] px-4 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h1 className="font-serif-editorial text-lg font-bold text-[var(--atlas-text)]">
                黄金矿企档案库 ({filteredCompanies.length}/{allCompanies.length})
              </h1>
            </div>
            <div className="font-mono-num text-[11px] text-[var(--atlas-muted)]">
              矿产金合计 <strong className="text-[var(--atlas-text)]">{totalCorpMined.toFixed(0)}t</strong> · 储量{' '}
              <strong>{totalCorpReserves.toLocaleString()}t</strong> · 资源量{' '}
              <strong>{totalCorpResources.toLocaleString()}t</strong> · 在建管线{' '}
              <strong>{totalPipelineProjects}项</strong>
            </div>
          </div>

          {/* Market Segment Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--atlas-line)] pt-2 text-[11.5px]">
            <div className="flex flex-wrap items-center gap-3.5">
              {(
                [
                  { key: 'ALL', label: `全部 (${allCompanies.length})` },
                  { key: 'CN_A_AH', label: `A股 / A+H (${countA})` },
                  { key: 'CN_HK', label: `港股 (${countHk})` },
                  { key: 'OVERSEAS_ALL', label: `海外及非上市 (${countGlobal})` },
                ] as const
              ).map((tab) => {
                const active = marketFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setMarketFilter(tab.key)}
                    className={`pb-0.5 transition ${
                      active
                        ? 'border-b-[1.5px] border-[var(--ink-primary)] font-bold text-[var(--ink-primary)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {(marketFilter !== 'ALL' || businessFilter !== 'ALL' || searchQuery !== '') && (
              <button
                type="button"
                onClick={() => {
                  setMarketFilter('ALL');
                  setBusinessFilter('ALL');
                  setSearchQuery('');
                }}
                className="text-[10.5px] font-medium text-[var(--mineral-gold)] hover:underline"
              >
                重置筛选
              </button>
            )}
          </div>

          {/* Search + Business Model Filter */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_150px]">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="检索公司、股票代码、总部或在建工程（如 海域 / 纱岭 / Twin Hills / Reko Diq）..."
              className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-[var(--ink-primary)] placeholder-[var(--ink-faint)] outline-none focus:border-[var(--ink-primary)]"
            />
            <select
              value={businessFilter}
              onChange={(e) =>
                setBusinessFilter(e.target.value as BusinessModelType | 'ALL')
              }
              className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--ink-primary)] outline-none focus:border-[var(--ink-primary)]"
            >
              {BUSINESS_MODEL_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Sticky Bloomberg-style Table Column Headers */}
        <div className="grid grid-cols-[1.3fr_92px_62px_68px_56px] items-center gap-1.5 border-b border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 py-1.5 text-[10px] font-semibold text-[var(--ink-secondary)]">
          <span>公司简称 / 主代码</span>
          <button
            type="button"
            onClick={() => setSortBy('purity')}
            className={`text-left transition hover:text-[var(--ink-primary)] ${
              sortBy === 'purity' ? 'text-[var(--ink-primary)] underline' : ''
            }`}
            title="点击按自产矿金毛利纯度排序"
          >
            毛利纯度结构
          </button>
          <button
            type="button"
            onClick={() => setSortBy('minedGold')}
            className={`text-right transition hover:text-[var(--ink-primary)] ${
              sortBy === 'minedGold' ? 'text-[var(--ink-primary)] underline' : ''
            }`}
            title="点击按年报矿产金产量排序"
          >
            矿产金(t)
          </button>
          <button
            type="button"
            onClick={() =>
              setSortBy(sortBy === 'reserves' ? 'resources' : 'reserves')
            }
            className={`text-right transition hover:text-[var(--ink-primary)] ${
              sortBy === 'reserves' || sortBy === 'resources'
                ? 'text-[var(--ink-primary)] underline'
                : ''
            }`}
            title="点击切换总证实储量 / 总资源量排序"
          >
            {sortBy === 'resources' ? '资源量(t)' : '总储量(t)'}
          </button>
          <button
            type="button"
            onClick={() => setSortBy('aisc')}
            className={`text-right transition hover:text-[var(--ink-primary)] ${
              sortBy === 'aisc' ? 'text-[var(--ink-primary)] underline' : ''
            }`}
            title="点击按公司 AISC 升序排序"
          >
            AISC
          </button>
        </div>

        {/* Scrollable Company Table Rows */}
        <div className="flex-1 divide-y divide-[var(--border-hairline)] overflow-y-auto">
          {filteredCompanies.map((item, idx) => {
            const cp = item.profile;
            const isSelected = cp.companyGroup === activeCompany.profile.companyGroup;

            return (
              <button
                key={cp.companyGroup}
                type="button"
                onClick={() => setSelectedGroup(cp.companyGroup)}
                className={`group relative grid w-full grid-cols-[1.3fr_92px_62px_68px_56px] items-center gap-1.5 px-4 py-2 text-left transition ${
                  isSelected
                    ? 'bg-[var(--bg-active)]'
                    : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-paper)]'
                }`}
              >
                {isSelected && (
                  <span className="absolute top-0 bottom-0 left-0 w-[2.5px] bg-[var(--ink-primary)]" />
                )}

                {/* Col 1: Name & Ticker */}
                <div className="min-w-0 pr-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono-num text-[9.5px] text-[var(--ink-faint)]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="truncate text-xs font-semibold text-[var(--ink-primary)] group-hover:text-[var(--mineral-gold)]">
                      {cp.companyGroup}
                    </span>
                    <span className="shrink-0 font-mono-num text-[9.5px] text-[var(--ink-muted)]">
                      {cp.primaryTicker}
                    </span>
                  </div>
                  <div className="truncate pl-4 text-[10px] text-[var(--ink-muted)]">
                    {cp.businessModel} · 收录 {item.trackedMines.length} 矿
                  </div>
                </div>

                {/* Col 2: Micro Stacked Gross Profit Purity Bar */}
                <div>
                  <div className="flex h-1.5 w-full overflow-hidden bg-[var(--bg-subtle)]">
                    <div
                      style={{
                        width: `${cp.grossProfitMix.minedGoldPct}%`,
                        backgroundColor: '#9A742B',
                      }}
                      title={`自产矿产金毛利 ${cp.grossProfitMix.minedGoldPct}%`}
                    />
                    <div
                      style={{
                        width: `${cp.grossProfitMix.otherMineralsPct}%`,
                        backgroundColor: '#2F6655',
                      }}
                      title={`其他有色矿产毛利 ${cp.grossProfitMix.otherMineralsPct}%`}
                    />
                    <div
                      style={{
                        width: `${cp.grossProfitMix.smeltingPct}%`,
                        backgroundColor: '#9E998E',
                      }}
                      title={`外购原料冶炼毛利 ${cp.grossProfitMix.smeltingPct}%`}
                    />
                  </div>
                  <div className="mt-0.5 font-mono-num text-[9.5px] text-[var(--ink-muted)]">
                    矿金 {cp.grossProfitMix.minedGoldPct}%
                  </div>
                </div>

                {/* Col 3: Annual Mined Gold */}
                <div className="text-right font-mono-num text-[11.5px] font-bold text-[var(--ink-primary)]">
                  {cp.annualReportGold.corpMinedGoldTonnes.toFixed(1)}
                </div>

                {/* Col 4: Reserves / Resources */}
                <div className="text-right font-mono-num text-[11px] text-[var(--ink-secondary)]">
                  {sortBy === 'resources'
                    ? cp.annualReportGold.totalResourcesTonnes.toLocaleString()
                    : cp.annualReportGold.totalReservesTonnes.toLocaleString()}
                </div>

                {/* Col 5: Corporate AISC */}
                <div
                  className="text-right font-mono-num text-[10.5px] font-semibold"
                  style={{
                    color:
                      cp.annualReportGold.corpAiscUsdOz < 1050
                        ? '#2F6655'
                        : cp.annualReportGold.corpAiscUsdOz <= 1350
                          ? '#9A742B'
                          : '#8F3A2F',
                  }}
                >
                  ${cp.annualReportGold.corpAiscUsdOz}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ====================================================================
          RIGHT PANE: Selected Company Full Editorial Fundamental Dossier
          ==================================================================== */}
      <div className="flex-1 overflow-y-auto bg-[var(--bg-surface)] px-6 py-5 lg:px-8">
        <div className="mx-auto max-w-[660px] divide-y divide-[var(--border-hairline)]">
          {/* 1. Editorial Masthead */}
          <header className="pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono-num text-[10.5px] font-semibold tracking-wider text-[var(--mineral-gold)]">
                {p.listings.join(' · ')}
              </span>
              <span className="text-[11px] text-[var(--ink-muted)]">
                {resolveSecurityMaster(p.companyGroup)?.state === 'delisted'
                  ? '已终止上市（历史档案）'
                  : getMarketCategoryLabel(p.marketCategory)}{' '}
                · {p.ownershipType} · 总部：{p.headquarters}
              </span>
            </div>
            {resolveSecurityMaster(p.companyGroup)?.state === 'delisted' && (
              <div className="mt-2 border-l-2 border-[var(--atlas-exception)] bg-[#efe8dc] px-3 py-2 text-xs text-[#76402e]">
                {resolveSecurityMaster(p.companyGroup)?.statusEvidence}
              </div>
            )}

            <div className="mt-1.5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-serif-editorial text-[22px] leading-tight font-bold text-[var(--ink-primary)]">
                  {p.fullNameCn}
                </h2>
                <p className="mt-0.5 font-mono-num text-[11px] text-[var(--ink-muted)]">
                  {p.fullNameEn}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onFilterCompanyOnMap(p.companyGroup)}
                className="border border-[var(--ink-primary)] bg-[var(--ink-primary)] px-3 py-1.5 text-[11px] font-semibold text-[var(--bg-surface)] transition hover:border-[var(--mineral-gold)] hover:bg-[var(--mineral-gold)]"
              >
                在地图中点亮旗下矿山 ({activeCompany.trackedMines.length})
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
              {p.overview}
            </p>
          </header>

          {/* 2. Three Asymmetric Core Resource & Production Anchors */}
          <section className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] py-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="pb-3 sm:pr-4 sm:pb-0">
              <div className="text-[10px] text-[var(--ink-muted)]">
                {g.minedGoldNote ? '公司库矿产金 · 待核' : '年报矿产金产量'} ({g.reportPeriod.split(' ')[0]})
              </div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="font-mono-num text-[22px] leading-none font-bold text-[var(--ink-primary)]">
                  {g.corpMinedGoldTonnes.toLocaleString(undefined, { maximumFractionDigits: 3 })}
                </span>
                <span className="text-xs text-[var(--ink-secondary)]">吨</span>
              </div>
              <div className="mt-1.5 text-[10.5px] text-[var(--ink-secondary)]">
                {g.minedGoldNote && <p className="mb-1 text-[var(--iron-rust)]">{g.minedGoldNote}</p>}
                {g.corpSmeltedGoldTonnes > 0 ? (
                  <span>
                    另含外购冶炼金{' '}
                    <strong className="font-mono-num">{g.corpSmeltedGoldTonnes}t</strong>
                  </span>
                ) : (
                  <span>100% 自产矿山金（零外购冶炼）</span>
                )}
              </div>
            </div>

            <div className="py-3 sm:px-4 sm:py-0">
              <div className="text-[10px] text-[var(--ink-muted)]">
                证实储量 (P&amp;P) / 总资源量
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="font-mono-num text-[22px] leading-none font-bold text-[var(--mineral-gold)]">
                  {g.totalReservesTonnes.toLocaleString()}
                </span>
                <span className="font-mono-num text-xs text-[var(--ink-muted)]">
                  / {g.totalResourcesTonnes.toLocaleString()} t
                </span>
              </div>
              <div className="mt-1.5 font-mono-num text-[10.5px] text-[var(--ink-secondary)]">
                标准：{g.standard}
              </div>
            </div>

            <div className="pt-3 sm:pt-0 sm:pl-4">
              <div className="text-[10px] text-[var(--ink-muted)]">
                黄金板块参考单位成本
              </div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="font-mono-num text-[22px] leading-none font-bold text-[var(--copper-green)]">
                  ${g.corpAiscUsdOz.toLocaleString()}
                </span>
                <span className="text-[11px] text-[var(--ink-muted)]">/oz AISC</span>
              </div>
              <div className="mt-1.5 font-mono-num text-[10.5px] text-[var(--ink-secondary)]">
                {g.domesticCostRmbG
                  ? `国内年报克金成本 ≈ ¥${g.domesticCostRmbG}/g`
                  : '国际标准 AISC 全维持成本披露'}
              </div>
            </div>
          </section>

          {/* 3. Gross Profit Purity Decomposition (Mining vs Other Metals vs Smelting) */}
          <section className="py-4">
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="text-[11.5px] font-bold tracking-wide text-[var(--ink-primary)]">
                业务纯度与毛利构成拆分（剥离低毛利冶炼流水干扰）
              </h3>
              <span className="text-[10.5px] font-medium text-[var(--ink-secondary)]">
                模式：{p.businessModel}
              </span>
            </div>

            {/* Crisp Segmented Stacked Bar */}
            <div className="flex h-3.5 w-full border border-[var(--ink-primary)]">
              {mix.minedGoldPct > 0 && (
                <div
                  style={{ width: `${mix.minedGoldPct}%`, backgroundColor: '#9A742B' }}
                />
              )}
              {mix.otherMineralsPct > 0 && (
                <div
                  style={{
                    width: `${mix.otherMineralsPct}%`,
                    backgroundColor: '#2F6655',
                  }}
                />
              )}
              {mix.smeltingPct > 0 && (
                <div
                  style={{ width: `${mix.smeltingPct}%`, backgroundColor: '#B9B0A0' }}
                />
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px]">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 bg-[#9A742B]" />
                <span>
                  自产矿产金 <strong className="font-mono-num">{mix.minedGoldPct}%</strong>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 bg-[#2F6655]" />
                <span>
                  伴生及其他有色矿产{' '}
                  <strong className="font-mono-num">{mix.otherMineralsPct}%</strong>
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 bg-[#B9B0A0]" />
                <span>
                  外购冶炼加工 <strong className="font-mono-num">{mix.smeltingPct}%</strong>
                </span>
              </span>
            </div>

            <p className="mt-1.5 text-[11px] text-[var(--ink-muted)]">
              结构说明：{mix.otherMineralsNote}。
            </p>
          </section>

          {/* 4. Tracked Flagship Mines Table & Reconciliation with Corporate Annual Report */}
          <section className="py-4">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[11.5px] font-bold tracking-wide text-[var(--ink-primary)]">
                图谱已收录旗下矿山明细（{visibleMines.length}/{activeCompany.trackedMines.length}）
              </h3>
              <MineFilters
                onlyFlagship={onlyFlagship}
                selectedStatus={selectedStatus}
                onFlagshipChange={setOnlyFlagship}
                onStatusChange={setSelectedStatus}
              />
              <span className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                已披露权益产金 {activeCompany.trackedEquityOutputTonnes > 0 ? `${activeCompany.trackedEquityOutputTonnes.toFixed(2)}t` : '—'} / 公司库矿产金{g.minedGoldNote && '（待核）'}{' '}
                {g.corpMinedGoldTonnes.toLocaleString(undefined, { maximumFractionDigits: 3 })}t
              </span>
            </div>

            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="border-y border-[var(--border-strong)] text-[10px] text-[var(--ink-muted)]">
                  <th className="py-1.5 text-left font-medium">矿山名称 / 所在国</th>
                  <th className="py-1.5 text-right font-medium">100%年产</th>
                  <th className="py-1.5 text-right font-medium">权益%</th>
                  <th className="py-1.5 text-right font-medium">权益年产</th>
                  <th className="py-1.5 text-right font-medium">储量(t)</th>
                  <th className="py-1.5 text-right font-medium">AISC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {!visibleMines.length && (
                  <tr><td colSpan={6} className="py-4 text-center text-[var(--ink-muted)]">无匹配矿山</td></tr>
                )}
                {visibleMines.map((mine) => {
                  const eqOut = mine.outputTonnes === null || mine.equityPct === null
                    ? null : mine.outputTonnes * mine.equityPct / 100;
                  return (
                    <tr
                      key={mine.id}
                      onClick={() => onSelectMineOnMap(mine)}
                      className="cursor-pointer transition hover:bg-[var(--bg-paper)]"
                    >
                      <td className="py-1.5">
                        <span className="font-semibold text-[var(--ink-primary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--mineral-gold)]">
                          {mine.nameCn}
                        </span>
                        <span className="ml-1.5 text-[10px] text-[var(--ink-muted)]">
                          {mine.countryCn}{mine.groupOnly && ' · 集团/托管'} · <span style={{ color: getMineStatusColor(mine.status) }}>{mine.status}</span>
                          {isFlagshipMine(mine) && ' · 主力'}
                        </span>
                      </td>
                      <td className="py-1.5 text-right font-mono-num text-[var(--ink-secondary)]">
                        {mine.outputTonnes === null ? '—' : `${mine.outputTonnes.toFixed(2)}t`}
                      </td>
                      <td className="py-1.5 text-right font-mono-num text-[var(--ink-muted)]">
                        {mine.equityPct === null ? '—' : `${mine.equityPct}%`}
                      </td>
                      <td className="py-1.5 text-right font-mono-num font-semibold text-[var(--mineral-gold)]">
                        {eqOut === null ? '—' : `${eqOut.toFixed(2)}t`}
                      </td>
                      <td className="py-1.5 text-right font-mono-num text-[var(--ink-secondary)]">
                        {mine.reservesTonnes?.toLocaleString() ?? '—'}
                      </td>
                      <td className="py-1.5 text-right font-mono-num font-semibold text-[var(--ink-primary)]">
                        {mine.aiscUsdPerOz === null ? '—' : `$${mine.aiscUsdPerOz}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="mt-2 text-[10px] text-[var(--ink-muted)]">
              点击矿山可查看地图与矿权说明。汇总不随本表筛选变化。中资项目仅计已核实的单矿产量，未分配公司合计数或达产目标。集团及托管项目仅供查阅，不计权益。权益产量与公司合并口径可能不同，空缺以 — 表示。
            </div>
          </section>

          {/* 5. 1-3 Year Expansion & Project Pipeline */}
          <section className="py-4">
            <div className="mb-2.5 flex items-baseline justify-between">
              <h3 className="text-[11.5px] font-bold tracking-wide text-[var(--ink-primary)]">
                未来 1–3 年核心在建与扩产项目管线 (Project Pipeline)
              </h3>
              <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                共 {p.pipeline.length} 项关键增量工程
              </span>
            </div>

            <div className="space-y-2.5">
              {p.pipeline.map((proj) => (
                <div
                  key={proj.projectName}
                  className="border-l-2 border-[var(--mineral-gold)] bg-[var(--bg-paper)] px-3.5 py-2.5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--ink-primary)]">
                      {proj.projectName}
                    </span>
                    <span className="font-mono-num text-[10.5px] font-semibold text-[var(--copper-green)]">
                      {proj.stage} · 预计 {proj.expectedYear}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 font-mono-num text-[10.5px] text-[var(--ink-secondary)]">
                    <span>国家：{proj.country}</span>
                    <span>公司权益：{proj.equityPct}%</span>
                    {proj.targetTonnesPerYear > 0 && (
                      <span>
                        达产目标规模：
                        <strong className="text-[var(--mineral-gold)]">
                          ~{proj.targetTonnesPerYear.toFixed(1)} t/年 (100%)
                        </strong>
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">{proj.note}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 5.5 Ownership Interest Overlay & Evidence Provenance (P1-2) */}
          <section className="py-4">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h3 className="text-[11.5px] font-bold tracking-wide text-[var(--ink-primary)]">
                矿权穿透、并表边界与字段证据链
              </h3>
              <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                矿权记录 {ownershipRecords.length} 条 · 证据条目 {evidenceRecords.length} 条
              </span>
            </div>

            {ownershipRecords.length > 0 ? (
              <div className="space-y-2">
                {ownershipRecords.map((ov) => (
                  <div
                    key={`${ov.assetId}-${ov.validFrom}`}
                    className="border border-[var(--border-hairline)] bg-[var(--bg-paper)] px-3 py-2 text-[11px]"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-semibold text-[var(--ink-primary)]">
                        {ov.assetNameCn}{' '}
                        <span className="font-mono-num text-[10px] font-normal text-[var(--ink-muted)]">
                          ({ov.assetId})
                        </span>
                      </span>
                      <span className="font-mono-num text-[10.5px] text-[var(--ink-secondary)]">
                        经济权益 {ov.economicPct}% · 表决权 {ov.votingPct !== null ? `${ov.votingPct}%` : '待核'} ·{' '}
                        {ov.consolidation === 'consolidated'
                          ? '控股并表'
                          : ov.consolidation === 'equity_method'
                            ? '权益法'
                            : ov.consolidation === 'pending_closing'
                              ? '待核交割'
                              : '集团非上市'}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono-num text-[10px] text-[var(--ink-muted)]">
                      生效区间：{ov.validFrom} 至 {ov.validTo ?? '至今'} · 来源ID：{ov.sourceId}
                    </div>
                    {ov.notes && (
                      <p className="mt-1 text-[10.5px] text-[var(--ink-secondary)]">{ov.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[var(--ink-muted)]">
                当前仅紫金矿业、灵宝黄金、招金矿业、中金黄金已完成逐矿矿权穿透与并表边界试点覆盖；其余公司保持基础年报汇总口径。
              </p>
            )}

            {evidenceRecords.length > 0 && (
              <div className="mt-2.5 space-y-1.5 border-t border-[var(--border-hairline)] pt-2">
                {evidenceRecords.map((ev) => (
                  <div key={ev.id} className="text-[10.5px] text-[var(--ink-secondary)]">
                    <span className="font-semibold text-[var(--ink-primary)]">
                      [{ev.metricLabelCn}]
                    </span>{' '}
                    <span className="font-mono-num">
                      {ev.rawValue} {ev.rawUnit}
                    </span>{' '}
                    · {ev.sourceDocument}（{ev.pageOrTable}）· 状态：
                    <strong>
                      {ev.reviewStatus === 'verified_filing'
                        ? '原件已核'
                        : ev.reviewStatus === 'cross_checked'
                          ? '交叉核对'
                          : '待核原件'}
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 6. Provenance Footnote */}
          <footer className="py-3.5 text-[10.5px] text-[var(--ink-muted)]">
            档案基准与文献来源：{p.filingSource}（{g.reportPeriod}）。公司总资源量为包含探明+控制+推断（M+I+I）的全口径金属量，证实储量（P&amp;P）为其子集中的经济可采部分，二者不可直接相加。
          </footer>
        </div>
      </div>
    </div>
  );
}
