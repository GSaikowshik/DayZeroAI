"""
Execution, Product & MVP Blueprinting Engine (Sprint 4).
Provides:
1. MVP Feature Prioritizer (MoSCoW + Python-calculated RICE score)
2. Automated PRD, PostgreSQL Schema, API Endpoint Specs & Free-Tier Stack
3. AI Coding Prompt Pack (Antigravity IDE, Cursor, Claude Code)
4. 90-Day GTM & Launch Playbook (Weeks 1-12 actionable milestones)
"""

import json
import re
from typing import Any, Dict, List, Optional
from pydantic import BaseModel
from google import genai
from google.genai import types
from pipeline.analytics.llm_config import get_gemini_models, build_generate_config


class MVPFeatureItem(BaseModel):
    feature: str
    moscow: str  # "Must-Have (Day 1)" | "Should-Have (Week 3)" | "Scope Creep (Defer)"
    reach: int  # 1-10
    impact: int  # 1-5
    confidence: float  # 0.5 - 1.0
    effort_days: float  # 0.5 - 30
    rice_score: float
    rationale: str


class APIEndpointSpec(BaseModel):
    method: str
    path: str
    purpose: str


class PRDArchitecture(BaseModel):
    product_title: str
    problem_statement: str
    primary_user_flow: List[str]
    non_goals_v1: List[str]
    postgres_schema_sql: str
    api_endpoints: List[APIEndpointSpec]
    free_tier_stack: List[str]


class CodingPromptPack(BaseModel):
    antigravity_prompt: str
    cursor_rules_prompt: str
    claude_code_prompt: str


class GTMPhaseTask(BaseModel):
    id: str
    weeks: str
    phase: str
    task: str
    success_metric: str


class MVPBlueprintResponse(BaseModel):
    ship_in_14_days_summary: str
    features: List[MVPFeatureItem]
    prd_architecture: PRDArchitecture
    coding_prompt_pack: CodingPromptPack
    gtm_playbook_90d: List[GTMPhaseTask]


def compute_rice_score(reach: int, impact: int, confidence: float, effort_days: float) -> float:
    """Deterministic Python RICE calculator: (Reach * Impact * Confidence) / Effort."""
    eff = max(0.5, float(effort_days))
    conf = max(0.1, min(1.0, float(confidence)))
    return round((max(1, reach) * max(1, impact) * conf) / eff, 1)


def _normalize_blueprint_rice(data: Dict[str, Any]) -> Dict[str, Any]:
    """Recompute deterministic RICE scores on all returned features and sort descending."""
    feats = data.get("features") or []
    for item in feats:
        item["rice_score"] = compute_rice_score(
            reach=int(item.get("reach", 5)),
            impact=int(item.get("impact", 3)),
            confidence=float(item.get("confidence", 0.8)),
            effort_days=float(item.get("effort_days", 2.0)),
        )
    feats.sort(key=lambda x: x["rice_score"], reverse=True)
    data["features"] = feats
    return data


def build_deterministic_mvp_blueprint(
    startup_idea: str,
    geography: str = "IND",
    evidence_pkg: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Build a concrete 14-day MVP blueprint, SQL schema, IDE prompts, and 90-day GTM playbook."""
    pkg = evidence_pkg or {}
    cls = pkg.get("idea_classification") or {}
    sizing = pkg.get("sizing_inputs") or {}

    sector = cls.get("sector", "b2b_saas_ai")
    sector_title = sector.replace("_", " ").title()
    buyer_model = cls.get("buyer_model", "B2B / SMB")
    geo = (geography or "IND").upper()
    currency = sizing.get("currency", "INR" if geo == "IND" else "USD")
    price = float(sizing.get("monthly_price") or (1499 if geo == "IND" else 49))

    slug = re.sub(r"[^a-z0-9]+", "_", (cls.get("keywords") or ["core"])[0].lower()).strip("_") or "core"
    short_idea = (startup_idea or "").strip()

    raw_features = [
        {
            "feature": "Core ingestion & CSV/API file import",
            "moscow": "Must-Have (Day 1)",
            "reach": 10,
            "impact": 5,
            "confidence": 0.95,
            "effort_days": 2.0,
            "rationale": "Users must test with real existing files/data within 2 minutes of signup.",
        },
        {
            "feature": f"Deterministic {sector_title} validation & exception ledger",
            "moscow": "Must-Have (Day 1)",
            "reach": 10,
            "impact": 5,
            "confidence": 0.9,
            "effort_days": 3.5,
            "rationale": "Core paid value driver replacing manual spreadsheet checks.",
        },
        {
            "feature": "Exportable audit report (CSV / PDF) & share link",
            "moscow": "Must-Have (Day 1)",
            "reach": 9,
            "impact": 4,
            "confidence": 0.85,
            "effort_days": 2.0,
            "rationale": "Lets champions circulate proof internally before approving budget.",
        },
        {
            "feature": "Auth, workspace isolation & usage metering (Supabase RLS)",
            "moscow": "Must-Have (Day 1)",
            "reach": 10,
            "impact": 4,
            "confidence": 0.95,
            "effort_days": 1.5,
            "rationale": "Required baseline for multi-tenant security and billing gates.",
        },
        {
            "feature": "Automated weekly digest / exception alerts (Email)",
            "moscow": "Should-Have (Week 3)",
            "reach": 7,
            "impact": 3,
            "confidence": 0.75,
            "effort_days": 2.5,
            "rationale": "Drives weekly retention once initial imports work reliably.",
        },
        {
            "feature": "Native two-way enterprise ERP sync & custom RBAC roles",
            "moscow": "Scope Creep (Defer)",
            "reach": 4,
            "impact": 3,
            "confidence": 0.55,
            "effort_days": 14.0,
            "rationale": "Defer until 5+ paying design partners commit on annual contracts.",
        },
        {
            "feature": "Full mobile companion app & dark-mode theme builder",
            "moscow": "Scope Creep (Defer)",
            "reach": 3,
            "impact": 2,
            "confidence": 0.5,
            "effort_days": 12.0,
            "rationale": "Zero impact on Day-1 B2B willingness to pay; breaks 14-day shipping discipline.",
        },
    ]

    sql_schema = f"""-- Minimal V1 Schema for {short_idea[:60]}
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  plan_tier text not null default 'trial',
  created_at timestamptz not null default now()
);

