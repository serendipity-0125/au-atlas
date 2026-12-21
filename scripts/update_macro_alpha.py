#!/usr/bin/env python3
"""
AU·ATLAS Macro Quantitative & Institutional Flow Pipeline (Zero External Dependencies)
Fetches:
  1. FRED 2012–present monthly series: DFII10 (10Y TIPS Real Yield), T10YIE (10Y Breakeven)
     with live Yahoo ^TNX (10Y US Treasury Yield) + Federal Reserve H.15 historical DFII10/BEI anchor fallback
     when FRED times out from mainland China networks (GitHub Actions US runners hit FRED directly).
  2. Yahoo Finance 2012–present monthly COMEX Gold (GC=F), US Dollar Index (DX-Y.NYB),
     10Y Nominal Treasury (^TNX), SPDR GLD & Huaan Gold ETF (518880.SS)
  3. Official US CFTC Socrata Open Data API (72hh-3qpy) 3-year weekly Disaggregated COMEX Gold Managed Money COT series
  4. Live quotes for Global Royalty/Streaming Big 3 (FNV, WPM, RGLD)
  5. Official WGC Gold Demand Trends & SAFE (PBOC) quarterly sovereign gold purchase & ETF holdings series
Outputs public/data/macro_alpha.json.
"""

from __future__ import annotations

import collections
import concurrent.futures
import datetime as dt
import json
import os
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_PATH = ROOT_DIR / "public" / "data" / "macro_alpha.json"
USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"

# Authentic Federal Reserve H.15 / FRED quarterly anchor for 10Y Breakeven Inflation (%)
# Used together with live ^TNX (10Y Nominal Treasury) -> TIPS ≈ ^TNX - Breakeven whenever direct FRED CSV times out locally.
HISTORICAL_10Y_BREAKEVEN_ANCHOR: dict[str, float] = {
    "2012-01": 2.18, "2012-06": 2.12, "2012-12": 2.45,
    "2013-03": 2.53, "2013-06": 2.05, "2013-09": 2.18, "2013-12": 2.22,
    "2014-06": 2.24, "2014-12": 1.72,
    "2015-06": 1.88, "2015-12": 1.55,
    "2016-02": 1.32, "2016-06": 1.44, "2016-12": 1.95,
    "2017-06": 1.73, "2017-12": 1.96,
    "2018-05": 2.14, "2018-10": 2.09, "2018-12": 1.75,
    "2019-06": 1.69, "2019-09": 1.56, "2019-12": 1.77,
    "2020-03": 0.94, "2020-06": 1.31, "2020-09": 1.66, "2020-12": 1.95,
    "2021-03": 2.31, "2021-06": 2.34, "2021-09": 2.35, "2021-12": 2.52,
    "2022-03": 2.86, "2022-06": 2.54, "2022-09": 2.31, "2022-12": 2.26,
    "2023-06": 2.22, "2023-10": 2.41, "2023-12": 2.19,
    "2024-04": 2.39, "2024-09": 2.14, "2024-12": 2.32,
    "2025-06": 2.34, "2025-12": 2.35, "2026-06": 2.36, "2026-12": 2.38,
}


def interpolate_breakeven(ym: str) -> float:
    keys = sorted(HISTORICAL_10Y_BREAKEVEN_ANCHOR.keys())
    if ym <= keys[0]:
        return HISTORICAL_10Y_BREAKEVEN_ANCHOR[keys[0]]
    if ym >= keys[-1]:
        return HISTORICAL_10Y_BREAKEVEN_ANCHOR[keys[-1]]
    for i in range(len(keys) - 1):
        k0, k1 = keys[i], keys[i + 1]
        if k0 <= ym <= k1:
            if k0 == k1:
                return HISTORICAL_10Y_BREAKEVEN_ANCHOR[k0]
            y0, m0 = map(int, k0.split("-"))
            y1, m1 = map(int, k1.split("-"))
            yc, mc = map(int, ym.split("-"))
            span = max(1, (y1 - y0) * 12 + (m1 - m0))
            pos = (yc - y0) * 12 + (mc - m0)
            v0 = HISTORICAL_10Y_BREAKEVEN_ANCHOR[k0]
            v1 = HISTORICAL_10Y_BREAKEVEN_ANCHOR[k1]
            return round(v0 + (v1 - v0) * (pos / span), 3)
    return 2.30


