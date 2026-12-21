export interface MacroMonthlyObs {
  ym: string;
  goldUsdOz: number;
  tips10yPct: number;
  broadUsd: number;
  breakeven10yPct: number;
  gldPrice: number;
  cnEtf518880: number;
  /** Point-by-point provenance (P1-4) */
  goldOrigin?: 'observed_proxy' | 'unverified_legacy';
  tipsOrigin?: 'observed_fred' | 'fisher_proxy_tnx_minus_bei' | 'unverified_legacy';
  beiOrigin?: 'observed_fred' | 'interpolated_future_anchor_expost' | 'unverified_legacy';
  usdOrigin?: 'observed' | 'carried_forward' | 'unverified_legacy';
  usesFutureAnchor?: boolean;
  availableAt?: string | null;
}

export interface CftcCotWeek {
  date: string;
  /** Tuesday statistical report date */
  reportDate?: string;
  /** Friday 15:30 ET public release date */
  releaseDate?: string;
  mmLongContracts: number;
  mmShortContracts: number;
  mmNetContracts: number;
  openInterest: number;
  mmNetPctOi: number;
  producerShortContracts: number;
}

export interface CbEtfQuarterRow {
  quarter: string;
  cbNetTonnes: number;
  pbocTonnes: number;
  globalEtfTonnes: number;
  etfFlowTonnes: number;
}

export interface RoyaltyPeerQuote {
  name: string;
  ticker: string;
  sharesM: number;
  netDebtUsdM: number;
  geoKoz: number;
  cashCostUsdOz: number;
  ebitdaMarginPct: number;
  employees: number;
  flagshipStreams: string;
  sharePriceUsd: number | null;
  marketCapUsdM: number | null;
  evUsdM: number | null;
  quoteStatus?: 'observed' | 'cached' | 'missing';
  observedAtUtc?: string | null;
  fetchedAtUtc?: string | null;
}

export interface MacroAlphaPayload {
  updatedAtUtc: string;
  monthlyCount: number;
  cftcWeeksCount: number;
  latestCotPercentile: number;
  sources: {
    macro: string;
    prices: string;
    cftc: string;
    centralBanks: string;
  };
  royaltyPeers: RoyaltyPeerQuote[];
  centralBankEtfQuarterly: CbEtfQuarterRow[];
  cftcWeeklyCot: CftcCotWeek[];
  monthlySeries: MacroMonthlyObs[];
}

export interface KalmanHyperParams {
  /** End YYYY-MM of pre-break traditional TIPS-USD regime (default '2021-12') */
  regimeBreakYm: string;
  /** Multiplier on state drift covariance Q (0.15 = ultra-smooth, 1.0 = balanced, 4.0 = fast adaptive) */
  driftScaleQ: number;
  /** Observation noise standard deviation sigma_R in $/oz (default 95) */
  obsNoiseStdUsd: number;
}

export interface KalmanPoint {
  ym: string;
  actualGold: number;
  tips10yPct: number;
  broadUsd: number;
  /** Pre-2022 fixed-parameter OLS macro fair value ($/oz) */
  oldRegimeFairGold: number;
  /** Structural de-dollarization & sovereign central bank premium: Actual - OldRegime ($/oz) */
  sovereignPremiumUsd: number;
  /** Prior 1-step-ahead Kalman predicted gold price ($/oz) */
  kalmanPriorGold: number;
  /** Posterior filtered Kalman dynamic equilibrium gold price ($/oz) */
  kalmanFilteredGold: number;
  /** Time-varying intercept alpha_t ($/oz at TIPS=0%, BroadUSD=100) */
  alphaT: number;
  /** Time-varying sensitivity to 10Y TIPS ($/oz per +1% real yield) */
  betaTipsT: number;
  /** Time-varying sensitivity to Broad USD Index ($/oz per +1 pt USD) */
  betaUsdT: number;
  /** Standardized innovation Z-score: (Actual - Prior) / sqrt(S_t) */
  tacticalZScore: number;
}

