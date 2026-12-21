import { useEffect, useMemo, useState } from 'react';
import type {
  CopperBusinessModelType,
  CopperMine,
} from '../types/copper';
import {
  buildCopperCompanyAggregates,
  COPPER_BUSINESS_MODEL_OPTIONS,
  getCopperMarketCategoryLabel,
} from '../data/copperCompanies';
import { LB_PER_TONNE } from '../utils/copperValuationEngine';

interface CopperCompanyDirectoryPageProps {
  initialCompanyGroup?: string | null;
  onSelectMineOnMap: (mine: CopperMine) => void;
  onFilterCompanyOnMap: (companyGroup: string) => void;
}

type MarketFilter = 'ALL' | 'CN_A_AH' | 'CN_HK' | 'OVERSEAS_ALL';
type CompanySortKey = 'minedCopper' | 'reserves' | 'resources' | 'purity' | 'c1';

export function CopperCompanyDirectoryPage({
  initialCompanyGroup,
  onSelectMineOnMap,
  onFilterCompanyOnMap,
}: CopperCompanyDirectoryPageProps) {
  const allCompanies = useMemo(() => buildCopperCompanyAggregates(), []);

  const [marketFilter, setMarketFilter] = useState<MarketFilter>('ALL');
  const [businessFilter, setBusinessFilter] = useState<
    CopperBusinessModelType | 'ALL'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<CompanySortKey>('minedCopper');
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
        const pipeNames = profile.pipeline.map((p) => p.projectName).join(' ');
        const hay =
          `${profile.companyGroup} ${profile.fullNameCn} ${profile.fullNameEn} ${profile.listings.join(' ')} ${profile.headquarters} ${profile.ownershipType} ${pipeNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const pa = a.profile;
      const pb = b.profile;
      if (sortBy === 'minedCopper') {
        return (
          pb.annualReportCopper.corpMinedCopperKt -
          pa.annualReportCopper.corpMinedCopperKt
        );
      }
      if (sortBy === 'reserves') {
        return (
          pb.annualReportCopper.totalReservesMt -
          pa.annualReportCopper.totalReservesMt
        );
      }
      if (sortBy === 'resources') {
        return (
          pb.annualReportCopper.totalResourcesMt -
          pa.annualReportCopper.totalResourcesMt
        );
      }
      if (sortBy === 'purity') {
        return pb.grossProfitMix.minedCopperPct - pa.grossProfitMix.minedCopperPct;
      }
      return pa.annualReportCopper.corpC1UsdLb - pb.annualReportCopper.corpC1UsdLb;
    });
  }, [allCompanies, marketFilter, businessFilter, searchQuery, sortBy]);

  const activeCompany = useMemo(() => {
    return (
      allCompanies.find((c) => c.profile.companyGroup === selectedGroup) ??
      filteredCompanies[0] ??
      allCompanies[0]
    );
  }, [allCompanies, filteredCompanies, selectedGroup]);

  const summaryStats = useMemo(() => {
    const totalMinedKt = filteredCompanies.reduce(
      (acc, c) => acc + c.profile.annualReportCopper.corpMinedCopperKt,
      0
    );
    const totalReservesMt = filteredCompanies.reduce(
      (acc, c) => acc + c.profile.annualReportCopper.totalReservesMt,
      0
    );
    const totalPipelineKt = filteredCompanies.reduce(
      (acc, c) =>
        acc +
        c.profile.pipeline.reduce((s, p) => s + p.incrementalCopperKt, 0),
      0
    );
    return { totalMinedKt, totalReservesMt, totalPipelineKt };
  }, [filteredCompanies]);

  const p = activeCompany.profile;
  const ar = p.annualReportCopper;
  const reserveRatioPct =
    ar.totalResourcesMt > 0
      ? Math.min(100, Math.round((ar.totalReservesMt / ar.totalResourcesMt) * 100))
      : 0;
  const reserveLifeYears =
    ar.corpMinedCopperKt > 0
      ? ((ar.totalReservesMt * 1000) / ar.corpMinedCopperKt).toFixed(1)
      : '—';

  return (
    <main className="mx-auto flex min-h-[calc(100vh-88px)] max-w-[1540px] flex-col bg-[var(--atlas-paper)] text-[var(--atlas-text)] lg:flex-row">
      {/* Left Terminal Company Index */}
      <aside className="flex w-[336px] shrink-0 flex-col border-r border-[var(--border-strong)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-strong)] bg-[var(--bg-paper)] px-3.5 py-2.5">
          <div className="flex items-baseline justify-between">
            <span className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--copper-green)] uppercase">
              COPPER EQUITIES · {filteredCompanies.length}/{allCompanies.length} 家主体
            </span>
            <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">
              自产铜 {(summaryStats.totalMinedKt / 10).toFixed(0)}万吨
            </span>
          </div>

          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索铜企、股票代码、在建矿山..."
            className="mt-2 w-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--ink-primary)] placeholder-[var(--ink-faint)] focus:border-[var(--ink-primary)] focus:outline-none"
          />

          {/* Market Segment Tabs */}
          <div className="mt-2 grid grid-cols-4 border border-[var(--border-subtle)] text-[10.5px]">
            {(
              [
                { key: 'ALL', label: '全部' },
                { key: 'CN_A_AH', label: 'A / A+H' },
                { key: 'CN_HK', label: '港股' },
                { key: 'OVERSEAS_ALL', label: '海外巨头' },
              ] as const
            ).map((tab, idx) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setMarketFilter(tab.key)}
                className={`py-1 font-medium transition ${
                  idx > 0 ? 'border-l border-[var(--border-subtle)]' : ''
                } ${
                  marketFilter === tab.key
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                    : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[10.5px]">
            <select
              value={businessFilter}
              onChange={(e) =>
                setBusinessFilter(e.target.value as CopperBusinessModelType | 'ALL')
              }
              className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 text-[var(--ink-primary)] focus:outline-none"
            >
              {COPPER_BUSINESS_MODEL_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as CompanySortKey)}
              className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 text-[var(--ink-primary)] focus:outline-none"
            >
              <option value="minedCopper">排序: 自产矿铜量</option>
              <option value="reserves">排序: 铜金属储量</option>
              <option value="resources">排序: 铜金属资源量</option>
              <option value="purity">排序: 矿铜毛利纯度</option>
              <option value="c1">排序: 净 C1 成本由低到高</option>
            </select>
          </div>
        </div>

        {/* Column Header */}
        <div className="grid grid-cols-[1fr_58px_54px] border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1 text-[10px] font-medium text-[var(--ink-muted)]">
          <span>企业 / 主上市代码</span>
          <span className="text-right">自产(万t)</span>
          <span className="text-right">C1($/lb)</span>
        </div>

        <div className="flex-1 divide-y divide-[var(--border-hairline)] overflow-y-auto">
          {filteredCompanies.map(({ profile }, idx) => {
            const isSelected = profile.companyGroup === p.companyGroup;
            const isCn =
              profile.marketCategory === 'A_SHARE' ||
              profile.marketCategory === 'AH_DUAL' ||
              profile.marketCategory === 'HK_SHARE';
            return (
              <button
                key={profile.companyGroup}
                type="button"
                onClick={() => setSelectedGroup(profile.companyGroup)}
                className={`relative grid w-full grid-cols-[1fr_58px_54px] items-center gap-1 px-3 py-2 text-left transition ${
                  isSelected
                    ? 'bg-[var(--bg-active)]'
                    : 'hover:bg-[var(--bg-paper)]'
                }`}
              >
                <span
                  className="absolute top-0 bottom-0 left-0 w-[2.5px]"
                  style={{
                    backgroundColor: isCn ? '#9A742B' : '#2F6655',
                  }}
                />
                <div className="min-w-0">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono-num text-[9.5px] text-[var(--ink-faint)]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="truncate text-xs font-bold text-[var(--ink-primary)]">
                      {profile.companyGroup}
                    </span>
                    <span className="font-mono-num text-[9.5px] text-[var(--ink-muted)]">
                      纯度{profile.grossProfitMix.minedCopperPct}%
                    </span>
                  </div>
                  <div className="truncate pl-4 font-mono-num text-[10px] text-[var(--ink-muted)]">
                    {profile.listings.join(' / ')}
                  </div>
                </div>
                <div className="text-right font-mono-num text-[11.5px] font-bold text-[var(--ink-primary)]">
                  {(profile.annualReportCopper.corpMinedCopperKt / 10).toFixed(1)}
                </div>
                <div className="text-right font-mono-num text-[11px] font-semibold text-[var(--copper-green)]">
                  ${profile.annualReportCopper.corpC1UsdLb.toFixed(2)}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Full Corporate Dossier */}
      <div className="flex-1 overflow-y-auto px-7 py-6">
        <div className="mx-auto max-w-[1040px] space-y-6">
          {/* Corporate Masthead */}
          <section className="border-b-2 border-[var(--ink-primary)] pb-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2.5 font-mono-num text-[11px]">
                  <span className="font-bold text-[var(--copper-green)]">
                    {getCopperMarketCategoryLabel(p.marketCategory)}
                  </span>
                  <span className="text-[var(--ink-faint)]">|</span>
                  <span className="font-semibold text-[var(--ink-secondary)]">
                    {p.listings.join(' · ')}
                  </span>
                  <span className="text-[var(--ink-faint)]">|</span>
                  <span className="text-[var(--ink-muted)]">{p.businessModel}</span>
                </div>
                <h1 className="font-serif-editorial mt-1 text-2xl font-bold text-[var(--ink-primary)]">
                  {p.fullNameCn}
                </h1>
                <div className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                  {p.fullNameEn} · 总部：{p.headquarters} · {p.ownershipType}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onFilterCompanyOnMap(p.companyGroup)}
                className="border border-[var(--ink-primary)] bg-[var(--ink-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--bg-surface)] transition hover:border-[var(--copper-green)] hover:bg-[var(--copper-green)]"
              >
                在铜矿图谱中筛选旗下矿山 ({activeCompany.trackedMines.length}) →
              </button>
            </div>

            {/* Key Corporate Copper Metrics Strip */}
            <div className="mt-4 grid grid-cols-2 divide-x divide-[var(--border-subtle)] border border-[var(--border-strong)] bg-[var(--bg-surface)] sm:grid-cols-5">
              <div className="px-3.5 py-2.5">
                <div className="text-[10px] text-[var(--ink-muted)]">
                  年报自产矿铜 ({ar.reportPeriod})
                </div>
                <div className="mt-0.5 font-mono-num text-xl font-bold text-[var(--ink-primary)]">
                  {(ar.corpMinedCopperKt / 10).toFixed(1)}{' '}
                  <span className="text-[11px] font-normal">万吨</span>
                </div>
                <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                  {ar.corpMinedCopperKt.toLocaleString()} kt Cu
                </div>
              </div>

              <div className="px-3.5 py-2.5">
                <div className="text-[10px] text-[var(--ink-muted)]">
                  阴极铜冶炼产量 (含外购)
                </div>
                <div className="mt-0.5 font-mono-num text-xl font-bold text-[var(--ink-secondary)]">
                  {ar.refinedCathodeKt > 0
                    ? `${(ar.refinedCathodeKt / 10).toFixed(1)}`
                    : '纯卖精矿'}
                  {ar.refinedCathodeKt > 0 && (
                    <span className="ml-1 text-[11px] font-normal">万吨</span>
                  )}
                </div>
                <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                  {ar.refinedCathodeKt > 0
                    ? `矿铜自给率 ${Math.min(100, Math.round((ar.corpMinedCopperKt / ar.refinedCathodeKt) * 100))}%`
                    : '不受低TC冶炼端拖累'}
                </div>
              </div>

              <div className="px-3.5 py-2.5">
                <div className="text-[10px] text-[var(--ink-muted)]">
                  合并净现金成本 (C1 / AISC)
                </div>
                <div className="mt-0.5 font-mono-num text-xl font-bold text-[var(--copper-green)]">
                  ${ar.corpC1UsdLb.toFixed(2)}
                  <span className="text-[11px] font-normal text-[var(--ink-muted)]">
                    /lb
                  </span>
                </div>
                <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                  AISC ${ar.corpAiscUsdLb.toFixed(2)}/lb (≈$
                  {Math.round(ar.corpAiscUsdLb * LB_PER_TONNE).toLocaleString()}/t)
                </div>
              </div>

              <div className="px-3.5 py-2.5">
                <div className="text-[10px] text-[var(--ink-muted)]">
                  证实与概略铜储量 (P&P)
                </div>
                <div className="mt-0.5 font-mono-num text-xl font-bold text-[var(--mineral-gold)]">
                  {(ar.totalReservesMt * 100).toFixed(0)}{' '}
                  <span className="text-[11px] font-normal">万吨</span>
                </div>
                <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                  {ar.totalReservesMt.toFixed(1)} Mt · 静态储采比 {reserveLifeYears}年
                </div>
              </div>

              <div className="px-3.5 py-2.5">
                <div className="text-[10px] text-[var(--ink-muted)]">
                  总铜金属资源量 ({ar.reserveStandard})
                </div>
                <div className="mt-0.5 font-mono-num text-xl font-bold text-[var(--ink-primary)]">
                  {(ar.totalResourcesMt * 100).toFixed(0)}{' '}
                  <span className="text-[11px] font-normal">万吨</span>
                </div>
                <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                  储量转化率 {reserveRatioPct}%
                </div>
              </div>
            </div>
          </section>

          {/* Gross Profit Structure Stripping (Crucial for Copper Miners vs Smelters!) */}
          <section className="grid gap-5 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 md:grid-cols-2">
            <div>
              <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--copper-green)] uppercase">
                GROSS PROFIT DISAGGREGATION · 矿山铜 vs 伴生金属 vs 低毛利火法冶炼剥离
              </div>
              <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
                分部毛利含铜纯度拆解（规避“千亿冶炼贸易营收”估值陷阱）
              </h2>

              <div className="mt-3 flex h-5 w-full overflow-hidden border border-[var(--ink-primary)]">
                <div
                  style={{
                    width: `${p.grossProfitMix.minedCopperPct}%`,
                    backgroundColor: '#2F6655',
                  }}
                  title={`自产矿山铜 ${p.grossProfitMix.minedCopperPct}%`}
                />
                <div
                  style={{
                    width: `${p.grossProfitMix.otherMinedMetalsPct}%`,
                    backgroundColor: '#9A742B',
                  }}
                  title={`其他矿产金属 ${p.grossProfitMix.otherMinedMetalsPct}%`}
                />
                <div
                  style={{
                    width: `${p.grossProfitMix.smeltingFabricationPct}%`,
                    backgroundColor: '#CFC9BC',
                  }}
                  title={`外购铜冶炼加工与贸易 ${p.grossProfitMix.smeltingFabricationPct}%`}
                />
              </div>

              <div className="mt-2.5 grid grid-cols-3 text-[11px]">
                <div>
                  <span className="inline-block h-2 w-2 bg-[#2F6655]" />{' '}
                  <span className="text-[var(--ink-secondary)]">自产矿山铜</span>
                  <div className="font-mono-num font-bold text-[#2F6655]">
                    {p.grossProfitMix.minedCopperPct}%
                  </div>
                </div>
                <div>
                  <span className="inline-block h-2 w-2 bg-[#9A742B]" />{' '}
                  <span className="text-[var(--ink-secondary)]">其他矿产(金/钼/钴/铁)</span>
                  <div className="font-mono-num font-bold text-[#9A742B]">
                    {p.grossProfitMix.otherMinedMetalsPct}%
                  </div>
                </div>
                <div>
                  <span className="inline-block h-2 w-2 bg-[#CFC9BC]" />{' '}
                  <span className="text-[var(--ink-secondary)]">外购冶炼/铜材贸易</span>
                  <div className="font-mono-num font-bold text-[var(--ink-muted)]">
                    {p.grossProfitMix.smeltingFabricationPct}%
                  </div>
                </div>
              </div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--ink-secondary)]">
                {p.grossProfitMix.mixNote}
              </p>
            </div>

            <div className="border-t border-[var(--border-hairline)] pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-5">
              <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--mineral-gold)] uppercase">
                BUY-SIDE INVESTMENT THESIS & KEY RISKS
              </div>
              <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
                核心投研逻辑与风险边界
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-[var(--ink-primary)]">
                {p.investmentThesis}
              </p>
              <div className="mt-3 border-t border-[var(--border-hairline)] pt-2 text-[11.5px] text-[var(--iron-rust)]">
                <strong>核心风险提示：</strong>
                <span className="text-[var(--ink-secondary)]">{p.keyRisks}</span>
              </div>
              <div className="mt-2 font-mono-num text-[10px] text-[var(--ink-muted)]">
                数据溯源：{p.filingSource}
              </div>
            </div>
          </section>

          {/* 1-3 Year Capex Expansion Pipeline */}
          <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-baseline justify-between">
              <div>
                <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--copper-green)] uppercase">
                  GROWTH PIPELINE · 未来 1–5 年核心资本开支扩产管线
                </div>
                <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
                  在建与拟建矿山铜增量项目清单
                </h2>
              </div>
              <span className="font-mono-num text-xs font-bold text-[var(--copper-green)]">
                管线合计潜在年增量：+
                {(
                  p.pipeline.reduce((s, item) => s + item.incrementalCopperKt, 0) / 10
                ).toFixed(1)}{' '}
                万吨/年
              </span>
            </div>

            <table className="mt-3 w-full border-collapse text-xs">
              <thead>
                <tr className="border-y border-[var(--border-strong)] bg-[var(--bg-subtle)] text-left text-[10.5px] text-[var(--ink-muted)]">
                  <th className="py-1.5 pr-3">重点扩建/新建工程</th>
                  <th className="px-2 py-1.5">所在国</th>
                  <th className="px-2 py-1.5">阶段</th>
                  <th className="px-2 py-1.5">预计兑现期</th>
                  <th className="px-2 py-1.5 text-right">年增产铜(万t)</th>
                  <th className="py-1.5 pl-3">资本开支与战略说明</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {p.pipeline.map((proj) => (
                  <tr key={proj.projectName}>
                    <td className="py-2 pr-3 font-semibold text-[var(--ink-primary)]">
                      {proj.projectName}
                    </td>
                    <td className="px-2 py-2 text-[var(--ink-secondary)]">
                      {proj.country}
                    </td>
                    <td className="px-2 py-2 font-mono-num text-[11px] font-semibold text-[var(--copper-green)]">
                      {proj.stage}
                    </td>
                    <td className="px-2 py-2 font-mono-num text-[11px]">
                      {proj.expectedYear}
                    </td>
                    <td className="px-2 py-2 text-right font-mono-num font-bold text-[var(--mineral-gold)]">
                      {proj.incrementalCopperKt > 0
                        ? `+${(proj.incrementalCopperKt / 10).toFixed(1)}`
                        : '冶炼降本'}
                    </td>
                    <td className="py-2 pl-3 text-[11px] text-[var(--ink-secondary)]">
                      {proj.capexNote}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Linked Flagship Mines Table */}
          <section className="border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-baseline justify-between">
              <div>
                <div className="font-mono-num text-[10px] font-semibold tracking-wider text-[var(--mineral-gold)] uppercase">
                  TRACKED COPPER MINES · 图谱收录旗下主力铜矿明细
                </div>
                <h2 className="font-serif-editorial mt-0.5 text-base font-bold">
                  单矿产量、品位、选冶路线与 C1 现金成本（点击直飞卫星矿坑）
                </h2>
              </div>
              <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                收录矿山 100% 合计：{(activeCompany.trackedOutput100Kt / 10).toFixed(1)} 万吨 ·
                权益合计：{(activeCompany.trackedEquityOutputKt / 10).toFixed(1)} 万吨
              </span>
            </div>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-y border-[var(--border-strong)] bg-[var(--bg-subtle)] text-left text-[10.5px] text-[var(--ink-muted)]">
                    <th className="py-1.5 pr-3">矿山名称</th>
                    <th className="px-2 py-1.5">国家 / 法域</th>
                    <th className="px-2 py-1.5">工艺路线</th>
                    <th className="px-2 py-1.5 text-right">权益</th>
                    <th className="px-2 py-1.5 text-right">100%产铜(万t)</th>
                    <th className="px-2 py-1.5 text-right">原矿品位</th>
                    <th className="px-2 py-1.5 text-right">储量(万t)</th>
                    <th className="px-2 py-1.5 text-right">净C1($/lb)</th>
                    <th className="py-1.5 pl-2 text-right">定位</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {activeCompany.trackedMines.map((mine) => (
                    <tr key={mine.id} className="hover:bg-[var(--bg-paper)]">
                      <td className="py-2 pr-3 font-semibold text-[var(--ink-primary)]">
                        {mine.nameCn}
                        <span className="ml-1.5 text-[10px] font-normal text-[var(--ink-muted)]">
                          ({mine.status})
                        </span>
                      </td>
                      <td className="px-2 py-2 text-[var(--ink-secondary)]">
                        {mine.countryCn} ·{' '}
                        <span className="font-mono-num text-[10.5px]">
                          {mine.jurisdictionRisk}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-[11px] text-[var(--ink-secondary)]">
                        {mine.processType}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num">
                        {p.companyGroup === 'Ivanhoe Mines' &&
                        mine.id === 'cu-kamoa-kakula'
                          ? '39.6%'
                          : `${mine.equityPct}%`}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num font-bold">
                        {mine.status === '违宪停产封存'
                          ? `0 (封存${(mine.outputKt / 10).toFixed(0)})`
                          : (mine.outputKt / 10).toFixed(1)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num text-[var(--mineral-gold)]">
                        {mine.gradePct.toFixed(2)}%
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num">
                        {(mine.reservesMt * 100).toFixed(0)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num font-bold text-[var(--copper-green)]">
                        ${mine.c1UsdPerLb.toFixed(2)}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectMineOnMap(mine)}
                          className="border border-[var(--border-strong)] px-2 py-0.5 text-[10.5px] font-semibold hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
                        >
                          图谱定位 →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