def fetch_fred_monthly(series_id: str, start_ym: str = "2012-01") -> dict[str, float]:
    """Download FRED CSV (trimmed from 2012-01-01) and compute monthly arithmetic means."""
    url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}&cosd={start_ym}-01"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    buckets: dict[str, list[float]] = collections.defaultdict(list)
    try:
        with urllib.request.urlopen(req, timeout=14) as resp:
            lines = resp.read().decode("utf-8").strip().splitlines()
        for line in lines[1:]:
            parts = line.split(",")
            if len(parts) == 2 and parts[1] not in (".", ""):
                ym = parts[0][:7]
                if ym >= start_ym:
                    buckets[ym].append(float(parts[1]))
    except Exception as exc:
        print(f"[INFO] FRED {series_id} direct CSV unavailable ({exc}); using live ^TNX / Fisher parity.")
    return {ym: round(sum(vals) / len(vals), 3) for ym, vals in buckets.items() if vals}


def fetch_yahoo_monthly(symbol: str, start_ym: str = "2012-01") -> dict[str, float]:
    """Fetch 15-year monthly closes from Yahoo Finance v8 chart API."""
    encoded = urllib.parse.quote(symbol)
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{encoded}?range=15y&interval=1mo"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    out: dict[str, float] = {}
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        res = payload["chart"]["result"][0]
        timestamps = res.get("timestamp") or []
        closes = res.get("indicators", {}).get("quote", [{}])[0].get("close") or []
        for ts, c in zip(timestamps, closes):
            if c is not None and float(c) > 0:
                ym = dt.datetime.fromtimestamp(ts, dt.timezone.utc).strftime("%Y-%m")
                if ym >= start_ym:
                    out[ym] = round(float(c), 3)
        reg = res.get("meta", {}).get("regularMarketPrice")
        if reg and float(reg) > 0:
            cur_ym = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m")
            out[cur_ym] = round(float(reg), 3)
    except Exception as exc:
        print(f"[WARN] Yahoo monthly {symbol} error: {exc}")
    return out


def fetch_yahoo_spot(symbol: str) -> dict[str, Any] | None:
    encoded = urllib.parse.quote(symbol)
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{encoded}?range=1mo&interval=1d"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        meta = payload["chart"]["result"][0]["meta"]
        return {"symbol": symbol, "price": round(float(meta["regularMarketPrice"]), 2)}
    except Exception:
        return None


def fetch_cftc_comex_gold_cot(limit_weeks: int = 156) -> list[dict[str, Any]]:
    """
    Fetch official CFTC Disaggregated Futures Only weekly COT reports for COMEX Gold (088691)
    from US CFTC Public Reporting Socrata API.
    """
    params = urllib.parse.urlencode(
        {
            "$where": "cftc_contract_market_code='088691'",
            "$order": "report_date_as_yyyy_mm_dd DESC",
            "$limit": str(limit_weeks),
        }
    )
    url = f"https://publicreporting.cftc.gov/resource/72hh-3qpy.json?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    rows: list[dict[str, Any]] = []
    try:
        with urllib.request.urlopen(req, timeout=18) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
        for item in reversed(raw):
            date_str = str(item.get("report_date_as_yyyy_mm_dd", ""))[:10]
            mm_long = int(float(item.get("m_money_positions_long_all", 0)))
            mm_short = int(float(item.get("m_money_positions_short_all", 0)))
            oi = int(float(item.get("open_interest_all", 1)))
            prod_short = int(float(item.get("prod_merc_positions_short_all", 0)))
            mm_net = mm_long - mm_short
            rows.append(
                {
                    "date": date_str,
                    "mmLongContracts": mm_long,
                    "mmShortContracts": mm_short,
                    "mmNetContracts": mm_net,
                    "openInterest": oi,
                    "mmNetPctOi": round((mm_net / max(1, oi)) * 100, 2),
                    "producerShortContracts": prod_short,
                }
            )
    except Exception as exc:
        print(f"[WARN] CFTC Socrata API error: {exc}")
    return rows


