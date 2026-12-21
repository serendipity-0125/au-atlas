import { useMemo, useState } from 'react';
import type { GoldMine } from '../types/mine';
import { GOLD_MINES } from '../data/goldMines';
import {
  getDriverLabel,
  GLOBAL_BASELINE_MINE_SUPPLY_TONNES,
  SUPPLY_SHOCK_EVENTS,
  UNTRACKED_NATURAL_DEPLETION_TONNES,
  type DisruptionDriver,
  type SupplyShockEvent,
} from '../data/supplyDisruptions';
import {
  aggregateDeduplicatedSupply,
  buildOwnerEquitySegmentsCsv,
  buildPhysicalAssetsCsv,
  computeExpansionMetalTonnes,
  computeProratedEquityOutputForYear,
  computeVolumePriceBridge,
  isOwnershipActiveInPeriod,
  serializeCsvWithBom,
  triggerCsvDownload,
  type AssetOutputStatus,
  type AssetProductionDisclosure,
} from '../utils/assetAccounting';
import { OWNERSHIP_INTEREST_OVERLAY } from '../data/evidenceLayer';

interface EventRevisionRow {
  eventId: string;
  mineName: string;
  companyGroup: string;
  oldValue: number | null;
  newValue: number;
  unit: string;
  reason: string;
  publishedAt: string;
  effectiveAt: string;
  evidence: string;
}

interface SupplyDisruptionPageProps {
  onSelectMineOnMap: (mine: GoldMine) => void;
  onOpenCompanyProfile: (companyGroup: string) => void;
}

