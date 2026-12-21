export type RouteCommodity = 'Au' | 'Cu';
export type RoutePage =
  | 'valuation'
  | 'map'
  | 'companies'
  | 'disruptions'
  | 'tools'
  | 'macro'
  | 'chain';

export type WaccModeParam = 'tiered' | 'uniform9' | 'uniform11';
export type GaPolicyParam = 'dedup' | 'uniform';
export type RefModeParam = 'snapshot' | 'manual';

export interface AtlasHashRoute {
  commodity: RouteCommodity;
  page: RoutePage;
  subtab: string | null;
  issuer: string | null;
  mode: WaccModeParam | null;
  ga: number | null;
  gaPolicy: GaPolicyParam | null;
  ref: number | null;
  refMode: RefModeParam | null;
  snap: string | null;
  view: 'table' | 'scatter' | null;
  samples: boolean | null;
}

const VALID_PAGES = new Set<RoutePage>([
  'valuation',
  'map',
  'companies',
  'disruptions',
  'tools',
  'macro',
  'chain',
]);

/**
 * Parses URL hash routes such as:
 *   #/au/valuation?issuer=zijin&mode=tiered&ga=7&gaPolicy=dedup&ref=3675.1
 *   #/au/map
 *   #/cu/valuation
 * Default root `/` or empty hash opens directly into `Au / valuation` ("公司比较").
 */
export function parseAtlasHash(hashString: string): AtlasHashRoute {
  const cleaned = hashString.replace(/^#\/?/, '').trim();
  if (!cleaned) {
    return {
      commodity: 'Au',
      page: 'valuation',
      subtab: null,
      issuer: null,
      mode: null,
      ga: null,
      gaPolicy: null,
      ref: null,
      refMode: null,
      snap: null,
      view: null,
      samples: null,
    };
  }

  const [pathPart, queryPart] = cleaned.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const rawCommodity = (segments[0] ?? 'au').toLowerCase();
  const commodity: RouteCommodity = rawCommodity === 'cu' ? 'Cu' : 'Au';

  const rawPage = (segments[1] ?? 'valuation').toLowerCase() as RoutePage;
  let page: RoutePage = VALID_PAGES.has(rawPage) ? rawPage : 'valuation';
  if (commodity === 'Cu' && page === 'macro') {
    page = 'valuation';
  }

  const params = new URLSearchParams(queryPart ?? '');
  const issuer = params.get('issuer')?.trim() || null;
  const subtab = params.get('subtab')?.trim() || null;
  const rawMode = params.get('mode');
  const mode: WaccModeParam | null =
    rawMode === 'tiered' || rawMode === 'uniform9' || rawMode === 'uniform11'
      ? rawMode
      : null;

  const rawGa = params.get('ga');
  const parsedGa = rawGa !== null && rawGa !== '' ? Number(rawGa) : NaN;
  const ga = Number.isFinite(parsedGa) && parsedGa >= 0 && parsedGa <= 20 ? parsedGa : null;

  const rawGaPolicy = params.get('gaPolicy');
  const gaPolicy: GaPolicyParam | null =
    rawGaPolicy === 'dedup' || rawGaPolicy === 'uniform' ? rawGaPolicy : null;

  const rawRef = params.get('ref');
  const parsedRef = rawRef !== null && rawRef !== '' ? Number(rawRef) : NaN;
  const ref = Number.isFinite(parsedRef) && parsedRef > 0 ? parsedRef : null;

  const rawRefMode = params.get('refMode');
  const refMode: RefModeParam | null =
    rawRefMode === 'snapshot' || rawRefMode === 'manual' ? rawRefMode : null;

  const snap = params.get('snap')?.trim() || null;
  const rawView = params.get('view');
  const view = rawView === 'table' || rawView === 'scatter' ? rawView : null;

  const rawSamples = params.get('samples');
  const samples =
    rawSamples === '1' || rawSamples === 'true'
      ? true
      : rawSamples === '0' || rawSamples === 'false'
        ? false
        : null;

  return {
    commodity,
    page,
    subtab,
    issuer,
    mode,
    ga,
    gaPolicy,
    ref,
    refMode,
    snap,
    view,
    samples,
  };
}

export function serializeAtlasHash(
  route: Partial<AtlasHashRoute> & {
    commodity: RouteCommodity;
    page: RoutePage;
  }
): string {
  const c = route.commodity.toLowerCase();
  const params = new URLSearchParams();
  if (route.subtab) params.set('subtab', route.subtab);
  if (route.issuer) params.set('issuer', route.issuer);
  if (route.mode) params.set('mode', route.mode);
  if (route.ga !== null && route.ga !== undefined && Number.isFinite(route.ga)) {
    params.set('ga', String(route.ga));
  }
  if (route.gaPolicy) params.set('gaPolicy', route.gaPolicy);
  if (
    route.refMode === 'manual' &&
    route.ref !== null &&
    route.ref !== undefined &&
    Number.isFinite(route.ref)
  ) {
    params.set('refMode', 'manual');
    params.set('ref', String(route.ref));
  } else if (route.refMode === 'snapshot') {
    params.set('refMode', 'snapshot');
  }
  if (route.snap) params.set('snap', route.snap);
  if (route.view && route.view !== 'table') params.set('view', route.view);
  if (route.samples === true) params.set('samples', '1');

  const qs = params.toString();
  return `#/${c}/${route.page}${qs ? `?${qs}` : ''}`;
}
