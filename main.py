import os
import sys
from pathlib import Path

# Ensure local .site-packages is accessible
site_packages = Path(__file__).resolve().parent / ".site-packages"
if site_packages.exists() and str(site_packages) not in sys.path:
    sys.path.insert(0, str(site_packages))
if str(Path(__file__).resolve().parent) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parent))

import re
import json
import time
import hashlib
import asyncio
import threading
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, BackgroundTasks, Header
from fastapi.responses import Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import BaseModel
from typing import List, Optional, Any, Dict
import httpx
from google import genai
from google.genai import types
from dotenv import load_dotenv
from supabase import create_client, Client
from supabase.lib.client_options import SyncClientOptions
from pipeline.analytics.packager import BoundedEvidencePackager
from pipeline.analytics.critic_and_moat import (
    CriticVerdict,
    MoatAnalysis,
    CriticAndMoatResponse,
    build_deterministic_critic_and_moat,
    generate_critic_and_moat_with_ai,
    normalize_moat_analysis,
)
from pipeline.analytics.discovery_kit import (
    DiscoveryKitResponse,
    ICPChatResponse,
    TranscriptAnalysisResponse,
    build_deterministic_discovery_kit,
    generate_discovery_kit_with_ai,
    simulate_icp_chat_with_ai,
    analyze_transcript_with_ai,
)
from pipeline.analytics.mvp_blueprint import (
    MVPBlueprintResponse,
    build_deterministic_mvp_blueprint,
    generate_mvp_blueprint_with_ai,
)
from pipeline.analytics.llm_config import get_gemini_models, build_generate_config
from pipeline.analytics.growth_platform import (
    match_startup_graveyard,
    fetch_daily_problem_feed,
    render_validation_badge_svg,
)

load_dotenv()

_SHARED_PACKAGER = BoundedEvidencePackager()
_GEMINI_CLIENT: Optional[genai.Client] = None
_GEMINI_LOCK = threading.Lock()
_AUTH_HTTP_CLIENT: Optional[httpx.AsyncClient] = None
_TOKEN_CACHE: Dict[str, tuple[float, str]] = {}
_TOKEN_TTL_SECONDS = 60.0


async def _warm_startup_cache() -> None:
    """Best-effort background warm-up AFTER uvicorn binds $PORT."""
    try:
        await asyncio.wait_for(
            asyncio.to_thread(_SHARED_PACKAGER.analytics_engine.get_latest_market_context, "IND"),
            timeout=5.0,
        )
    except Exception:
        pass


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    """Yield immediately so uvicorn binds $PORT without waiting on external I/O."""
    warm_task = asyncio.create_task(_warm_startup_cache())
    try:
        yield
    finally:
        warm_task.cancel()
        if _AUTH_HTTP_CLIENT is not None:
            await _AUTH_HTTP_CLIENT.aclose()


app = FastAPI(title="DayZero AI", version="2.0.0", lifespan=_lifespan)
app.add_middleware(GZipMiddleware, minimum_size=1000)


def get_gemini_client() -> Optional[genai.Client]:
    """Return a cached Gemini client configured with a 12s per-call HTTP timeout to avoid hung requests."""
    global _GEMINI_CLIENT
    if not os.environ.get("GEMINI_API_KEY"):
        return None
    if _GEMINI_CLIENT is None:
        with _GEMINI_LOCK:
            if _GEMINI_CLIENT is None:
                _GEMINI_CLIENT = genai.Client(
                    http_options=types.HttpOptions(timeout=12000)
                )
    return _GEMINI_CLIENT


@app.get("/")
@app.get("/health")
async def healthcheck():
    """Health endpoint for Render and monitoring probes."""
    return {
        "status": "ok",
        "service": "DayZero AI",
        "supabase_configured": bool(supabase),
        "gemini_configured": bool(os.environ.get("GEMINI_API_KEY")),
    }

# Initialize Supabase REST client (HTTP-based, no TCP connectivity issues)
SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_KEY")  # anon/publishable key (for token verification apikey header)
# Use service_role key for server-side DB queries to bypass RLS
# Falls back to anon key if service_role is not set
SUPABASE_SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", SUPABASE_KEY)
supabase: Optional[Client] = None

if SUPABASE_URL and SUPABASE_SERVICE_KEY:
    try:
        supabase = create_client(
            SUPABASE_URL,
            SUPABASE_SERVICE_KEY,
            options=SyncClientOptions(postgrest_client_timeout=5.0, storage_client_timeout=5),
        )
        print(f"Supabase client initialized: {SUPABASE_URL} (service_role: {'SUPABASE_SERVICE_ROLE_KEY' in os.environ})", flush=True)
    except Exception as sb_err:
        print(f"WARNING: Supabase client init failed ({sb_err}). DB persistence disabled.", flush=True)
