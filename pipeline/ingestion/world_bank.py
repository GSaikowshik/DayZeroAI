"""
DayZero AI - World Bank Indicators Ingestion Adapter
Fetches public macroeconomic & digital adoption indicators.
Implements raw data lake storage, caching, and manifest generation.
"""

import os
import json
import hashlib
import logging
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Dict, List, Any, Optional
import requests

logger = logging.getLogger("world_bank_ingestion")
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

BASE_URL = "https://api.worldbank.org/v2/country/{country}/indicator/{indicator}"

DEFAULT_INDICATORS = {
    "SP.POP.TOTL": "Total Population",
    "NY.GDP.MKTP.KD.ZG": "GDP Growth (Annual %)",
    "IT.NET.USER.ZS": "Internet Users (% of Population)",
    "IT.CEL.SETS.P2": "Mobile Cellular Subscriptions (Per 100 People)",
}

DEFAULT_COUNTRIES = ["IND", "WLD", "USA"]

class WorldBankIngestionAdapter:
    def __init__(self, raw_data_dir: Optional[Path] = None):
        self.root_dir = Path(__file__).resolve().parent.parent.parent
        self.raw_data_dir = raw_data_dir or (self.root_dir / "data" / "raw" / "world_bank")
        self.raw_data_dir.mkdir(parents=True, exist_ok=True)

    def fetch_indicator(
        self,
        indicator: str,
        country: str = "IND",
        date_range: str = "2015:2025",
        use_cache: bool = True
    ) -> Dict[str, Any]:
        """Fetch indicator observation data with idempotency and manifest recording."""
        today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        partition_dir = self.raw_data_dir / f"fetched_date={today_str}"
        partition_dir.mkdir(parents=True, exist_ok=True)

        target_file = partition_dir / f"{indicator}_{country}.json"
        manifest_file = partition_dir / f"{indicator}_{country}_manifest.json"

        # Check existing cache within TTL (30 days)
        if use_cache:
            recent_file = self._find_recent_cached_file(indicator, country, days=30)
            if recent_file:
                logger.info(f"Using cached World Bank data from {recent_file.name}")
                with open(recent_file, "r", encoding="utf-8") as f:
                    return json.load(f)

        url = BASE_URL.format(country=country, indicator=indicator)
        params = {
            "format": "json",
            "date": date_range,
            "per_page": 100,
        }

        logger.info(f"Fetching from World Bank API: {url} with params {params}")
        resp = requests.get(url, params=params, timeout=15)
        resp.raise_for_status()

        payload = resp.json()

        # Save raw response
        with open(target_file, "w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2)

        # Generate cryptographic manifest
        sha256_hash = hashlib.sha256(resp.content).hexdigest()
        manifest = {
            "source_name": "World Bank Indicators API",
            "source_url": url,
            "indicator": indicator,
            "country": country,
            "date_range": date_range,
            "fetched_at": datetime.now(timezone.utc).isoformat(),
            "status_code": resp.status_code,
            "content_sha256": sha256_hash,
            "raw_file": str(target_file.relative_to(self.root_dir)),
            "pipeline_version": "0.1.0"
        }

        with open(manifest_file, "w", encoding="utf-8") as f:
            json.dump(manifest, f, indent=2)

        return payload

    def _find_recent_cached_file(self, indicator: str, country: str, days: int = 30) -> Optional[Path]:
        """Locate valid cached response within TTL."""
        for part in sorted(self.raw_data_dir.glob("fetched_date=*"), reverse=True):
            try:
                date_str = part.name.split("=")[-1]
                part_date = datetime.strptime(date_str, "%Y-%m-%d").replace(tzinfo=timezone.utc)
                if datetime.now(timezone.utc) - part_date <= timedelta(days=days):
                    file_path = part / f"{indicator}_{country}.json"
                    if file_path.exists():
                        return file_path
            except Exception:
                continue
        return None

    def ingest_default_indicators(self, country: str = "IND") -> List[Dict[str, Any]]:
        """Batch ingestion for default market context indicators."""
        results = []
        for ind_code in DEFAULT_INDICATORS:
            try:
                data = self.fetch_indicator(ind_code, country=country)
                results.append({"indicator": ind_code, "status": "success", "data": data})
            except Exception as e:
                logger.error(f"Failed to ingest {ind_code} for {country}: {e}")
                results.append({"indicator": ind_code, "status": "failed", "error": str(e)})
        return results

if __name__ == "__main__":
    adapter = WorldBankIngestionAdapter()
    print("Testing World Bank Ingestion Adapter for India (IND)...")
    res = adapter.ingest_default_indicators("IND")
    print(f"Ingested {len(res)} indicator sets.")
