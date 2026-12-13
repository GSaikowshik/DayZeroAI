"""
DayZero AI - Pipeline E2E Verification Test Suite
Executes the 10 requirements of Phase 2 in DayZero AI Project Blueprint.
"""

import sys
import json
import tempfile
import unittest
from pathlib import Path
from datetime import datetime, timezone
import pandas as pd

# Add repo root and site-packages to sys.path
REPO_ROOT = Path(__file__).resolve().parent.parent
site_packages = REPO_ROOT / ".site-packages"
if site_packages.exists() and str(site_packages) not in sys.path:
    sys.path.insert(0, str(site_packages))
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from pipeline.models.evidence import (
    EvidenceRecord,
    SourceMetadata,
    SubjectMetadata,
    MetricData,
    QualityMetadata,
    QualityReport
)
from pipeline.ingestion.world_bank import WorldBankIngestionAdapter, DEFAULT_INDICATORS
from pipeline.transform.curate import SilverCurator
from pipeline.analytics.supabase_client import SupabaseAnalyticsEngine
from pipeline.analytics.revenue_model import DeterministicRevenueEngine
from pipeline.analytics.packager import BoundedEvidencePackager

class TestPipelineEndToEnd(unittest.TestCase):
    def setUp(self):
        self.root_dir = REPO_ROOT
        self.raw_dir = self.root_dir / "data" / "raw" / "world_bank"
        self.curated_parquet = self.root_dir / "data" / "curated" / "market_indicators" / "market_indicators.parquet"
        self.quality_report_path = self.root_dir / "data" / "analytics" / "quality" / "quality_report.json"

    def test_01_local_pipeline_execution(self):
        """1. Run the pipeline locally first."""
        curator = SilverCurator()
        report = curator.curate_all_world_bank_data()
        self.assertIsNotNone(report)
        self.assertIn(report.status, ["passed", "passed_with_warnings"])
        print(f"[Test 1 PASSED] Pipeline executed locally. Output rows: {report.output_rows}")

    def test_02_record_source_metadata(self):
        """2. Record source URL, fetch timestamp, observation period, and dataset identifier."""
        manifest_files = list(self.raw_dir.glob("fetched_date=*/*_manifest.json"))
        self.assertGreater(len(manifest_files), 0, "At least one manifest must exist")
        
        manifest = json.loads(manifest_files[0].read_text(encoding="utf-8"))
        self.assertIn("source_url", manifest)
        self.assertIn("fetched_at", manifest)
        self.assertIn("date_range", manifest)
        self.assertIn("indicator", manifest)
        self.assertIn("country", manifest)
        print(f"[Test 2 PASSED] Recorded metadata: Indicator={manifest['indicator']}, Country={manifest['country']}, DateRange={manifest['date_range']}, URL={manifest['source_url']}")

    def test_03_verify_raw_preservation(self):
        """3. Verify the raw response is preserved before transformation."""
        raw_files = [f for f in self.raw_dir.glob("fetched_date=*/*.json") if not f.name.endswith("_manifest.json")]
        self.assertGreater(len(raw_files), 0, "Raw payload files must exist")
        
        sample_raw = raw_files[0]
        data = json.loads(sample_raw.read_text(encoding="utf-8"))
        self.assertIsInstance(data, list)
        self.assertEqual(len(data), 2, "Raw World Bank response must preserve 2-element structure [page_info, observations]")
        self.assertIn("page", data[0])
        print(f"[Test 3 PASSED] Raw response preserved at {sample_raw.name} with {len(data[1])} observations.")

    def test_04_validate_schema_types_and_missing(self):
        """4. Validate schema, required fields, data types, missing values, and duplicate records."""
        self.assertTrue(self.curated_parquet.exists(), "Curated Parquet must exist")
        df = pd.read_parquet(self.curated_parquet)
        
        required_cols = [
            "evidence_id", "evidence_type", "source_name", "source_url",
            "indicator_code", "indicator_name", "country_code", "period",
            "value", "unit", "quality_status", "warnings", "fetched_at", "raw_file"
        ]
        for col in required_cols:
            self.assertIn(col, df.columns, f"Missing required column: {col}")
        
        # Verify data types
        self.assertTrue(pd.api.types.is_string_dtype(df["evidence_id"]) or pd.api.types.is_object_dtype(df["evidence_id"]))
        self.assertTrue(pd.api.types.is_float_dtype(df["value"]))
        
        # Check no duplicates on primary key
        duplicates = df.duplicated(subset=["indicator_code", "country_code", "period"]).sum()
        self.assertEqual(duplicates, 0, "Curated Parquet must have 0 duplicates")
        print(f"[Test 4 PASSED] Schema valid, types verified, 0 duplicate records.")

    def test_05_curated_outputs_contain_actual_values(self):
        """5. Verify curated outputs contain actual source-derived values."""
        df = pd.read_parquet(self.curated_parquet)
        ind_pop = df[(df["country_code"] == "IND") & (df["indicator_code"] == "SP.POP.TOTL") & (df["value"].notna())]
        self.assertGreater(len(ind_pop), 0, "India population records must exist")
        
        # World Bank India population in recent years is > 1.3 billion
        latest_pop = ind_pop.sort_values(by="period", ascending=False).iloc[0]["value"]
        self.assertGreater(latest_pop, 1_300_000_000, f"Expected India population > 1.3B, got {latest_pop}")
        print(f"[Test 5 PASSED] Verified actual source-derived value: India Population = {latest_pop:,.0f}")

    def test_06_idempotent_repeat_ingestion(self):
        """6. Run a repeat curation and check whether duplicate records are prevented or handled idempotently."""
        curator = SilverCurator()
        report1 = curator.curate_all_world_bank_data()
        count1 = report1.output_rows
        
        # Second run immediately after
        report2 = curator.curate_all_world_bank_data()
        count2 = report2.output_rows
        
        self.assertEqual(count1, count2, "Repeat curation must produce identical output count")
        print(f"[Test 6 PASSED] Idempotency confirmed. Output count stable at {count2} records.")

    def test_07_analytics_use_collected_data_and_explicit_assumptions(self):
        """7. Verify analytics use collected data and explicit assumptions rather than invented market figures."""
        engine = SupabaseAnalyticsEngine()
        context = engine.get_latest_market_context("IND")
        self.assertIn("indicators", context)
        self.assertIn("SP.POP.TOTL", context["indicators"])
        
        # Revenue engine
        rev_calc = DeterministicRevenueEngine.calculate_scenarios(
            reachable_market_size=50_000,
            monthly_price_inr=999.0,
            currency="INR"
        )
        self.assertEqual(len(rev_calc["scenarios"]), 3)
        for sc in rev_calc["scenarios"]:
            self.assertIn("assumptions", sc)
            self.assertGreater(len(sc["assumptions"]), 0)
            self.assertIn("conversion_rate_percent", sc)
        print(f"[Test 7 PASSED] Verified analytics use actual indicators and explicit scenario assumptions.")

    def test_08_source_metadata_reaches_package(self):
        """8. Verify source metadata and freshness information reach the evidence package for the frontend."""
        packager = BoundedEvidencePackager()
        pkg = packager.build_evidence_package("B2B SaaS Analytics", "IND")
        
        self.assertIn("evidence_citations", pkg)
        self.assertGreater(len(pkg["evidence_citations"]), 0)
        first_citation = pkg["evidence_citations"][0]
        self.assertIn("evidence_id", first_citation)
        self.assertIn("indicator", first_citation)
        self.assertIn("value", first_citation)
        self.assertIn("year", first_citation)
        self.assertIn("source", first_citation)
        self.assertIn("url", first_citation)
        self.assertIn("deterministic_revenue_scenarios", pkg)
        print(f"[Test 8 PASSED] Source metadata & freshness citations verified ({len(pkg['evidence_citations'])} items).")

    def test_09_error_and_edge_case_handling(self):
        """9. Test behavior when the source times out, returns invalid data, or contains no observations."""
        with tempfile.TemporaryDirectory() as tmpdir:
            tmppath = Path(tmpdir)
            
            # Case A: Corrupted JSON (not a list)
            bad_json = tmppath / "bad.json"
            bad_json.write_text(json.dumps({"error": "server error"}), encoding="utf-8")
            
            curator = SilverCurator()
            recs, stats = curator.process_world_bank_raw_file(bad_json)
            self.assertEqual(len(recs), 0)
            self.assertEqual(stats["rejected_rows"], 1)
            
            # Case B: Empty observations
            empty_obs = tmppath / "empty.json"
            empty_obs.write_text(json.dumps([{"page": 1}, []]), encoding="utf-8")
            recs_empty, stats_empty = curator.process_world_bank_raw_file(empty_obs)
            self.assertEqual(len(recs_empty), 0)
            self.assertEqual(stats_empty["input_rows"], 0)
            self.assertEqual(stats_empty["rejected_rows"], 0)
            
            # Case C: Observations missing required fields (e.g. no countryiso3code or date)
            missing_fields = tmppath / "missing.json"
            missing_fields.write_text(json.dumps([
                {"page": 1},
                [
                    {"indicator": {"id": "IND1"}, "value": 100}, # missing country and date
                    {"indicator": {"id": "IND1"}, "countryiso3code": "IND", "date": "2024", "value": None} # valid missing val
                ]
            ]), encoding="utf-8")
            recs_missing, stats_missing = curator.process_world_bank_raw_file(missing_fields)
            self.assertEqual(len(recs_missing), 1)
            self.assertEqual(stats_missing["rejected_rows"], 1)
            self.assertEqual(recs_missing[0]["quality_status"], "missing")
            
        print("[Test 9 PASSED] Error, malformed, empty, and partial observation handling passed.")

    def test_10_report_record_counts(self):
        """10. Report actual input, accepted, rejected, and duplicate record counts."""
        curator = SilverCurator()
        report = curator.curate_all_world_bank_data()
        
        print("\n=== PIPELINE QUALITY METRICS ===")
        print(f"Run ID:                  {report.run_id}")
        print(f"Total Input Rows:        {report.input_rows}")
        print(f"Accepted Output Rows:    {report.output_rows}")
        print(f"Rejected Rows:           {report.rejected_rows}")
        print(f"Duplicates Removed:      {report.duplicate_rows}")
        print(f"Missing Field Warnings:  {report.missing_required_fields}")
        print(f"Pipeline Status:         {report.status}")
        print("================================\n")
        
        self.assertGreater(report.input_rows, 0)
        self.assertGreater(report.output_rows, 0)

    def test_11_supabase_schema_compatibility(self):
        """11. Verify that Parquet records filtered for Supabase conform strictly to DB schema columns."""
        from pipeline.analytics.supabase_client import TABLE_COLUMNS
        df = pd.read_parquet(self.curated_parquet)
        records = df.to_dict(orient="records")
        self.assertGreater(len(records), 0)
        
        # Test clean_rec generation
        sample_record = records[0]
        clean_rec = {k: sample_record[k] for k in TABLE_COLUMNS if k in sample_record}
        
        # Ensure no disallowed column leaked into clean_rec
        for k in clean_rec:
            self.assertIn(k, TABLE_COLUMNS)
        self.assertNotIn("evidence_type", clean_rec)
        self.assertNotIn("warnings", clean_rec)
        self.assertNotIn("raw_file", clean_rec)
        self.assertNotIn("pipeline_version", clean_rec)
        self.assertIn("evidence_id", clean_rec)
        print("[Test 11 PASSED] Verified Supabase payload contains only valid table columns.")

    def test_12_dynamic_sizing_and_live_classification(self):
        """12. Verify market sizing & pricing derive dynamically from idea + live macro context (not fixed constants)."""
        from pipeline.ingestion.live_market import classify_startup_idea, derive_dynamic_assumptions
        packager = BoundedEvidencePackager()
        pkg_b2b = packager.build_evidence_package("Enterprise hospital compliance SaaS for Indian clinics", "IND")
        pkg_b2c = packager.build_evidence_package("Consumer fitness habit mobile app", "USA")

        self.assertEqual(pkg_b2b["sizing_inputs"]["currency"], "INR")
        self.assertEqual(pkg_b2c["sizing_inputs"]["currency"], "USD")
        self.assertNotEqual(
            pkg_b2b["sizing_inputs"]["reachable_market_size"],
            pkg_b2c["sizing_inputs"]["reachable_market_size"],
        )
        self.assertNotEqual(
            pkg_b2b["sizing_inputs"]["monthly_price"],
            pkg_b2c["sizing_inputs"]["monthly_price"],
        )
        # Ensure user overrides always win
        pkg_override = packager.build_evidence_package(
            "Consumer fitness app", "IND", assumed_market_size=42000, assumed_monthly_price=799.0
        )
        self.assertEqual(pkg_override["sizing_inputs"]["reachable_market_size"], 42000)
        self.assertEqual(pkg_override["sizing_inputs"]["monthly_price"], 799.0)
        self.assertTrue(pkg_override["sizing_inputs"]["is_user_override"])
        print("[Test 12 PASSED] Verified dynamic idea-calibrated sizing & user override support.")

    def test_13_critic_panel_and_moat_analyzer(self):
        """13. Verify Multi-Agent Critic Panel and Wrapper-Trap & Moat Analyzer outputs."""
        from pipeline.analytics.critic_and_moat import build_deterministic_critic_and_moat

        ledger_pkg = BoundedEvidencePackager().build_evidence_package(
            "Automated GST reconciliation ledger and ERP audit compliance tool", "IND"
        )
        res_ledger = build_deterministic_critic_and_moat(
            "Automated GST reconciliation ledger and ERP audit compliance tool", "IND", ledger_pkg
        )
        personas = [c["persona"] for c in res_ledger["critic_panel"]]
        self.assertEqual(
            personas,
            ["VC Analyst", "Skeptical Customer", "Technical Architect", "Regulatory Auditor"],
        )
        self.assertIn("DPDP", res_ledger["critic_panel"][3]["headline"])
        axes = [v["axis"] for v in res_ledger["moat_analysis"]["moat_vectors"]]
        self.assertEqual(
            axes,
            ["Data Moat", "Workflow Lock-In", "Distribution Wedge", "Regulatory & Compliance"],
        )

        wrapper_res = build_deterministic_critic_and_moat(
            "AI chatbot prompt wrapper to summarize documents", "USA", None
        )
        self.assertEqual(wrapper_res["moat_analysis"]["wrapper_trap_risk"], "High")
        print("[Test 13 PASSED] Verified 4-persona Critic Panel and Wrapper-Trap & Moat Analyzer.")

    def test_14_unit_economics_and_tam_sam_som(self):
        """14. Verify deterministic TAM/SAM/SOM, LTV:CAC, margin, and Bootstrap vs VC fit."""
        from pipeline.analytics.revenue_model import DeterministicRevenueEngine

        ue = DeterministicRevenueEngine.calculate_unit_economics(
            reachable_market_size=20_000,
            monthly_price=1_500.0,
            currency="INR",
            cac=3_000.0,
            monthly_churn_pct=4.0,
            api_cost_per_user_month=150.0,
            base_conv_pct=1.5,
            buyer_model="B2B / SMB",
        )
        self.assertEqual(ue["tam_sam_som"]["sam_accounts"], 20_000)
        self.assertEqual(ue["tam_sam_som"]["tam_accounts"], 100_000)
        self.assertEqual(ue["tam_sam_som"]["som_accounts"], 300)
        self.assertEqual(ue["unit_economics"]["gross_margin_pct"], 90.0)
        self.assertEqual(ue["unit_economics"]["avg_lifetime_months"], 25.0)
        self.assertGreater(ue["unit_economics"]["ltv_cac_ratio"], 10.0)
        self.assertIn("verdict", ue["funding_readiness"])
        pkg = BoundedEvidencePackager().build_evidence_package("Automated GST SaaS for Indian SMBs", "IND")
        self.assertIn("unit_economics", pkg)
        print("[Test 14 PASSED] Verified deterministic TAM/SAM/SOM & SaaS Unit Economics.")

    def test_15_discovery_kit_icp_and_transcript(self):
        """15. Verify Discovery Kit, Synthetic ICP Chat, and Transcript Analyzer deterministic outputs."""
        from pipeline.analytics.discovery_kit import (
            build_deterministic_discovery_kit,
            simulate_icp_chat_with_ai,
            analyze_transcript_with_ai,
        )

        pkg = BoundedEvidencePackager().build_evidence_package("GST invoice matching SaaS for distributors", "IND")
        kit = build_deterministic_discovery_kit("GST invoice matching SaaS for distributors", "IND", pkg)
        self.assertEqual(len(kit["personas"]), 3)
        self.assertGreaterEqual(len(kit["mom_test_questions"]), 8)
        self.assertIn("reddit_post", kit["outreach_kit"])

        chat = simulate_icp_chat_with_ai(None, kit["personas"][0], "GST SaaS", "How much does your team spend today?")
        self.assertIn("reply", chat)
        self.assertIn("follow_up_hint", chat)

        ta = analyze_transcript_with_ai(
            None,
            "GST SaaS",
            "We spend 8 manual hours matching invoices in Excel every month and errors cost us INR 5000 per filing. We already pay INR 1500/mo for an old plugin and need automated reconciliation.",
            current_score=65,
        )
        self.assertGreater(ta["score_delta"], 0)
        self.assertGreaterEqual(len(ta["recurring_pain_points"]), 1)
        print("[Test 15 PASSED] Verified Discovery Kit, ICP Chat & Transcript Analyzer.")

    def test_16_mvp_blueprint_and_rice_math(self):
        """16. Verify MoSCoW/RICE prioritization math, Postgres SQL schema, prompt pack, and 90d GTM."""
        from pipeline.analytics.mvp_blueprint import (
            compute_rice_score,
            build_deterministic_mvp_blueprint,
        )

        self.assertEqual(compute_rice_score(10, 5, 0.9, 2.0), 22.5)
        pkg = BoundedEvidencePackager().build_evidence_package("GST invoice matching SaaS", "IND")
        bp = build_deterministic_mvp_blueprint("GST invoice matching SaaS", "IND", pkg)
        rice_scores = [f["rice_score"] for f in bp["features"]]
        self.assertEqual(rice_scores, sorted(rice_scores, reverse=True))
        self.assertIn("row level security", bp["prd_architecture"]["postgres_schema_sql"].lower())
        self.assertIn("antigravity_prompt", bp["coding_prompt_pack"])
        self.assertEqual(len(bp["gtm_playbook_90d"]), 6)
        print("[Test 16 PASSED] Verified MVP Blueprint MoSCoW/RICE, SQL DDL, Prompt Pack & 90d Playbook.")

    def test_17_growth_graveyard_and_badge_svg(self):
        """17. Verify Startup Graveyard matcher and embeddable SVG badge escaping/rendering."""
        from pipeline.analytics.growth_platform import (
            match_startup_graveyard,
            render_validation_badge_svg,
        )

        matches = match_startup_graveyard("Automated GST accounting and ledger SaaS", sector="fintech", limit=3)
        self.assertEqual(len(matches), 3)
        self.assertEqual(matches[0]["company"], "ScaleFactor")

        svg = render_validation_badge_svg(82, label='Validated <DayZero> & AI')
        self.assertIn("<svg", svg)
        self.assertIn("82/100", svg)
        self.assertNotIn("<DayZero>", svg)
        print("[Test 17 PASSED] Verified Startup Graveyard matcher & SVG badge rendering.")

    def test_18_moat_score_consistency_and_keyword_relevance(self):
        """18. Verify moat score matches 4-axis average and keyword matching avoids country/substring noise."""
        from pipeline.analytics.critic_and_moat import normalize_moat_analysis
        from pipeline.ingestion.live_market import classify_startup_idea, _is_relevant_title

        moat = normalize_moat_analysis({
            "wrapper_trap_risk": "Moderate",
            "wrapper_trap_score": 55,
            "moat_vectors": [
                {"axis": "Data Moat", "score": 75, "rationale": "x"},
                {"axis": "Workflow Lock-In", "score": 85, "rationale": "x"},
                {"axis": "Distribution Wedge", "score": 80, "rationale": "x"},
                {"axis": "Regulatory & Compliance", "score": 70, "rationale": "x"},
            ],
        })
        self.assertEqual(moat["wrapper_trap_score"], 78)
        self.assertEqual(moat["wrapper_trap_risk"], "Low")

        low_moat = normalize_moat_analysis({
            "wrapper_trap_risk": "Low",
            "wrapper_trap_score": 90,
            "moat_vectors": [
                {"axis": "Data Moat", "score": 30, "rationale": "x"},
                {"axis": "Workflow Lock-In", "score": 40, "rationale": "x"},
                {"axis": "Distribution Wedge", "score": 45, "rationale": "x"},
                {"axis": "Regulatory & Compliance", "score": 35, "rationale": "x"},
            ],
        })
        self.assertEqual(low_moat["wrapper_trap_score"], 38)
        self.assertEqual(low_moat["wrapper_trap_risk"], "High")

        cls = classify_startup_idea(
            "WhatsApp quotation & GST reconciliation tool for small Indian clinics, contractors, and agencies"
        )
        self.assertNotIn("indian", cls["keywords"])
        self.assertNotIn("small", cls["keywords"])
        self.assertIn("reconciliation", cls["keywords"])
        self.assertFalse(_is_relevant_title("Religious Migration Trends in August", ["whatsapp", "quotation", "gst"]))
        self.assertTrue(_is_relevant_title("Automated GST Reconciliation for Clinics", ["quotation", "gst", "reconciliation"]))
        print("[Test 18 PASSED] Verified moat score average consistency & domain keyword relevance.")

    def test_19_openalex_domain_anchoring_and_markdown_sanitization(self):
        """19. Verify OpenAlex drops generic literary terms like 'quotation' and sanitizes $ / LaTeX artifacts."""
        from pipeline.ingestion.live_market import _build_openalex_query
        from main import sanitize_memo_markdown

        oa_query, match_terms = _build_openalex_query(
            "whatsapp quotation gst reconciliation",
            sector="fintech",
            keywords=["whatsapp", "quotation", "gst", "reconciliation"],
        )
        self.assertNotIn("quotation", oa_query)
        self.assertNotIn("whatsapp", oa_query)
        self.assertIn("fintech", oa_query)
        self.assertIn("reconciliation", match_terms)

        raw_memo = (
            "India GDP per capita is $2,702.48 while account ownership "
            "FX.OWN.TOTL.ZS reached $(FX.OWN.TOTL.ZS=89.02\\%)$ in the latest data."
        )
        cleaned = sanitize_memo_markdown(raw_memo)
        self.assertNotIn("$", cleaned)
        self.assertNotIn(r"\%", cleaned)
        self.assertIn("USD 2,702.48", cleaned)
        self.assertIn("(FX.OWN.TOTL.ZS=89.02%)", cleaned)
        print("[Test 19 PASSED] Verified OpenAlex domain anchoring & Markdown dollar sanitization.")

if __name__ == "__main__":
    unittest.main()