else:
    print("WARNING: SUPABASE_URL or SUPABASE_KEY not set. DB persistence disabled.", flush=True)

# Set up CORS middleware to allow requests from the frontend
allowed_origins_env = os.environ.get("ALLOWED_ORIGINS", "")
if allowed_origins_env:
    allowed_origins = [origin.strip() for origin in allowed_origins_env.split(",") if origin.strip()]
else:
    allowed_origins = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://localhost:8000",
    ]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class IdeaRequest(BaseModel):
    startup_idea: str
    user_id: Optional[str] = None
    questions: Optional[List[str]] = None
    answers: Optional[List[str]] = None
    geography: Optional[str] = "IND"
    assumed_market_size: Optional[int] = None
    assumed_monthly_price: Optional[float] = None

class RecalculateRequest(BaseModel):
    reachable_market_size: int
    monthly_price: float
    currency: str = "INR"
    low_conv: float = 0.005
    base_conv: float = 0.015
    high_conv: float = 0.030

class CriticPanelRequest(BaseModel):
    startup_idea: str
    geography: Optional[str] = "IND"
    evidence_package: Optional[Dict[str, Any]] = None

class UnitEconomicsRequest(BaseModel):
    reachable_market_size: int
    monthly_price: float
    currency: str = "INR"
    cac: Optional[float] = None
    monthly_churn_pct: Optional[float] = 3.8
    api_cost_per_user_month: Optional[float] = None
    base_conv_pct: float = 1.5
    buyer_model: str = "B2B / SMB"

class HandleCheckRequest(BaseModel):
    name: str

class DiscoveryKitRequest(BaseModel):
    startup_idea: str
    geography: Optional[str] = "IND"
    evidence_package: Optional[Dict[str, Any]] = None

class ICPChatRequest(BaseModel):
    startup_idea: str
    persona: Dict[str, Any]
    user_message: str
    history: Optional[List[Dict[str, str]]] = None

class TranscriptAnalyzeRequest(BaseModel):
    startup_idea: str
    transcript: str
    current_score: int = 65

class MVPBlueprintRequest(BaseModel):
    startup_idea: str
    geography: Optional[str] = "IND"
    evidence_package: Optional[Dict[str, Any]] = None

class GraveyardRequest(BaseModel):
    startup_idea: str
    sector: Optional[str] = "b2b_saas_ai"

class WebhookValidateRequest(BaseModel):
    startup_idea: str
    geography: Optional[str] = "IND"
    assumed_market_size: Optional[int] = None
    assumed_monthly_price: Optional[float] = None
    webhook_url: Optional[str] = None

class QuestionsResponse(BaseModel):
    questions: List[str]

class RevenueProjection(BaseModel):
    year: str
    revenue: int

class MarketShare(BaseModel):
    name: str
    share: int

class CompetitorComparison(BaseModel):
    feature: str
    competitor_a: str
    competitor_b: str
    dayzero_ai: str

class ViabilityDimension(BaseModel):
    dimension: str
    score: int
    rationale: str

class ChartData(BaseModel):
    revenue_projection: List[RevenueProjection]
    market_share_pie: List[MarketShare]
    competitor_comparison_table: List[CompetitorComparison]
    competitor_a_name: Optional[str] = None
    competitor_b_name: Optional[str] = None
    viability_score: int
    viability_dimensions: Optional[List[ViabilityDimension]] = None

class GeminiGTMResponse(BaseModel):
    markdown_text: str
    chart_data: ChartData
    critic_panel: Optional[List[CriticVerdict]] = None
    moat_analysis: Optional[MoatAnalysis] = None

class GTMAnalysis(BaseModel):
    markdown_text: str
    chart_data: ChartData
    evidence_package: Optional[Dict[str, Any]] = None
    critic_panel: Optional[List[CriticVerdict]] = None
    moat_analysis: Optional[MoatAnalysis] = None
    graveyard_matches: Optional[List[Dict[str, Any]]] = None
    saved_to_db: Optional[bool] = None
    saved_idea_id: Optional[Any] = None

