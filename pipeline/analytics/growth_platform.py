"""
Growth, Gamification & Platform Features Engine (Sprint 6).
Provides:
1. Daily Startup Idea Feed ("Problem of the Day") backed by live Hacker News + curated uncrowded opportunities
2. Startup Graveyard / Postmortem Matcher matching real documented startup failures by sector & risk
3. Embeddable "Validated on DayZero AI" SVG Badge generator
"""

import html
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import httpx

_FEED_CACHE: Optional[tuple[float, Dict[str, Any]]] = None
_FEED_TTL_SECONDS = 600.0  # 10-minute cache for daily problem feed

GRAVEYARD_POSTMORTEMS: List[Dict[str, Any]] = [
    {
        "company": "Fast",
        "sector": "fintech",
        "year_closed": 2022,
        "summary": "One-click checkout startup that burned over $100M chasing low-margin merchant adoption.",
        "root_mistake": "Severe unit-economics mismatch: massive CAC & incentives with minimal net take-rate and fierce platform defaults (Shop Pay, Apple Pay).",
        "safeguard": "Prove sub-6-month CAC payback and organic switching value before subsidizing onboarding.",
        "keywords": ["checkout", "payment", "fintech", "invoice", "merchant", "commerce", "upi", "billing"],
    },
    {
        "company": "ScaleFactor",
        "sector": "fintech",
        "year_closed": 2020,
        "summary": "Automated SMB bookkeeping & tax SaaS that raised $100M+ before shutting down.",
        "root_mistake": "Promised full AI accounting automation while relying heavily on hidden manual human-in-the-loop bookkeeping behind the scenes.",
        "safeguard": "Ship deterministic rule verification with explicit exception queues rather than claiming 100% zero-touch magic.",
        "keywords": ["accounting", "bookkeeping", "gst", "tax", "reconciliation", "ledger", "invoice", "smb", "finance"],
    },
    {
        "company": "ZestMoney",
        "sector": "fintech",
        "year_closed": 2023,
        "summary": "Indian consumer BNPL lending fintech forced to wind down after regulatory & unit-risk tightening.",
        "root_mistake": "High credit default exposure combined with RBI digital lending guideline shifts and thin net margins.",
        "safeguard": "Build compliance-first software workflows (DPDP/RBI ready) rather than taking unhedged balance-sheet risk.",
        "keywords": ["credit", "loan", "lending", "bnpl", "india", "kirana", "fintech", "finance"],
    },
    {
        "company": "Olive AI",
        "sector": "healthtech",
        "year_closed": 2023,
        "summary": "Healthcare RPA/automation unicorn that shut down parts and dissolved after over-promising ROI.",
        "root_mistake": "Fragile UI-scraping automations broke across hospital EHR upgrades while multi-year enterprise deals masked weak usage retention.",
        "safeguard": "Integrate via clean APIs/HL7/FHIR standards and prove measurable clinic staff hours saved in the first 30 days.",
        "keywords": ["health", "clinic", "hospital", "medical", "prior-auth", "ehr", "patient", "healthtech", "automation"],
    },
    {
        "company": "Convoy",
        "sector": "logistics_supply",
        "year_closed": 2023,
        "summary": "Digital freight brokerage network valued at $3.8B that ceased operations during freight recession.",
        "root_mistake": "Thin transactional brokerage margins paired with high fixed overhead and cyclical rate compression.",
        "safeguard": "Charge predictable SaaS software fees for workflow & visibility instead of taking cyclical freight spread risk.",
        "keywords": ["logistics", "freight", "truck", "supply", "warehouse", "shipping", "procurement", "fleet"],
    },
    {
        "company": "Sprig / Munchery",
        "sector": "ecommerce_retail",
        "year_closed": 2019,
        "summary": "On-demand meal/kitchen delivery startups that shut down despite strong early consumer demand.",
        "root_mistake": "Perishable inventory spoilage, dense last-mile delivery labor costs, and low contribution margin per order.",
        "safeguard": "Sell B2B software or B2B procurement tooling to existing operators instead of subsidizing physical last-mile logistics.",
        "keywords": ["food", "kitchen", "delivery", "coffee", "restaurant", "retail", "commerce", "kirana", "consumer"],
    },
    {
        "company": "Katerra / Agritech Cold-Chain Pilots",
        "sector": "agritech",
        "year_closed": 2021,
        "summary": "Capital-intensive supply-chain & industrial modernization ventures that collapsed under working-capital bloat.",
        "root_mistake": "Mixing low-margin physical contracting/inventory with high software R&D burn before validating unit economics.",
        "safeguard": "Stay asset-light: pair inexpensive off-the-shelf telemetry with pure SaaS exception alerting.",
        "keywords": ["agri", "farm", "dairy", "milk", "cold-chain", "sensor", "hardware", "climate", "waste", "recycling"],
    },
    {
        "company": "Artifact / Thin Consumer AI Wrappers",
        "sector": "b2b_saas_ai",
        "year_closed": 2024,
        "summary": "Standalone AI news/summarization consumer apps squeezed between free foundation models and incumbent platforms.",
        "root_mistake": "Low switching cost and lack of proprietary workflow lock-in once ChatGPT/Gemini/Perplexity added native summarization.",
        "safeguard": "Anchor inside stateful team systems (ERP, accounting, compliance logs) where foundation models lack permissions.",
        "keywords": ["ai", "saas", "summary", "copilot", "chatbot", "wrapper", "news", "developer", "workflow"],
    },
]


