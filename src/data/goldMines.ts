import type {
  CostTier,
  GoldMine,
  JurisdictionRisk,
  MarketSegment,
  MiningMethod,
  Region,
} from '../types/mine';
import { CHINA_LISTED_MINES } from './minesChina';
import { GLOBAL_LISTED_MINES } from './minesGlobal';

export const INDUSTRY_MEDIAN_AISC = 1350;

export const GOLD_MINES: GoldMine[] = [
  ...GLOBAL_LISTED_MINES,
  ...CHINA_LISTED_MINES,
];

/** Unique sorted list of listed company groups, prioritizing CN listed then global majors */
export const COMPANY_GROUPS: string[] = Array.from(
  new Set([
    ...CHINA_LISTED_MINES.map((m) => m.companyGroup),
    ...GLOBAL_LISTED_MINES.map((m) => m.companyGroup),
  ])
);

export function getCostTier(aisc: number): CostTier {
  if (aisc < 1000) return 'low';
  if (aisc <= 1300) return 'mid';
  return 'high';
}

export function getCostTierColor(tier: CostTier): string {
  switch (tier) {
    case 'low':
      return '#2F6655'; // oxidized copper green
    case 'mid':
      return '#9A742B'; // mineral gold
    case 'high':
      return '#8F3A2F'; // muted iron rust
  }
}

export function getRiskColor(risk: JurisdictionRisk): string {
  switch (risk) {
    case 'Tier-1':
      return '#2F6655'; // oxidized copper green
    case 'Tier-2':
      return '#9A742B'; // mineral gold
    case 'Tier-3':
      return '#8F3A2F'; // muted iron rust
  }
}

export function getSegmentColor(segment: MarketSegment): string {
  switch (segment) {
    case 'CN_LISTED':
      return '#9A742B'; // mineral gold
    case 'GLOBAL_LISTED':
      return '#2F6655'; // oxidized copper green
    case 'STATE_PRIVATE':
      return '#4D4B45'; // graphite secondary
  }
}

export function getCostTierLabel(tier: CostTier): string {
  switch (tier) {
    case 'low':
      return 'Q1 低成本 (<$1,000)';
    case 'mid':
      return 'Q2–Q3 中位 ($1,000–$1,300)';
    case 'high':
      return 'Q4 高成本 (>$1,300)';
  }
}

export function getRegionLabel(region: Region): string {
  const map: Record<Region, string> = {
    'North America': '北美',
    'Asia-Pacific': '亚太',
    Africa: '非洲',
    'Latin America': '拉美',
    Eurasia: '欧亚',
    Oceania: '大洋洲',
  };
  return map[region];
}

export function getMethodLabel(method: MiningMethod): string {
  const map: Record<MiningMethod, string> = {
    'Open Pit': '露天开采',
    Underground: '地下开采',
    Combined: '露地联合',
  };
  return map[method];
}

export function getMarketSegmentLabel(segment: MarketSegment): string {
  switch (segment) {
    case 'CN_LISTED':
      return 'A/H股中资矿企';
    case 'GLOBAL_LISTED':
      return '海外上市巨头';
    case 'STATE_PRIVATE':
      return '主权/国有巨头';
  }
}

export function getRiskBadge(risk: JurisdictionRisk): {
  label: string;
  className: string;
} {
  switch (risk) {
    case 'Tier-1':
      return {
        label: 'Tier-1 低风险法域',
        className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      };
    case 'Tier-2':
      return {
        label: 'Tier-2 中等风险',
        className: 'border-amber-200 bg-amber-50 text-amber-800',
      };
    case 'Tier-3':
      return {
        label: 'Tier-3 高地缘风险',
        className: 'border-rose-200 bg-rose-50 text-rose-700',
      };
  }
}

export const CAMERA_PRESETS: {
  id: string;
  label: string;
  center: [number, number];
  zoom: number;
  pitch?: number;
}[] = [
  { id: 'global', label: '全球总览', center: [22, 18], zoom: 1.65, pitch: 0 },
  { id: 'china-jiaodong', label: '中国胶东金矿带', center: [120.0, 37.38], zoom: 9.2, pitch: 20 },
  { id: 'nevada', label: '北美/内华达', center: [-100, 44], zoom: 3.1, pitch: 12 },
  { id: 'west-africa', label: '西非比里姆带', center: [-4.5, 9.5], zoom: 4.5, pitch: 10 },
  { id: 'south-america', label: '南美安第斯/圭亚那', center: [-65, -8], zoom: 2.9, pitch: 10 },
  { id: 'australia', label: '澳大利亚金矿带', center: [132, -28], zoom: 3.6, pitch: 10 },
];