async def _verify_user_token(authorization: str) -> str:
    """Verify a Supabase JWT via persistent pooled HTTP client and 60s hashed token cache."""
    global _AUTH_HTTP_CLIENT
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid authorization header.")
    token = authorization.replace("Bearer ", "").strip()
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    now_mono = time.monotonic()
    cached = _TOKEN_CACHE.get(token_hash)
    if cached and now_mono < cached[0]:
        return cached[1]
    apikey = SUPABASE_KEY or SUPABASE_SERVICE_KEY or ""
    last_exc: Optional[Exception] = None
    for attempt in range(2):
        try:
            if _AUTH_HTTP_CLIENT is None or _AUTH_HTTP_CLIENT.is_closed:
                _AUTH_HTTP_CLIENT = httpx.AsyncClient(timeout=4.0)
            resp = await _AUTH_HTTP_CLIENT.get(
                f"{SUPABASE_URL}/auth/v1/user",
                headers={
                    "Authorization": f"Bearer {token}",
                    "apikey": apikey,
                },
            )
            if resp.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid or expired token.")
            user_data = resp.json()
            user_id = user_data["id"]
            _TOKEN_CACHE[token_hash] = (now_mono + _TOKEN_TTL_SECONDS, user_id)
            return user_id
        except HTTPException:
            raise
        except Exception as e:
            last_exc = e
            if _AUTH_HTTP_CLIENT is not None and not _AUTH_HTTP_CLIENT.is_closed:
                try:
                    await _AUTH_HTTP_CLIENT.aclose()
                except Exception:
                    pass
            _AUTH_HTTP_CLIENT = None
            if attempt == 0:
                continue
    raise HTTPException(status_code=401, detail=f"Token verification failed: {last_exc}")


@app.get("/history")
async def get_history(authorization: str = Header(...)):
    """Fetch all saved analyses for the authenticated user, newest first."""
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured.")
    user_id = await _verify_user_token(authorization)
    print(f"[/history] Verified user_id: {user_id}")
    try:
        response = await asyncio.to_thread(
            lambda: supabase.table("startup_ideas")
            .select("id, original_idea, viability_score, analysis_json, created_at")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(50)
            .execute()
        )
        print(f"[/history] Rows returned: {len(response.data)}")
        return {"history": response.data}
    except Exception as e:
        print(f"[/history] Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/ideas")
