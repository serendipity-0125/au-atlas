#!/usr/bin/env python3
"""
AU·ATLAS Daily Market & Macro Snapshot Pipeline (Zero External Dependencies)
Fetches live commodity prices, FX rates, FRED 10Y TIPS / Breakeven / USD Index,
SGE Au99.99 Shanghai physical gold quote, and 38 listed gold miners' share prices
and USD market capitalizations. Outputs public/data/market_snapshot.json.
"""

from __future__ import annotations

import concurrent.futures
import datetime as dt
import json
import os
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_PATH = ROOT_DIR / "public" / "data" / "market_snapshot.json"
USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"
TROY_OUNCE_GRAMS = 31.1034768
LB_PER_TONNE = 2204.62262

# Total issued share count (millions, incl. A+H where dual-listed) & latest reported net debt ($M)
COMPANY_MARKET_SPECS: list[dict[str, Any]] = [
    # 20 A/H-Share Chinese Listed Gold Miners
    {"companyGroup": "紫金矿业", "yahoo": "601899.SS", "ccy": "CNY", "sharesM": 26578, "netDebtUsdM": 15800},
    {"companyGroup": "山东黄金", "yahoo": "600547.SS", "ccy": "CNY", "sharesM": 4473, "netDebtUsdM": 6400},
    {"companyGroup": "中金黄金", "yahoo": "600489.SS", "ccy": "CNY", "sharesM": 4847, "netDebtUsdM": 950},
    {"companyGroup": "招金矿业", "yahoo": "1818.HK", "ccy": "HKD", "sharesM": 3541, "netDebtUsdM": 2750},
    {"companyGroup": "赤峰黄金", "yahoo": "600988.SS", "ccy": "CNY", "sharesM": 1664, "netDebtUsdM": 210},
    {"companyGroup": "山金国际", "yahoo": "000975.SZ", "ccy": "CNY", "sharesM": 2777, "netDebtUsdM": -320},
    {"companyGroup": "灵宝黄金", "yahoo": "3330.HK", "ccy": "HKD", "sharesM": 1243, "netDebtUsdM": 380},
    {"companyGroup": "湖南黄金", "yahoo": "002155.SZ", "ccy": "CNY", "sharesM": 1202, "netDebtUsdM": -180},
    {"companyGroup": "恒邦股份", "yahoo": "002237.SZ", "ccy": "CNY", "sharesM": 1148, "netDebtUsdM": 1150},
    {"companyGroup": "中国黄金国际", "yahoo": "2099.HK", "ccy": "HKD", "sharesM": 396, "netDebtUsdM": 420},
    {"companyGroup": "西部黄金", "yahoo": "601069.SS", "ccy": "CNY", "sharesM": 918, "netDebtUsdM": 260},
    {"companyGroup": "四川黄金", "yahoo": "001337.SZ", "ccy": "CNY", "sharesM": 420, "netDebtUsdM": -95},
    {"companyGroup": "招金黄金(中润)", "yahoo": "000506.SZ", "ccy": "CNY", "sharesM": 929, "netDebtUsdM": 110},
    {"companyGroup": "晓程科技", "yahoo": "300139.SZ", "ccy": "CNY", "sharesM": 274, "netDebtUsdM": -35},
    {"companyGroup": "万国黄金集团", "yahoo": "3939.HK", "ccy": "HKD", "sharesM": 1084, "netDebtUsdM": 45},
    {"companyGroup": "潼关黄金", "yahoo": "0340.HK", "ccy": "HKD", "sharesM": 4070, "netDebtUsdM": 85},
    {"companyGroup": "集海资源", "yahoo": "2489.HK", "ccy": "HKD", "sharesM": 2000, "netDebtUsdM": -90},
    {"companyGroup": "玉龙股份", "yahoo": "601028.SS", "ccy": "CNY", "sharesM": 783, "netDebtUsdM": 140},
    {"companyGroup": "鹏欣资源", "yahoo": "600490.SS", "ccy": "CNY", "sharesM": 2213, "netDebtUsdM": 80},
    {"companyGroup": "华钰矿业", "yahoo": "601020.SS", "ccy": "CNY", "sharesM": 820, "netDebtUsdM": 190},
    # 18 Global Listed Gold Majors (NMMC is state-owned unlisted)
    {"companyGroup": "Newmont", "yahoo": "NEM", "ccy": "USD", "sharesM": 1138, "netDebtUsdM": 5300},
    {"companyGroup": "Barrick Gold", "yahoo": "GOLD", "ccy": "USD", "sharesM": 1752, "netDebtUsdM": 650},
    {"companyGroup": "Agnico Eagle", "yahoo": "AEM", "ccy": "USD", "sharesM": 501, "netDebtUsdM": 220},
    {"companyGroup": "AngloGold Ashanti", "yahoo": "AU", "ccy": "USD", "sharesM": 504, "netDebtUsdM": 920},
    {"companyGroup": "Gold Fields", "yahoo": "GFI", "ccy": "USD", "sharesM": 895, "netDebtUsdM": 2080},
    {"companyGroup": "Kinross Gold", "yahoo": "KGC", "ccy": "USD", "sharesM": 1229, "netDebtUsdM": 810},
    {"companyGroup": "Freeport-McMoRan", "yahoo": "FCX", "ccy": "USD", "sharesM": 1437, "netDebtUsdM": 4700},
    {"companyGroup": "Northern Star", "yahoo": "NST.AX", "ccy": "AUD", "sharesM": 1149, "netDebtUsdM": -620},
    {"companyGroup": "Endeavour Mining", "yahoo": "EDV.TO", "ccy": "CAD", "sharesM": 244, "netDebtUsdM": 730},
    {"companyGroup": "Harmony Gold", "yahoo": "HMY", "ccy": "USD", "sharesM": 620, "netDebtUsdM": -190},
    {"companyGroup": "B2Gold", "yahoo": "BTG", "ccy": "USD", "sharesM": 1315, "netDebtUsdM": 95},
    {"companyGroup": "Evolution Mining", "yahoo": "EVN.AX", "ccy": "AUD", "sharesM": 1989, "netDebtUsdM": 980},
    {"companyGroup": "Alamos Gold", "yahoo": "AGI", "ccy": "USD", "sharesM": 420, "netDebtUsdM": -140},
    {"companyGroup": "Lundin Gold", "yahoo": "LUG.TO", "ccy": "CAD", "sharesM": 240, "netDebtUsdM": -310},
    {"companyGroup": "IAMGOLD", "yahoo": "IAG", "ccy": "USD", "sharesM": 571, "netDebtUsdM": 860},
    {"companyGroup": "Eldorado Gold", "yahoo": "EGO", "ccy": "USD", "sharesM": 205, "netDebtUsdM": 180},
    {"companyGroup": "Perseus Mining", "yahoo": "PRU.AX", "ccy": "AUD", "sharesM": 1373, "netDebtUsdM": -700},
    {"companyGroup": "Polyus", "yahoo": "PLZL.ME", "ccy": "RUB", "sharesM": 136, "netDebtUsdM": 6200, "fallbackUsdCapM": 21500},
    # 12 Additional Chinese A/H-Share Listed Copper Producers (Zijin & China Gold Intl shared above)
    {"companyGroup": "洛阳钼业", "yahoo": "603993.SS", "ccy": "CNY", "sharesM": 21599, "netDebtUsdM": 1450},
    {"companyGroup": "江西铜业", "yahoo": "600362.SS", "ccy": "CNY", "sharesM": 3463, "netDebtUsdM": 1820},
    {"companyGroup": "铜陵有色", "yahoo": "000630.SZ", "ccy": "CNY", "sharesM": 12776, "netDebtUsdM": 1950},
    {"companyGroup": "五矿资源", "yahoo": "1208.HK", "ccy": "HKD", "sharesM": 12125, "netDebtUsdM": 4350},
    {"companyGroup": "中国有色矿业", "yahoo": "1258.HK", "ccy": "HKD", "sharesM": 3900, "netDebtUsdM": -520},
    {"companyGroup": "西部矿业", "yahoo": "601168.SS", "ccy": "CNY", "sharesM": 2383, "netDebtUsdM": 980},
    {"companyGroup": "云南铜业", "yahoo": "000878.SZ", "ccy": "CNY", "sharesM": 2004, "netDebtUsdM": 1280},
    {"companyGroup": "北方铜业", "yahoo": "000737.SZ", "ccy": "CNY", "sharesM": 1772, "netDebtUsdM": 760},
    {"companyGroup": "河钢资源", "yahoo": "000923.SZ", "ccy": "CNY", "sharesM": 653, "netDebtUsdM": -180},
    {"companyGroup": "华友钴业", "yahoo": "603799.SS", "ccy": "CNY", "sharesM": 1697, "netDebtUsdM": 4100},
    {"companyGroup": "盛屯矿业", "yahoo": "600711.SS", "ccy": "CNY", "sharesM": 3090, "netDebtUsdM": 920},
    {"companyGroup": "大冶有色", "yahoo": "0661.HK", "ccy": "HKD", "sharesM": 17896, "netDebtUsdM": 1350},
    # 12 Additional Global Listed Copper Majors (Freeport-McMoRan shared above; Codelco is state-owned)
    {"companyGroup": "BHP (必和必拓)", "yahoo": "BHP.AX", "ccy": "AUD", "sharesM": 5072, "netDebtUsdM": 9100},
    {"companyGroup": "Southern Copper", "yahoo": "SCCO", "ccy": "USD", "sharesM": 773, "netDebtUsdM": 3350},
    {"companyGroup": "Glencore (嘉能可)", "yahoo": "GLEN.L", "ccy": "GBp", "sharesM": 12150, "netDebtUsdM": 11200},
    {"companyGroup": "Anglo American", "yahoo": "AAL.L", "ccy": "GBp", "sharesM": 1338, "netDebtUsdM": 10600},
    {"companyGroup": "Antofagasta", "yahoo": "ANTO.L", "ccy": "GBp", "sharesM": 986, "netDebtUsdM": 1650},
    {"companyGroup": "Rio Tinto (力拓)", "yahoo": "RIO", "ccy": "USD", "sharesM": 1624, "netDebtUsdM": 5500},
    {"companyGroup": "First Quantum", "yahoo": "FM.TO", "ccy": "CAD", "sharesM": 834, "netDebtUsdM": 5400},
    {"companyGroup": "Teck Resources", "yahoo": "TECK", "ccy": "USD", "sharesM": 511, "netDebtUsdM": -1450},
    {"companyGroup": "Lundin Mining", "yahoo": "LUN.TO", "ccy": "CAD", "sharesM": 775, "netDebtUsdM": 1250},
    {"companyGroup": "KGHM (波兰铜业)", "yahoo": "KGH.WA", "ccy": "PLN", "sharesM": 200, "netDebtUsdM": 1520},
    {"companyGroup": "Ivanhoe Mines", "yahoo": "IVN.TO", "ccy": "CAD", "sharesM": 1348, "netDebtUsdM": 1380},
    {"companyGroup": "Hudbay Minerals", "yahoo": "HBM", "ccy": "USD", "sharesM": 395, "netDebtUsdM": 580},
]