export interface KalmanModelResult {
  points: KalmanPoint[];
  oldRegimeParams: {
    alpha: number;
    betaTips: number;
    betaUsd: number;
    rSquared: number;
  };
  latest: KalmanPoint | null;
}

type Vec3 = [number, number, number];
type Mat3 = [Vec3, Vec3, Vec3];

function solve3x3(A: Mat3, b: Vec3): Vec3 {
  const M: number[][] = [
    [A[0][0], A[0][1], A[0][2], b[0]],
    [A[1][0], A[1][1], A[1][2], b[1]],
    [A[2][0], A[2][1], A[2][2], b[2]],
  ];

  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let row = col + 1; row < 3; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[pivot][col])) {
        pivot = row;
      }
    }
    [M[col], M[pivot]] = [M[pivot], M[col]];

    const diag = M[col][col] || 1e-8;
    for (let j = col; j < 4; j++) M[col][j] /= diag;

    for (let row = 0; row < 3; row++) {
      if (row !== col) {
        const factor = M[row][col];
        for (let j = col; j < 4; j++) {
          M[row][j] -= factor * M[col][j];
        }
      }
    }
  }
  return [M[0][3], M[1][3], M[2][3]];
}

function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function matVec3(P: Mat3, x: Vec3): Vec3 {
  return [dot3(P[0], x), dot3(P[1], x), dot3(P[2], x)];
}

/**
 * Runs:
 * 1) Pre-break OLS regression on [2012-01 .. regimeBreakYm] to lock the classical TIPS + USD pricing anchor;
 * 2) 3-state Time-Varying Parameter Kalman Filter over the entire monthly history to separate
 *    evolving structural sovereign drift (alpha_t), TIPS beta attenuation, and tactical Z-score.
 */