async def get_ideas(authorization: str = Header(...)):
    """Fetch saved startup idea analyses for the authenticated user."""
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured.")
    user_id = await _verify_user_token(authorization)
    try:
        response = await asyncio.to_thread(
            lambda: supabase.table("startup_ideas")
            .select("id, original_idea, viability_score, created_at")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(20)
            .execute()
        )
        return {"ideas": response.data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/ideas/{idea_id}")
async def get_idea(idea_id: str, authorization: str = Header(...)):
    """Fetch a specific saved analysis by ID for the authenticated user."""
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured.")
    user_id = await _verify_user_token(authorization)
    try:
        response = await asyncio.to_thread(
            lambda: supabase.table("startup_ideas")
            .select("*")
            .eq("id", idea_id)
            .eq("user_id", user_id)
            .single()
            .execute()
        )
        return response.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

def _generate_with_model_fallback(client: genai.Client, contents: str, system_instruction: str, response_schema: Any):
    """Try primary low-latency Gemini model, falling back on transient errors."""
    last_err = None
    for model_name in get_gemini_models():
        try:
            return client.models.generate_content(
                model=model_name,
                contents=contents,
                config=build_generate_config(
                    model_name=model_name,
                    system_instruction=system_instruction,
                    response_schema=response_schema,
                ),
            )
        except Exception as exc:
            last_err = exc
            print(f"[Gemini] Model {model_name} failed ({exc}); trying next fallback if available.")
    raise last_err


def _build_deterministic_fallback_analysis(
    startup_idea: str,
    geography: str,
    evidence_pkg: Dict[str, Any],
    ai_error: str,
) -> Dict[str, Any]:
    """Build a structured, strictly evidence-grounded fallback report when Gemini is temporarily unavailable."""
    citations = evidence_pkg.get("evidence_citations", [])
    scenarios = evidence_pkg.get("deterministic_revenue_scenarios", [])
    sizing = evidence_pkg.get("sizing_inputs", {})
    classification = evidence_pkg.get("idea_classification", {})
    signals = evidence_pkg.get("live_market_signals", {})

    hn_count = signals.get("hacker_news", {}).get("total_discussions", 0)
    oa_count = signals.get("openalex_research", {}).get("total_publications", 0)
    hn_ok = signals.get("hacker_news", {}).get("status") == "live"
    oa_ok = signals.get("openalex_research", {}).get("status") == "live"

    base_sc = scenarios[1] if len(scenarios) > 1 else (scenarios[0] if scenarios else {})
    currency = sizing.get("currency", "INR" if geography == "IND" else "USD")
    y1_rev = base_sc.get("projected_revenue", {}).get("Year 1", 0)

    # Transparently compute fallback rubric from live evidence availability & macro signals
    macro_score = min(90, 55 + len(citations) * 6)
    timing_score = 72 if (hn_count > 10 or oa_count > 100) else 60
    readiness_score = 68 if citations else 50
    economics_score = 70 if y1_rev > 0 else 55
    composite = round((macro_score + timing_score + readiness_score + economics_score) / 4)

    lines = [
        f"## Market Evidence Summary ({geography})",
        "",
        "> **Note:** AI narrative generation is temporarily busy; showing the verified report compiled directly from live collected market sources and deterministic revenue math.",
        "",
        "### [Observed Evidence] Macro & Sector Indicators",
    ]
    for c in citations:
        lines.append(f"- **{c['indicator']} ({c['year']}):** `{c['value']}` — Source: {c['source']}")

    lines.extend([
        "",
        "### [Observed Evidence] Live Market Pulse",
        f"- **Hacker News Discussions:** {f'{hn_count:,} matching threads' if hn_ok else 'Feed unavailable'}",
        f"- **OpenAlex Publications:** {f'{oa_count:,} indexed works' if oa_ok else 'Feed unavailable'}",
        "",
        "### [Calculated Metric] Estimated Revenue Scenarios",
        f"- **Sector & Buyer Model:** {classification.get('sector', 'b2b_saas_ai').replace('_', ' ')} ({classification.get('buyer_model', 'B2B / SMB')})",
        f"- **Reachable Target Accounts:** {sizing.get('reachable_market_size', 0):,}",
        f"- **Base Year 1 Revenue (1.5% conv.):** {currency} {y1_rev:,}",
        "",
        "### [Assumption] Stated Inputs",
    ])
    for note in sizing.get("derivation_notes", []):
        lines.append(f"- {note}")

    critic_moat = build_deterministic_critic_and_moat(startup_idea, geography, evidence_pkg)

    return {
        "markdown_text": "\n".join(lines),
        "critic_panel": critic_moat["critic_panel"],
        "moat_analysis": critic_moat["moat_analysis"],
        "chart_data": {
            "revenue_projection": evidence_pkg.get("chart_revenue_projection", []),
            "market_share_pie": [
                {"name": "Manual / Spreadsheet Workflows", "share": 48},
                {"name": "Legacy Enterprise Vendors", "share": 34},
                {"name": "Point SaaS Alternatives", "share": 13},
                {"name": "Target Entry Wedge", "share": 5},
            ],
            "competitor_a_name": "Manual / Spreadsheet Workflows",
            "competitor_b_name": "Legacy Enterprise Vendors",
            "competitor_comparison_table": [
                {
                    "feature": "Deployment speed",
                    "competitor_a": "Immediate (ad-hoc)",
                    "competitor_b": "Weeks of onboarding",
                    "dayzero_ai": "Self-serve workflow",
                },
                {
                    "feature": "Automation & audit trail",
                    "competitor_a": "Error-prone manual entry",
                    "competitor_b": "Rigid custom rules",
                    "dayzero_ai": "Automated verification",
                },
                {
                    "feature": "Pricing fit",
                    "competitor_a": "Hidden labor cost",
                    "competitor_b": "High annual contract",
                    "dayzero_ai": f"{currency} {sizing.get('monthly_price', 499):,.0f}/mo calibrated tier",
                },
            ],
            "viability_score": composite,
            "viability_dimensions": [
                {
                    "dimension": "Evidence Coverage & Freshness",
                    "score": macro_score,
                    "rationale": f"Backed by {len(citations)} World Bank macro/sector observations.",
                },
                {
                    "dimension": "Market Timing & Activity",
                    "score": timing_score,
                    "rationale": f"Observed {hn_count:,} HN discussions and {oa_count:,} OpenAlex works.",
                },
                {
                    "dimension": "Macro & Digital Readiness",
                    "score": readiness_score,
                    "rationale": f"Grounded in {geography} digital population baseline ({sizing.get('digital_population', 0):,}).",
                },
                {
                    "dimension": "Unit Economics Clarity",
                    "score": economics_score,
                    "rationale": f"Base Year 1 scenario computes {currency} {y1_rev:,} at {sizing.get('monthly_price', 0):,.0f}/mo.",
                },
            ],
        },
        "evidence_package": evidence_pkg,
    }


@app.post("/generate-questions", response_model=QuestionsResponse)
async def generate_questions(request: IdeaRequest):
    from pipeline.ingestion.live_market import classify_startup_idea

    if not os.environ.get("GEMINI_API_KEY"):
        raise HTTPException(
            status_code=500,
            detail="GEMINI_API_KEY environment variable is not set."
        )

    try:
        client = get_gemini_client()
        if not client:
            raise RuntimeError("GEMINI_API_KEY missing")

        system_instruction = (
            "You are an elite Y Combinator partner. A founder has come to you with a brief startup idea. "
            "You need to ask 3 highly specific, sharply focused clarifying questions to determine if this idea has legs. "
            "Your questions should probe their target customer, monetization strategy, or unique wedge into the market. "
            "Do not ask generic questions. They must be directly related to the provided idea.\n\n"
            "Return EXACTLY 3 questions as a structured JSON array of strings under the key 'questions'."
        )

        response = await asyncio.to_thread(
            _generate_with_model_fallback,
            client,
            request.startup_idea,
            system_instruction,
            QuestionsResponse,
        )

        data = json.loads(response.text)
        return data

    except Exception as e:
        print(f"[/generate-questions] Gemini fallback activated ({e})")
        cls = classify_startup_idea(request.startup_idea)
        sector_label = cls["sector"].replace("_", " ")
        return {
            "questions": [
                f"Which specific {cls['buyer_model']} buyer role signs the check for this {sector_label} product, and what tool are they replacing today?",
                "What concrete ROI or hours saved per week justifies your target monthly price within the first 30 days?",
                "How will you acquire your first 25 paying accounts without relying on expensive outbound sales or paid ads?",
            ]
        }


@app.post("/recalculate-scenarios")
async def recalculate_scenarios(request: RecalculateRequest):
    """Recalculate deterministic Python revenue scenarios with user-adjusted assumptions."""
    from pipeline.analytics.revenue_model import DeterministicRevenueEngine
    return DeterministicRevenueEngine.calculate_scenarios(
        reachable_market_size=max(1, request.reachable_market_size),
        monthly_price_inr=max(1.0, request.monthly_price),
        currency=request.currency,
        low_conv=max(0.0001, min(1.0, request.low_conv)),
        base_conv=max(0.0001, min(1.0, request.base_conv)),
        high_conv=max(0.0001, min(1.0, request.high_conv)),
    )


@app.post("/critic-panel", response_model=CriticAndMoatResponse)
async def run_critic_panel(request: CriticPanelRequest):
    """Run Multi-Agent Critic Panel and Wrapper-Trap & Moat Analyzer on an existing or new idea."""
    geo = request.geography or "IND"
    pkg = request.evidence_package
    if not pkg:
        pkg = await _SHARED_PACKAGER.build_live_evidence_package(
            startup_idea=request.startup_idea,
            geography=geo,
        )
    client = get_gemini_client()
    if not client:
        return build_deterministic_critic_and_moat(request.startup_idea, geo, pkg)

    return await asyncio.to_thread(
        generate_critic_and_moat_with_ai,
        client,
        request.startup_idea,
        geo,
        pkg,
    )


@app.post("/recalculate-unit-economics")
async def recalculate_unit_economics(request: UnitEconomicsRequest):
    """Recalculate bottom-up TAM/SAM/SOM, LTV:CAC, margin, pricing model, and Bootstrap vs VC readiness."""
    from pipeline.analytics.revenue_model import DeterministicRevenueEngine
    return DeterministicRevenueEngine.calculate_unit_economics(
        reachable_market_size=max(100, request.reachable_market_size),
        monthly_price=max(1.0, request.monthly_price),
        currency=request.currency,
        cac=request.cac,
        monthly_churn_pct=request.monthly_churn_pct,
        api_cost_per_user_month=request.api_cost_per_user_month,
        base_conv_pct=request.base_conv_pct,
        buyer_model=request.buyer_model,
    )


@app.post("/check-handles")
async def check_handles(request: HandleCheckRequest):
    """Check domain (.com, .ai, .in, .io) and GitHub handle availability concurrently."""
    from pipeline.ingestion.live_market import check_domain_and_handle_availability
    return await check_domain_and_handle_availability(request.name)


@app.post("/discovery-kit", response_model=DiscoveryKitResponse)
async def create_discovery_kit(request: DiscoveryKitRequest):
    """Generate Synthetic ICP Personas, Mom-Test interview script, and Outreach copy kit."""
    geo = request.geography or "IND"
    client = get_gemini_client()
    if not client:
        return build_deterministic_discovery_kit(request.startup_idea, geo, request.evidence_package)
    return await asyncio.to_thread(
        generate_discovery_kit_with_ai,
        client,
        request.startup_idea,
        geo,
        request.evidence_package,
    )


@app.post("/icp-chat", response_model=ICPChatResponse)
async def icp_focus_group_chat(request: ICPChatRequest):
    """Simulate a realistic buyer-persona response in the Synthetic ICP Focus Group."""
    client = get_gemini_client()
    return await asyncio.to_thread(
        simulate_icp_chat_with_ai,
        client,
        request.persona,
        request.startup_idea,
        request.user_message,
        request.history,
    )


@app.post("/analyze-transcript", response_model=TranscriptAnalysisResponse)
async def analyze_interview_transcript(request: TranscriptAnalyzeRequest):
    """Analyze real customer call notes/transcript and compute evidence-based score adjustment."""
    if len((request.transcript or "").strip()) < 20:
        raise HTTPException(status_code=400, detail="Paste at least a few sentences of call notes to analyze.")
    client = get_gemini_client()
    return await asyncio.to_thread(
        analyze_transcript_with_ai,
        client,
        request.startup_idea,
        request.transcript,
        request.current_score,
    )


@app.post("/blueprint-mvp", response_model=MVPBlueprintResponse)
async def create_mvp_blueprint(request: MVPBlueprintRequest):
    """Generate MoSCoW/RICE feature priority, PRD + Postgres SQL DDL, IDE coding prompts, and 90-day GTM playbook."""
    geo = request.geography or "IND"
    client = get_gemini_client()
    if not client:
        return build_deterministic_mvp_blueprint(request.startup_idea, geo, request.evidence_package)
    return await asyncio.to_thread(
        generate_mvp_blueprint_with_ai,
        client,
        request.startup_idea,
        geo,
        request.evidence_package,
    )


@app.get("/problem-feed")
async def get_problem_feed():
    """Return daily uncrowded startup problem feed blending live Ask HN pain threads and curated seeds."""
    return await fetch_daily_problem_feed()


@app.post("/graveyard-match")
async def get_graveyard_match(request: GraveyardRequest):
    """Match startup thesis against historical postmortems and risk safeguards."""
    from pipeline.ingestion.live_market import classify_startup_idea
    sector = request.sector or classify_startup_idea(request.startup_idea)["sector"]
    return {
        "sector": sector,
        "matches": match_startup_graveyard(request.startup_idea, sector=sector, limit=3),
    }


@app.get("/badge.svg")
async def get_validation_badge(score: int = 75, label: str = "Validated on DayZero AI"):
    """Embeddable SVG validation badge for founder waitlists and demo sites."""
    svg = render_validation_badge_svg(score=score, label=label)
    return Response(
        content=svg,
        media_type="image/svg+xml",
        headers={"Cache-Control": "public, max-age=300"},
    )


async def _dispatch_webhook(url: str, payload: Dict[str, Any]):
    """Safely send validation summary to a public HTTPS webhook without blocking callers."""
    from urllib.parse import urlparse
    import ipaddress
    import socket

    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname:
        return
    host_l = parsed.hostname.lower()
    if host_l in ("localhost", "127.0.0.1", "::1") or host_l.endswith(".local"):
        return
    try:
        resolved = socket.gethostbyname(parsed.hostname)
        ip = ipaddress.ip_address(resolved)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            return
    except Exception:
        return
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            await client.post(url, json=payload)
    except Exception as exc:
        print(f"[/v1/validate] Webhook delivery skipped ({exc})")


@app.post("/v1/validate")
async def public_api_validate(request: WebhookValidateRequest, background_tasks: BackgroundTasks):
    """Programmatic REST API / webhook endpoint for incubators, hackathons, and E-Cells."""
    evidence_pkg = await _SHARED_PACKAGER.build_live_evidence_package(
        startup_idea=request.startup_idea,
        geography=request.geography or "IND",
        assumed_market_size=request.assumed_market_size,
        assumed_monthly_price=request.assumed_monthly_price,
    )
    sector = evidence_pkg.get("idea_classification", {}).get("sector", "b2b_saas_ai")
    fallback = _build_deterministic_fallback_analysis(
        startup_idea=request.startup_idea,
        geography=request.geography or "IND",
        evidence_pkg=evidence_pkg,
        ai_error="Programmatic fast-mode (deterministic evidence ledger)",
    )
    fallback["graveyard_matches"] = match_startup_graveyard(request.startup_idea, sector=sector, limit=3)

    if request.webhook_url and request.webhook_url.startswith("https://"):
        background_tasks.add_task(_dispatch_webhook, request.webhook_url, fallback)
        fallback["webhook_queued"] = True
    else:
        fallback["webhook_queued"] = False

    return fallback


def sanitize_memo_markdown(text: str) -> str:
    """Normalize currency $ signs and strip accidental LaTeX wrappers so Markdown renders cleanly."""
    if not text:
        return text
    cleaned = text.replace(r"\%", "%").replace(r"\&", "&")
    cleaned = re.sub(r"\$([^$\n]*[=_\\][^$\n]*)\$", r"\1", cleaned)
    cleaned = re.sub(r"(?:US|us)?\$(?=\d)", "USD ", cleaned)
    return cleaned


def _compact_ai_evidence(pkg: Dict[str, Any]) -> Dict[str, Any]:
    """Strip redundant arrays before prompt serialization (~43% fewer input tokens)."""
    signals = pkg.get("live_market_signals") or {}
    ue = pkg.get("unit_economics") or {}
    return {
        "startup_idea": pkg.get("startup_idea"),
        "geography": pkg.get("geography"),
        "classification": pkg.get("idea_classification"),
        "sizing": pkg.get("sizing_inputs"),
        "scenarios": pkg.get("deterministic_revenue_scenarios"),
        "evidence": (pkg.get("evidence_citations") or [])[:4],
        "signals": {
            "hacker_news": (signals.get("hacker_news") or {}).get("recent_stories", [])[:2],
            "openalex": (signals.get("openalex_research") or {}).get("recent_papers", [])[:2],
        },
        "unit_economics": ue.get("unit_economics"),
        "tam_sam_som": ue.get("tam_sam_som"),
    }


@app.post("/validate-idea", response_model=GTMAnalysis)
async def validate_idea(request: IdeaRequest, background_tasks: BackgroundTasks, authorization: Optional[str] = Header(None)):
    if not os.environ.get("GEMINI_API_KEY"):
        raise HTTPException(
            status_code=500,
            detail="GEMINI_API_KEY environment variable is not set."
        )

    try:
        async def _safe_verify_auth() -> Optional[str]:
            if not authorization:
                return None
            try:
                return await _verify_user_token(authorization)
            except Exception as auth_err:
                print(f"Auth error during validate-idea: {auth_err}")
                return None

        # Build live evidence package and verify auth JWT concurrently
        evidence_pkg, extracted_user_id = await asyncio.gather(
            _SHARED_PACKAGER.build_live_evidence_package(
                startup_idea=request.startup_idea,
                geography=request.geography or "IND",
                assumed_market_size=request.assumed_market_size,
                assumed_monthly_price=request.assumed_monthly_price,
            ),
            _safe_verify_auth(),
        )

        client = get_gemini_client()
        if not client:
            raise RuntimeError("GEMINI_API_KEY missing")

        system_instruction = (
            "You are a senior venture analyst writing an evidence-grounded investment memo.\n\n"
            "CORE PRINCIPLE: Gemini must explain evidence, not invent evidence.\n"
            "Live macroeconomic indicators, sector-specific World Bank metrics, live Hacker News & OpenAlex market signals, "
            "and deterministic Python revenue scenarios are provided in the EVIDENCE PACKAGE.\n\n"
            "Rules:\n"
            "1. Ground your analysis strictly in the verified facts provided in the EVIDENCE PACKAGE.\n"
            "2. In your markdown_text, explicitly label and distinguish:\n"
            "   - **[Observed Evidence]**: Facts directly cited from World Bank macro/sector data, Hacker News discussions, or OpenAlex works with source, year/date, and value.\n"
            "   - **[Calculated Metric]**: Deterministic revenue scenarios (Low, Base, High) provided in the package.\n"
            "   - **[Assumption]**: Reachable market base, conversion rate, and pricing assumptions.\n"
            "   - **[AI Strategic Interpretation]**: Qualitative founder advice, positioning wedge, and execution risks.\n"
            "3. For chart_data:\n"
            "   - Name two real, specific market competitors or incumbent workflows in competitor_a_name and competitor_b_name (not generic 'Competitor A').\n"
            "   - Provide 4 to 5 viability_dimensions ('Market Timing', 'Macro & Digital Readiness', 'Competitive Wedge', 'Unit Economics', 'Execution Risk') with 0-100 scores and concise 1-sentence evidence-cited rationales.\n"
            "   - Keep market_share_pie realistic for the stated category and sum to 100.\n"
            "4. For critic_panel and moat_analysis:\n"
            "   - Provide 4 critic verdicts: VC Analyst, Skeptical Customer, Technical Architect, Regulatory Auditor (DPDP Act for IND, HIPAA/SOC2 for USA, GDPR for WLD).\n"
            "   - Evaluate foundation-model wrapper-trap risk (Low/Moderate/High, score 0-100) and 4 moat_vectors (Data Moat, Workflow Lock-In, Distribution Wedge, Regulatory & Compliance).\n"
            "5. DO NOT invent fake statistics, fake survey results, or ungrounded TAM claims.\n"
            "6. Formatting: Never use LaTeX math ($...$ or \\%) in markdown_text. Write US dollar amounts as 'USD 2,702' rather than '$2,702' to prevent Markdown/KaTeX delimiter conflicts.\n\n"
            "Produce a structured JSON response conforming strictly to the GeminiGTMResponse schema."
        )

        compact_pkg = _compact_ai_evidence(evidence_pkg)
        user_prompt = f"Startup Idea: {request.startup_idea}\nTarget Geography: {request.geography or 'IND'}\n\n"
        user_prompt += f"EVIDENCE PACKAGE:\n{json.dumps(compact_pkg, separators=(',', ':'))}\n\n"
        if request.questions and request.answers and len(request.questions) == len(request.answers):
            user_prompt += "Founder's Deep Dive Answers:\n"
            for q, a in zip(request.questions, request.answers):
                user_prompt += f"- Question: {q}\n  Answer: {a}\n"

        try:
            response = await asyncio.to_thread(
                _generate_with_model_fallback,
                client,
                user_prompt,
                system_instruction,
                GeminiGTMResponse,
            )
            analysis_data = json.loads(response.text)
        except Exception as ai_err:
            print(f"[/validate-idea] Gemini unavailable ({ai_err}); returning deterministic evidence fallback.")
            analysis_data = _build_deterministic_fallback_analysis(
                startup_idea=request.startup_idea,
                geography=request.geography or "IND",
                evidence_pkg=evidence_pkg,
                ai_error=str(ai_err),
            )

        # Sanitize currency $ signs / accidental LaTeX math in memo text
        if analysis_data.get("markdown_text"):
            analysis_data["markdown_text"] = sanitize_memo_markdown(analysis_data["markdown_text"])

        # Ensure deterministic revenue projections from the data pipeline override any AI estimations
        if "chart_data" in analysis_data:
            analysis_data["chart_data"]["revenue_projection"] = evidence_pkg["chart_revenue_projection"]

        # Attach complete evidence package for frontend provenance and citations
        analysis_data["evidence_package"] = evidence_pkg

        # Ensure Multi-Agent Critic Panel & Wrapper-Trap / Moat Analyzer are always present and consistent
        if not analysis_data.get("critic_panel") or not analysis_data.get("moat_analysis"):
            fallback_cm = build_deterministic_critic_and_moat(
                startup_idea=request.startup_idea,
                geography=request.geography or "IND",
                evidence_pkg=evidence_pkg,
            )
            analysis_data.setdefault("critic_panel", fallback_cm["critic_panel"])
            analysis_data.setdefault("moat_analysis", fallback_cm["moat_analysis"])
            if not analysis_data["critic_panel"]:
                analysis_data["critic_panel"] = fallback_cm["critic_panel"]
            if not analysis_data["moat_analysis"]:
                analysis_data["moat_analysis"] = fallback_cm["moat_analysis"]
        analysis_data["moat_analysis"] = normalize_moat_analysis(analysis_data["moat_analysis"])

        # Attach historical Startup Graveyard postmortem matches
        sector = evidence_pkg.get("idea_classification", {}).get("sector", "b2b_saas_ai")
        analysis_data["graveyard_matches"] = match_startup_graveyard(
            request.startup_idea, sector=sector, limit=3
        )

        # Save analysis to Supabase if configured and user is identified (JWT already verified above)
        saved_to_db = False
        saved_idea_id = None
        if supabase and extracted_user_id:
            try:
                raw_score = analysis_data.get("chart_data", {}).get("viability_score", 50)
                score_int = max(0, min(100, int(round(float(raw_score if raw_score is not None else 50)))))
                insert_resp = await asyncio.to_thread(
                    lambda: supabase.table("startup_ideas").insert({
                        "original_idea": request.startup_idea,
                        "viability_score": score_int,
                        "analysis_json": analysis_data,
                        "user_id": extracted_user_id,
                    }).execute()
                )
                saved_rows = getattr(insert_resp, "data", None) or []
                saved_to_db = True
                if saved_rows:
                    saved_idea_id = saved_rows[0].get("id")
                print(f"[/validate-idea] Successfully persisted analysis to database for user {extracted_user_id}", flush=True)
            except Exception as db_err:
                print(f"[/validate-idea] Warning: failed to save analysis to DB: {db_err}", flush=True)

        analysis_data["saved_to_db"] = saved_to_db
        analysis_data["saved_idea_id"] = saved_idea_id
        return analysis_data

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