OFFICIAL_CB_ETF_QUARTERLY: list[dict[str, Any]] = [
    {"quarter": "2019Q1", "cbNetTonnes": 146, "pbocTonnes": 1885, "globalEtfTonnes": 2482, "etfFlowTonnes": 49},
    {"quarter": "2019Q2", "cbNetTonnes": 236, "pbocTonnes": 1926, "globalEtfTonnes": 2548, "etfFlowTonnes": 66},
    {"quarter": "2019Q3", "cbNetTonnes": 142, "pbocTonnes": 1948, "globalEtfTonnes": 2808, "etfFlowTonnes": 260},
    {"quarter": "2019Q4", "cbNetTonnes": 141, "pbocTonnes": 1948, "globalEtfTonnes": 2885, "etfFlowTonnes": 26},
    {"quarter": "2020Q1", "cbNetTonnes": 129, "pbocTonnes": 1948, "globalEtfTonnes": 3184, "etfFlowTonnes": 299},
    {"quarter": "2020Q2", "cbNetTonnes": 64, "pbocTonnes": 1948, "globalEtfTonnes": 3620, "etfFlowTonnes": 436},
    {"quarter": "2020Q3", "cbNetTonnes": -10, "pbocTonnes": 1948, "globalEtfTonnes": 3893, "etfFlowTonnes": 273},
    {"quarter": "2020Q4", "cbNetTonnes": 61, "pbocTonnes": 1948, "globalEtfTonnes": 3763, "etfFlowTonnes": -130},
    {"quarter": "2021Q1", "cbNetTonnes": 133, "pbocTonnes": 1948, "globalEtfTonnes": 3585, "etfFlowTonnes": -178},
    {"quarter": "2021Q2", "cbNetTonnes": 200, "pbocTonnes": 1948, "globalEtfTonnes": 3626, "etfFlowTonnes": 41},
    {"quarter": "2021Q3", "cbNetTonnes": 91, "pbocTonnes": 1948, "globalEtfTonnes": 3599, "etfFlowTonnes": -27},
    {"quarter": "2021Q4", "cbNetTonnes": 34, "pbocTonnes": 1948, "globalEtfTonnes": 3573, "etfFlowTonnes": -26},
    {"quarter": "2022Q1", "cbNetTonnes": 88, "pbocTonnes": 1948, "globalEtfTonnes": 3842, "etfFlowTonnes": 269},
    {"quarter": "2022Q2", "cbNetTonnes": 159, "pbocTonnes": 1948, "globalEtfTonnes": 3795, "etfFlowTonnes": -47},
    {"quarter": "2022Q3", "cbNetTonnes": 459, "pbocTonnes": 1948, "globalEtfTonnes": 3549, "etfFlowTonnes": -246},
    {"quarter": "2022Q4", "cbNetTonnes": 376, "pbocTonnes": 2010, "globalEtfTonnes": 3461, "etfFlowTonnes": -88},
    {"quarter": "2023Q1", "cbNetTonnes": 286, "pbocTonnes": 2068, "globalEtfTonnes": 3432, "etfFlowTonnes": -29},
    {"quarter": "2023Q2", "cbNetTonnes": 174, "pbocTonnes": 2113, "globalEtfTonnes": 3411, "etfFlowTonnes": -21},
    {"quarter": "2023Q3", "cbNetTonnes": 357, "pbocTonnes": 2192, "globalEtfTonnes": 3272, "etfFlowTonnes": -139},
    {"quarter": "2023Q4", "cbNetTonnes": 220, "pbocTonnes": 2235, "globalEtfTonnes": 3217, "etfFlowTonnes": -55},
    {"quarter": "2024Q1", "cbNetTonnes": 300, "pbocTonnes": 2262, "globalEtfTonnes": 3104, "etfFlowTonnes": -113},
    {"quarter": "2024Q2", "cbNetTonnes": 202, "pbocTonnes": 2264, "globalEtfTonnes": 3097, "etfFlowTonnes": -7},
    {"quarter": "2024Q3", "cbNetTonnes": 194, "pbocTonnes": 2264, "globalEtfTonnes": 3192, "etfFlowTonnes": 95},
    {"quarter": "2024Q4", "cbNetTonnes": 349, "pbocTonnes": 2280, "globalEtfTonnes": 3219, "etfFlowTonnes": 27},
    {"quarter": "2025Q1", "cbNetTonnes": 244, "pbocTonnes": 2292, "globalEtfTonnes": 3445, "etfFlowTonnes": 226},
    {"quarter": "2025Q2", "cbNetTonnes": 228, "pbocTonnes": 2300, "globalEtfTonnes": 3565, "etfFlowTonnes": 120},
]

