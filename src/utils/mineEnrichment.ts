import type { GoldMine } from '../types/mine';
import type { ReserveStandard } from '../types/company';
import { COMPANY_PROFILE_MAP } from '../data/companyProfiles';
import { METALLOGENIC_BELTS } from '../data/metallogenicBelts';

export interface EnrichedMineSpecs {
  /** Strictly disclosed resources from filings (null if undisclosed — used in formal tables & ranking!) */
  disclosedResourcesTonnes: number | null;
  /** True when estimatedResourcesTonnes was inferred via corporate ratio (demo/illustrative only) */
  isResourcesEstimated: boolean;
  /**
   * Disclosed resources when present, otherwise illustrative corporate-ratio estimate (1.45–2.6x, fallback 1.85x).
   * Preserved for backward-compatible verification; MUST NOT be used for formal reserve-conversion or life ranking!
   */
  estimatedResourcesTonnes: number | null;
  /** Strictly disclosed reserve-to-resource ratio (null unless both reserves and disclosed resources exist) */
  disclosedReserveToResourcePct: number | null;
  /** Legacy ratio using estimatedResourcesTonnes (demo only when isResourcesEstimated=true) */
  reserveToResourcePct: number | null;
  standard: ReserveStandard;
  resourceInclusivityNote: string;
  processRoute: string;
  beltNameCn: string;
  filingSource: string;
}

function pointInBox(
  coords: [number, number],
  polygon: [number, number][]
): boolean {
  const lngs = polygon.map((p) => p[0]);
  const lats = polygon.map((p) => p[1]);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  return (
    coords[0] >= minLng &&
    coords[0] <= maxLng &&
    coords[1] >= minLat &&
    coords[1] <= maxLat
  );
}

function inferProcessRoute(mine: GoldMine): string {
  if (mine.method === 'Undisclosed' || mine.depositType === '未披露') return '未披露';
  const d = mine.depositType;
  const thesis = mine.thesis;
  if (thesis.includes('BIOX') || d.includes('生物氧化')) {
    return '浮选 + BIOX 生物氧化 + 炭浆氰化 (CIL)';
  }
  if (
    thesis.includes('高压釜') ||
    thesis.includes('加压') ||
    (d.includes('卡林型') && mine.gradeGt !== null && mine.gradeGt >= 2.5)
  ) {
    return '高压釜预氧化 (POX) / 焙烧 + 炭浸法 (CIL)';
  }
  if (thesis.includes('堆浸') || d.includes('堆浸') || (mine.gradeGt !== null && mine.gradeGt <= 0.65)) {
    return '破碎团聚堆浸 (Heap Leach) + 活性炭吸附';
  }
  if (d.includes('斑岩') || mine.byProducts.some((b) => b.includes('铜'))) {
    return '重选 + 铜金混合/优先浮选 + 尾渣氰化';
  }
  if (mine.byProducts.some((b) => b.includes('锑'))) {
    return '重选 + 浮选金锑分离 + 鼓风炉/湿法提纯';
  }
  return '碎磨重选 + 全泥氰化炭浆法 (CIL/CIP)';
}

/**
 * Resolves foundational geological, metallurgical, and corporate disclosure metadata
 * for any mine in GOLD_MINES without altering original core figures.
 * Strictly separates disclosed resources from illustrative ratio estimates (A04).
 */
export function getEnrichedMineSpecs(mine: GoldMine): EnrichedMineSpecs {
  const parentProfile = COMPANY_PROFILE_MAP[mine.companyGroup];

  const disclosedResourcesTonnes =
    mine.resourcesTonnes !== undefined && mine.resourcesTonnes !== null
      ? mine.resourcesTonnes
      : null;

  const parentResRatio =
    parentProfile && parentProfile.annualReportGold.totalReservesTonnes > 0
      ? parentProfile.annualReportGold.totalResourcesTonnes /
        parentProfile.annualReportGold.totalReservesTonnes
      : 1.85;

  const clampedRatio = Math.min(2.6, Math.max(1.45, parentResRatio));
  const isResourcesEstimated =
    disclosedResourcesTonnes === null &&
    mine.reservesTonnes !== null &&
    mine.reservesTonnes > 0;

  const estimatedResourcesTonnes =
    disclosedResourcesTonnes ??
    (mine.reservesTonnes !== null && mine.reservesTonnes > 0
      ? Number((mine.reservesTonnes * clampedRatio).toFixed(3))
      : null);

  const disclosedReserveToResourcePct =
    disclosedResourcesTonnes !== null &&
    disclosedResourcesTonnes > 0 &&
    mine.reservesTonnes !== null
      ? Math.round((mine.reservesTonnes / disclosedResourcesTonnes) * 100)
      : null;

  const reserveToResourcePct =
    estimatedResourcesTonnes !== null &&
    estimatedResourcesTonnes > 0 &&
    mine.reservesTonnes !== null
      ? Math.round((mine.reservesTonnes / estimatedResourcesTonnes) * 100)
      : null;

  const standard: ReserveStandard =
    parentProfile?.annualReportGold.standard ??
    (mine.marketSegment === 'CN_LISTED' ? '国标 GB / JORC' : 'NI 43-101');

  const resourceInclusivityNote =
    standard.includes('GB')
      ? '国标资源量口径通常含储量，严禁与储量直接相加；具体以矿山年报附注为准。'
      : 'CRIRSCO (JORC / NI 43-101 / S-K 1300) 资源量需核对为含储量 (Inclusive) 或不含储量 (Exclusive)，严禁直接相加。';

  const matchedBelt = METALLOGENIC_BELTS.find((b) =>
    pointInBox(mine.coordinates, b.polygon)
  );

  let beltNameCn = matchedBelt?.nameCn ?? '';
  if (!beltNameCn) {
    if (mine.countryCn === '圭亚那' || mine.countryCn === '苏里南') {
      beltNameCn = '南美圭亚那地盾绿岩成矿省';
    } else if (
      mine.countryCn === '巴布亚新几内亚' ||
      mine.countryCn === '印度尼西亚' ||
      mine.countryCn === '所罗门群岛' ||
      mine.countryCn === '斐济'
    ) {
      beltNameCn = '西南太平洋岛弧斑岩—浅成热液带';
    } else if (mine.countryCn === '坦桑尼亚' || mine.countryCn === '刚果(金)') {
      beltNameCn = '中东非太古宙克拉通绿岩带';
    } else if (mine.countryCn === '俄罗斯') {
      beltNameCn = '西伯利亚叶尼塞山脉造山成矿省';
    } else if (mine.countryCn === '中国') {
      beltNameCn = '中国陆块造山及岩浆热液成矿区';
    } else {
      beltNameCn = `${mine.countryCn}区域主干成矿带`;
    }
  }

  return {
    disclosedResourcesTonnes,
    isResourcesEstimated,
    estimatedResourcesTonnes,
    disclosedReserveToResourcePct,
    reserveToResourcePct,
    standard,
    resourceInclusivityNote,
    processRoute: inferProcessRoute(mine),
    beltNameCn,
    filingSource:
      parentProfile?.filingSource ?? `${mine.companyGroup} 公开年度报告及技术披露`,
  };
}