def fetch_yahoo_chart(symbol: str) -> dict[str, Any] | None:
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?range=1mo&interval=1d"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        result = payload["chart"]["result"][0]
        meta = result["meta"]
        price = float(meta["regularMarketPrice"])
        closes = [
            float(c)
            for c in (result.get("indicators", {}).get("quote", [{}])[0].get("close") or [])
            if c is not None
        ]
        change_1m_pct = 0.0
        if len(closes) >= 2 and closes[0] > 0:
            change_1m_pct = round(((price - closes[0]) / closes[0]) * 100, 2)
        return {
            "symbol": symbol,
            "price": price,
            "currency": meta.get("currency"),
            "change1mPct": change_1m_pct,
        }
    except Exception:
        return None


def fetch_fred_latest(series_id: str) -> tuple[str | None, float | None]:
    url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            lines = resp.read().decode("utf-8").strip().splitlines()
        for line in reversed(lines[1:]):
            parts = line.split(",")
            if len(parts) == 2 and parts[1] not in (".", ""):
                return parts[0], round(float(parts[1]), 3)
    except Exception:
        pass
    return None, None


def fetch_sge_au9999() -> float | None:
    url = "https://push2.eastmoney.com/api/qt/stock/get?secid=118.AU9999&fields=f43,f57"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            data = json.loads(resp.read().decode("utf-8")).get("data") or {}
        raw = data.get("f43")
        if raw and float(raw) > 0:
            val = float(raw) / 100.0
            if 300 < val < 2500:
                return round(val, 2)
    except Exception:
        pass
    return None


