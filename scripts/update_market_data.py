#!/usr/bin/env python3
"""
AU·ATLAS Daily Market & Macro Snapshot Pipeline (Zero External Dependencies)
Fetches commodity futures proxies (GC=F, SI=F, HG=F, BZ=F), FX rates,
FRED 10Y TIPS / Breakeven / USD Index, SGE Au99.99 reference quote, and
tracked listed gold & copper miners' share prices with per-security observed
timestamps and strict data quality controls.

Outputs atomically to public/data/market_snapshot.json after schema & sanity validation.
"""

from __future__ import annotations

import concurrent.futures
import datetime as dt
import json
import math
import os
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_PATH = ROOT_DIR / "public" / "data" / "market_snapshot.json"
USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"
SCHEMA_VERSION = "2.0"
TROY_OUNCE_GRAMS = 31.1034768
LB_PER_TONNE = 2204.62262

# Total issued share count (millions) & latest reported net debt ($M) with period provenance.
# Note: 601028.SS (玉龙股份) announced delisting on SSE (2025-05-21); marked delisted so no
# placeholder market cap or stale cached valuation can enter the live valuation pool.
COMPANY_MARKET_SPECS: list[dict[str, Any]] = [
    # 20 A/H-Share Chinese Gold Miners
    {"companyGroup": "紫金矿业", "companyId": "zijin", "yahoo": "601899.SS", "ccy": "CNY", "sharesM": 26578, "netDebtUsdM": 15800, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "山东黄金", "companyId": "sdgold", "yahoo": "600547.SS", "ccy": "CNY", "sharesM": 4473, "netDebtUsdM": 6400, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "中金黄金", "companyId": "zhongjin", "yahoo": "600489.SS", "ccy": "CNY", "sharesM": 4847, "netDebtUsdM": 950, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "招金矿业", "companyId": "zhaojin", "yahoo": "1818.HK", "ccy": "HKD", "sharesM": 3541, "netDebtUsdM": 2750, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {
        "companyGroup": "赤峰黄金",
        "companyId": "chifeng",
        "yahoo": "600988.SS",
        "ccy": "CNY",
        "sharesM": 1900.411178,
        "netDebtUsdM": 210,
        "sharesPeriod": "2026 Q3 Report p.9 (post-H-share)",
        "sharesSource": "2026 Q3 Report p.9 (1,900,411,178 shares)",
        "sharesAvailableAt": "2026-10-24",
        "sharesReviewStatus": "verified_filing",
        "netDebtPeriod": "FY2024 AR (pending Q3 update)",
        "netDebtReviewStatus": "pending_review",
    },
    {"companyGroup": "山金国际", "companyId": "shanjin", "yahoo": "000975.SZ", "ccy": "CNY", "sharesM": 2777, "netDebtUsdM": -320, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "灵宝黄金", "companyId": "lingbao", "yahoo": "3330.HK", "ccy": "HKD", "sharesM": 1243, "netDebtUsdM": 380, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "湖南黄金", "companyId": "hunan-gold", "yahoo": "002155.SZ", "ccy": "CNY", "sharesM": 1202, "netDebtUsdM": -180, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "恒邦股份", "companyId": "hengbang", "yahoo": "002237.SZ", "ccy": "CNY", "sharesM": 1148, "netDebtUsdM": 1150, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "中国黄金国际", "companyId": "cgg-intl", "yahoo": "2099.HK", "ccy": "HKD", "sharesM": 396, "netDebtUsdM": 420, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "西部黄金", "companyId": "xibu-gold", "yahoo": "601069.SS", "ccy": "CNY", "sharesM": 918, "netDebtUsdM": 260, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "四川黄金", "companyId": "sichuan-gold", "yahoo": "001337.SZ", "ccy": "CNY", "sharesM": 420, "netDebtUsdM": -95, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "招金黄金(中润)", "companyId": "zhongrun", "yahoo": "000506.SZ", "ccy": "CNY", "sharesM": 929, "netDebtUsdM": 110, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "晓程科技", "companyId": "xiaocheng", "yahoo": "300139.SZ", "ccy": "CNY", "sharesM": 274, "netDebtUsdM": -35, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "万国黄金集团", "companyId": "wanguo", "yahoo": "3939.HK", "ccy": "HKD", "sharesM": 1084, "netDebtUsdM": 45, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "潼关黄金", "companyId": "tongguan", "yahoo": "0340.HK", "ccy": "HKD", "sharesM": 4070, "netDebtUsdM": 85, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "集海资源", "companyId": "jihai", "yahoo": "2489.HK", "ccy": "HKD", "sharesM": 2000, "netDebtUsdM": -90, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {
        "companyGroup": "玉龙股份",
        "companyId": "yulong",
        "yahoo": "601028.SS",
        "ccy": "CNY",
        "sharesM": 783,
        "netDebtUsdM": 140,
        "sharesPeriod": "FY2024 AR (historical)",
        "netDebtPeriod": "FY2024 AR (historical)",
        "securityState": "delisted",
    },
    {"companyGroup": "鹏欣资源", "companyId": "pengxin", "yahoo": "600490.SS", "ccy": "CNY", "sharesM": 2213, "netDebtUsdM": 80, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "华钰矿业", "companyId": "huayu", "yahoo": "601020.SS", "ccy": "CNY", "sharesM": 820, "netDebtUsdM": 190, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    # 18 Global Listed Gold Majors
    {"companyGroup": "Newmont", "companyId": "newmont", "yahoo": "NEM", "ccy": "USD", "sharesM": 1138, "netDebtUsdM": 5300, "sharesPeriod": "FY2024 10-K", "netDebtPeriod": "FY2024 10-K"},
    {"companyGroup": "Barrick Gold", "companyId": "barrick", "yahoo": "GOLD", "ccy": "USD", "sharesM": 1752, "netDebtUsdM": 650, "sharesPeriod": "FY2024 40-F", "netDebtPeriod": "FY2024 40-F"},
    {"companyGroup": "Agnico Eagle", "companyId": "agnico-eagle", "yahoo": "AEM", "ccy": "USD", "sharesM": 501, "netDebtUsdM": 220, "sharesPeriod": "FY2024 40-F", "netDebtPeriod": "FY2024 40-F"},
    {"companyGroup": "AngloGold Ashanti", "companyId": "anglogold", "yahoo": "AU", "ccy": "USD", "sharesM": 504, "netDebtUsdM": 920, "sharesPeriod": "FY2024 20-F", "netDebtPeriod": "FY2024 20-F"},
    {"companyGroup": "Gold Fields", "companyId": "gold-fields", "yahoo": "GFI", "ccy": "USD", "sharesM": 895, "netDebtUsdM": 2080, "sharesPeriod": "FY2024 20-F", "netDebtPeriod": "FY2024 20-F"},
    {"companyGroup": "Kinross Gold", "companyId": "kinross", "yahoo": "KGC", "ccy": "USD", "sharesM": 1229, "netDebtUsdM": 810, "sharesPeriod": "FY2024 40-F", "netDebtPeriod": "FY2024 40-F"},
    {"companyGroup": "Freeport-McMoRan", "companyId": "freeport", "yahoo": "FCX", "ccy": "USD", "sharesM": 1437, "netDebtUsdM": 4700, "sharesPeriod": "FY2024 10-K", "netDebtPeriod": "FY2024 10-K"},
    {"companyGroup": "Northern Star", "companyId": "northern-star", "yahoo": "NST.AX", "ccy": "AUD", "sharesM": 1149, "netDebtUsdM": -620, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "Endeavour Mining", "companyId": "endeavour", "yahoo": "EDV.TO", "ccy": "CAD", "sharesM": 244, "netDebtUsdM": 730, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "Harmony Gold", "companyId": "harmony", "yahoo": "HMY", "ccy": "USD", "sharesM": 620, "netDebtUsdM": -190, "sharesPeriod": "FY2024 20-F", "netDebtPeriod": "FY2024 20-F"},
    {"companyGroup": "B2Gold", "companyId": "b2gold", "yahoo": "BTG", "ccy": "USD", "sharesM": 1315, "netDebtUsdM": 95, "sharesPeriod": "FY2024 40-F", "netDebtPeriod": "FY2024 40-F"},
    {"companyGroup": "Evolution Mining", "companyId": "evolution", "yahoo": "EVN.AX", "ccy": "AUD", "sharesM": 1989, "netDebtUsdM": 980, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "Alamos Gold", "companyId": "alamos", "yahoo": "AGI", "ccy": "USD", "sharesM": 420, "netDebtUsdM": -140, "sharesPeriod": "FY2024 40-F", "netDebtPeriod": "FY2024 40-F"},
    {"companyGroup": "Lundin Gold", "companyId": "lundin-gold", "yahoo": "LUG.TO", "ccy": "CAD", "sharesM": 240, "netDebtUsdM": -310, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "IAMGOLD", "companyId": "iamgold", "yahoo": "IAG", "ccy": "USD", "sharesM": 571, "netDebtUsdM": 860, "sharesPeriod": "FY2024 40-F", "netDebtPeriod": "FY2024 40-F"},
    {"companyGroup": "Eldorado Gold", "companyId": "eldorado", "yahoo": "EGO", "ccy": "USD", "sharesM": 205, "netDebtUsdM": 180, "sharesPeriod": "FY2024 40-F", "netDebtPeriod": "FY2024 40-F"},
    {"companyGroup": "Perseus Mining", "companyId": "perseus", "yahoo": "PRU.AX", "ccy": "AUD", "sharesM": 1373, "netDebtUsdM": -700, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "Polyus", "companyId": "polyus", "yahoo": "PLZL.ME", "ccy": "RUB", "sharesM": 136, "netDebtUsdM": 6200, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    # 12 Additional Chinese Copper Producers
    {"companyGroup": "洛阳钼业", "companyId": "cmoc", "yahoo": "603993.SS", "ccy": "CNY", "sharesM": 21599, "netDebtUsdM": 1450, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "江西铜业", "companyId": "jiangxi-copper", "yahoo": "600362.SS", "ccy": "CNY", "sharesM": 3463, "netDebtUsdM": 1820, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "铜陵有色", "companyId": "tongling", "yahoo": "000630.SZ", "ccy": "CNY", "sharesM": 12776, "netDebtUsdM": 1950, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "五矿资源", "companyId": "mmg", "yahoo": "1208.HK", "ccy": "HKD", "sharesM": 12125, "netDebtUsdM": 4350, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "中国有色矿业", "companyId": "cnmc", "yahoo": "1258.HK", "ccy": "HKD", "sharesM": 3900, "netDebtUsdM": -520, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "西部矿业", "companyId": "western-mining", "yahoo": "601168.SS", "ccy": "CNY", "sharesM": 2383, "netDebtUsdM": 980, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "云南铜业", "companyId": "yunnan-copper", "yahoo": "000878.SZ", "ccy": "CNY", "sharesM": 2004, "netDebtUsdM": 1280, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "北方铜业", "companyId": "north-copper", "yahoo": "000737.SZ", "ccy": "CNY", "sharesM": 1772, "netDebtUsdM": 760, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "河钢资源", "companyId": "hbis-res", "yahoo": "000923.SZ", "ccy": "CNY", "sharesM": 653, "netDebtUsdM": -180, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "华友钴业", "companyId": "huayou", "yahoo": "603799.SS", "ccy": "CNY", "sharesM": 1697, "netDebtUsdM": 4100, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "盛屯矿业", "companyId": "chengtun", "yahoo": "600711.SS", "ccy": "CNY", "sharesM": 3090, "netDebtUsdM": 920, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "大冶有色", "companyId": "daye", "yahoo": "0661.HK", "ccy": "HKD", "sharesM": 17896, "netDebtUsdM": 1350, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    # 12 Additional Global Listed Copper Majors
    {"companyGroup": "BHP (必和必拓)", "companyId": "bhp", "yahoo": "BHP.AX", "ccy": "AUD", "sharesM": 5072, "netDebtUsdM": 9100, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "Southern Copper", "companyId": "scco", "yahoo": "SCCO", "ccy": "USD", "sharesM": 773, "netDebtUsdM": 3350, "sharesPeriod": "FY2024 10-K", "netDebtPeriod": "FY2024 10-K"},
    {"companyGroup": "Glencore (嘉能可)", "companyId": "glencore", "yahoo": "GLEN.L", "ccy": "GBp", "sharesM": 12150, "netDebtUsdM": 11200, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "Anglo American", "companyId": "anglo-american", "yahoo": "AAL.L", "ccy": "GBp", "sharesM": 1338, "netDebtUsdM": 10600, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "Antofagasta", "companyId": "antofagasta", "yahoo": "ANTO.L", "ccy": "GBp", "sharesM": 986, "netDebtUsdM": 1650, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "Rio Tinto (力拓)", "companyId": "rio-tinto", "yahoo": "RIO", "ccy": "USD", "sharesM": 1624, "netDebtUsdM": 5500, "sharesPeriod": "FY2024 20-F", "netDebtPeriod": "FY2024 20-F"},
    {"companyGroup": "First Quantum", "companyId": "first-quantum", "yahoo": "FM.TO", "ccy": "CAD", "sharesM": 834, "netDebtUsdM": 5400, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "Teck Resources", "companyId": "teck", "yahoo": "TECK", "ccy": "USD", "sharesM": 511, "netDebtUsdM": -1450, "sharesPeriod": "FY2024 40-F", "netDebtPeriod": "FY2024 40-F"},
    {"companyGroup": "Lundin Mining", "companyId": "lundin-mining", "yahoo": "LUN.TO", "ccy": "CAD", "sharesM": 775, "netDebtUsdM": 1250, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "KGHM (波兰铜业)", "companyId": "kghm", "yahoo": "KGH.WA", "ccy": "PLN", "sharesM": 200, "netDebtUsdM": 1520, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "Ivanhoe Mines", "companyId": "ivanhoe", "yahoo": "IVN.TO", "ccy": "CAD", "sharesM": 1348, "netDebtUsdM": 1380, "sharesPeriod": "FY2024 AR", "netDebtPeriod": "FY2024 AR"},
    {"companyGroup": "Hudbay Minerals", "companyId": "hudbay", "yahoo": "HBM", "ccy": "USD", "sharesM": 395, "netDebtUsdM": 580, "sharesPeriod": "FY2024 40-F", "netDebtPeriod": "FY2024 40-F"},
]

CCY_TO_FX_KEY: dict[str, str] = {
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


def _epoch_to_utc_iso(epoch: Any) -> str | None:
    try:
        val = int(epoch)
        if val <= 0:
            return None
        return dt.datetime.fromtimestamp(val, tz=dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except Exception:
        return None


def fetch_yahoo_chart(symbol: str) -> dict[str, Any] | None:
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?range=1mo&interval=1d"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        result = payload["chart"]["result"][0]
        meta = result["meta"]
        price = float(meta["regularMarketPrice"])
        if not math.isfinite(price) or price <= 0:
            return None
        closes = [
            float(c)
            for c in (result.get("indicators", {}).get("quote", [{}])[0].get("close") or [])
            if c is not None and math.isfinite(float(c)) and float(c) > 0
        ]
        change_1m_pct = 0.0
        if len(closes) >= 2 and closes[0] > 0:
            change_1m_pct = round(((price - closes[0]) / closes[0]) * 100, 2)
        return {
            "symbol": symbol,
            "price": price,
            "currency": meta.get("currency"),
            "change1mPct": change_1m_pct,
            "observedAtUtc": _epoch_to_utc_iso(meta.get("regularMarketTime")),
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


def load_previous_snapshot(path: Path = OUTPUT_PATH) -> dict[str, Any]:
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def build_snapshot(
    yahoo_results: dict[str, dict[str, Any]],
    fred_results: dict[str, tuple[str | None, float | None]],
    sge_rmb_g: float | None,
    prev: dict[str, Any],
    now_utc: str | None = None,
    specs: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Pure deterministic builder tested directly in tests/test_snapshot.py."""
    specs = specs if specs is not None else COMPANY_MARKET_SPECS
    now_utc = now_utc or dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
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
    prev_fx_meta = prev.get("fxMeta", {}) if isinstance(prev.get("fxMeta"), dict) else {}
    fx: dict[str, float] = {}
    fx_meta: dict[str, dict[str, Any]] = {}
    for k, sym in fx_symbols.items():
        if sym in yahoo_results and yahoo_results[sym].get("price", 0) > 0:
            rate_val = round(float(yahoo_results[sym]["price"]), 4)
            fx[k] = rate_val
            fx_meta[k] = {
                "rate": rate_val,
                "status": "observed",
                "observedAtUtc": yahoo_results[sym].get("observedAtUtc"),
                "fetchedAtUtc": now_utc,
                "sourceId": f"yahoo_chart_v8:{sym}",
            }
        elif k in prev_fx and float(prev_fx[k]) > 0:
            rate_val = float(prev_fx[k])
            prev_m = prev_fx_meta.get(k) if isinstance(prev_fx_meta.get(k), dict) else {}
            fx[k] = rate_val
            fx_meta[k] = {
                "rate": rate_val,
                "status": "cached",
                "observedAtUtc": prev_m.get("observedAtUtc"),
                "fetchedAtUtc": now_utc,
                "sourceId": prev_m.get("sourceId") or "previous_snapshot_cache",
            }
    if "USDGBP" in fx:
        gbp_p = round(fx["USDGBP"] * 100.0, 3)
        fx["USDGBp"] = gbp_p
        gbp_meta = fx_meta.get("USDGBP", {})
        fx_meta["USDGBp"] = {
            "rate": gbp_p,
            "status": gbp_meta.get("status", "cached"),
            "observedAtUtc": gbp_meta.get("observedAtUtc"),
            "fetchedAtUtc": now_utc,
            "sourceId": gbp_meta.get("sourceId") or "derived_from_USDGBP",
        }
    if "USDRUB" in prev_fx and float(prev_fx["USDRUB"]) > 0:
        rub_val = float(prev_fx["USDRUB"])
        prev_m = prev_fx_meta.get("USDRUB") if isinstance(prev_fx_meta.get("USDRUB"), dict) else {}
        fx["USDRUB"] = rub_val
        fx_meta["USDRUB"] = {
            "rate": rub_val,
            "status": "cached",
            "observedAtUtc": prev_m.get("observedAtUtc"),
            "fetchedAtUtc": now_utc,
            "sourceId": prev_m.get("sourceId") or "previous_snapshot_cache",
        }
    fx["USD"] = 1.0
    fx_meta["USD"] = {
        "rate": 1.0,
        "status": "fixed_base",
        "observedAtUtc": now_utc,
        "fetchedAtUtc": now_utc,
        "sourceId": "numeraire_usd",
    }

    gold_q = yahoo_results.get("GC=F")
    silver_q = yahoo_results.get("SI=F")
    copper_q = yahoo_results.get("HG=F")
    brent_q = yahoo_results.get("BZ=F")

    gold_fresh = bool(gold_q and gold_q.get("price", 0) > 0)
    copper_fresh = bool(copper_q and copper_q.get("price", 0) > 0)
    gold_usd = round(float(gold_q["price"]), 2) if gold_fresh else float(prev_bench.get("spotGoldUsdOz") or 0)
    silver_usd = round(float(silver_q["price"]), 2) if silver_q else float(prev_bench.get("spotSilverUsdOz") or 0)
    copper_lb = round(float(copper_q["price"]), 4) if copper_fresh else float(prev_bench.get("spotCopperUsdLb") or 0)
    copper_ton = round(copper_lb * LB_PER_TONNE, 0) if copper_lb > 0 else float(prev_bench.get("spotCopperUsdTon") or 0)
    brent_usd = round(float(brent_q["price"]), 2) if brent_q else float(prev_bench.get("brentOilUsdBbl") or 0)
    gold_status = "observed" if gold_fresh else ("cached" if gold_usd > 0 else "missing")
    copper_status = "observed" if copper_fresh else ("cached" if copper_ton > 0 else "missing")

    cny_rate = fx.get("USDCNY", 0.0)
    parity_rmb_g = round((gold_usd * cny_rate) / TROY_OUNCE_GRAMS, 2) if gold_usd > 0 and cny_rate > 0 else 0.0

    if sge_rmb_g is not None and sge_rmb_g > 0:
        sge_val = round(float(sge_rmb_g), 2)
        sge_status = "observed"
        sge_obs_at = now_utc
    elif prev_bench.get("sgeAu9999RmbG") and float(prev_bench["sgeAu9999RmbG"]) > 0:
        sge_val = float(prev_bench["sgeAu9999RmbG"])
        sge_status = "cached"
        sge_obs_at = prev_bench.get("sgeObservedAtUtc")
    else:
        sge_val = 0.0
        sge_status = "missing"
        sge_obs_at = None

    sge_equiv_usd_oz = round((sge_val * TROY_OUNCE_GRAMS) / cny_rate, 2) if sge_val > 0 and cny_rate > 0 else 0.0
    sge_spread_usd_oz = round(sge_equiv_usd_oz - gold_usd, 2) if sge_equiv_usd_oz > 0 and gold_usd > 0 else 0.0
    sge_spread_rmb_g = round(sge_val - parity_rmb_g, 2) if sge_val > 0 and parity_rmb_g > 0 else 0.0

    tips_date, tips_val = fred_results.get("DFII10", (None, None))
    bei_date, bei_val = fred_results.get("T10YIE", (None, None))
    usd_date, usd_val = fred_results.get("DTWEXBGS", (None, None))

    equities: list[dict[str, Any]] = []
    live_hits = 0
    active_listed_count = 0

    for spec in specs:
        grp = spec["companyGroup"]
        sym = spec["yahoo"]
        ccy = spec["ccy"]
        shares_m = float(spec["sharesM"])
        net_debt_m = float(spec["netDebtUsdM"])
        sec_state = spec.get("securityState", "listed")
        fx_rate = fx.get(CCY_TO_FX_KEY.get(ccy, "USD"))

        if sec_state == "delisted":
            equities.append(
                {
                    "companyGroup": grp,
                    "companyId": spec.get("companyId"),
                    "yahooSymbol": sym,
                    "currency": ccy,
                    "sharePrice": None,
                    "change1mPct": None,
                    "sharesM": shares_m,
                    "marketCapUsdM": None,
                    "netDebtUsdM": net_debt_m,
                    "evUsdM": None,
                    "quoteStatus": "delisted",
                    "securityState": "delisted",
                    "observedAtUtc": None,
                    "fetchedAtUtc": now_utc,
                    "sourceId": "sse_delisting_notice",
                    "sharesPeriod": spec.get("sharesPeriod"),
                    "netDebtPeriod": spec.get("netDebtPeriod"),
                }
            )
            continue

        active_listed_count += 1
        quote = yahoo_results.get(sym)
        if quote and quote.get("price", 0) > 0 and fx_rate and fx_rate > 0 and shares_m > 0:
            live_hits += 1
            price = round(float(quote["price"]), 4)
            mcap_usd_m = round((price * shares_m) / fx_rate, 1)
            ev_usd_m = round(mcap_usd_m + net_debt_m, 1)
            equities.append(
                {
                    "companyGroup": grp,
                    "companyId": spec.get("companyId"),
                    "yahooSymbol": sym,
                    "currency": ccy,
                    "sharePrice": price,
                    "change1mPct": quote.get("change1mPct", 0.0),
                    "sharesM": shares_m,
                    "marketCapUsdM": mcap_usd_m,
                    "netDebtUsdM": net_debt_m,
                    "evUsdM": ev_usd_m,
                    "quoteStatus": "live",
                    "securityState": sec_state,
                    "observedAtUtc": quote.get("observedAtUtc"),
                    "fetchedAtUtc": now_utc,
                    "sourceId": "yahoo_chart_v8",
                    "sharesPeriod": spec.get("sharesPeriod"),
                    "sharesSource": spec.get("sharesSource"),
                    "sharesAvailableAt": spec.get("sharesAvailableAt"),
                    "sharesValidUntil": spec.get("sharesValidUntil"),
                    "sharesReviewStatus": spec.get("sharesReviewStatus"),
                    "netDebtPeriod": spec.get("netDebtPeriod"),
                    "netDebtSource": spec.get("netDebtSource"),
                    "netDebtAvailableAt": spec.get("netDebtAvailableAt"),
                    "netDebtValidUntil": spec.get("netDebtValidUntil"),
                    "netDebtReviewStatus": spec.get("netDebtReviewStatus"),
                }
            )
            continue

        prev_eq = prev_equities.get(grp)
        prev_price = prev_eq.get("sharePrice") if prev_eq else None
        prev_mcap = prev_eq.get("marketCapUsdM") if prev_eq else None
        if (
            prev_eq is not None
            and isinstance(prev_price, (int, float))
            and prev_price > 0
            and isinstance(prev_mcap, (int, float))
            and prev_mcap > 0
            and prev_eq.get("quoteStatus") in ("live", "cached")
        ):
            # Carry forward strictly preserving previous observedAtUtc (never restamp now_utc!)
            equities.append(
                {
                    "companyGroup": grp,
                    "companyId": spec.get("companyId"),
                    "yahooSymbol": sym,
                    "currency": ccy,
                    "sharePrice": prev_price,
                    "change1mPct": prev_eq.get("change1mPct"),
                    "sharesM": shares_m,
                    "marketCapUsdM": prev_mcap,
                    "netDebtUsdM": net_debt_m,
                    "evUsdM": round(float(prev_mcap) + net_debt_m, 1),
                    "quoteStatus": "cached",
                    "securityState": sec_state,
                    "observedAtUtc": prev_eq.get("observedAtUtc"),
                    "fetchedAtUtc": now_utc,
                    "sourceId": prev_eq.get("sourceId") or "previous_snapshot_cache",
                    "sharesPeriod": spec.get("sharesPeriod"),
                    "netDebtPeriod": spec.get("netDebtPeriod"),
                }
            )
        else:
            # Never fabricate 2500M USD placeholder cap when no valid quote exists
            equities.append(
                {
                    "companyGroup": grp,
                    "companyId": spec.get("companyId"),
                    "yahooSymbol": sym,
                    "currency": ccy,
                    "sharePrice": None,
                    "change1mPct": None,
                    "sharesM": shares_m,
                    "marketCapUsdM": None,
                    "netDebtUsdM": net_debt_m,
                    "evUsdM": None,
                    "quoteStatus": "missing",
                    "securityState": sec_state,
                    "observedAtUtc": None,
                    "fetchedAtUtc": now_utc,
                    "sourceId": None,
                    "sharesPeriod": spec.get("sharesPeriod"),
                    "netDebtPeriod": spec.get("netDebtPeriod"),
                }
            )

    return {
        "schemaVersion": SCHEMA_VERSION,
        "snapshotAtUtc": now_utc,
        "snapshotDate": now_utc[:10],
        "liveQuoteCount": live_hits,
        "totalTrackedListed": active_listed_count,
        "fx": fx,
        "fxMeta": fx_meta,
        "benchmarks": {
            "spotGoldUsdOz": gold_usd,
            "spotSilverUsdOz": silver_usd,
            "goldSilverRatio": round(gold_usd / silver_usd, 1) if silver_usd > 0 else 0,
            "spotCopperUsdLb": copper_lb,
            "spotCopperUsdTon": copper_ton,
            "copperGoldRatio": round(copper_ton / gold_usd, 2) if gold_usd > 0 else 0,
            "brentOilUsdBbl": brent_usd,
            "sgeAu9999RmbG": sge_val,
            "parityGoldRmbG": parity_rmb_g,
            "sgeSpreadUsdOz": sge_spread_usd_oz,
            "sgeSpreadRmbG": sge_spread_rmb_g,
            "tips10yYieldPct": tips_val if tips_val is not None else prev_bench.get("tips10yYieldPct"),
            "tips10yDate": tips_date or prev_bench.get("tips10yDate", ""),
            "breakeven10yPct": bei_val if bei_val is not None else prev_bench.get("breakeven10yPct"),
            "broadUsdIndex": usd_val if usd_val is not None else prev_bench.get("broadUsdIndex"),
            "macroDate": usd_date or tips_date or now_utc[:10],
            "goldObservedAtUtc": gold_q.get("observedAtUtc") if gold_fresh else prev_bench.get("goldObservedAtUtc"),
            "goldStatus": gold_status,
            "copperObservedAtUtc": copper_q.get("observedAtUtc") if copper_fresh else prev_bench.get("copperObservedAtUtc"),
            "copperStatus": copper_status,
            "sgeObservedAtUtc": sge_obs_at,
            "sgeStatus": sge_status,
        },
        "equities": equities,
    }


def validate_snapshot_payload(
    snapshot: dict[str, Any], min_live_ratio: float = 0.5
) -> tuple[bool, list[str]]:
    """Validates schema, ranges, delisted isolation, and core coverage before atomic write."""
    errors: list[str] = []
    for key in ("snapshotAtUtc", "snapshotDate", "fx", "benchmarks", "equities"):
        if key not in snapshot:
            errors.append(f"missing_key:{key}")
    if errors:
        return False, errors

    bench = snapshot["benchmarks"]
    gold = bench.get("spotGoldUsdOz")
    if not isinstance(gold, (int, float)) or not (500 <= gold <= 25000):
        errors.append(f"gold_out_of_range:{gold}")

    cu = bench.get("spotCopperUsdTon")
    if not isinstance(cu, (int, float)) or not (2000 <= cu <= 50000):
        errors.append(f"copper_out_of_range:{cu}")

    fx = snapshot["fx"]
    cny = fx.get("USDCNY")
    if not isinstance(cny, (int, float)) or not (3.0 <= cny <= 15.0):
        errors.append(f"usdcny_out_of_range:{cny}")

    equities = snapshot["equities"]
    if not isinstance(equities, list) or len(equities) == 0:
        errors.append("empty_equities")
        return False, errors

    seen: set[str] = set()
    active_count = 0
    live_count = 0
    for eq in equities:
        grp = eq.get("companyGroup")
        if grp in seen:
            errors.append(f"duplicate_group:{grp}")
        seen.add(grp)

        if eq.get("securityState") == "delisted":
            if eq.get("quoteStatus") == "live" or eq.get("marketCapUsdM") is not None:
                errors.append(f"delisted_has_live_mcap:{grp}")
            continue

        active_count += 1
        if eq.get("quoteStatus") == "live":
            live_count += 1
            price = eq.get("sharePrice")
            shares = eq.get("sharesM")
            mcap = eq.get("marketCapUsdM")
            ccy = eq.get("currency", "USD")
            fx_rate = fx.get(CCY_TO_FX_KEY.get(ccy, "USD"))
            if not (isinstance(price, (int, float)) and price > 0):
                errors.append(f"live_non_positive_price:{grp}")
            if not (isinstance(mcap, (int, float)) and mcap > 0):
                errors.append(f"live_non_positive_mcap:{grp}")
            if isinstance(price, (int, float)) and isinstance(shares, (int, float)) and isinstance(mcap, (int, float)) and fx_rate and fx_rate > 0:
                expected_mcap = (price * shares) / fx_rate
                if abs(mcap - expected_mcap) > max(0.5, expected_mcap * 0.006):
                    errors.append(f"mcap_equation_mismatch:{grp}")
        elif eq.get("quoteStatus") == "cached":
            if not (isinstance(eq.get("sharePrice"), (int, float)) and eq["sharePrice"] > 0):
                errors.append(f"cached_non_positive_price:{grp}")

    if active_count > 0 and (live_count / active_count) < min_live_ratio:
        errors.append(f"low_live_coverage:{live_count}/{active_count}")

    return len(errors) == 0, errors


def write_snapshot_atomic(snapshot: dict[str, Any], target_path: Path = OUTPUT_PATH) -> None:
    os.makedirs(target_path.parent, exist_ok=True)
    tmp_path = target_path.with_suffix(".json.tmp")
    tmp_path.write_text(
        json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    os.replace(tmp_path, target_path)


def main() -> None:
    prev = load_previous_snapshot(OUTPUT_PATH)
    fx_symbols = ["USDCNY=X", "USDHKD=X", "USDCAD=X", "USDAUD=X", "USDZAR=X", "USDGBP=X", "USDPLN=X"]
    bench_symbols = ["GC=F", "SI=F", "HG=F", "BZ=F"]
    equity_symbols = [
        c["yahoo"] for c in COMPANY_MARKET_SPECS if c.get("securityState", "listed") != "delisted"
    ]
    all_yahoo_symbols = fx_symbols + bench_symbols + equity_symbols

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

        fred_results = {k: fut.result() for k, fut in fred_futures.items()}
        sge_rmb_g = sge_future.result()

    snapshot = build_snapshot(yahoo_results, fred_results, sge_rmb_g, prev)
    ok, errs = validate_snapshot_payload(snapshot)
    if not ok:
        raise RuntimeError(f"Snapshot validation failed; keeping previous file intact: {errs}")

    write_snapshot_atomic(snapshot, OUTPUT_PATH)
    print(
        f"[AU·ATLAS] Saved {OUTPUT_PATH} | Gold Proxy(GC=F)=${snapshot['benchmarks']['spotGoldUsdOz']}/oz "
        f"| SGE=¥{snapshot['benchmarks']['sgeAu9999RmbG']}/g | Cu Proxy(HG=F)=${snapshot['benchmarks']['spotCopperUsdTon']}/t "
        f"| Live equities: {snapshot['liveQuoteCount']}/{snapshot['totalTrackedListed']}"
    )


if __name__ == "__main__":
    main()
