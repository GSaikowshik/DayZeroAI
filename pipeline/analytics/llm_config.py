"""Centralized Gemini model fallback chain and low-latency generation config helpers."""

import os
from typing import Any, Tuple
from google.genai import types


def get_gemini_models() -> Tuple[str, ...]:
    """Return ordered active Gemini model IDs prioritized by low latency and reliability."""
    override = (os.environ.get("GEMINI_MODEL") or "").strip()
    defaults = (
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
        "gemini-2.5-flash",
        "gemini-3-flash-preview",
        "gemini-3.1-flash-lite-preview",
    )
    if override and override not in defaults:
        return (override, *defaults)
    return defaults


def build_generate_config(
    model_name: str,
    system_instruction: str,
    response_schema: Any,
) -> types.GenerateContentConfig:
    """Build GenerateContentConfig with thinking_budget=0 on non-lite flash models to cut latency."""
    kwargs: dict[str, Any] = {
        "system_instruction": system_instruction,
        "response_mime_type": "application/json",
        "response_schema": response_schema,
    }
    if "lite" not in model_name and ("3.5-flash" in model_name or "2.5-flash" in model_name):
        kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
    return types.GenerateContentConfig(**kwargs)