create table if not exists public.{slug}_runs (
  id bigserial primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  input_summary text not null,
  result_payload jsonb not null,
  status text not null default 'completed',
  created_at timestamptz not null default now()
);

alter table public.workspaces enable row level security;
alter table public.{slug}_runs enable row level security;

create policy "owner_workspaces" on public.workspaces
  for all using (auth.uid() = owner_id);

create policy "owner_runs" on public.{slug}_runs
  for all using (
    workspace_id in (select id from public.workspaces where owner_id = auth.uid())
  );"""

    api_specs = [
        {"method": "POST", "path": f"/api/v1/{slug}/analyze", "purpose": "Validate uploaded payload via deterministic Python rules + AI synthesis"},
        {"method": "GET", "path": f"/api/v1/{slug}/runs", "purpose": "List authenticated workspace runs ordered newest first"},
        {"method": "GET", "path": f"/api/v1/{slug}/runs/{{id}}/export", "purpose": "Download verified CSV/JSON audit artifact"},
        {"method": "POST", "path": "/api/v1/billing/checkout", "purpose": f"Create pilot subscription at {currency} {price:,.0f}/mo"},
    ]

    free_stack = [
        "Frontend: React + Vite + Tailwind CSS hosted on Vercel (Hobby free tier)",
        "Backend API: FastAPI + Pydantic on Render Free / Railway Starter",
        "Database & Auth: Supabase PostgreSQL + Auth + Row-Level Security (500 MB free tier)",
        "AI & Deterministic Engine: Python business rules first + bounded Gemini Flash calls",
    ]

    prd = {
        "product_title": f"{sector_title} V1 MVP ({buyer_model})",
        "problem_statement": f"Automate the highest-friction manual step in: {short_idea}",
        "primary_user_flow": [
            "1. Operator signs in via magic link and uploads sample CSV/PDF or connects one read-only feed.",
            "2. Python rule engine computes deterministic checks, flags discrepancies, and estimates impact.",
            "3. Operator reviews side-by-side exceptions, approves fixes, and exports an audit summary.",
        ],
        "non_goals_v1": [
            "No custom on-prem deployment or multi-ERP write-back in the first 14 days.",
            "No native iOS/Android apps — responsive web workspace only.",
            "No complex multi-approval org charts before closing 10 paying accounts.",
        ],
        "postgres_schema_sql": sql_schema,
        "api_endpoints": api_specs,
        "free_tier_stack": free_stack,
    }

    prompt_pack = {
        "antigravity_prompt": (
            f"Build the V1 MVP for: {short_idea}\n\n"
            f"Target Buyer: {buyer_model} in {geo} ({currency} {price:,.0f}/mo).\n"
            "Architecture Constraints:\n"
            "- Stack: React + TypeScript + Tailwind frontend, FastAPI backend, Supabase Auth + PostgreSQL.\n"
            "- Keep all calculations and schema checks deterministic in Python; never ask an LLM to compute numbers.\n"
            f"- Implement ONLY the 4 Day-1 Must-Have features first and defer scope creep.\n\n"
            f"Database DDL:\n{sql_schema}"
        ),
        "cursor_rules_prompt": (
            f"# .cursorrules — {sector_title} MVP\n"
            "- Language: TypeScript (strict) + Python 3.11+ (FastAPI + Pydantic).\n"
            "- Enforce Supabase RLS on every table using auth.uid().\n"
            "- Validate inputs before DB writes; return structured JSON errors on 4xx/5xx.\n"
            f"- Core flow: Upload -> Deterministic Check -> Exception Review -> Export for '{short_idea[:80]}'."
        ),
        "claude_code_prompt": (
            f"Scaffold a 14-day production MVP for '{short_idea}'.\n"
            "Create:\n"
            "1. `schema.sql` with workspaces + runs tables and RLS policies.\n"
            "2. `main.py` FastAPI service implementing POST /analyze, GET /runs, GET /export with pytest unit tests.\n"
            "3. Minimal single-page React workspace with clean light editorial tables and CSV export.\n"
            "Do not install heavy dependencies or build unrequested admin panels."
        ),
    }

    gtm_playbook = [
        {
            "id": "w1-interviews",
            "weeks": "Weeks 1-2",
            "phase": "Discovery & Design Partners",
            "task": f"Run 10 Mom-Test calls with {buyer_model} operators using live outreach copy; collect 3 real sample files.",
            "success_metric": "3 signed pilot commitments or sample datasets",
        },
        {
            "id": "w3-build",
            "weeks": "Weeks 3-4",
            "phase": "14-Day MVP Sprint",
            "task": "Ship the 4 Must-Have features cleanly on Vercel + Render + Supabase and run real design-partner files.",
            "success_metric": "End-to-end run completing in < 10s with verified export",
        },
        {
            "id": "w5-concierge",
            "weeks": "Weeks 5-6",
            "phase": "Concierge Onboarding",
            "task": f"Onboard first 5 design partners manually over screen-share and fix top friction before pricing at {currency} {price:,.0f}/mo.",
            "success_metric": "First 3 paying invoices collected",
        },
        {
            "id": "w7-launch",
            "weeks": "Weeks 7-8",
            "phase": "Community & Launch",
            "task": "Publish quantified case study from pilot #1 on Hacker News, Reddit niche communities, and LinkedIn.",
            "success_metric": "50+ qualified waitlist/trial signups",
        },
        {
            "id": "w9-outbound",
            "weeks": "Weeks 9-10",
            "phase": "Repeatable Wedge",
            "task": "Automate onboarding checklist + export watermark loop; run targeted founder-led outreach to 100 lookalike buyers.",
            "success_metric": "15% reply rate and 10 active demos booked",
        },
        {
            "id": "w11-scale",
            "weeks": "Weeks 11-12",
            "phase": "First 10 Paying Accounts",
            "task": "Audit Week-4 churn, refine tier limits based on API COGS, and lock annual prepay option for sticky accounts.",
            "success_metric": f"10 paying customers ({currency} {int(price * 10):,}/mo MRR)",
        },
    ]

    return _normalize_blueprint_rice({
        "ship_in_14_days_summary": (
            f"Focus Days 1-14 strictly on 4 core workflows for {buyer_model} buyers in {geo}; "
            "defer mobile apps and custom ERP write-backs until 5+ design partners pay."
        ),
        "features": raw_features,
        "prd_architecture": prd,
        "coding_prompt_pack": prompt_pack,
        "gtm_playbook_90d": gtm_playbook,
    })


def generate_mvp_blueprint_with_ai(
    client: genai.Client,
    startup_idea: str,
    geography: str,
    evidence_pkg: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Generate MVP MoSCoW/RICE table, PRD + SQL DDL, coding prompt pack, and 90-day GTM playbook."""
    pkg = evidence_pkg or {}
    system_instruction = (
        "You are a pragmatic staff engineer and zero-to-one product lead helping a solo founder ship an MVP in 14 days.\n"
        "Output:\n"
        "1. 6-7 prioritized MVPFeatureItem items split across 'Must-Have (Day 1)', 'Should-Have (Week 3)', and 'Scope Creep (Defer)' with realistic reach (1-10), impact (1-5), confidence (0.5-1.0), and effort_days.\n"
        "2. PRDArchitecture with a valid PostgreSQL schema (including RLS policies), 4 FastAPI endpoints, primary 3-step user flow, non-goals, and free-tier stack.\n"
        "3. CodingPromptPack tailored specifically to the startup idea for Antigravity IDE, Cursor (.cursorrules), and Claude Code.\n"
        "4. 6 concrete 90-day GTM milestones spanning Weeks 1-12."
    )
    contents = (
        f"Startup Idea: {startup_idea}\n"
        f"Geography: {geography}\n"
        f"Sector & Sizing: {json.dumps(pkg.get('idea_classification') or {}, indent=2)}\n"
        f"{json.dumps(pkg.get('sizing_inputs') or {}, indent=2)}"
    )

    for model_name in get_gemini_models():
        try:
            resp = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=build_generate_config(
                    model_name=model_name,
                    system_instruction=system_instruction,
                    response_schema=MVPBlueprintResponse,
                ),
            )
            parsed = json.loads(resp.text)
            if parsed.get("features") and parsed.get("prd_architecture") and parsed.get("gtm_playbook_90d"):
                return _normalize_blueprint_rice(parsed)
        except Exception as exc:
            print(f"[MVPBlueprint] Gemini model {model_name} failed ({exc}); using deterministic fallback.")

    return build_deterministic_mvp_blueprint(startup_idea, geography, evidence_pkg)
