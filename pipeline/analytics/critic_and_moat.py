"""
Multi-Agent Critic Panel & Wrapper-Trap / Moat Analyzer (Sprint 1).
Provides structured Pydantic schemas, Gemini generation helper, and a strictly
evidence-grounded deterministic engine for 4 critic personas and 4 moat vectors.
"""

import json
from typing import Any, Dict, List, Optional
from pydantic import BaseModel
from google import genai
from google.genai import types
from pipeline.analytics.llm_config import get_gemini_models, build_generate_config


class CriticVerdict(BaseModel):
    persona: str
    role_focus: str
    stance: str  # "Bullish" | "Cautious" | "Skeptical"
    headline: str
    top_objection: str
    evidence_cited: str
    actionable_fix: str


class MoatVector(BaseModel):
    axis: str  # "Data Moat" | "Workflow Lock-In" | "Distribution Wedge" | "Regulatory & Compliance"
    score: int
    rationale: str


class MoatAnalysis(BaseModel):
    wrapper_trap_risk: str  # "Low" | "Moderate" | "High"
    wrapper_trap_score: int  # 0-100 defensibility (higher = stronger against foundation models)
    foundation_model_threat: str
    moat_vectors: List[MoatVector]
    recommended_defensibility_play: str


class CriticAndMoatResponse(BaseModel):
    critic_panel: List[CriticVerdict]
    moat_analysis: MoatAnalysis


def _clamp_score(value: int) -> int:
    return max(10, min(95, int(value)))


