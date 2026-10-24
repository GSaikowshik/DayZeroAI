"""
DayZero AI - Pipeline Models
Evidence records and quality schemas per Blueprint Section 9.
"""

from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class SourceMetadata(BaseModel):
    name: str
    url: str
    record_id: str
    published_at: Optional[str] = None
    fetched_at: str

class SubjectMetadata(BaseModel):
    country_code: str
    period: str

class MetricData(BaseModel):
    metric_name: str
    value: Optional[float] = None
    unit: str

class QualityMetadata(BaseModel):
    status: str = "verified"  # verified, estimated, stale, warning
    warnings: List[str] = Field(default_factory=list)

class EvidenceRecord(BaseModel):
    evidence_id: str
    evidence_type: str = "market_indicator"
    source: SourceMetadata
    subject: SubjectMetadata
    data: MetricData
    quality: QualityMetadata = Field(default_factory=QualityMetadata)
    pipeline_version: str = "0.1.0"
    raw_object_key: str

class QualityReport(BaseModel):
    run_id: str
    source_name: str
    timestamp: str
    input_rows: int
    output_rows: int
    duplicate_rows: int
    rejected_rows: int
    missing_required_fields: int
    status: str
    warnings: List[str] = Field(default_factory=list)
