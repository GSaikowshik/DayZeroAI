"""
DayZero AI - Master Pipeline Runner
Orchestrates: Ingestion -> Curation -> Data Lake (Parquet) -> Supabase Analytics Sync
"""

import sys
import logging
from pathlib import Path

# Add repo root and site-packages to sys.path
REPO_ROOT = Path(__file__).resolve().parent.parent
site_packages = REPO_ROOT / ".site-packages"
if site_packages.exists() and str(site_packages) not in sys.path:
    sys.path.insert(0, str(site_packages))
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from pipeline.ingestion.world_bank import WorldBankIngestionAdapter, DEFAULT_COUNTRIES
from pipeline.transform.curate import SilverCurator
from pipeline.analytics.supabase_client import SupabaseAnalyticsEngine
from pipeline.analytics.packager import BoundedEvidencePackager

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("run_pipeline")

def run_full_pipeline(sync_supabase: bool = True):
    print("==================================================================")
    print("🚀 DayZero AI — Evidence Data Pipeline Execution")
    print("==================================================================")

    # 1. Ingestion Phase
    print("\n[Phase 1/4] Ingesting World Bank Macro & Digital Adoption Data...")
    adapter = WorldBankIngestionAdapter()
    for country in DEFAULT_COUNTRIES:
        print(f"  -> Fetching indicators for {country}...")
        results = adapter.ingest_default_indicators(country=country)
        success_count = sum(1 for r in results if r.get("status") == "success")
        print(f"     Ingested {success_count}/{len(results)} indicators for {country}.")

    # 2. Curation & Transformation Phase
    print("\n[Phase 2/4] Normalizing, Validating & Curating into Parquet Data Lake...")
    curator = SilverCurator()
    quality_report = curator.curate_all_world_bank_data()
    print(f"  -> Quality Report Status: {quality_report.status.upper()}")
    print(f"  -> Input Observations:   {quality_report.input_rows}")
    print(f"  -> Curated Output Rows:  {quality_report.output_rows}")
    print(f"  -> Duplicates Removed:    {quality_report.duplicate_rows}")
    print(f"  -> Rejected Rows:         {quality_report.rejected_rows}")

    # 3. Optional Supabase Analytics Sync Phase
    if sync_supabase:
        print("\n[Phase 3/4] Syncing Curated Indicators to Supabase Analytics Engine...")
        engine = SupabaseAnalyticsEngine()
        sync_result = engine.sync_parquet_to_supabase()
        print(f"  -> Supabase Sync Status: {sync_result.get('status').upper()}")
        if sync_result.get("status") == "success":
            print(f"  -> Synced Rows: {sync_result.get('synced_rows')}/{sync_result.get('total_rows')}")
        else:
            synced = sync_result.get("synced_rows", 0)
            total = sync_result.get("total_rows", 0)
            err = sync_result.get("error") or sync_result.get("message")
            print(f"  -> ERROR: Supabase sync failed ({synced}/{total} rows synced): {err}")
            print("     (Analytics will automatically use local Parquet data lake as resilient fallback)")
            raise RuntimeError(f"Supabase sync failed: {err} ({synced}/{total} rows synced)")
    else:
        print("\n[Phase 3/4] Supabase sync skipped.")

    # 4. Verification of Packager Phase
    print("\n[Phase 4/4] Verifying Bounded Evidence Package Generation for Dashboard...")
    packager = BoundedEvidencePackager()
    pkg = packager.build_evidence_package("Indian B2B SaaS Workflow Platform", "IND")
    print(f"  -> Grounding Region: {pkg.get('geography')}")
    print(f"  -> Verified Evidence Citations: {len(pkg.get('evidence_citations', []))}")
    print(f"  -> Deterministic Revenue Scenarios: {len(pkg.get('deterministic_revenue_scenarios', []))}")
    print("\n==================================================================")
    print("✅ Pipeline execution completed successfully!")
    print("==================================================================")

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Run DayZero AI Evidence Pipeline")
    parser.add_argument("--no-sync", action="store_true", help="Skip syncing to Supabase")
    args = parser.parse_args()

    run_full_pipeline(sync_supabase=not args.no_sync)