def load_previous_snapshot() -> dict[str, Any]:
    if OUTPUT_PATH.exists():
        try:
            return json.loads(OUTPUT_PATH.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def main() -> None:
    prev = load_previous_snapshot()
    prev_fx = prev.get("fx", {})
    prev_bench = prev.get("benchmarks", {})
    prev_equities = {item["companyGroup"]: item for item in prev.get("equities", [])}

    fx_symbols = {
        "USDCNY": "USDCNY=X",
        "USDHKD": "USDHKD=X",
        "USDCAD": "USDCAD=X",
        "USDAUD": "USDAUD=X",
        "USDZAR": "USDZAR=X",
        "USDGBP": "USDGBP=X",
        "USDPLN": "USDPLN=X",
    }
    bench_symbols = {
        "gold": "GC=F",
        "silver": "SI=F",
        "copperLb": "HG=F",
        "brentOil": "BZ=F",
    }

    all_yahoo_symbols = (
        list(fx_symbols.values())
        + list(bench_symbols.values())
        + [c["yahoo"] for c in COMPANY_MARKET_SPECS]
    )

    yahoo_results: dict[str, dict[str, Any]] = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        future_map = {pool.submit(fetch_yahoo_chart, sym): sym for sym in all_yahoo_symbols}
        fred_futures = {
            "DFII10": pool.submit(fetch_fred_latest, "DFII10"),
            "T10YIE": pool.submit(fetch_fred_latest, "T10YIE"),
            "DTWEXBGS": pool.submit(fetch_fred_latest, "DTWEXBGS"),
        }
        sge_future = pool.submit(fetch_sge_au9999)

        for fut, sym in future_map.items():
            res = fut.result()
            if res is not None:
                yahoo_results[sym] = res

        tips_date, tips_val = fred_futures["DFII10"].result()
        bei_date, bei_val = fred_futures["T10YIE"].result()
        usd_date, usd_val = fred_futures["DTWEXBGS"].result()
        sge_rmb_g = sge_future.result()

    fx_defaults = {
        "USDCNY": 7.15,
        "USDHKD": 7.78,
        "USDCAD": 1.38,
        "USDAUD": 1.52,
        "USDZAR": 18.10,
        "USDGBP": 0.785,
        "USDPLN": 3.98,
        "USDRUB": 98.0,
    }
    fx: dict[str, float] = {}
    for k, sym in fx_symbols.items():
        if sym in yahoo_results:
            fx[k] = round(yahoo_results[sym]["price"], 4)
        else:
            fx[k] = float(prev_fx.get(k, fx_defaults[k]))
    fx["USDGBp"] = round(fx["USDGBP"] * 100.0, 3)
    fx["USDRUB"] = float(prev_fx.get("USDRUB", fx_defaults["USDRUB"]))
    fx["USD"] = 1.0

    gold_usd = round(
        yahoo_results.get("GC=F", {}).get("price")
        or prev_bench.get("spotGoldUsdOz", 2750.0),
        2,
    )
    silver_usd = round(
        yahoo_results.get("SI=F", {}).get("price")
        or prev_bench.get("spotSilverUsdOz", 32.5),
        2,
    )
    copper_lb = round(
        yahoo_results.get("HG=F", {}).get("price")
        or prev_bench.get("spotCopperUsdLb", 4.35),
        4,
    )
    copper_ton = round(copper_lb * LB_PER_TONNE, 0)
    brent_usd = round(
        yahoo_results.get("BZ=F", {}).get("price")
        or prev_bench.get("brentOilUsdBbl", 75.0),
        2,
    )

    parity_rmb_g = round((gold_usd * fx["USDCNY"]) / TROY_OUNCE_GRAMS, 2)
    if sge_rmb_g is None:
        sge_rmb_g = float(prev_bench.get("sgeAu9999RmbG", parity_rmb_g))
    sge_equiv_usd_oz = round((sge_rmb_g * TROY_OUNCE_GRAMS) / fx["USDCNY"], 2)
    sge_spread_usd_oz = round(sge_equiv_usd_oz - gold_usd, 2)
    sge_spread_rmb_g = round(sge_rmb_g - parity_rmb_g, 2)

    ccy_to_fx_key = {
        "USD": "USD",
        "CNY": "USDCNY",
        "HKD": "USDHKD",
        "CAD": "USDCAD",
        "AUD": "USDAUD",
        "ZAR": "USDZAR",
        "GBP": "USDGBP",
        "GBp": "USDGBp",
        "PLN": "USDPLN",
        "RUB": "USDRUB",
    }

    equities: list[dict[str, Any]] = []
    live_hits = 0
    for spec in COMPANY_MARKET_SPECS:
        grp = spec["companyGroup"]
        sym = spec["yahoo"]
        ccy = spec["ccy"]
        shares_m = float(spec["sharesM"])
        net_debt_m = float(spec["netDebtUsdM"])
        fx_rate = fx.get(ccy_to_fx_key.get(ccy, "USD"), 1.0)

        quote = yahoo_results.get(sym)
        if quote and quote["price"] > 0:
            live_hits += 1
            price = round(quote["price"], 2)
            mcap_usd_m = round((price * shares_m) / fx_rate, 1)
            chg_1m = quote["change1mPct"]
            status = "live"
        elif grp in prev_equities:
            prev_eq = prev_equities[grp]
            price = prev_eq["sharePrice"]
            mcap_usd_m = prev_eq["marketCapUsdM"]
            chg_1m = prev_eq.get("change1mPct", 0.0)
            status = "cached"
        else:
            fallback_cap = float(spec.get("fallbackUsdCapM", 2500.0))
            price = 0.0
            mcap_usd_m = fallback_cap
            chg_1m = 0.0
            status = "baseline_filing"

        ev_usd_m = round(max(50.0, mcap_usd_m + net_debt_m), 1)
        equities.append(
            {
                "companyGroup": grp,
                "yahooSymbol": sym,
                "currency": ccy,
                "sharePrice": price,
                "change1mPct": chg_1m,
                "sharesM": shares_m,
                "marketCapUsdM": mcap_usd_m,
                "netDebtUsdM": net_debt_m,
                "evUsdM": ev_usd_m,
                "quoteStatus": status,
            }
        )

    now_utc = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    snapshot = {
        "snapshotAtUtc": now_utc,
        "snapshotDate": now_utc[:10],
        "liveQuoteCount": live_hits,
        "totalTrackedListed": len(COMPANY_MARKET_SPECS),
        "fx": fx,
        "benchmarks": {
            "spotGoldUsdOz": gold_usd,
            "spotSilverUsdOz": silver_usd,
            "goldSilverRatio": round(gold_usd / silver_usd, 1) if silver_usd > 0 else 0,
            "spotCopperUsdLb": copper_lb,
            "spotCopperUsdTon": copper_ton,
            "copperGoldRatio": round(copper_ton / gold_usd, 2) if gold_usd > 0 else 0,
            "brentOilUsdBbl": brent_usd,
            "sgeAu9999RmbG": sge_rmb_g,
            "parityGoldRmbG": parity_rmb_g,
            "sgeSpreadUsdOz": sge_spread_usd_oz,
            "sgeSpreadRmbG": sge_spread_rmb_g,
            "tips10yYieldPct": tips_val if tips_val is not None else prev_bench.get("tips10yYieldPct", 2.15),
            "tips10yDate": tips_date or prev_bench.get("tips10yDate", ""),
            "breakeven10yPct": bei_val if bei_val is not None else prev_bench.get("breakeven10yPct", 2.30),
            "broadUsdIndex": usd_val if usd_val is not None else prev_bench.get("broadUsdIndex", 122.0),
            "macroDate": usd_date or tips_date or now_utc[:10],
        },
        "equities": equities,
    }

    os.makedirs(OUTPUT_PATH.parent, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        f"[AU·ATLAS] Saved {OUTPUT_PATH} | Gold=${gold_usd}/oz | SGE=¥{sge_rmb_g}/g "
        f"(Spread ${sge_spread_usd_oz}/oz) | Cu=${copper_ton}/t | TIPS={snapshot['benchmarks']['tips10yYieldPct']}% "
        f"| Live equities: {live_hits}/{len(COMPANY_MARKET_SPECS)}"
    )


if __name__ == "__main__":
    main()