export function SupplyDisruptionPage({
  onSelectMineOnMap,
  onOpenCompanyProfile,
}: SupplyDisruptionPageProps) {
  const [activeIds, setActiveIds] = useState<Set<string>>(
    () =>
      new Set(
        SUPPLY_SHOCK_EVENTS.filter((e) => e.defaultActive).map((e) => e.id)
      )
  );
  const [driverFilter, setDriverFilter] = useState<DisruptionDriver | 'ALL'>('ALL');
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'POS' | 'NEG'>('ALL');
  const [includeNaturalDecay, setIncludeNaturalDecay] = useState<boolean>(true);
  // M3.2: Editable model assumptions for baseline & untracked depletion
  const [modelBaselineTonnes, setModelBaselineTonnes] = useState<number>(
    GLOBAL_BASELINE_MINE_SUPPLY_TONNES
  );
  const [modelDepletionTonnes, setModelDepletionTonnes] = useState<number>(
    UNTRACKED_NATURAL_DEPLETION_TONNES
  );

  // M5.B.1 / P1-3: Versioned Event Change Ledger (preserves full history per eventId, never silently overwrites)
  const [revisionHistoryByEvent, setRevisionHistoryByEvent] = useState<
    Record<string, EventRevisionRow[]>
  >({});
  const [applyRevisionsToModel, setApplyRevisionsToModel] = useState<boolean>(false);
  const [importError, setImportError] = useState<string | null>(null);

  // P1-2: Interactive Ore-to-Metal Expansion & Overlapping Outage / Mid-Year Equity Verifiers
  const [expOldOre, setExpOldOre] = useState<number>(2_000_000);
  const [expNewOre, setExpNewOre] = useState<number>(3_500_000);
  const [expGrade, setExpGrade] = useState<number>(3.2);
  const [expGradeAlreadyDiluted, setExpGradeAlreadyDiluted] = useState<boolean>(true);
  const [expDilutionPct, setExpDilutionPct] = useState<number>(10);
  const [expRecoveryPct, setExpRecoveryPct] = useState<number>(92);

  const [prorateAnnual100, setProrateAnnual100] = useState<number>(18.0);
  const [prorateYear, setProrateYear] = useState<number>(2025);
  const [outage1Start, setOutage1Start] = useState<string>('2024-12-20');
  const [outage1End, setOutage1End] = useState<string>('2025-01-20');
  const [outage2Start, setOutage2Start] = useState<string>('2025-01-10');
  const [outage2End, setOutage2End] = useState<string>('2025-02-05');
  const [eqChangeDate, setEqChangeDate] = useState<string>('2025-07-01');
  const [eqBeforePct, setEqBeforePct] = useState<number>(50);
  const [eqAfterPct, setEqAfterPct] = useState<number>(70);

  const expansionCalc = useMemo(
    () =>
      computeExpansionMetalTonnes({
        oldLineThroughputTonnes: expOldOre,
        newLineThroughputTonnes: expNewOre,
        gradeGramsPerTonne: expGrade,
        gradeAlreadyDiluted: expGradeAlreadyDiluted,
        dilutionPct: expDilutionPct,
        recoveryPct: expRecoveryPct,
      }),
    [expOldOre, expNewOre, expGrade, expGradeAlreadyDiluted, expDilutionPct, expRecoveryPct]
  );

  const proratedCalc = useMemo(() => {
    const splitYear = prorateYear;
    const changeDate = eqChangeDate || `${splitYear}-07-01`;
    const beforeEndDate = (() => {
      const [y, m, d] = changeDate.slice(0, 10).split('-').map(Number);
      const dt = new Date(Date.UTC(y || splitYear, (m || 7) - 1, (d || 1) - 1));
      return dt.toISOString().slice(0, 10);
    })();
    return computeProratedEquityOutputForYear({
      annualized100OutputTonnes: prorateAnnual100,
      year: splitYear,
      outages: [
        { startDate: outage1Start, endDate: outage1End },
        { startDate: outage2Start, endDate: outage2End },
      ],
      ownershipSegments: [
        { startDate: `${splitYear}-01-01`, endDate: beforeEndDate, economicPct: eqBeforePct },
        { startDate: changeDate, endDate: `${splitYear}-12-31`, economicPct: eqAfterPct },
      ],
    });
  }, [
    prorateAnnual100,
    prorateYear,
    outage1Start,
    outage1End,
    outage2Start,
    outage2End,
    eqChangeDate,
    eqBeforePct,
    eqAfterPct,
  ]);

  // P1-2 / Round 2 Must-Fix 2: Period-filtered Asset-Level Deduplicated Supply Summary
  // Strictly NEVER converts missing (null) mine output into 0; excludes non-FY2024 ownership edges (e.g. Akyem 2025-04-16).
  const ACCOUNTING_PERIOD = 'FY2024';
  const deduplicatedAssetSummary = useMemo(() => {
    const mineById = new Map(GOLD_MINES.map((m) => [m.id, m]));
    const records: AssetProductionDisclosure[] = [];
    const excludedOutOfPeriod: { assetNameCn: string; ownerNameCn: string; validFrom: string }[] = [];

    for (const ov of OWNERSHIP_INTEREST_OVERLAY) {
      if (!isOwnershipActiveInPeriod(ov.validFrom, ov.validTo, ACCOUNTING_PERIOD)) {
        excludedOutOfPeriod.push({
          assetNameCn: ov.assetNameCn,
          ownerNameCn: ov.ownerNameCn,
          validFrom: ov.validFrom,
        });
        continue;
      }
      const mine = mineById.get(ov.recordId);
      const rawOut = mine?.outputTonnes ?? null;
      let outputStatus: AssetOutputStatus;
      let outputVal: number | null = null;
      if (ov.consolidation === 'pending_closing') {
        outputStatus = 'pending_closing';
      } else if (rawOut === null || !Number.isFinite(rawOut)) {
        outputStatus = 'missing';
      } else if (rawOut === 0) {
        outputStatus = 'reported_zero';
        outputVal = 0;
      } else {
        outputStatus = 'reported_positive';
        outputVal = rawOut;
      }
      records.push({
        assetId: ov.assetId,
        assetNameCn: ov.assetNameCn,
        period: ACCOUNTING_PERIOD,
        asset100OutputTonnes: outputVal,
        ownershipStartDate: ov.validFrom,
        ownershipEndDate: ov.validTo,
        outputStatus,
        ownerId: ov.ownerNameCn,
        economicPct: ov.economicPct,
        // Never infer consolidated output from economicPct — leave null unless explicitly disclosed in filing
        disclosedConsolidatedTonnes: null,
        exactFilingFigure: ov.exactFilingFigure ?? null,
        sourceRef: ov.sourceId,
      });
    }

    return {
      period: ACCOUNTING_PERIOD,
      records,
      excludedOutOfPeriod,
      summary: aggregateDeduplicatedSupply(records),
    };
  }, []);

  // Round 3 & Round 4: Export 1 — Strictly summable 1-row-per-physical-asset table from unified engine
  const handleExportPhysicalAssetsCsv = () => {
    triggerCsvDownload(
      'au-atlas-physical-assets-dedup-fy2024.csv',
      buildPhysicalAssetsCsv(deduplicatedAssetSummary.summary)
    );
  };

  // Round 4 Fix 2: Export 2 — Per-owner segment detail directly from unified engine (ZERO UI recalculation!)
  const handleExportDeduplicatedAssetCsv = () => {
    triggerCsvDownload(
      'au-atlas-owner-equity-detail-fy2024.csv',
      buildOwnerEquitySegmentsCsv(deduplicatedAssetSummary.summary)
    );
  };

  // M5.B.2: Sell-Side Volume-Price Bridge interactive inputs
  const [vpOldVol, setVpOldVol] = useState<number>(72.938);
  const [vpNewVol, setVpNewVol] = useState<number>(85.0);
  const [vpOldPrice, setVpOldPrice] = useState<number>(2386);
  const [vpNewPrice, setVpNewPrice] = useState<number>(3675);
  const [vpCostDelta, setVpCostDelta] = useState<number>(12000);
  const [vpTaxDelta, setVpTaxDelta] = useState<number>(18000);
  const [vpFxDelta, setVpFxDelta] = useState<number>(0);
  const [vpMinorityDelta, setVpMinorityDelta] = useState<number>(9500);

  const vpBridge = useMemo(
    () =>
      computeVolumePriceBridge({
        oldVolume: vpOldVol,
        newVolume: vpNewVol,
        oldPrice: vpOldPrice,
        newPrice: vpNewPrice,
        costDelta: vpCostDelta,
        taxDelta: vpTaxDelta,
        fxDelta: vpFxDelta,
        minorityDelta: vpMinorityDelta,
      }),
    [vpOldVol, vpNewVol, vpOldPrice, vpNewPrice, vpCostDelta, vpTaxDelta, vpFxDelta, vpMinorityDelta]
  );

  const getEffectiveEventDelta = (ev: SupplyShockEvent): number => {
    if (!applyRevisionsToModel) return ev.annualDeltaTonnes;
    const hist = revisionHistoryByEvent[ev.id];
    const latest = hist && hist.length > 0 ? hist[hist.length - 1] : null;
    if (latest && Number.isFinite(latest.newValue)) {
      return latest.newValue;
    }
    return ev.annualDeltaTonnes;
  };

  const eventLedgerRows: (EventRevisionRow & {
    versionCount: number;
    history: EventRevisionRow[];
    modelDeltaTonnes: number;
  })[] = useMemo(() => {
    return SUPPLY_SHOCK_EVENTS.map((ev) => {
      const history = revisionHistoryByEvent[ev.id] ?? [];
      const latest = history.length > 0 ? history[history.length - 1] : null;
      const modelDeltaTonnes =
        applyRevisionsToModel && latest && Number.isFinite(latest.newValue)
          ? latest.newValue
          : ev.annualDeltaTonnes;
      return {
        eventId: ev.id,
        mineName: ev.mineNameCn,
        companyGroup: ev.companyGroup,
        oldValue: latest ? latest.oldValue : null,
        newValue: latest ? latest.newValue : ev.annualDeltaTonnes,
        unit: latest?.unit ?? '吨/年（净增量）',
        reason: latest?.reason ?? ev.headline,
        publishedAt: latest?.publishedAt ?? ev.period,
        effectiveAt: latest?.effectiveAt ?? ev.period,
        evidence:
          latest?.evidence ??
          `${ev.companyGroup} 公开披露与供给跟踪台账（项目设计能力与公司权益口径分列）`,
        versionCount: history.length + 1,
        history,
        modelDeltaTonnes,
      };
    });
  }, [revisionHistoryByEvent, applyRevisionsToModel]);

  const handleImportRevisionsFile = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) {
        throw new Error('JSON 须为事件修订对象数组（含 eventId、oldValue、newValue、reason 等）');
      }
      const eventById = new Map(SUPPLY_SHOCK_EVENTS.map((e) => [e.id, e]));
      setRevisionHistoryByEvent((prev) => {
        const next: Record<string, EventRevisionRow[]> = { ...prev };
        for (const item of parsed) {
          if (!item || typeof item.eventId !== 'string') continue;
          const baseEv = eventById.get(item.eventId);
          if (!baseEv) continue;
          const existing = next[item.eventId] ? [...next[item.eventId]] : [];
          const prevVal =
            existing.length > 0
              ? existing[existing.length - 1].newValue
              : baseEv.annualDeltaTonnes;
          const newVal =
            typeof item.newValue === 'number' && Number.isFinite(item.newValue)
              ? item.newValue
              : prevVal;
          const oldVal =
            typeof item.oldValue === 'number' && Number.isFinite(item.oldValue)
              ? item.oldValue
              : prevVal;
          existing.push({
            eventId: item.eventId,
            mineName: baseEv.mineNameCn,
            companyGroup: baseEv.companyGroup,
            oldValue: oldVal,
            newValue: newVal,
            unit: typeof item.unit === 'string' ? item.unit : '吨/年（净增量）',
            reason: typeof item.reason === 'string' ? item.reason : baseEv.headline,
            publishedAt:
              typeof item.publishedAt === 'string' ? item.publishedAt : baseEv.period,
            effectiveAt:
              typeof item.effectiveAt === 'string' ? item.effectiveAt : baseEv.period,
            evidence:
              typeof item.evidence === 'string'
                ? item.evidence
                : `${baseEv.companyGroup} 导入修订记录`,
          });
          next[item.eventId] = existing;
        }
        return next;
      });
      setImportError(null);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '无法解析修订 JSON 文件');
    }
  };

  const handleExportEventsCsv = () => {
    const headers = [
      '事件ID',
      '对应矿山',
      '公司主体',
      '旧值',
      '新值',
      '推演模型采用值(t)',
      '模型基准供给(t)',
      '自然衰减假设(t)',
      '全球供给占比(bps)',
      '修订模式',
      '版本总数',
      '单位',
      '历史可比状态',
      '发布日期/期间',
      '生效日期/期间',
      '变更原因',
      '证据来源',
    ];
    const rows = eventLedgerRows.map((r) => [
      r.eventId,
      r.mineName,
      r.companyGroup,
      r.oldValue,
      r.newValue,
      r.modelDeltaTonnes,
      modelBaselineTonnes,
      includeNaturalDecay ? modelDepletionTonnes : 0,
      modelBaselineTonnes > 0
        ? Math.round((r.modelDeltaTonnes / modelBaselineTonnes) * 10000)
        : 0,
      applyRevisionsToModel ? '应用最新修订到模型' : '仅台账对照不改模型',
      r.versionCount,
      r.unit,
      r.oldValue === null ? '暂无可比历史' : '含历史对照',
      r.publishedAt,
      r.effectiveAt,
      r.reason,
      r.evidence,
    ]);
    triggerCsvDownload(
      'au-atlas-event-changes.csv',
      serializeCsvWithBom(headers, rows)
    );
  };

  const toggleEvent = (id: string) => {
    setActiveIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const applyPreset = (mode: 'base' | 'bullSupply' | 'tightDisruption') => {
    if (mode === 'base') {
      setActiveIds(
        new Set(SUPPLY_SHOCK_EVENTS.filter((e) => e.defaultActive).map((e) => e.id))
      );
      setIncludeNaturalDecay(true);
    } else if (mode === 'bullSupply') {
      // All expansions active, minimal disruptions
      setActiveIds(
        new Set(
          SUPPLY_SHOCK_EVENTS.filter((e) => e.annualDeltaTonnes > 0).map((e) => e.id)
        )
      );
      setIncludeNaturalDecay(true);
    } else {
      // Delayed expansions + all negative disruptions hit simultaneously
      setActiveIds(
        new Set(
          SUPPLY_SHOCK_EVENTS.filter(
            (e) => e.annualDeltaTonnes < 0 || e.status === '爬坡兑现中'
          ).map((e) => e.id)
        )
      );
      setIncludeNaturalDecay(true);
    }
  };

  const summary = useMemo(() => {
    let posAdditions = 0;
    let negDisruptions = 0;

    for (const ev of SUPPLY_SHOCK_EVENTS) {
      if (!activeIds.has(ev.id)) continue;
      const delta = getEffectiveEventDelta(ev);
      if (delta > 0) posAdditions += delta;
      else negDisruptions += delta;
    }

    const naturalDecay = includeNaturalDecay ? modelDepletionTonnes : 0;
    const netDelta = posAdditions + negDisruptions + naturalDecay;
    const projectedSupply = modelBaselineTonnes + netDelta;
    const growthPct = modelBaselineTonnes > 0 ? (netDelta / modelBaselineTonnes) * 100 : 0;

    return {
      posAdditions,
      negDisruptions,
      naturalDecay,
      netDelta,
      projectedSupply,
      growthPct,
    };
  }, [
    activeIds,
    includeNaturalDecay,
    modelBaselineTonnes,
    modelDepletionTonnes,
    revisionHistoryByEvent,
    applyRevisionsToModel,
  ]);

  const filteredEvents = useMemo(() => {
    return SUPPLY_SHOCK_EVENTS.filter((ev) => {
      const delta = getEffectiveEventDelta(ev);
      if (driverFilter !== 'ALL' && ev.driver !== driverFilter) return false;
      if (directionFilter === 'POS' && delta <= 0) return false;
      if (directionFilter === 'NEG' && delta >= 0) return false;
      return true;
    }).sort((a, b) => Math.abs(getEffectiveEventDelta(b)) - Math.abs(getEffectiveEventDelta(a)));
  }, [driverFilter, directionFilter, revisionHistoryByEvent, applyRevisionsToModel]);

  const handleJumpToMine = (ev: SupplyShockEvent) => {
    const found = GOLD_MINES.find((m) => m.id === ev.mineId);
    if (found) onSelectMineOnMap(found);
  };

  return (
    <div className="min-h-[calc(100vh-88px)] bg-[var(--atlas-paper)]">
      <div className="mx-auto max-w-[1540px] px-[clamp(16px,4vw,64px)] py-6">
        {/* Masthead */}
        <header className="border-b-2 border-[var(--ink-primary)] pb-5">
          <div className="font-mono-num text-[10.5px] font-semibold tracking-widest text-[var(--mineral-gold)] uppercase">
            MARGINAL SUPPLY LEDGER &amp; BALANCE WATERFALL SIMULATOR
          </div>
          <div className="mt-1.5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-serif-editorial text-[24px] font-bold text-[var(--ink-primary)]">
                全球矿山扩产管线与边际供给扰动台账
              </h1>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[var(--ink-secondary)]">
                大宗商品在边际上定价：每年初矿企产量指引往往隐含 +3%~+4% 的理想增长，但资源民族主义增税封锁、选厂调试故障、劳工罢工与老矿品位自然衰减通常吞噬大半增量。勾选下方具体矿山事件，实时推演全球矿产金有效供给平衡表。
              </p>
            </div>

            {/* Scenario Presets */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-[var(--ink-muted)]">情景预设：</span>
              <button
                type="button"
                onClick={() => applyPreset('base')}
                className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium hover:bg-[var(--ink-primary)] hover:text-[var(--bg-surface)]"
              >
                中性基准情景
              </button>
              <button
                type="button"
                onClick={() => applyPreset('tightDisruption')}
                className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--iron-rust)] hover:bg-[var(--iron-rust)] hover:text-white"
              >
                供给紧缩冲击
              </button>
              <button
                type="button"
                onClick={() => applyPreset('bullSupply')}
                className="border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--copper-green)] hover:bg-[var(--copper-green)] hover:text-white"
              >
                新矿全满产兑现
              </button>
            </div>
          </div>

          {/* 4 Headline Balance Metrics */}
          <div className="mt-5 grid grid-cols-2 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-strong)] pt-3.5 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="pr-4">
              <div className="text-[10.5px] text-[var(--ink-muted)]">全球基准年矿产金</div>
              <div className="mt-0.5 font-mono-num text-xl font-bold text-[var(--ink-primary)]" data-testid="supply-baseline-card">
                {modelBaselineTonnes.toLocaleString()} t
              </div>
              <div className="text-[10px] text-[var(--ink-muted)]">
                可调模型假设（WGC 默认 {GLOBAL_BASELINE_MINE_SUPPLY_TONNES.toLocaleString()} t）
              </div>
            </div>
            <div className="px-4">
              <div className="text-[10.5px] text-[var(--ink-muted)]">已勾选新矿/复产增量</div>
              <div className="mt-0.5 font-mono-num text-xl font-bold text-[var(--copper-green)]">
                +{summary.posAdditions.toFixed(1)} t
              </div>
              <div className="text-[10px] text-[var(--ink-secondary)]">
                海域 / 纱岭 / 波格拉 / 卡蒂诺等
              </div>
            </div>
            <div className="px-4">
              <div className="text-[10.5px] text-[var(--ink-muted)]">
                扰动减量 + 存量老矿衰减
              </div>
              <div className="mt-0.5 font-mono-num text-xl font-bold text-[var(--iron-rust)]">
                {(summary.negDisruptions + summary.naturalDecay).toFixed(1)} t
              </div>
              <div className="text-[10px] text-[var(--ink-secondary)]">
                显性事故 {summary.negDisruptions.toFixed(1)}t · 自然衰减 {summary.naturalDecay}t
              </div>
            </div>
            <div className="pl-4">
              <div className="text-[10.5px] text-[var(--ink-muted)]">推演有效供给 &amp; 净增速</div>
              <div className="mt-0.5 font-mono-num text-xl font-bold text-[var(--mineral-gold)]">
                {summary.projectedSupply.toFixed(0)} t{' '}
                <span className="text-xs">
                  ({summary.growthPct >= 0 ? '+' : ''}
                  {summary.growthPct.toFixed(2)}%)
                </span>
              </div>
              <div className="text-[10px] text-[var(--ink-secondary)]">
                净边际变化 {summary.netDelta >= 0 ? '+' : ''}
                {summary.netDelta.toFixed(1)} 吨
              </div>
            </div>
          </div>
        </header>

        {/* SVG Marginal Supply Waterfall Chart */}
        <section className="mt-6 border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono-num text-[10px] font-semibold tracking-widest text-[var(--mineral-gold)]">
                SUPPLY WATERFALL BRIDGE (TONNES)
              </span>
              <h2 className="font-serif-editorial text-base font-bold text-[var(--ink-primary)]">
                全球矿产金年度边际变化瀑布图（动态响应下方台账勾选）
              </h2>
            </div>

            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={includeNaturalDecay}
                onChange={(e) => setIncludeNaturalDecay(e.target.checked)}
                className="accent-[var(--ink-primary)]"
              />
              <span>
                计入全球未单列存量老矿自然品位衰减 ({modelDepletionTonnes >= 0 ? '+' : ''}
                {modelDepletionTonnes}t)
              </span>
            </label>
          </div>

          <SupplyWaterfallSvg
            base={modelBaselineTonnes}
            pos={summary.posAdditions}
            neg={summary.negDisruptions}
            decay={summary.naturalDecay}
            finalVal={summary.projectedSupply}
          />
        </section>

        {/* Filter Bar + Structured Fact Ledger Table */}
        <section className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[var(--ink-muted)]">冲击方向：</span>
              {(
                [
                  { key: 'ALL', label: '全部事件 (22)' },
                  { key: 'POS', label: '扩产与复产增量 (+)' },
                  { key: 'NEG', label: '停产与衰减扰动 (−)' },
                ] as const
              ).map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setDirectionFilter(d.key)}
                  className={`px-2 py-0.5 transition ${
                    directionFilter === d.key
                      ? 'bg-[var(--ink-primary)] font-semibold text-[var(--bg-surface)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[var(--ink-muted)]">归因分类：</span>
              <select
                value={driverFilter}
                onChange={(e) =>
                  setDriverFilter(e.target.value as DisruptionDriver | 'ALL')
                }
                className="border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-1 text-[11px] outline-none"
              >
                <option value="ALL">全部六大归因类型</option>
                <option value="GREENFIELD_EXPANSION">绿地新建与深井扩能</option>
                <option value="RESTART_RAMPUP">停产复产与技改修复</option>
                <option value="RESOURCE_NATIONALISM">资源民族主义与税改封锁</option>
                <option value="TECHNICAL_WEATHER">选冶工程故障与极端气候</option>
                <option value="SECURITY_LABOR">劳工罢工与矿区安保袭扰</option>
                <option value="GRADE_DEPLETION">老矿品位衰减与露转地过渡</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto border border-[var(--border-strong)] bg-[var(--bg-surface)]">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[10.5px] text-[var(--ink-secondary)]">
                  <th className="w-12 px-3 py-2 text-center font-semibold">纳入</th>
                  <th className="px-3 py-2 font-semibold">关联矿山 / 国家</th>
                  <th className="px-3 py-2 font-semibold">归属上市矿企</th>
                  <th className="px-3 py-2 font-semibold">归因分类 / 窗口期</th>
                  <th className="px-3 py-2 text-right font-semibold">年化边际影响</th>
                  <th className="px-3 py-2 text-right font-semibold">全球供给占比</th>
                  <th className="px-3.5 py-2 font-semibold">事件事实摘要与公告来源</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] text-[11.5px]">
                {filteredEvents.map((ev) => {
                  const checked = activeIds.has(ev.id);
                  const effectiveDelta = getEffectiveEventDelta(ev);
                  const isRevisedInModel =
                    applyRevisionsToModel &&
                    Math.abs(effectiveDelta - ev.annualDeltaTonnes) > 1e-6;
                  const isPos = effectiveDelta > 0;
                  const bps =
                    modelBaselineTonnes > 0
                      ? Math.round((effectiveDelta / modelBaselineTonnes) * 10000)
                      : 0;

                  return (
                    <tr
                      key={ev.id}
                      className={`transition ${
                        checked ? 'bg-[var(--bg-surface)]' : 'bg-[var(--bg-paper)] opacity-60'
                      } hover:bg-[var(--bg-subtle)]`}
                    >
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEvent(ev.id)}
                          className="cursor-pointer accent-[var(--ink-primary)]"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleJumpToMine(ev)}
                          className="font-semibold text-[var(--ink-primary)] underline decoration-[var(--border-strong)] underline-offset-2 hover:text-[var(--mineral-gold)]"
                        >
                          {ev.mineNameCn}
                        </button>
                        <div className="text-[10px] text-[var(--ink-muted)]">
                          {ev.countryCn} · {ev.status}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenCompanyProfile(ev.companyGroup)}
                          className="font-medium text-[var(--ink-primary)] hover:text-[var(--mineral-gold)] hover:underline"
                        >
                          {ev.companyGroup}
                        </button>
                        <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                          {ev.ticker}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-[var(--ink-secondary)]">
                          {getDriverLabel(ev.driver)}
                        </div>
                        <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
                          {ev.period}
                        </div>
                      </td>
                      <td
                        className="px-3 py-2.5 text-right font-mono-num font-bold"
                        style={{ color: isPos ? '#2F6655' : '#8F3A2F' }}
                      >
                        {isPos ? '+' : ''}
                        {effectiveDelta.toFixed(1)} t
                        {isRevisedInModel && (
                          <div className="text-[9.5px] font-normal text-[var(--atlas-focus)]">
                            修订生效（原 {ev.annualDeltaTonnes.toFixed(1)}t）
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[11px] text-[var(--ink-secondary)]">
                        {bps >= 0 ? '+' : ''}
                        {bps} bps
                      </td>
                      <td className="max-w-[340px] px-3.5 py-2.5">
                        <div className="text-[var(--ink-primary)]">{ev.headline}</div>
                        <div className="mt-0.5 text-[10px] text-[var(--ink-muted)]">
                          来源：{ev.sourceNote}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        {/* M3.2 Editable Model Assumptions + M5.B Sell-Side Event Change Ledger & Volume-Price Bridge */}
        <section className="mt-8 space-y-6 border-t-2 border-[var(--atlas-ink)] pt-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-serif-editorial text-xl font-bold text-[var(--atlas-text)]">
                模型基线假设、披露事件变更底表与量价利桥接
              </h2>
              <p className="mt-1 text-xs text-[var(--atlas-muted)]">
                全球存量基准（默认 3,650 吨）与老矿自然衰减（默认 −42 吨）均为可更改模型假设；单版事件标注“暂无可比历史”，支持离线导入历史修订 JSON 并导出 UTF-8 BOM CSV。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5 border border-[var(--atlas-line)] bg-white px-2.5 py-1">
                <span className="text-[var(--atlas-muted)]">基准供给(t)</span>
                <input
                  type="number"
                  aria-label="基准供给(t)"
                  value={modelBaselineTonnes}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v > 0) setModelBaselineTonnes(v);
                  }}
                  className="w-16 text-right font-mono-num font-semibold"
                />
              </label>
              <label className="flex items-center gap-1.5 border border-[var(--atlas-line)] bg-white px-2.5 py-1">
                <span className="text-[var(--atlas-muted)]">自然衰减(t)</span>
                <input
                  type="number"
                  aria-label="自然衰减(t)"
                  value={modelDepletionTonnes}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) setModelDepletionTonnes(v);
                  }}
                  className="w-16 text-right font-mono-num font-semibold"
                />
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 border border-[var(--atlas-line)] bg-white px-2.5 py-1">
                <input
                  type="checkbox"
                  checked={applyRevisionsToModel}
                  onChange={(e) => setApplyRevisionsToModel(e.target.checked)}
                  className="accent-[var(--atlas-ink)]"
                />
                <span>{applyRevisionsToModel ? '已应用修订至瀑布图' : '导入修订仅台账对照'}</span>
              </label>
              <label className="cursor-pointer border border-[#bbc7c3] bg-white px-2.5 py-1.5 font-medium hover:border-[var(--atlas-ink)]">
                离线导入修订 JSON（追加版本）
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => handleImportRevisionsFile(e.target.files?.[0] ?? null)}
                />
              </label>
              {Object.keys(revisionHistoryByEvent).length > 0 && (
                <button
                  type="button"
                  onClick={() => setRevisionHistoryByEvent({})}
                  className="border border-[#bbc7c3] bg-white px-2.5 py-1.5 font-medium text-[var(--atlas-exception)] hover:border-[var(--atlas-exception)]"
                >
                  清空导入历史
                </button>
              )}
              <button
                type="button"
                onClick={handleExportEventsCsv}
                className="border border-[var(--atlas-ink)] bg-[var(--atlas-ink)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--atlas-focus)]"
              >
                导出事件变更 CSV
              </button>
            </div>
          </div>

          {importError && (
            <div className="border-l-2 border-[var(--atlas-exception)] bg-[#efe8dc] px-3 py-2 text-xs text-[#76402e]">
              导入失败：{importError}
            </div>
          )}

          {/* Event Change Ledger Table */}
          <div className="max-h-[340px] overflow-auto border border-[var(--atlas-line)] bg-white">
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-[var(--atlas-line)] bg-[#edefe9] text-[11.5px] text-[#405652]">
                  <th className="sticky top-0 bg-[#edefe9] px-2.5 py-2">矿山 / 公司</th>
                  <th className="sticky top-0 bg-[#edefe9] px-2.5 py-2 text-right">旧值</th>
                  <th className="sticky top-0 bg-[#edefe9] px-2.5 py-2 text-right">新值</th>
                  <th className="sticky top-0 bg-[#edefe9] px-2.5 py-2">单位</th>
                  <th className="sticky top-0 bg-[#edefe9] px-2.5 py-2">发布 / 生效</th>
                  <th className="sticky top-0 bg-[#edefe9] px-2.5 py-2">变更原因与口径备注</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--atlas-line)]">
                {eventLedgerRows.map((row) => (
                  <tr key={row.eventId}>
                    <td className="px-2.5 py-2 font-semibold whitespace-nowrap">
                      {row.mineName}
                      <span className="ml-1.5 text-[11px] font-normal text-[var(--atlas-muted)]">
                        {row.companyGroup}
                      </span>
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono-num text-[var(--atlas-muted)] whitespace-nowrap">
                      {row.oldValue !== null ? row.oldValue : '暂无可比历史'}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono-num font-bold whitespace-nowrap">
                      {row.newValue > 0 ? `+${row.newValue}` : row.newValue}
                    </td>
                    <td className="px-2.5 py-2 text-[11.5px] text-[var(--atlas-muted)] whitespace-nowrap">
                      {row.unit}
                    </td>
                    <td className="px-2.5 py-2 font-mono-num text-[11.5px] text-[var(--atlas-muted)] whitespace-nowrap">
                      {row.publishedAt} / {row.effectiveAt}
                    </td>
                    <td className="px-2.5 py-2 text-[12px] text-[var(--atlas-text)]">
                      <div>
                        {row.reason}
                        {row.versionCount > 1 && (
                          <span className="ml-1.5 border border-[var(--atlas-line)] bg-[#f4f2ec] px-1 py-0.5 font-mono-num text-[10px] text-[var(--atlas-focus)]">
                            v{row.versionCount}（含 {row.history.length} 条修订历史）
                          </span>
                        )}
                      </div>
                      {row.history.length > 1 && (
                        <div className="mt-1 font-mono-num text-[10.5px] text-[var(--atlas-muted)]">
                          历史轨迹：
                          {row.history
                            .map((h, i) => `v${i + 2}(${h.publishedAt}): ${h.oldValue ?? '—'}→${h.newValue}t`)
                            .join(' | ')}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* P1-2 / Round 2 Must-Fix 2: Production Asset-Level Supply Deduplication & Ownership Accounting */}
          <div className="border border-[var(--atlas-line)] bg-white p-4" data-testid="deduplicated-supply-panel">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[14px] font-bold text-[var(--atlas-text)]">
                资产级全球供给去重与矿权权益核算（{deduplicatedAssetSummary.period} · 缺失不折零 · 合资矿真去重）
              </h3>
              <div className="flex flex-wrap items-center gap-3 font-mono-num text-[11px] text-[var(--atlas-muted)]">
                <span>
                  当期关联 {deduplicatedAssetSummary.summary.totalLinkedRecords} 条 · 物理资产{' '}
                  {deduplicatedAssetSummary.summary.uniquePhysicalAssetCount} 座（有效产量{' '}
                  {deduplicatedAssetSummary.summary.validOutputAssetCount} / 缺披露{' '}
                  {deduplicatedAssetSummary.summary.missingOutputAssetCount} / 明确零产{' '}
                  {deduplicatedAssetSummary.summary.explicitZeroAssetCount} / 待核交割{' '}
                  {deduplicatedAssetSummary.summary.pendingClosingCount}）· 已核去重总产量{' '}
                  <strong className="text-[var(--atlas-ink)]" data-testid="dedup-global-total">
                    {deduplicatedAssetSummary.summary.globalDeduplicatedTonnes !== null
                      ? `${deduplicatedAssetSummary.summary.globalDeduplicatedTonnes.toFixed(2)} t`
                      : '未披露'}
                  </strong>
                  {deduplicatedAssetSummary.summary.naiveUndeduplicatedTonnes !== null && (
                    <span>
                      （去重前合资双计 {deduplicatedAssetSummary.summary.naiveUndeduplicatedTonnes.toFixed(2)} t）
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={handleExportPhysicalAssetsCsv}
                  className="border border-[var(--atlas-ink)] bg-[var(--atlas-ink)] px-2 py-0.5 font-sans text-[11px] font-medium text-white hover:bg-[var(--atlas-focus)]"
                >
                  导出物理资产去重表 CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportDeduplicatedAssetCsv}
                  className="border border-[#bbc7c3] bg-[var(--atlas-paper)] px-2 py-0.5 font-sans text-[11px] font-medium text-[var(--atlas-ink)] hover:border-[var(--atlas-ink)]"
                >
                  导出股东权益明细 CSV
                </button>
              </div>
            </div>
            <p className="mt-1 text-xs text-[var(--atlas-muted)]">
              由生产引擎 <code>aggregateDeduplicatedSupply</code> 按 <code>(assetId, period)</code> 对真实合资矿去重（如 Pueblo Viejo：Barrick 60% + Newmont 40%，Kibali：Barrick 45% + AngloGold 45%，全球仅计入 1 次 100% 物理产量）；单矿产量缺失严格保持“未披露”绝不折算为零；不在 {deduplicatedAssetSummary.period} 生效的矿权边（如{' '}
              {deduplicatedAssetSummary.excludedOutOfPeriod
                .map((x) => `${x.assetNameCn} 生效日 ${x.validFrom}`)
                .join('、') || '无'}
              ）已按期间剔除。
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-4 font-mono-num text-xs">
              {Object.entries(deduplicatedAssetSummary.summary.byOwner).map(([owner, stat]) => (
                <div key={owner} className="border border-[var(--atlas-line)] bg-[var(--atlas-paper)] p-2.5">
                  <div className="font-sans font-semibold text-[var(--atlas-text)]">{owner}</div>
                  <div className="mt-1 text-[11px] text-[var(--atlas-muted)]">
                    当期关联 {stat.assetCount} 座 · 有产量 {stat.validOutputAssetCount} / 缺披露 {stat.missingOutputAssetCount}
                    {stat.pendingClosingCount > 0 ? ` / 待交割 ${stat.pendingClosingCount}` : ''}
                  </div>
                  <div className="mt-0.5 font-bold text-[var(--atlas-ink)]">
                    权益：
                    {stat.equityOutputTonnes !== null
                      ? `${stat.equityOutputTonnes.toFixed(2)} t（覆盖 ${stat.validOutputAssetCount}/${stat.assetCount}）`
                      : '未披露（无有效单矿产量）'}
                  </div>
                  {stat.hasDayProratedSegments && (
                    <div className="text-[10px] text-[#9a3412]">
                      含按在持天数近似分摊段（详见导出 CSV）
                    </div>
                  )}
                  <div className="text-[10.5px] text-[var(--atlas-muted)]">
                    并表口径：{stat.disclosedConsolidatedTonnes ?? '待核原件(不反推)'}
                  </div>
                </div>
              ))}
            </div>

            {/* Interactive Expansion Ore-to-Metal & Outage/Equity Proration Verifiers */}
            <div className="mt-4 grid gap-4 border-t border-[var(--atlas-line)] pt-4 lg:grid-cols-2 text-xs">
              <div className="space-y-2 border border-[var(--atlas-line)] bg-[var(--atlas-paper)] p-3">
                <div className="font-bold text-[var(--atlas-text)]">
                  扩产矿石→金属量净增量校验（扣除旧线 + 防双重贫化）
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--atlas-muted)]">旧线处理量(t/y)</span>
                    <input type="number" value={expOldOre} onChange={(e) => setExpOldOre(Number(e.target.value) || 0)} className="mt-0.5 w-full border border-[#bbc7c3] bg-white px-2 py-1 text-right font-mono-num" />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--atlas-muted)]">新线处理量(t/y)</span>
                    <input type="number" value={expNewOre} onChange={(e) => setExpNewOre(Number(e.target.value) || 0)} className="mt-0.5 w-full border border-[#bbc7c3] bg-white px-2 py-1 text-right font-mono-num" />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--atlas-muted)]">品位 (g/t)</span>
                    <input type="number" step="0.1" value={expGrade} onChange={(e) => setExpGrade(Number(e.target.value) || 0)} className="mt-0.5 w-full border border-[#bbc7c3] bg-white px-2 py-1 text-right font-mono-num" />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--atlas-muted)]">选矿回收率(%)</span>
                    <input type="number" step="0.5" value={expRecoveryPct} onChange={(e) => setExpRecoveryPct(Number(e.target.value) || 0)} className="mt-0.5 w-full border border-[#bbc7c3] bg-white px-2 py-1 text-right font-mono-num" />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--atlas-muted)]">贫化率(%)</span>
                    <input type="number" step="1" disabled={expGradeAlreadyDiluted} value={expDilutionPct} onChange={(e) => setExpDilutionPct(Number(e.target.value) || 0)} className="mt-0.5 w-full border border-[#bbc7c3] bg-white px-2 py-1 text-right font-mono-num disabled:opacity-50" />
                  </label>
                  <label className="flex items-end pb-1 gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={expGradeAlreadyDiluted} onChange={(e) => setExpGradeAlreadyDiluted(e.target.checked)} className="accent-[var(--atlas-ink)]" />
                    <span className="text-[11px]">品位已含贫化</span>
                  </label>
                </div>
                <div className="flex flex-wrap justify-between gap-2 border-t border-[var(--atlas-line)] pt-2 font-mono-num">
                  <span>净增矿石 {(expansionCalc.netIncrementalOreTonnes / 10000).toFixed(1)} 万吨</span>
                  <span>有效入选品位 {expansionCalc.effectiveHeadGradeGt.toFixed(2)} g/t</span>
                  <strong className="text-[var(--atlas-focus)]">
                    净增金属量 {expansionCalc.incrementalMetalTonnes.toFixed(3)} t/y
                  </strong>
                </div>
              </div>

              <div className="space-y-2 border border-[var(--atlas-line)] bg-[var(--atlas-paper)] p-3">
                <div className="font-bold text-[var(--atlas-text)]">
                  重叠停产去重与年中股权变动折算（按日加权近似）
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--atlas-muted)]">年化100%产能(t)</span>
                    <input type="number" step="0.5" value={prorateAnnual100} onChange={(e) => setProrateAnnual100(Number(e.target.value) || 0)} className="mt-0.5 w-full border border-[#bbc7c3] bg-white px-2 py-1 text-right font-mono-num" />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--atlas-muted)]">统计年份</span>
                    <input type="number" value={prorateYear} onChange={(e) => setProrateYear(Number(e.target.value) || 2025)} className="mt-0.5 w-full border border-[#bbc7c3] bg-white px-2 py-1 text-right font-mono-num" />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--atlas-muted)]">股权变动生效日</span>
                    <input type="text" value={eqChangeDate} onChange={(e) => setEqChangeDate(e.target.value)} className="mt-0.5 w-full border border-[#bbc7c3] bg-white px-2 py-1 text-right font-mono-num" />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--atlas-muted)]">停产段1（起/止）</span>
                    <input type="text" value={`${outage1Start}~${outage1End}`} onChange={(e) => {
                      const [s, en] = e.target.value.split('~');
                      if (s) setOutage1Start(s.trim());
                      if (en) setOutage1End(en.trim());
                    }} className="mt-0.5 w-full border border-[#bbc7c3] bg-white px-1.5 py-1 font-mono-num text-[10.5px]" />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--atlas-muted)]">停产段2（重叠）</span>
                    <input type="text" value={`${outage2Start}~${outage2End}`} onChange={(e) => {
                      const [s, en] = e.target.value.split('~');
                      if (s) setOutage2Start(s.trim());
                      if (en) setOutage2End(en.trim());
                    }} className="mt-0.5 w-full border border-[#bbc7c3] bg-white px-1.5 py-1 font-mono-num text-[10.5px]" />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-[var(--atlas-muted)]">变动前/后权益%</span>
                    <div className="mt-0.5 flex gap-1">
                      <input type="number" value={eqBeforePct} onChange={(e) => setEqBeforePct(Number(e.target.value) || 0)} className="w-1/2 border border-[#bbc7c3] bg-white px-1 py-1 text-right font-mono-num" />
                      <input type="number" value={eqAfterPct} onChange={(e) => setEqAfterPct(Number(e.target.value) || 0)} className="w-1/2 border border-[#bbc7c3] bg-white px-1 py-1 text-right font-mono-num" />
                    </div>
                  </label>
                </div>
                <div className="flex flex-wrap justify-between gap-2 border-t border-[var(--atlas-line)] pt-2 font-mono-num">
                  <span>去重停产 {proratedCalc.outageDays} 天（运行 {proratedCalc.operatingDays} 天）</span>
                  <span>有效100%产量 {proratedCalc.effective100OutputTonnes.toFixed(2)} t</span>
                  <strong className="text-[var(--atlas-focus)]">
                    权益近似 {proratedCalc.effectiveEquityOutputTonnes.toFixed(2)} t
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* M5.B.2 Sell-Side Volume-Price Bridge */}
          <div className="border border-[var(--atlas-line)] bg-white p-4">
            <h3 className="text-[14px] font-bold text-[var(--atlas-text)]">
              同口径量价利桥接（V₀·ΔP / P₀·ΔV / ΔP·ΔV + 成本·税·汇率·少数权益）
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-4 text-xs">
              <label className="block">
                <span className="text-[var(--atlas-muted)]">基期销量 V₀</span>
                <input type="number" step="0.1" value={vpOldVol} onChange={(e) => setVpOldVol(Number(e.target.value) || 0)} className="mt-1 w-full border border-[#bbc7c3] px-2 py-1 text-right font-mono-num" />
              </label>
              <label className="block">
                <span className="text-[var(--atlas-muted)]">当期销量 V₁</span>
                <input type="number" step="0.1" value={vpNewVol} onChange={(e) => setVpNewVol(Number(e.target.value) || 0)} className="mt-1 w-full border border-[#bbc7c3] px-2 py-1 text-right font-mono-num" />
              </label>
              <label className="block">
                <span className="text-[var(--atlas-muted)]">基期均价 P₀</span>
                <input type="number" value={vpOldPrice} onChange={(e) => setVpOldPrice(Number(e.target.value) || 0)} className="mt-1 w-full border border-[#bbc7c3] px-2 py-1 text-right font-mono-num" />
              </label>
              <label className="block">
                <span className="text-[var(--atlas-muted)]">当期均价 P₁</span>
                <input type="number" value={vpNewPrice} onChange={(e) => setVpNewPrice(Number(e.target.value) || 0)} className="mt-1 w-full border border-[#bbc7c3] px-2 py-1 text-right font-mono-num" />
              </label>
              <label className="block">
                <span className="text-[var(--atlas-muted)]">成本变动 (+增本)</span>
                <input type="number" value={vpCostDelta} onChange={(e) => setVpCostDelta(Number(e.target.value) || 0)} className="mt-1 w-full border border-[#bbc7c3] px-2 py-1 text-right font-mono-num" />
              </label>
              <label className="block">
                <span className="text-[var(--atlas-muted)]">税费变动 (+增税)</span>
                <input type="number" value={vpTaxDelta} onChange={(e) => setVpTaxDelta(Number(e.target.value) || 0)} className="mt-1 w-full border border-[#bbc7c3] px-2 py-1 text-right font-mono-num" />
              </label>
              <label className="block">
                <span className="text-[var(--atlas-muted)]">汇兑影响 (+有利)</span>
                <input type="number" value={vpFxDelta} onChange={(e) => setVpFxDelta(Number(e.target.value) || 0)} className="mt-1 w-full border border-[#bbc7c3] px-2 py-1 text-right font-mono-num" />
              </label>
              <label className="block">
                <span className="text-[var(--atlas-muted)]">少数股东 (+扣减)</span>
                <input type="number" value={vpMinorityDelta} onChange={(e) => setVpMinorityDelta(Number(e.target.value) || 0)} className="mt-1 w-full border border-[#bbc7c3] px-2 py-1 text-right font-mono-num" />
              </label>
            </div>
            <div className="mt-3 grid gap-2 border-t border-[var(--atlas-line)] pt-3 font-mono-num text-xs sm:grid-cols-5">
              <div>
                <div className="text-[var(--atlas-muted)]">价格效应 V₀·ΔP</div>
                <div className="font-bold">{Math.round(vpBridge.priceEffect).toLocaleString('en-US')}</div>
              </div>
              <div>
                <div className="text-[var(--atlas-muted)]">销量效应 P₀·ΔV</div>
                <div className="font-bold">{Math.round(vpBridge.volumeEffect).toLocaleString('en-US')}</div>
              </div>
              <div>
                <div className="text-[var(--atlas-muted)]">交叉项 ΔP·ΔV</div>
                <div className="font-bold">{Math.round(vpBridge.mixInteractionEffect).toLocaleString('en-US')}</div>
              </div>
              <div>
                <div className="text-[var(--atlas-muted)]">成本/税/汇/少数合计</div>
                <div className="font-bold text-[var(--atlas-exception)]">
                  {Math.round(vpBridge.costImpact + vpBridge.taxImpact + vpBridge.fxImpact + vpBridge.minorityImpact).toLocaleString('en-US')}
                </div>
              </div>
              <div>
                <div className="text-[var(--atlas-muted)]">可解释净变动</div>
                <div className="font-bold text-[var(--atlas-focus)]">
                  {Math.round(vpBridge.explainedNetDelta).toLocaleString('en-US')}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function SupplyWaterfallSvg({
  base,
  pos,
  neg,
  decay,
  finalVal,
}: {
  base: number;
  pos: number;
  neg: number;
  decay: number;
  finalVal: number;
}) {
  // Dynamic zoomed axis around [base, afterPos, afterNeg, finalVal] so editable baseline/depletion always scales cleanly
  const afterPos = base + pos;
  const afterNeg = afterPos + neg;
  const rawMin = Math.min(base, afterPos, afterNeg, finalVal);
  const rawMax = Math.max(base, afterPos, afterNeg, finalVal);
  const span = Math.max(120, rawMax - rawMin);
  const yMin = Math.max(0, Math.floor((rawMin - span * 0.45) / 50) * 50);
  const yMax = Math.ceil((rawMax + span * 0.25) / 50) * 50;
  const tickStep = Math.max(50, Math.ceil((yMax - yMin) / 4 / 50) * 50);
  const yTicks: number[] = [];
  for (let t = yMin; t <= yMax; t += tickStep) {
    yTicks.push(t);
  }
  if (yTicks[yTicks.length - 1] !== yMax) {
    yTicks.push(yMax);
  }

  const width = 960;
  const height = 195;
  const padL = 56;
  const padR = 24;
  const padT = 24;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const clampY = (val: number) =>
    padT +
    plotH -
    Math.min(1, Math.max(0, (val - yMin) / Math.max(1, yMax - yMin))) * plotH;

  const steps = [
    {
      label: '1. 全球存量基准供给',
      from: yMin,
      to: base,
      display: `${base.toFixed(0)}t`,
      color: '#4D4B45',
    },
    {
      label: '2. 新建与复产项目爬坡',
      from: base,
      to: afterPos,
      display: `+${pos.toFixed(1)}t`,
      color: '#2F6655',
    },
    {
      label: '3. 显性停产/政策/工程扰动',
      from: afterPos,
      to: afterNeg,
      display: `${neg.toFixed(1)}t`,
      color: '#8F3A2F',
    },
    {
      label: '4. 未单列老矿自然品位衰减',
      from: afterNeg,
      to: finalVal,
      display: `${decay.toFixed(1)}t`,
      color: '#7C786E',
    },
    {
      label: '5. 推演有效矿产金总供给',
      from: yMin,
      to: finalVal,
      display: `${finalVal.toFixed(1)}t`,
      color: '#9A742B',
    },
  ];

  const slotW = plotW / steps.length;
  const barW = 72;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[680px]" data-testid="supply-waterfall-svg">
      {yTicks.map((yt) => {
        const y = clampY(yt);
        return (
          <g key={yt}>
            <line
              x1={padL}
              x2={width - padR}
              y1={y}
              y2={y}
              stroke={yt === base ? '#B9B0A0' : '#DED7C9'}
              strokeWidth={yt === base ? 1 : 0.75}
              strokeDasharray="3 2"
            />
            <text
              x={padL - 8}
              y={y + 3}
              textAnchor="end"
              fill="#7C786E"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
            >
              {yt}t
            </text>
          </g>
        );
      })}

      {steps.map((st, idx) => {
        const cx = padL + slotW * idx + slotW / 2;
        const x = cx - barW / 2;
        const yTop = Math.min(clampY(st.from), clampY(st.to));
        const yBot = Math.max(clampY(st.from), clampY(st.to));
        const h = Math.max(3, yBot - yTop);

        // Connector line to next floating bar
        const nextCx = padL + slotW * (idx + 1) + slotW / 2;
        const connectY = clampY(st.to);

        return (
          <g key={st.label}>
            <rect x={x} y={yTop} width={barW} height={h} fill={st.color} />
            {idx < steps.length - 1 && (
              <line
                x1={x + barW}
                x2={nextCx - barW / 2}
                y1={connectY}
                y2={connectY}
                stroke="#4D4B45"
                strokeWidth="0.9"
                strokeDasharray="2 2"
              />
            )}
            <text
              x={cx}
              y={yTop - 6}
              textAnchor="middle"
              fill={st.color}
              fontSize="10.5"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {st.display}
            </text>
            <text
              x={cx}
              y={height - 10}
              textAnchor="middle"
              fill="#1A1A18"
              fontSize="10.5"
              fontWeight="600"
            >
              {st.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