export function runKalmanGoldDecomposition(
  series: MacroMonthlyObs[],
  hyper: KalmanHyperParams
): KalmanModelResult {
  if (series.length === 0) {
    return {
      points: [],
      oldRegimeParams: { alpha: 1650, betaTips: -280, betaUsd: -14, rSquared: 0 },
      latest: null,
    };
  }

  const preBreak = series.filter((s) => s.ym <= hyper.regimeBreakYm);
  const trainSet = preBreak.length >= 18 ? preBreak : series.slice(0, Math.min(60, series.length));

  // Build X^T X and X^T y with x = [1, tips10yPct, broadUsd - 100]
  const XtX: Mat3 = [
    [1e-5, 0, 0],
    [0, 1e-5, 0],
    [0, 0, 1e-5],
  ];
  const Xty: Vec3 = [0, 0, 0];

  for (const row of trainSet) {
    const x: Vec3 = [1, row.tips10yPct, row.broadUsd - 100];
    const y = row.goldUsdOz;
    for (let i = 0; i < 3; i++) {
      Xty[i] += x[i] * y;
      for (let j = 0; j < 3; j++) {
        XtX[i][j] += x[i] * x[j];
      }
    }
  }

  const olsTheta = solve3x3(XtX, Xty);

  // Compute pre-break R^2
  const meanY = trainSet.reduce((a, r) => a + r.goldUsdOz, 0) / trainSet.length;
  let ssTot = 0;
  let ssRes = 0;
  for (const row of trainSet) {
    const x: Vec3 = [1, row.tips10yPct, row.broadUsd - 100];
    const pred = dot3(olsTheta, x);
    ssTot += (row.goldUsdOz - meanY) ** 2;
    ssRes += (row.goldUsdOz - pred) ** 2;
  }
  const rSquared = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 0;

  // Initialize Time-Varying Kalman State
  let theta: Vec3 = [olsTheta[0], olsTheta[1], olsTheta[2]];
  let P: Mat3 = [
    [140 * 140, 0, 0],
    [0, 55 * 55, 0],
    [0, 0, 7 * 7],
  ];

  const qScale = Math.max(0.05, hyper.driftScaleQ);
  const qDiag: Vec3 = [
    950 * qScale, // monthly variance drift of neutral intercept alpha_t (($31/mo)^2 * scale)
    28 * qScale, // monthly drift of TIPS slope beta_1,t
    0.85 * qScale, // monthly drift of USD slope beta_2,t
  ];
  const R = Math.max(20, hyper.obsNoiseStdUsd) ** 2;

  const points: KalmanPoint[] = [];

  for (const row of series) {
    const x: Vec3 = [1, row.tips10yPct, row.broadUsd - 100];
    const y = row.goldUsdOz;

    // 1. Prediction Step: P_{t|t-1} = P_{t-1|t-1} + Q
    const Ppred: Mat3 = [
      [P[0][0] + qDiag[0], P[0][1], P[0][2]],
      [P[1][0], P[1][1] + qDiag[1], P[1][2]],
      [P[2][0], P[2][1], P[2][2] + qDiag[2]],
    ];
    const priorGold = dot3(theta, x);

    // 2. Innovation & Variance: S_t = x^T P_{t|t-1} x + R
    const Px = matVec3(Ppred, x);
    const S = Math.max(1, dot3(x, Px) + R);
    const err = y - priorGold;
    const zScore = err / Math.sqrt(S);

    // 3. Kalman Gain: K_t = P_{t|t-1} x / S_t
    const K: Vec3 = [Px[0] / S, Px[1] / S, Px[2] / S];

    // 4. Posterior State & Covariance Update
    const nextTheta: Vec3 = [
      theta[0] + K[0] * err,
      theta[1] + K[1] * err,
      theta[2] + K[2] * err,
    ];

    // P_{t|t} = P_{t|t-1} - K (x^T P_{t|t-1})
    const xTP: Vec3 = [
      x[0] * Ppred[0][0] + x[1] * Ppred[1][0] + x[2] * Ppred[2][0],
      x[0] * Ppred[0][1] + x[1] * Ppred[1][1] + x[2] * Ppred[2][1],
      x[0] * Ppred[0][2] + x[1] * Ppred[1][2] + x[2] * Ppred[2][2],
    ];
    const nextP: Mat3 = [
      [
        Ppred[0][0] - K[0] * xTP[0],
        Ppred[0][1] - K[0] * xTP[1],
        Ppred[0][2] - K[0] * xTP[2],
      ],
      [
        Ppred[1][0] - K[1] * xTP[0],
        Ppred[1][1] - K[1] * xTP[1],
        Ppred[1][2] - K[1] * xTP[2],
      ],
      [
        Ppred[2][0] - K[2] * xTP[0],
        Ppred[2][1] - K[2] * xTP[1],
        Ppred[2][2] - K[2] * xTP[2],
      ],
    ];

    theta = nextTheta;
    P = nextP;

    const filteredGold = dot3(theta, x);
    const oldFair = dot3(olsTheta, x);

    points.push({
      ym: row.ym,
      actualGold: y,
      tips10yPct: row.tips10yPct,
      broadUsd: row.broadUsd,
      oldRegimeFairGold: Math.round(oldFair),
      sovereignPremiumUsd: Math.round(y - oldFair),
      kalmanPriorGold: Math.round(priorGold),
      kalmanFilteredGold: Math.round(filteredGold),
      alphaT: Math.round(theta[0]),
      betaTipsT: Number(theta[1].toFixed(1)),
      betaUsdT: Number(theta[2].toFixed(1)),
      tacticalZScore: Number(zScore.toFixed(2)),
    });
  }

  return {
    points,
    oldRegimeParams: {
      alpha: Math.round(olsTheta[0]),
      betaTips: Number(olsTheta[1].toFixed(1)),
      betaUsd: Number(olsTheta[2].toFixed(1)),
      rSquared: Number(rSquared.toFixed(3)),
    },
    latest: points[points.length - 1] ?? null,
  };
}
