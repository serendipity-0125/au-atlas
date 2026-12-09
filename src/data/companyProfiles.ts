import type {
  BusinessModelType,
  CompanyProfile,
  MarketCategory,
} from '../types/company';
import type { GoldMine } from '../types/mine';
import { GOLD_MINES } from './goldMines';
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
  trackedWeightedAisc: number;
  /** Ratio of tracked flagship mine equity output to corporate annual report mined gold output */
  coverageRatioPct: number;
}

export function buildCompanyAggregates(): CompanyWithMineAggregates[] {
  return COMPANY_PROFILES.map((profile) => {
    const trackedMines = GOLD_MINES.filter(
      (m) => m.companyGroup === profile.companyGroup
    ).sort((a, b) => b.outputTonnes - a.outputTonnes);

    const tracked100OutputTonnes = trackedMines.reduce(
      (acc, m) => acc + m.outputTonnes,
      0
    );
    const trackedEquityOutputTonnes = trackedMines.reduce(
      (acc, m) => acc + (m.outputTonnes * m.equityPct) / 100,
      0
    );
    const trackedEquityReservesTonnes = trackedMines.reduce(
      (acc, m) => acc + (m.reservesTonnes * m.equityPct) / 100,
      0
    );
    const trackedWeightedAisc =
      trackedEquityOutputTonnes > 0
        ? Math.round(
            trackedMines.reduce(
              (acc, m) =>
                acc + m.aiscUsdPerOz * ((m.outputTonnes * m.equityPct) / 100),
              0
            ) / trackedEquityOutputTonnes
          )
        : profile.annualReportGold.corpAiscUsdOz;

    const corpOut = profile.annualReportGold.corpMinedGoldTonnes;
    // Note: in-construction mines (e.g., Haiyu / Shaling / Namdini) have target run-rate in outputTonnes,
    // so cap display coverage cleanly at 100% when ramp-up run-rate exceeds historical FY24 actuals.
    const rawCoverage = corpOut > 0 ? (trackedEquityOutputTonnes / corpOut) * 100 : 100;
    const coverageRatioPct = Math.min(100, Math.round(rawCoverage));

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
