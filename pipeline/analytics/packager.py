"""
DayZero AI - Bounded Evidence Packager
Prepares structured evidence packages for Gemini interpretation per Blueprint Section 14.
"""

from typing import Dict, Any, Optional
from pipeline.analytics.supabase_client import SupabaseAnalyticsEngine
from pipeline.analytics.revenue_model import DeterministicRevenueEngine

class BoundedEvidencePackager:
    def __init__(self):
        self.analytics_engine = SupabaseAnalyticsEngine()
        self.revenue_engine = DeterministicRevenueEngine()

    def build_evidence_package(
        self,
        startup_idea: str,
        geography: str = "IND",
        assumed_market_size: int = 100_000,
        assumed_monthly_price: float = 499.0
    ) -> Dict[str, Any]:
        """Compile verified data, metrics, and scenario calculations into a bounded package."""
        market_context = self.analytics_engine.get_latest_market_context(geography)
        revenue_calc = self.revenue_engine.calculate_scenarios(
            reachable_market_size=assumed_market_size,
            monthly_price_inr=assumed_monthly_price,
            currency="INR" if geography == "IND" else "USD"
        )

        package = {
            "startup_idea": startup_idea,
            "geography": geography,
            "evidence_sources": [
                {
                    "source_name": "World Bank Indicators API",
                    "url": "https://data.worldbank.org/",
                    "license": "Creative Commons Attribution 4.0 (CC-BY 4.0)",
                    "coverage": "2015-2025"
                }
            ],
            "verified_indicators": market_context.get("indicators", {}),
            "evidence_citations": market_context.get("evidence_items", []),
            "deterministic_revenue_scenarios": revenue_calc["scenarios"],
            "chart_revenue_projection": revenue_calc["chart_revenue_projection"]
        }

        return package

if __name__ == "__main__":
    packager = BoundedEvidencePackager()
    pkg = packager.build_evidence_package("SaaS tool for Indian kirana stores", "IND")
    print(f"Evidence Package built with {len(pkg['evidence_citations'])} verified evidence items.")