def build_deterministic_critic_and_moat(
    startup_idea: str,
    geography: str,
    evidence_pkg: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Build an evidence-grounded 4-persona critic panel and wrapper/moat analysis without inventing facts."""
    pkg = evidence_pkg or {}
    sizing = pkg.get("sizing_inputs") or {}
    cls = pkg.get("idea_classification") or {}
    signals = pkg.get("live_market_signals") or {}
    scenarios = pkg.get("deterministic_revenue_scenarios") or []
    citations = pkg.get("evidence_citations") or []

    sector = cls.get("sector", "b2b_saas_ai")
    buyer_model = cls.get("buyer_model", "B2B / SMB")
    geo = (geography or pkg.get("geography") or "IND").upper()
    currency = sizing.get("currency", "INR" if geo == "IND" else "USD")
    monthly_price = float(sizing.get("monthly_price") or (scenarios[0].get("monthly_price") if scenarios else 499))
    reachable = int(sizing.get("reachable_market_size") or 15000)

    base_sc = scenarios[1] if len(scenarios) > 1 else (scenarios[0] if scenarios else {})
    y1_rev = int(base_sc.get("projected_revenue", {}).get("Year 1", 0))
    y1_cust = int(base_sc.get("assumed_paying_customers_y1", 0))

    hn_count = int(signals.get("hacker_news", {}).get("total_discussions", 0))
    oa_count = int(signals.get("openalex_research", {}).get("total_publications", 0))

    internet_cite = next(
        (c for c in citations if "internet" in str(c.get("indicator", "")).lower()),
        None,
    )
    internet_text = (
        f"{internet_cite['value']:.1f}% internet users ({geo}, {internet_cite['year']})"
        if internet_cite
        else f"{geo} macro readiness baseline ({len(citations)} World Bank series)"
    )

    idea_lower = (startup_idea or "").lower()
    wrapper_keywords = ("chatbot", "copilot", "wrapper", "prompt", "summarize", "assistant", "generator")
    system_keywords = ("ledger", "reconciliation", "erp", "tally", "zoho", "compliance", "vision", "hardware", "api", "workflow", "audit", "sensor")

    wrapper_hits = sum(1 for kw in wrapper_keywords if kw in idea_lower)
    system_hits = sum(1 for kw in system_keywords if kw in idea_lower)

    # Calculate moat vector scores transparently from sector, integration depth & evidence signals
    data_score = _clamp_score(52 + system_hits * 8 + (10 if oa_count > 50 else 0) - wrapper_hits * 6)
    workflow_score = _clamp_score(54 + system_hits * 9 - wrapper_hits * 7)
    dist_score = _clamp_score(50 + (12 if "B2B" in buyer_model else 6) + (8 if hn_count > 15 else 0))
    reg_score = _clamp_score(68 if sector in ("fintech", "healthtech", "climate") else 46 + (8 if "audit" in idea_lower or "compliance" in idea_lower else 0))

    avg_moat = round((data_score + workflow_score + dist_score + reg_score) / 4)
    if wrapper_hits > system_hits and avg_moat < 58:
        trap_risk = "High"
        threat_text = (
            "Foundational model updates (ChatGPT, Gemini, Claude) frequently absorb standalone prompt or "
            "summarization interfaces. Without system-of-record integration, customers can replicate core output in native chat."
        )
    elif system_hits >= 1 or sector in ("fintech", "healthtech", "agritech", "climate"):
        trap_risk = "Low" if avg_moat >= 64 else "Moderate"
        threat_text = (
            "Foundation models automate text reasoning, but cannot replace stateful ledger integrations, "
            "localized regulatory checks, or verified multi-party workflows out of the box."
        )
    else:
        trap_risk = "Moderate"
        threat_text = (
            "Horizontal AI suites cover generic drafting and Q&A, creating margin pressure unless you own "
            "recurring workflow state and proprietary customer outcomes."
        )

    # Geography-specific regulatory notes
    if geo == "IND":
        reg_rule = "India DPDP Act 2023 consent/data-localization rules"
        if sector == "fintech":
            reg_rule += " and RBI / GSTN compliance boundaries"
    elif geo == "USA":
        reg_rule = "SOC 2 Type II, CCPA data rights"
        if sector == "healthtech":
            reg_rule = "HIPAA / BAA PHI isolation and SOC 2 compliance"
        elif sector == "fintech":
            reg_rule = "PCI-DSS, NACHA/FinCEN KYC boundaries, and SOC 2"
    else:
        reg_rule = "GDPR cross-border transfers and EU AI Act transparency obligations"

    vc_stance = "Bullish" if (y1_rev >= 1_500_000 or avg_moat >= 65) else "Cautious"
    cust_stance = "Cautious" if monthly_price > 0 else "Skeptical"
    arch_stance = "Bullish" if trap_risk == "Low" else "Cautious"
    reg_stance = "Skeptical" if sector in ("fintech", "healthtech") else "Cautious"

    critics = [
        {
            "persona": "VC Analyst",
            "role_focus": "Scalability & Venture Return",
            "stance": vc_stance,
            "headline": f"Base Python model projects {currency} {y1_rev:,} Year 1 gross revenue across {y1_cust:,} paying accounts.",
            "top_objection": (
                f"At {currency} {monthly_price:,.0f}/mo across {reachable:,} calibrated {buyer_model} accounts, "
                "CAC payback tightens quickly unless expansion ACV or multi-seat pricing increases in Year 2."
            ),
            "evidence_cited": f"Python Base scenario ({y1_cust:,} customers @ {currency} {monthly_price:,.0f}/mo); {internet_text}.",
            "actionable_fix": "Anchor an annual tier or volume-based upsell so net dollar retention exceeds 110% after onboarding.",
        },
        {
            "persona": "Skeptical Customer",
            "role_focus": "Willingness to Pay & Switching Cost",
            "stance": cust_stance,
            "headline": f"{buyer_model} buyers already solve this with spreadsheets or incumbents unless first-week ROI is obvious.",
            "top_objection": (
                f"Paying {currency} {monthly_price:,.0f}/mo plus onboarding time requires proving fewer manual errors "
                "or measurable revenue recovery in the first billing cycle."
            ),
            "evidence_cited": f"Live market pulse shows {hn_count:,} HN discussions; calibrated price {currency} {monthly_price:,.0f}/mo.",
            "actionable_fix": "Offer a 1-click import or historical audit on sample customer files before asking for a credit card.",
        },
        {
            "persona": "Technical Architect",
            "role_focus": "Feasibility & Inference Margin",
            "stance": arch_stance,
            "headline": f"Gross margin depends on pairing deterministic rules with bounded LLM calls ({trap_risk} wrapper exposure).",
            "top_objection": (
                "Unbounded LLM calls or fragile third-party connectors erode gross margin and break silently when schemas drift."
            ),
            "evidence_cited": f"R&D index: {oa_count:,} OpenAlex works in sector '{sector.replace('_', ' ')}'; {trap_risk} model commoditization exposure.",
            "actionable_fix": "Execute deterministic validation, math, and schema checks in code before invoking model tokens; cache repeated queries.",
        },
        {
            "persona": "Regulatory Auditor",
            "role_focus": "Compliance & Audit Trail",
            "stance": reg_stance,
            "headline": f"Target geography {geo} triggers {reg_rule}.",
            "top_objection": (
                "Passing raw customer financial, identity, or operational records to external model endpoints without PII redaction creates deal blockers."
            ),
            "evidence_cited": f"Target region {geo} + sector '{sector.replace('_', ' ')}' regulatory profile.",
            "actionable_fix": "Add field-level PII masking, immutable audit logs with timestamps, and zero-data-retention API flags on day one.",
        },
    ]

    moat_vectors = [
        {
            "axis": "Data Moat",
            "score": data_score,
            "rationale": (
                "Feedback loops from verified domain corrections compound accuracy beyond base foundation models."
                if data_score >= 60
                else "Relies mainly on public context today; capture proprietary outcome logs post-launch."
            ),
        },
        {
            "axis": "Workflow Lock-In",
            "score": workflow_score,
            "rationale": (
                "Deep integration into daily accounting/ops systems makes switching painful once configured."
                if workflow_score >= 60
                else "Point UI workflows are easy to swap unless embedded inside existing team systems."
            ),
        },
        {
            "axis": "Distribution Wedge",
            "score": dist_score,
            "rationale": (
                f"Focused {buyer_model} ICP enables repeatable community, partner, or integration-marketplace acquisition."
            ),
        },
        {
            "axis": "Regulatory & Compliance",
            "score": reg_score,
            "rationale": f"Meeting {reg_rule} filters out casual horizontal clones.",
        },
    ]

    return {
        "critic_panel": critics,
        "moat_analysis": {
            "wrapper_trap_risk": trap_risk,
            "wrapper_trap_score": avg_moat,
            "foundation_model_threat": threat_text,
            "moat_vectors": moat_vectors,
            "recommended_defensibility_play": (
                "Own the stateful system-of-record integration and deterministic audit ledger first; use AI strictly "
                "for classification and anomaly synthesis rather than the sole product surface."
            ),
        },
    }


def normalize_moat_analysis(moat: Dict[str, Any]) -> Dict[str, Any]:
    """Keep wrapper_trap_score and wrapper_trap_risk strictly aligned with the 4 moat_vectors average."""
    if not isinstance(moat, dict):
        return moat
    vectors = moat.get("moat_vectors") or []
    scores: List[int] = []
    for vec in vectors:
        if isinstance(vec, dict) and vec.get("score") is not None:
            clamped = max(0, min(100, int(round(float(vec["score"])))))
            vec["score"] = clamped
            scores.append(clamped)

    if scores:
        avg_score = round(sum(scores) / len(scores))
    else:
        raw_score = moat.get("wrapper_trap_score", 50)
        avg_score = max(0, min(100, int(round(float(raw_score)))))

    moat["wrapper_trap_score"] = avg_score
    moat["wrapper_trap_risk"] = "Low" if avg_score >= 68 else ("Moderate" if avg_score >= 45 else "High")
    return moat


def generate_critic_and_moat_with_ai(
    client: genai.Client,
    startup_idea: str,
    geography: str,
    evidence_pkg: Dict[str, Any],
) -> Dict[str, Any]:
    """Generate 4-persona Critic Panel and Wrapper-Trap & Moat analysis via Gemini with deterministic fallback."""
    system_instruction = (
        "You are a multi-agent startup review board composed of 4 strict personas and a defensibility analyst.\n"
        "CORE RULE: Cite ONLY facts present in the provided EVIDENCE PACKAGE or user idea; never invent statistics.\n\n"
        "Output 4 CriticVerdict items:\n"
        "1. VC Analyst (Scalability & Unit Economics)\n"
        "2. Skeptical Customer (Willingness to Pay & Switching Cost)\n"
        "3. Technical Architect (Feasibility, Integrations & API Margins)\n"
        "4. Regulatory Auditor (Compliance for the target geography: DPDP Act for IND, HIPAA/SOC2 for USA, GDPR for WLD)\n\n"
        "Output MoatAnalysis evaluating foundation-model commoditization risk (wrapper_trap_risk: Low|Moderate|High, "
        "wrapper_trap_score 0-100 where higher = stronger moat) and 4 moat_vectors: Data Moat, Workflow Lock-In, "
        "Distribution Wedge, Regulatory & Compliance."
    )
    contents = (
        f"Startup Idea: {startup_idea}\n"
        f"Target Geography: {geography}\n\n"
        f"EVIDENCE PACKAGE:\n{json.dumps(evidence_pkg, indent=2)}"
    )

    for model_name in get_gemini_models():
        try:
            resp = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=build_generate_config(
                    model_name=model_name,
                    system_instruction=system_instruction,
                    response_schema=CriticAndMoatResponse,
                ),
            )
            parsed = json.loads(resp.text)
            if parsed.get("critic_panel") and parsed.get("moat_analysis"):
                parsed["moat_analysis"] = normalize_moat_analysis(parsed["moat_analysis"])
                return parsed
        except Exception as exc:
            print(f"[CriticMoat] Gemini model {model_name} failed ({exc}); trying fallback.")

    return build_deterministic_critic_and_moat(startup_idea, geography, evidence_pkg)
