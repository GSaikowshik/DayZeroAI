"""
DayZero AI - Silver Layer Transformation & Data Quality Engine
Normalizes raw World Bank indicator payloads into typed, deduplicated Parquet datasets.
Produces an audit-ready QualityReport per Blueprint Sections 10 and 11.
"""

import os
import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Dict, Any, Tuple
import pandas as pd

from pipeline.models.evidence import (
    EvidenceRecord,
    SourceMetadata,
    SubjectMetadata,
    MetricData,
    QualityMetadata,
    QualityReport
)

logger = logging.getLogger("curate_pipeline")
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

class SilverCurator:
    def __init__(self, base_dir: Path = None):
        self.root_dir = base_dir or Path(__file__).resolve().parent.parent.parent
        self.raw_dir = self.root_dir / "data" / "raw" / "world_bank"
        self.curated_dir = self.root_dir / "data" / "curated" / "market_indicators"
        self.analytics_dir = self.root_dir / "data" / "analytics" / "quality"

        self.curated_dir.mkdir(parents=True, exist_ok=True)
        self.analytics_dir.mkdir(parents=True, exist_ok=True)

    def process_world_bank_raw_file(self, json_path: Path) -> Tuple[List[Dict[str, Any]], Dict[str, int]]:
        """Parse raw World Bank JSON into normalized EvidenceRecord dictionaries."""
        with open(json_path, "r", encoding="utf-8") as f:
            content = json.load(f)

        if not isinstance(content, list) or len(content) < 2:
            return [], {"input_rows": 0, "rejected_rows": 1, "missing_fields": 1}

        page_info, observations = content[0], content[1]
        records = []
        stats = {
            "input_rows": len(observations),
            "rejected_rows": 0,
            "missing_fields": 0
        }

        fetched_at_str = datetime.now(timezone.utc).isoformat()
        try:
            rel_raw_path = str(json_path.relative_to(self.root_dir))
        except ValueError:
            rel_raw_path = str(json_path)

        for obs in observations:
            val = obs.get("value")
            country_iso = obs.get("countryiso3code")
            date_year = obs.get("date")
            indicator_info = obs.get("indicator", {})
            indicator_id = indicator_info.get("id", "UNKNOWN")
            indicator_name = indicator_info.get("value", indicator_id)

            if not country_iso or not date_year:
                stats["missing_fields"] += 1
                stats["rejected_rows"] += 1
                continue

            # Generate stable deterministic evidence ID
            evidence_id = f"wb_{indicator_id}_{country_iso}_{date_year}".lower()

            quality_warnings = []
            val_float = None
            if val is not None:
                try:
                    val_float = float(val)
                except (ValueError, TypeError):
                    quality_warnings.append(f"Non-numeric indicator value: {val}")
            else:
                quality_warnings.append("Missing or null indicator value")

            rec = {
                "evidence_id": evidence_id,
                "evidence_type": "market_indicator",
                "source_name": "World Bank Indicators API",
                "source_url": f"https://data.worldbank.org/indicator/{indicator_id}",
                "indicator_code": indicator_id,
                "indicator_name": indicator_name,
                "country_code": country_iso,
                "period": str(date_year),
                "value": val_float,
                "unit": "standard",
                "quality_status": "verified" if val_float is not None else "missing",
                "warnings": "; ".join(quality_warnings) if quality_warnings else "none",
                "fetched_at": fetched_at_str,
                "raw_file": rel_raw_path,
                "pipeline_version": "0.1.0"
            }
            records.append(rec)

        return records, stats

    def curate_all_world_bank_data(self) -> QualityReport:
        """Process all raw World Bank files, deduplicate, and write to Parquet."""
        all_records = []
        total_input = 0
        total_rejected = 0
        total_missing = 0

        # Scan all raw World Bank partition directories
        for json_file in sorted(self.raw_dir.glob("fetched_date=*/*.json")):
            if json_file.name.endswith("_manifest.json"):
                continue

            recs, stats = self.process_world_bank_raw_file(json_file)
            total_input += stats["input_rows"]
            total_rejected += stats["rejected_rows"]
            total_missing += stats["missing_fields"]
            all_records.extend(recs)

        if not all_records:
            logger.warning("No records to curate.")
            return QualityReport(
                run_id="run_empty",
                source_name="World Bank Indicators API",
                timestamp=datetime.now(timezone.utc).isoformat(),
                input_rows=0,
                output_rows=0,
                duplicate_rows=0,
                rejected_rows=0,
                missing_required_fields=0,
                status="empty",
                warnings=["No raw data files found to curate"]
            )

        df = pd.DataFrame(all_records)

        # Deduplicate on natural key: (indicator_code, country_code, period)
        initial_count = len(df)
        df = df.drop_duplicates(subset=["indicator_code", "country_code", "period"], keep="last")
        duplicates_removed = initial_count - len(df)

        # Sort cleanly
        df = df.sort_values(by=["country_code", "indicator_code", "period"], ascending=[True, True, False])

        # Export to Parquet
        parquet_output = self.curated_dir / "market_indicators.parquet"
        df.to_parquet(parquet_output, index=False, engine="pyarrow")
        logger.info(f"Saved {len(df)} curated records to {parquet_output}")

        # Also write CSV for easy spreadsheet viewing
        csv_output = self.curated_dir / "market_indicators.csv"
        df.to_csv(csv_output, index=False)

        # Generate and save Quality Report
        run_id = f"run_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}"
        quality_report = QualityReport(
            run_id=run_id,
            source_name="World Bank Indicators API",
            timestamp=datetime.now(timezone.utc).isoformat(),
            input_rows=total_input,
            output_rows=len(df),
            duplicate_rows=duplicates_removed,
            rejected_rows=total_rejected,
            missing_required_fields=total_missing,
            status="passed" if total_rejected == 0 else "passed_with_warnings",
            warnings=["Some records contained null indicator values in source"] if total_missing > 0 else []
        )

        quality_report_path = self.analytics_dir / "quality_report.json"
        with open(quality_report_path, "w", encoding="utf-8") as f:
            f.write(quality_report.model_dump_json(indent=2))

        logger.info(f"Quality report generated at {quality_report_path}")
        return quality_report

if __name__ == "__main__":
    curator = SilverCurator()
    report = curator.curate_all_world_bank_data()
    print("Quality Report Summary:")
    print(report.model_dump_json(indent=2))
