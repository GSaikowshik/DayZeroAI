"""
DayZero AI - Bounded Evidence Packager
Prepares structured evidence packages for Gemini interpretation per Blueprint Section 14.
Supports both synchronous curated macro packaging and asynchronous live current-market packaging.
"""

import asyncio
from datetime import datetime, timezone
from typing import Dict, Any, Optional
from pipeline.analytics.supabase_client import SupabaseAnalyticsEngine
from pipeline.analytics.revenue_model import DeterministicRevenueEngine
from pipeline.ingestion.live_market import (
    classify_startup_idea,
    derive_dynamic_assumptions,
    select_relevant_indicators,
    fetch_live_sector_world_bank,
    fetch_live_market_signals,
)


_SHARED_ANALYTICS_ENGINE: Optional[SupabaseAnalyticsEngine] = None


class BoundedEvidencePackager:
    def __init__(self):
        global _SHARED_ANALYTICS_ENGINE
        if _SHARED_ANALYTICS_ENGINE is None:
            _SHARED_ANALYTICS_ENGINE = SupabaseAnalyticsEngine()
        self.analytics_engine = _SHARED_ANALYTICS_ENGINE
        self.revenue_engine = DeterministicRevenueEngine()

    def build_evidence_package(
        self,
        startup_idea: str,
        geography: str = "IND",
        assumed_market_size: Optional[int] = None,
        assumed_monthly_price: Optional[float] = None,
    ) -> Dict[str, Any]:
        """Compile verified data, metrics, and idea-calibrated scenario calculations synchronously."""
        market_context = self.analytics_engine.get_latest_market_context(geography)
        classification = classify_startup_idea(startup_idea)
        assumptions = derive_dynamic_assumptions(
            classification=classification,
            verified_indicators=market_context.get("indicators", {}),
            geography=geography,
            user_market_size=assumed_market_size,
            user_monthly_price=assumed_monthly_price,
        )

        revenue_calc = self.revenue_engine.calculate_scenarios(
            reachable_market_size=assumptions["reachable_market_size"],
            monthly_price_inr=assumptions["monthly_price"],
            currency=assumptions["currency"],
        )
        unit_economics = self.revenue_engine.calculate_unit_economics(
            reachable_market_size=assumptions["reachable_market_size"],
            monthly_price=assumptions["monthly_price"],
            currency=assumptions["currency"],
            buyer_model=classification["buyer_model"],
        )

        return {
            "startup_idea": startup_idea,
            "geography": geography,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "storage_engine": market_context.get("storage_engine", "Unknown"),
            "idea_classification": classification,
            "sizing_inputs": assumptions,
            "evidence_sources": [
                {
                    "source_name": "World Bank Indicators API",
                    "url": "https://data.worldbank.org/",
                    "license": "Creative Commons Attribution 4.0 (CC-BY 4.0)",
                    "coverage": "2015-2025",
                }
            ],
            "verified_indicators": market_context.get("indicators", {}),
            "evidence_citations": select_relevant_indicators(
                market_context.get("evidence_items", []),
                classification["sector"],
                max_items=4,
            ),
            "deterministic_revenue_scenarios": revenue_calc["scenarios"],
            "chart_revenue_projection": revenue_calc["chart_revenue_projection"],
            "unit_economics": unit_economics,
        }

    async def build_live_evidence_package(
        self,
        startup_idea: str,
        geography: str = "IND",
        assumed_market_size: Optional[int] = None,
        assumed_monthly_price: Optional[float] = None,
    ) -> Dict[str, Any]:
        """
        Compile live, current-market evidence package combining:
        1. Supabase / Parquet World Bank macro baseline
        2. On-demand sector-specific World Bank indicators
        3. Live Hacker News & OpenAlex market pulse matching the startup idea
        4. Transparent Python financial scenarios calibrated to the idea & geography
        """
        classification = classify_startup_idea(startup_idea)

        macro_task = asyncio.to_thread(self.analytics_engine.get_latest_market_context, geography)
        sector_task = fetch_live_sector_world_bank(classification["sector"], geography=geography, ttl_days=7)
        signals_task = fetch_live_market_signals(
            classification["search_query"],
            geography=geography,
            sector=classification["sector"],
            keywords=classification["keywords"],
        )

        market_context, sector_wb, live_signals = await asyncio.gather(
            macro_task, sector_task, signals_task
        )

        # Merge macro + sector indicators without duplicating evidence_id
        merged_indicators = dict(market_context.get("indicators", {}))
        for k, v in sector_wb.get("indicators", {}).items():
            if k not in merged_indicators:
                merged_indicators[k] = v

        seen_ids = {c["evidence_id"] for c in market_context.get("evidence_items", [])}
        merged_citations = list(market_context.get("evidence_items", []))
        for cite in sector_wb.get("evidence_items", []):
            if cite["evidence_id"] not in seen_ids:
                seen_ids.add(cite["evidence_id"])
                merged_citations.append(cite)

        assumptions = derive_dynamic_assumptions(
            classification=classification,
            verified_indicators=merged_indicators,
            geography=geography,
            user_market_size=assumed_market_size,
            user_monthly_price=assumed_monthly_price,
        )

        revenue_calc = self.revenue_engine.calculate_scenarios(
            reachable_market_size=assumptions["reachable_market_size"],
            monthly_price_inr=assumptions["monthly_price"],
            currency=assumptions["currency"],
        )
        unit_economics = self.revenue_engine.calculate_unit_economics(
            reachable_market_size=assumptions["reachable_market_size"],
            monthly_price=assumptions["monthly_price"],
            currency=assumptions["currency"],
            buyer_model=classification["buyer_model"],
        )

        evidence_sources = [
            {
                "source_name": "World Bank Indicators API",
                "url": "https://data.worldbank.org/",
                "license": "CC-BY 4.0",
                "coverage": "Macro + Sector (2015-2026)",
            }
        ]
        if live_signals["hacker_news"]["status"] == "live":
            evidence_sources.append({
                "source_name": "Hacker News Algolia Live Index",
                "url": live_signals["hacker_news"]["source_url"],
                "license": "Public API",
                "coverage": f"Live ({live_signals['hacker_news']['total_discussions']:,} matching threads)",
            })
        if live_signals["openalex_research"]["status"] == "live":
            evidence_sources.append({
                "source_name": "OpenAlex Scholarly Works API",
                "url": live_signals["openalex_research"]["source_url"],
                "license": "CC0",
                "coverage": f"Live ({live_signals['openalex_research']['total_publications']:,} indexed works)",
            })
        if live_signals.get("reddit", {}).get("status") == "live":
            evidence_sources.append({
                "source_name": "Reddit Public Discussions",
                "url": live_signals["reddit"]["source_url"],
                "license": "Public Read",
                "coverage": f"Live ({live_signals['reddit']['total_discussions']:,} sampled threads)",
            })

        return {
            "startup_idea": startup_idea,
            "geography": geography,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "storage_engine": market_context.get("storage_engine", "Unknown"),
            "idea_classification": classification,
            "sizing_inputs": assumptions,
            "live_market_signals": live_signals,
            "evidence_sources": evidence_sources,
            "verified_indicators": merged_indicators,
            "evidence_citations": select_relevant_indicators(
                merged_citations,
                classification["sector"],
                max_items=4,
            ),
            "deterministic_revenue_scenarios": revenue_calc["scenarios"],
            "chart_revenue_projection": revenue_calc["chart_revenue_projection"],
            "unit_economics": unit_economics,
        }


if __name__ == "__main__":
    packager = BoundedEvidencePackager()
    pkg = packager.build_evidence_package("SaaS tool for Indian kirana stores", "IND")
    print(f"Evidence Package built with {len(pkg['evidence_citations'])} verified evidence items.")
    print(f"Dynamic sizing: {pkg['sizing_inputs']['reachable_market_size']:,} accounts @ {pkg['sizing_inputs']['currency']} {pkg['sizing_inputs']['monthly_price']}")