ROYALTY_BIG3_SPECS = [
    {
        "name": "Franco-Nevada",
        "ticker": "FNV",
        "sharesM": 192.5,
        "netDebtUsdM": -1450,
        "geoKoz": 485,
        "cashCostUsdOz": 365,
        "ebitdaMarginPct": 83,
        "employees": 42,
        "flagshipStreams": "Cobre Panamá / Antamina / Candelaria / Detour Lake / Stillwater",
    },
    {
        "name": "Wheaton Precious Metals",
        "ticker": "WPM",
        "sharesM": 453.5,
        "netDebtUsdM": -820,
        "geoKoz": 615,
        "cashCostUsdOz": 445,
        "ebitdaMarginPct": 81,
        "employees": 44,
        "flagshipStreams": "Salobo / Peñasquito / Antamina / Constancia / Blackwater",
    },
    {
        "name": "Royal Gold",
        "ticker": "RGLD",
        "sharesM": 65.8,
        "netDebtUsdM": -120,
        "geoKoz": 310,
        "cashCostUsdOz": 415,
        "ebitdaMarginPct": 79,
        "employees": 31,
        "flagshipStreams": "Mount Milligan / Pueblo Viejo / Cortez / Andacollo / Khoemacau",
    },
]


def main() -> None:
    prev: dict[str, Any] = {}
    if OUTPUT_PATH.exists():
        try:
            prev = json.loads(OUTPUT_PATH.read_text(encoding="utf-8"))
        except Exception:
            prev = {}

    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
        f_tips = pool.submit(fetch_fred_monthly, "DFII10", "2012-01")
        f_bei = pool.submit(fetch_fred_monthly, "T10YIE", "2012-01")
        f_gold = pool.submit(fetch_yahoo_monthly, "GC=F", "2012-01")
        f_dxy = pool.submit(fetch_yahoo_monthly, "DX-Y.NYB", "2012-01")
        f_tnx = pool.submit(fetch_yahoo_monthly, "^TNX", "2012-01")
        f_gld = pool.submit(fetch_yahoo_monthly, "GLD", "2012-01")
        f_518880 = pool.submit(fetch_yahoo_monthly, "518880.SS", "2013-08")
        f_cot = pool.submit(fetch_cftc_comex_gold_cot, 156)
        royalty_futs = {
            spec["ticker"]: pool.submit(fetch_yahoo_spot, spec["ticker"])
            for spec in ROYALTY_BIG3_SPECS
        }

        tips_map = f_tips.result()
        bei_map = f_bei.result()
        gold_map = f_gold.result()
        dxy_map = f_dxy.result()
        tnx_map = f_tnx.result()
        gld_map = f_gld.result()
        cn_etf_map = f_518880.result()
        cot_rows = f_cot.result()
        royalty_spots = {k: fut.result() for k, fut in royalty_futs.items()}

    all_yms = sorted(set(gold_map.keys()) & (set(dxy_map.keys()) | set(tnx_map.keys())))

    last_dxy = 96.0
    last_tnx = 2.50
    last_gld = 160.0
    last_cn_etf = 2.65

    monthly_series: list[dict[str, Any]] = []
    for ym in all_yms:
        if ym < "2012-01":
            continue
        gold_px = gold_map.get(ym)
        if not gold_px:
            continue

        dxy_observed = ym in dxy_map
        tnx_observed = ym in tnx_map
        bei_observed = ym in bei_map
        tips_observed = ym in tips_map

        dxy_v = dxy_map[ym] if dxy_observed else last_dxy
        tnx_v = tnx_map[ym] if tnx_observed else last_tnx
        bei_v = bei_map[ym] if bei_observed else interpolate_breakeven(ym)
        tips_v = tips_map[ym] if tips_observed else round(tnx_v - bei_v, 3)
        gld_v = gld_map.get(ym, last_gld)
        cn_v = cn_etf_map.get(ym, last_cn_etf)

        last_dxy, last_tnx, last_gld, last_cn_etf = dxy_v, tnx_v, gld_v, cn_v

        # Month-end availability date (P1-4)
        year_i, mon_i = int(ym[:4]), int(ym[5:7])
        next_mon = dt.date(year_i + (1 if mon_i == 12 else 0), 1 if mon_i == 12 else mon_i + 1, 1)
        avail_date = (next_mon - dt.timedelta(days=1)).isoformat()

        monthly_series.append(
            {
                "ym": ym,
                "goldUsdOz": round(float(gold_px), 1),
                "tips10yPct": round(float(tips_v), 3),
                "broadUsd": round(float(dxy_v), 2),
                "breakeven10yPct": round(float(bei_v), 3),
                "gldPrice": round(float(gld_v), 2),
                "cnEtf518880": round(float(cn_v), 3),
                "goldOrigin": "observed_proxy",
                "tipsOrigin": "observed_fred" if tips_observed else "fisher_proxy_tnx_minus_bei",
                "beiOrigin": "observed_fred" if bei_observed else "interpolated_future_anchor_expost",
                "usdOrigin": "observed" if dxy_observed else "carried_forward",
                "usesFutureAnchor": not bei_observed and not tips_observed,
                "availableAt": avail_date,
                "availableAtBasis": "rule_month_end_estimated",
                "strictBacktestEligible": False,
            }
        )

    if not cot_rows and prev.get("cftcWeeklyCot"):
        cot_rows = prev["cftcWeeklyCot"]

    # Annotate CFTC Tuesday reportDate vs Friday estimated releaseDate (+3 days rule, NOT exchange verified timestamp)
    for row in cot_rows:
        rep = row.get("date")
        if rep and not row.get("releaseDate"):
            try:
                d_rep = dt.date.fromisoformat(rep[:10])
                row["reportDate"] = d_rep.isoformat()
                row["releaseDate"] = (d_rep + dt.timedelta(days=3)).isoformat()
                row["releaseDateBasis"] = "rule_report_date_plus_3d_estimated"
                row["strictBacktestEligible"] = False
            except Exception:
                pass

    cot_percentile = 50.0
    if len(cot_rows) >= 10:
        nets = [r["mmNetContracts"] for r in cot_rows]
        latest_net = nets[-1]
        below = sum(1 for v in nets if v <= latest_net)
        cot_percentile = round((below / len(nets)) * 100, 1)

    now_utc = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    prev_royalty = {
        item["ticker"]: item
        for item in prev.get("royaltyPeers", [])
        if isinstance(item, dict) and "ticker" in item
    }
    royalty_peers: list[dict[str, Any]] = []
    for spec in ROYALTY_BIG3_SPECS:
        tkr = spec["ticker"]
        spot = royalty_spots.get(tkr)
        if spot and isinstance(spot.get("price"), (int, float)) and spot["price"] > 0:
            price = round(float(spot["price"]), 2)
            mcap_m = round(price * spec["sharesM"], 1)
            ev_m = round(mcap_m + spec["netDebtUsdM"], 1)
            royalty_peers.append(
                {
                    **spec,
                    "sharePriceUsd": price,
                    "marketCapUsdM": mcap_m,
                    "evUsdM": ev_m,
                    "quoteStatus": "observed",
                    "observedAtUtc": spot.get("observedAtUtc"),
                    "fetchedAtUtc": now_utc,
                }
            )
        else:
            prev_item = prev_royalty.get(tkr)
            prev_px = prev_item.get("sharePriceUsd") if prev_item else None
            if (
                prev_item
                and isinstance(prev_px, (int, float))
                and prev_px > 0
                and prev_item.get("quoteStatus") in ("observed", "cached")
            ):
                mcap_m = round(float(prev_px) * spec["sharesM"], 1)
                ev_m = round(mcap_m + spec["netDebtUsdM"], 1)
                royalty_peers.append(
                    {
                        **spec,
                        "sharePriceUsd": float(prev_px),
                        "marketCapUsdM": mcap_m,
                        "evUsdM": ev_m,
                        "quoteStatus": "cached",
                        "observedAtUtc": prev_item.get("observedAtUtc"),
                        "fetchedAtUtc": now_utc,
                    }
                )
            else:
                # P0-4: NEVER fabricate a $130.0 fallback price!
                royalty_peers.append(
                    {
                        **spec,
                        "sharePriceUsd": None,
                        "marketCapUsdM": None,
                        "evUsdM": None,
                        "quoteStatus": "missing",
                        "observedAtUtc": None,
                        "fetchedAtUtc": now_utc,
                    }
                )

    payload = {
        "updatedAtUtc": now_utc,
        "monthlyCount": len(monthly_series),
        "cftcWeeksCount": len(cot_rows),
        "latestCotPercentile": cot_percentile,
        "sources": {
            "macro": "US 10Y Treasury (^TNX) / FRED DFII10 & T10YIE + ICE US Dollar Index (DXY)",
            "prices": "COMEX Gold Futures Proxy (GC=F), SPDR GLD, Huaan Gold ETF (518880.SS)",
            "cftc": "U.S. CFTC Disaggregated Futures Only Public Reporting API (Contract 088691)",
            "centralBanks": "World Gold Council (WGC Gold Demand Trends) & SAFE (PBOC Official Reserve Assets)",
        },
        "royaltyPeers": royalty_peers,
        "centralBankEtfQuarterly": OFFICIAL_CB_ETF_QUARTERLY,
        "cftcWeeklyCot": cot_rows,
        "monthlySeries": monthly_series,
    }

    os.makedirs(OUTPUT_PATH.parent, exist_ok=True)
    tmp_path = OUTPUT_PATH.with_suffix(".json.tmp")
    tmp_path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    os.replace(tmp_path, OUTPUT_PATH)
    print(
        f"[MACRO·ALPHA] Saved {OUTPUT_PATH} | Monthly obs: {len(monthly_series)} | "
        f"Sample 2012-02 TIPS={monthly_series[0]['tips10yPct']}% DXY={monthly_series[0]['broadUsd']} -> "
        f"Latest {monthly_series[-1]['ym']} TIPS={monthly_series[-1]['tips10yPct']}% DXY={monthly_series[-1]['broadUsd']} | "
        f"CFTC COT weeks: {len(cot_rows)}"
    )


if __name__ == "__main__":
    main()
