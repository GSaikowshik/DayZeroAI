"""
DayZero AI - Supabase Analytics Engine
Stores and queries curated market indicators directly in Supabase (PostgreSQL).
Includes automatic resilience fallback to local Parquet data lake (using Pandas, no DuckDB) when Supabase is offline or paused.
"""

import os
import json
import logging
from pathlib import Path
from typing import Dict, List, Any, Optional
import pandas as pd
from dotenv import load_dotenv
from supabase import create_client, Client

logger = logging.getLogger("supabase_analytics")
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

load_dotenv()

class SupabaseAnalyticsEngine:
    def __init__(self):
        self.root_dir = Path(__file__).resolve().parent.parent.parent
        self.parquet_path = self.root_dir / "data" / "curated" / "market_indicators" / "market_indicators.parquet"

        self.supabase_url = os.environ.get("SUPABASE_URL")
        self.supabase_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", os.environ.get("SUPABASE_KEY"))
        self.supabase: Optional[Client] = None

        if self.supabase_url and self.supabase_key:
            try:
                self.supabase = create_client(self.supabase_url, self.supabase_key)
            except Exception as e:
                logger.warning(f"Could not initialize Supabase client: {e}")

    def sync_parquet_to_supabase(self) -> Dict[str, Any]:
        """Load curated Parquet data into Supabase market_indicators table."""
        if not self.supabase:
            return {"status": "skipped", "message": "Supabase client not configured"}

        if not self.parquet_path.exists():
            return {"status": "error", "message": "Local Parquet dataset does not exist"}

        try:
            df = pd.read_parquet(self.parquet_path)
            records = df.to_dict(orient="records")

            # Clean NaNs to None for valid JSON/SQL
            for r in records:
                for k, v in r.items():
                    if pd.isna(v):
                        r[k] = None

            # Upsert in batches of 50
            batch_size = 50
            total_synced = 0
            for i in range(0, len(records), batch_size):
                batch = records[i:i + batch_size]
                self.supabase.table("market_indicators").upsert(batch, on_conflict="evidence_id").execute()
                total_synced += len(batch)

            logger.info(f"Successfully synced {total_synced} market indicators to Supabase!")
            return {"status": "success", "synced_rows": total_synced}
        except Exception as e:
            logger.warning(f"Supabase sync failed ({e}). Curated data remains safe in local data lake.")
            return {"status": "error", "error": str(e)}

    def get_latest_market_context(self, primary_country: str = "IND") -> Dict[str, Any]:
        """
        Fetch latest market context from Supabase PostgreSQL table 'market_indicators'.
        Gracefully falls back to local Parquet (via Pandas) if Supabase is unreachable.
        """
        if self.supabase:
            try:
                # Query Supabase for latest indicators
                response = self.supabase.table("market_indicators") \
                    .select("indicator_code, indicator_name, country_code, period, value, unit, source_name, source_url, evidence_id") \
                    .in_("country_code", [primary_country, "WLD", "USA"]) \
                    .order("period", desc=True) \
                    .execute()

                rows = response.data
                if rows:
                    results = {
                        "primary_country": primary_country,
                        "storage_engine": "Supabase PostgreSQL",
                        "indicators": {},
                        "evidence_items": []
                    }

                    seen = set()
                    for r in rows:
                        key = (r["indicator_code"], r["country_code"])
                        if key in seen:
                            continue
                        seen.add(key)

                        ind = r["indicator_code"]
                        country = r["country_code"]

                        if ind not in results["indicators"]:
                            results["indicators"][ind] = {
                                "name": r["indicator_name"],
                                "data": {}
                            }

                        results["indicators"][ind]["data"][country] = {
                            "year": r["period"],
                            "value": r["value"]
                        }

                        if country == primary_country and r["value"] is not None:
                            results["evidence_items"].append({
                                "evidence_id": r["evidence_id"],
                                "indicator": r["indicator_name"],
                                "value": r["value"],
                                "year": r["period"],
                                "source": f"{r['source_name']} (via Supabase)",
                                "url": r["source_url"]
                            })

                    return results
            except Exception as e:
                logger.info(f"Supabase query unsuccessful ({e}); using local Parquet fallback.")

        # In-memory Pandas fallback (no DuckDB)
        return self._pandas_fallback_market_context(primary_country)

    def _pandas_fallback_market_context(self, primary_country: str = "IND") -> Dict[str, Any]:
        """Extract latest market context from Parquet using Pandas."""
        if not self.parquet_path.exists():
            return {"primary_country": primary_country, "indicators": {}, "evidence_items": [], "storage_engine": "None"}

        df = pd.read_parquet(self.parquet_path)
        df = df[df["value"].notna()].copy()
        df["period_int"] = pd.to_numeric(df["period"], errors="coerce")
        df = df.sort_values(by="period_int", ascending=False)
        df_latest = df.drop_duplicates(subset=["indicator_code", "country_code"], keep="first")

        results = {
            "primary_country": primary_country,
            "storage_engine": "Local Data Lake (Parquet/Pandas Fallback)",
            "indicators": {},
            "evidence_items": []
        }

        for _, row in df_latest.iterrows():
            ind = str(row["indicator_code"])
            country = str(row["country_code"])
            if ind not in results["indicators"]:
                results["indicators"][ind] = {
                    "name": str(row["indicator_name"]),
                    "data": {}
                }

            results["indicators"][ind]["data"][country] = {
                "year": str(row["period"]),
                "value": float(row["value"])
            }

            if country == primary_country:
                results["evidence_items"].append({
                    "evidence_id": str(row["evidence_id"]),
                    "indicator": str(row["indicator_name"]),
                    "value": float(row["value"]),
                    "year": str(row["period"]),
                    "source": str(row["source_name"]),
                    "url": str(row["source_url"])
                })

        return results

    def get_indicator_time_series(self, indicator_code: str, country_code: str = "IND") -> List[Dict[str, Any]]:
        """Fetch historical time series from Supabase with Pandas local fallback."""
        if self.supabase:
            try:
                response = self.supabase.table("market_indicators") \
                    .select("period, value") \
                    .eq("indicator_code", indicator_code) \
                    .eq("country_code", country_code) \
                    .not_.is_("value", "null") \
                    .order("period", desc=False) \
                    .execute()
                if response.data:
                    return [{"year": r["period"], "value": r["value"]} for r in response.data]
            except Exception:
                pass

        if self.parquet_path.exists():
            df = pd.read_parquet(self.parquet_path)
            subset = df[(df["indicator_code"] == indicator_code) & (df["country_code"] == country_code) & df["value"].notna()].copy()
            subset["period_int"] = pd.to_numeric(subset["period"], errors="coerce")
            subset = subset.sort_values(by="period_int", ascending=True)
            return [{"year": str(r["period"]), "value": float(r["value"])} for _, r in subset.iterrows()]

        return []

if __name__ == "__main__":
    engine = SupabaseAnalyticsEngine()
    print("Testing Supabase Analytics Engine with zero-DuckDB Pandas fallback...")
    ctx = engine.get_latest_market_context("IND")
    print(f"Storage Engine: {ctx.get('storage_engine')}")
    print(f"Verified Evidence Items: {len(ctx.get('evidence_items', []))}")