CURATED_PROBLEM_SEEDS: List[Dict[str, str]] = [
    {
        "title": "Automated GSTR-2B vs Tally vendor mismatch resolver for Indian MSMEs",
        "sector": "Fintech · IND",
        "geography": "IND",
        "source": "DayZero Seed + GST Compliance Signal",
        "why_now": "Input tax credit holds penalize distributors with 50+ monthly suppliers.",
        "idea": "An automated GST reconciliation and tax compliance SaaS for Indian mid-market distributors connecting to Tally and Zoho Books to catch mismatched vendor invoices before monthly filing.",
    },
    {
        "title": "Prior-authorization & payer denial appeal copilot for specialty outpatient clinics",
        "sector": "Healthtech · USA",
        "geography": "USA",
        "source": "DayZero Seed + Clinical Ops",
        "why_now": "Specialty practices lose 10-15 hours/week per nurse to insurer fax/portal back-and-forth.",
        "idea": "A HIPAA-isolated prior-authorization workflow assistant for independent orthopedic and cardiology clinics that checks payer policy rules before submission.",
    },
    {
        "title": "Optical contamination & bale-grade audit API for municipal recycling facilities",
        "sector": "Climate · WLD",
        "geography": "WLD",
        "source": "DayZero Seed + Industrial AI",
        "why_now": "MRFs face steep commodity price deductions when PET/HDPE contamination exceeds 4%.",
        "idea": "A computer vision API for municipal recycling facilities that identifies PET, HDPE, and aluminum contamination on optical conveyor belts in real time.",
    },
]


def match_startup_graveyard(
    startup_idea: str,
    sector: str = "b2b_saas_ai",
    limit: int = 3,
) -> List[Dict[str, Any]]:
    """Rank documented startup postmortems matching the user's idea keywords and sector."""
    text_l = (startup_idea or "").lower()
    scored = []
    for entry in GRAVEYARD_POSTMORTEMS:
        kw_hits = sum(1 for kw in entry["keywords"] if kw in text_l)
        sector_bonus = 3 if entry["sector"] == sector else 0
        total = kw_hits * 2 + sector_bonus
        scored.append((total, entry))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    relevant = [(s, e) for s, e in scored if s >= 2]
    chosen = relevant[:limit] if relevant else scored[:1]
    results = []
    for score_val, entry in chosen:
        results.append({
            "company": entry["company"],
            "sector": entry["sector"].replace("_", " "),
            "year_closed": entry["year_closed"],
            "match_reason": (
                "Direct sector & workflow risk match"
                if score_val >= 4
                else "Relevant sector caution"
            ),
            "summary": entry["summary"],
            "root_mistake": entry["root_mistake"],
            "safeguard": entry["safeguard"],
        })
    return results


async def fetch_daily_problem_feed() -> Dict[str, Any]:
    """
    Build the Daily Startup Idea Feed ('Problem of the Day') blending live Ask HN pain threads
    with curated uncrowded micro-SaaS problems ready for 1-click validation (10-min TTL cache).
    """
    global _FEED_CACHE
    now_mono = time.monotonic()
    if _FEED_CACHE and now_mono < _FEED_CACHE[0]:
        return _FEED_CACHE[1]

    now_iso = datetime.now(timezone.utc).isoformat()
    items: List[Dict[str, str]] = []

    try:
        async with httpx.AsyncClient(timeout=3.5, headers={"User-Agent": "DayZeroAI/1.0"}) as client:
            resp = await client.get(
                "https://hn.algolia.com/api/v1/search_by_date",
                params={"query": "software tool workaround manual", "tags": "ask_hn", "hitsPerPage": 4},
            )
            if resp.status_code == 200:
                hits = resp.json().get("hits", [])
                for h in hits[:2]:
                    title = (h.get("title") or "").strip()
                    if not title:
                        continue
                    items.append({
                        "title": title,
                        "sector": "Live Ask HN Signal",
                        "geography": "WLD",
                        "source": f"HN Algolia ({h.get('points') or 0} pts, {(h.get('created_at') or '')[:10]})",
                        "why_now": "Live builder/operator thread surfaced via Hacker News Algolia.",
                        "idea": f"A focused B2B SaaS workflow addressing the pain discussed in: {title}",
                    })
    except Exception:
        pass

    items.extend(CURATED_PROBLEM_SEEDS)
    payload = {
        "updated_at": now_iso,
        "problems": items[:5],
    }
    _FEED_CACHE = (now_mono + _FEED_TTL_SECONDS, payload)
    return payload


def render_validation_badge_svg(score: int, label: str = "Validated on DayZero AI") -> str:
    """Render a crisp Sheet & Biro SVG validation badge safe for external embedding."""
    clamped = max(0, min(100, int(score)))
    safe_label = html.escape((label or "Validated on DayZero AI")[:42])
    score_text = f"{clamped}/100"

    label_w = max(148, len(safe_label) * 7 + 26)
    score_w = 68
    total_w = label_w + score_w

    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="{total_w}" height="28" role="img" aria-label="{safe_label}: {score_text}">
  <rect x="0.5" y="0.5" width="{total_w - 1}" height="27" rx="6" fill="#ffffff" stroke="#d4d4d4"/>
  <rect x="{label_w}" y="0.5" width="{score_w - 0.5}" height="27" rx="5" fill="#1a4be0"/>
  <circle cx="14" cy="14" r="4" fill="#1a4be0"/>
  <text x="24" y="18" fill="#111111" font-family="system-ui,-apple-system,sans-serif" font-size="12" font-weight="500">{safe_label}</text>
  <text x="{label_w + score_w / 2}" y="18" text-anchor="middle" fill="#ffffff" font-family="ui-monospace,monospace" font-size="12" font-weight="600">{score_text}</text>
</svg>"""
