import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import update_market_data as umd  # noqa: E402
import update_macro_alpha as uma  # noqa: E402


class TestMarketSnapshotPipeline(unittest.TestCase):
    def setUp(self) -> None:
        self.sample_specs = [
            {
                "companyGroup": "紫金矿业",
                "companyId": "zijin",
                "yahoo": "601899.SS",
                "ccy": "CNY",
                "sharesM": 26578,
                "netDebtUsdM": 15800,
                "sharesPeriod": "FY2024 AR",
                "netDebtPeriod": "FY2024 AR",
            },
            {
                "companyGroup": "山金国际",
                "companyId": "shanjin",
                "yahoo": "000975.SZ",
                "ccy": "CNY",
                "sharesM": 2777,
                "netDebtUsdM": -320,
                "sharesPeriod": "FY2024 AR",
                "netDebtPeriod": "FY2024 AR",
            },
            {
                "companyGroup": "玉龙股份",
                "companyId": "yulong",
                "yahoo": "601028.SS",
                "ccy": "CNY",
                "sharesM": 783,
                "netDebtUsdM": 140,
                "securityState": "delisted",
            },
        ]
        self.base_yahoo = {
            "USDCNY=X": {"price": 7.0, "observedAtUtc": "2026-12-20T01:00:00Z"},
            "USDGBP=X": {"price": 0.78, "observedAtUtc": "2026-12-20T01:00:00Z"},
            "GC=F": {"price": 3675.1, "observedAtUtc": "2026-12-20T01:00:00Z"},
            "SI=F": {"price": 42.5, "observedAtUtc": "2026-12-20T01:00:00Z"},
            "HG=F": {"price": 5.4, "observedAtUtc": "2026-12-20T01:00:00Z"},
            "BZ=F": {"price": 85.0, "observedAtUtc": "2026-12-20T01:00:00Z"},
            "601899.SS": {
                "price": 26.0,
                "change1mPct": 3.5,
                "observedAtUtc": "2026-12-19T07:00:00Z",
            },
            "000975.SZ": {
                "price": 25.0,
                "change1mPct": 1.2,
                "observedAtUtc": "2026-12-19T07:00:00Z",
            },
        }
        self.base_fred = {
            "DFII10": ("2026-12-18", 2.15),
            "T10YIE": ("2026-12-18", 2.30),
            "DTWEXBGS": ("2026-12-18", 122.0),
        }

    def test_delisted_isolated_and_no_placeholder_cap(self) -> None:
        snap = umd.build_snapshot(
            self.base_yahoo,
            self.base_fred,
            sge_rmb_g=795.0,
            prev={},
            now_utc="2026-12-20T02:00:00Z",
            specs=self.sample_specs,
        )
        ok, errs = umd.validate_snapshot_payload(snap)
        self.assertTrue(ok, f"Unexpected validation errors: {errs}")
        yulong = next(q for q in snap["equities"] if q["companyGroup"] == "玉龙股份")
        self.assertEqual(yulong["quoteStatus"], "delisted")
        self.assertEqual(yulong["securityState"], "delisted")
        self.assertIsNone(yulong["sharePrice"])
        self.assertIsNone(yulong["marketCapUsdM"])
        self.assertIsNone(yulong["evUsdM"])

    def test_mcap_equation_reconciliation_rejects_mismatch(self) -> None:
        snap = umd.build_snapshot(
            self.base_yahoo,
            self.base_fred,
            sge_rmb_g=795.0,
            prev={},
            now_utc="2026-12-20T02:00:00Z",
            specs=self.sample_specs,
        )
        # Tamper marketCapUsdM to tiny=1
        snap["equities"][0]["marketCapUsdM"] = 1.0
        ok, errs = umd.validate_snapshot_payload(snap)
        self.assertFalse(ok)
        self.assertTrue(any("mcap_equation_mismatch" in e for e in errs))

        # Tamper marketCapUsdM to huge=99999999
        snap["equities"][0]["marketCapUsdM"] = 99999999.0
        ok2, errs2 = umd.validate_snapshot_payload(snap)
        self.assertFalse(ok2)
        self.assertTrue(any("mcap_equation_mismatch" in e for e in errs2))

    def test_chifeng_shares_updated_to_post_h_share_filing(self) -> None:
        chifeng = next(s for s in umd.COMPANY_MARKET_SPECS if s["companyGroup"] == "赤峰黄金")
        self.assertAlmostEqual(chifeng["sharesM"], 1900.411178, places=4)
        self.assertIn("2026", chifeng.get("sharesPeriod", ""))
        self.assertEqual(chifeng.get("sharesReviewStatus"), "verified_filing")
        self.assertEqual(chifeng.get("netDebtReviewStatus"), "pending_review")

    def test_fx_and_benchmark_fallback_marks_cached_not_observed(self) -> None:
        prev = {
            "fx": {"USDCNY": 6.7097, "USD": 1.0},
            "benchmarks": {"spotGoldUsdOz": 3699.4, "spotCopperUsdTon": 11945.0},
            "equities": [],
        }
        # Only stock quotes provided; FX and GC=F/HG=F are missing -> must be flagged cached, NOT observed!
        yahoo_stocks_only = {
            "601899.SS": {"price": 26.0, "change1mPct": 1.0, "observedAtUtc": "2026-12-21T08:00:00Z"},
            "000975.SZ": {"price": 25.0, "change1mPct": 1.0, "observedAtUtc": "2026-12-21T08:00:00Z"},
        }
        snap = umd.build_snapshot(
            yahoo_stocks_only,
            {},
            sge_rmb_g=None,
            prev=prev,
            now_utc="2026-12-21T08:00:00Z",
            specs=self.sample_specs,
        )
        self.assertEqual(snap["fxMeta"]["USDCNY"]["status"], "cached")
        self.assertIsNone(snap["fxMeta"]["USDCNY"]["observedAtUtc"])
        self.assertEqual(snap["benchmarks"]["goldStatus"], "cached")
        self.assertIsNone(snap["benchmarks"]["goldObservedAtUtc"])
        self.assertEqual(snap["benchmarks"]["copperStatus"], "cached")
        self.assertIsNone(snap["benchmarks"]["copperObservedAtUtc"])

    def test_partial_failure_preserves_original_observed_timestamp_and_never_fabricates_2500(self) -> None:
        prev = {
            "fx": {"USDCNY": 7.0},
            "benchmarks": {"spotGoldUsdOz": 3650.0, "spotCopperUsdTon": 11800.0},
            "equities": [
                {
                    "companyGroup": "紫金矿业",
                    "sharePrice": 25.0,
                    "marketCapUsdM": round(25.0 * 26578 / 7.0, 2),
                    "quoteStatus": "live",
                    "observedAtUtc": "2026-12-18T07:00:00Z",
                },
                {
                    "companyGroup": "山金国际",
                    "sharePrice": 0,
                    "marketCapUsdM": 2500.0,
                    "quoteStatus": "cached",
                },
            ],
        }
        yahoo_partial = {k: v for k, v in self.base_yahoo.items() if k not in ("601899.SS", "000975.SZ")}
        snap = umd.build_snapshot(
            yahoo_partial,
            self.base_fred,
            sge_rmb_g=None,
            prev=prev,
            now_utc="2026-12-20T02:00:00Z",
            specs=self.sample_specs,
        )
        zijin = next(q for q in snap["equities"] if q["companyGroup"] == "紫金矿业")
        self.assertEqual(zijin["quoteStatus"], "cached")
        self.assertEqual(zijin["observedAtUtc"], "2026-12-18T07:00:00Z")
        self.assertEqual(zijin["fetchedAtUtc"], "2026-12-20T02:00:00Z")

        shanjin = next(q for q in snap["equities"] if q["companyGroup"] == "山金国际")
        self.assertEqual(shanjin["quoteStatus"], "missing")
        self.assertIsNone(shanjin["marketCapUsdM"])

        ok, errs = umd.validate_snapshot_payload(snap, min_live_ratio=0.5)
        self.assertFalse(ok)
        self.assertTrue(any(e.startswith("low_live_coverage") for e in errs))

    def test_atomic_write_in_temp_dir(self) -> None:
        snap = umd.build_snapshot(
            self.base_yahoo,
            self.base_fred,
            sge_rmb_g=795.0,
            prev={},
            now_utc="2026-12-20T02:00:00Z",
            specs=self.sample_specs,
        )
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "market_snapshot.json"
            umd.write_snapshot_atomic(snap, target)
            self.assertTrue(target.exists())
            self.assertFalse(target.with_suffix(".json.tmp").exists())
            loaded = json.loads(target.read_text(encoding="utf-8"))
            self.assertEqual(loaded["liveQuoteCount"], 2)

    def test_macro_alpha_no_fabricated_royalty_price_and_per_row_provenance(self) -> None:
        # Mock network calls and write to temp file to verify P0-4 (no 130.0 fallback) & P1-4 (per-row provenance & CFTC releaseDate)
        with tempfile.TemporaryDirectory() as tmp:
            tmp_out = Path(tmp) / "macro_alpha.json"
            with (
                mock.patch.object(uma, "OUTPUT_PATH", tmp_out),
                mock.patch.object(uma, "fetch_fred_monthly", return_value={}),
                mock.patch.object(uma, "fetch_yahoo_spot", return_value=None),
                mock.patch.object(
                    uma,
                    "fetch_yahoo_monthly",
                    side_effect=lambda sym, start_ym="2012-01": {
                        "GC=F": {"2024-01": 2030.0, "2024-02": 2050.0},
                        "DX-Y.NYB": {"2024-01": 103.2, "2024-02": 104.1},
                        "^TNX": {"2024-01": 4.10, "2024-02": 4.25},
                        "GLD": {"2024-01": 188.0, "2024-02": 190.0},
                        "518880.SS": {"2024-01": 4.65, "2024-02": 4.72},
                    }.get(sym, {}),
                ),
                mock.patch.object(
                    uma,
                    "fetch_cftc_comex_gold_cot",
                    return_value=[
                        {
                            "date": "2024-02-20",
                            "openInterest": 450000,
                            "mmLong": 140000,
                            "mmShort": 60000,
                            "mmNetContracts": 80000,
                            "mmNetPctOi": 17.8,
                            "prodShort": 180000,
                        }
                    ],
                ),
            ):
                uma.main()
            self.assertTrue(tmp_out.exists())
            self.assertFalse(tmp_out.with_suffix(".json.tmp").exists())
            payload = json.loads(tmp_out.read_text(encoding="utf-8"))

            self.assertEqual(len(payload["royaltyPeers"]), 3)
            for q in payload["royaltyPeers"]:
                self.assertIsNone(q["sharePriceUsd"], "P0-4: missing royalty quote must be None, NEVER 130.0!")
                self.assertEqual(q["quoteStatus"], "missing")
                self.assertIsNone(q["marketCapUsdM"])
                self.assertIsNone(q["evUsdM"])

            self.assertEqual(len(payload["monthlySeries"]), 2)
            for row in payload["monthlySeries"]:
                for key in ("goldOrigin", "tipsOrigin", "beiOrigin", "usdOrigin", "usesFutureAnchor", "availableAt", "availableAtBasis", "strictBacktestEligible"):
                    self.assertIn(key, row, f"P1-4: missing provenance field {key}")
                self.assertEqual(row["tipsOrigin"], "fisher_proxy_tnx_minus_bei")
                self.assertEqual(row["beiOrigin"], "interpolated_future_anchor_expost")
                self.assertEqual(row["availableAtBasis"], "rule_month_end_estimated")
                self.assertFalse(row["strictBacktestEligible"])
                self.assertTrue(row["usesFutureAnchor"])

            cot0 = payload["cftcWeeklyCot"][0]
            self.assertEqual(cot0["reportDate"], "2024-02-20")
            self.assertEqual(cot0["releaseDate"], "2024-02-23")
            self.assertEqual(cot0["releaseDateBasis"], "rule_report_date_plus_3d_estimated")
            self.assertFalse(cot0["strictBacktestEligible"])


if __name__ == "__main__":
    unittest.main()
