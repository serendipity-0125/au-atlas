import type {
  BusinessModelType,
  CompanyProfile,
  MarketCategory,
} from '../types/company';
import type { GoldMine } from '../types/mine';
import { GOLD_MINES, isPositive, weightedMineAisc } from './goldMines';
import { CHINA_COMPANY_PROFILES } from './companiesChina';
import { GLOBAL_COMPANY_PROFILES } from './companiesGlobal';

export const COMPANY_PROFILES: CompanyProfile[] = [
  ...CHINA_COMPANY_PROFILES,
  ...GLOBAL_COMPANY_PROFILES,
];

export const COMPANY_PROFILE_MAP: Record<string, CompanyProfile> = Object.fromEntries(
  COMPANY_PROFILES.map((p) => [p.companyGroup, p])
);

export interface CompanyWithMineAggregates {
  profile: CompanyProfile;
  trackedMines: GoldMine[];
  tracked100OutputTonnes: number;
  trackedEquityOutputTonnes: number;
  trackedEquityReservesTonnes: number;
  trackedWeightedAisc: number | null;
  /** Ratio of tracked mine equity output to corporate annual report mined gold output */
  coverageRatioPct: number;
}

export function buildCompanyAggregates(): CompanyWithMineAggregates[] {
  return COMPANY_PROFILES.map((profile) => {
    const trackedMines = GOLD_MINES.filter(
      (m) => m.companyGroup === profile.companyGroup
    ).sort((a, b) =>
      (b.outputTonnes ?? -1) - (a.outputTonnes ?? -1) ||
      (b.reservesTonnes ?? -1) - (a.reservesTonnes ?? -1)
    );

    let tracked100OutputTonnes = 0;
    let trackedEquityOutputTonnes = 0;
    let trackedEquityReservesTonnes = 0;
    for (const mine of trackedMines) {
      if (mine.groupOnly) continue;
      const stake = (mine.equityPct ?? 0) / 100;
      if (isPositive(mine.outputTonnes)) {
        tracked100OutputTonnes += mine.outputTonnes;
        trackedEquityOutputTonnes += mine.outputTonnes * stake;
      }
      if (isPositive(mine.reservesTonnes)) {
        trackedEquityReservesTonnes += mine.reservesTonnes * stake;
      }
    }
    const trackedWeightedAisc = weightedMineAisc(trackedMines, 'equity');
    const corpOut = profile.annualReportGold.corpMinedGoldTonnes;
    const coverageRatioPct = corpOut > 0 ? Math.round(100 * trackedEquityOutputTonnes / corpOut) : 0;

    return {
      profile,
      trackedMines,
      tracked100OutputTonnes,
      trackedEquityOutputTonnes,
      trackedEquityReservesTonnes,
      trackedWeightedAisc,
      coverageRatioPct,
    };
  });
}

export function getMarketCategoryLabel(cat: MarketCategory): string {
  switch (cat) {
    case 'A_SHARE':
      return 'A股主板/创业板';
    case 'AH_DUAL':
      return 'A+H 两地上市';
    case 'HK_SHARE':
      return '港股主板';
    case 'OVERSEAS':
      return '美/加/澳/英上市';
    case 'STATE_UNLISTED':
      return '主权国有 (拟IPO)';
  }
}

export const BUSINESS_MODEL_OPTIONS: { key: BusinessModelType | 'ALL'; label: string }[] = [
  { key: 'ALL', label: '全部业务类型' },
  { key: '纯矿产金', label: '纯矿产金' },
  { key: '金铜多金属', label: '金铜多金属' },
  { key: '金锑多金属', label: '金锑多金属' },
  { key: '采冶一体化', label: '采冶一体化' },
];
