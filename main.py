import os
import sys
from pathlib import Path

# Ensure local .site-packages is accessible
site_packages = Path(__file__).resolve().parent / ".site-packages"
if site_packages.exists() and str(site_packages) not in sys.path:
    sys.path.insert(0, str(site_packages))
if str(Path(__file__).resolve().parent) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parent))

import json
import threading
from fastapi import FastAPI, HTTPException, BackgroundTasks, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional, Any, Dict
import httpx
from google import genai
from google.genai import types
from dotenv import load_dotenv
from supabase import create_client, Client
from pipeline.analytics.packager import BoundedEvidencePackager

load_dotenv()

app = FastAPI()

# Initialize Supabase REST client (HTTP-based, no TCP connectivity issues)
SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_KEY")  # anon/publishable key (for token verification apikey header)
# Use service_role key for server-side DB queries to bypass RLS
# Falls back to anon key if service_role is not set
SUPABASE_SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", SUPABASE_KEY)
supabase: Optional[Client] = None

if SUPABASE_URL and SUPABASE_SERVICE_KEY:
    supabase = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
    print(f"Supabase client initialized: {SUPABASE_URL} (service_role: {'SUPABASE_SERVICE_ROLE_KEY' in os.environ})")
else:
    print("WARNING: SUPABASE_URL or SUPABASE_KEY not set. DB persistence disabled.")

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
    assumed_market_size: Optional[int] = 100000
    assumed_monthly_price: Optional[float] = 499.0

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

class ChartData(BaseModel):
    revenue_projection: List[RevenueProjection]
    market_share_pie: List[MarketShare]
    competitor_comparison_table: List[CompetitorComparison]
    viability_score: int

class GeminiGTMResponse(BaseModel):
    markdown_text: str
    chart_data: ChartData

class GTMAnalysis(BaseModel):
    markdown_text: str
    chart_data: ChartData
    evidence_package: Optional[Dict[str, Any]] = None

async def _verify_user_token(authorization: str) -> str:
    """Verify a Supabase JWT and return the user ID."""
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid authorization header.")
    token = authorization.replace("Bearer ", "")
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(
                f"{SUPABASE_URL}/auth/v1/user",
                headers={
                    "Authorization": f"Bearer {token}",
                    "apikey": SUPABASE_KEY or "",
                },
            )
        if resp.status_code != 200:
            raise HTTPException(status_code=401, detail="Invalid or expired token.")
        user_data = resp.json()
        return user_data["id"]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Token verification failed: {e}")


@app.get("/history")
async def get_history(authorization: str = Header(...)):
    """Fetch all saved analyses for the authenticated user, newest first."""
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured.")
    user_id = await _verify_user_token(authorization)
    print(f"[/history] Verified user_id: {user_id}")
    try:
        response = supabase.table("startup_ideas") \
            .select("id, original_idea, viability_score, analysis_json, created_at") \
            .eq("user_id", user_id) \
            .order("created_at", desc=True) \
            .limit(50) \
            .execute()
        print(f"[/history] Rows returned: {len(response.data)}")
        return {"history": response.data}
    except Exception as e:
        print(f"[/history] Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/ideas")
async def get_ideas():
    """Fetch all saved startup idea analyses from Supabase."""
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured.")
    try:
        response = supabase.table("startup_ideas") \
            .select("id, original_idea, viability_score, created_at") \
            .order("created_at", desc=True) \
            .limit(20) \
            .execute()
        return {"ideas": response.data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/ideas/{idea_id}")
async def get_idea(idea_id: int):
    """Fetch a specific saved analysis by ID."""
    if not supabase:
        raise HTTPException(status_code=503, detail="Database not configured.")
    try:
        response = supabase.table("startup_ideas") \
            .select("*") \
            .eq("id", idea_id) \
            .single() \
            .execute()
        return response.data
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/generate-questions", response_model=QuestionsResponse)
async def generate_questions(request: IdeaRequest):
    if not os.environ.get("GEMINI_API_KEY"):
        raise HTTPException(
            status_code=500,
            detail="GEMINI_API_KEY environment variable is not set."
        )

    try:
        client = genai.Client()

        system_instruction = (
            "You are an elite Y Combinator partner. A founder has come to you with a brief startup idea. "
            "You need to ask 3 highly specific, sharply focused clarifying questions to determine if this idea has legs. "
            "Your questions should probe their target customer, monetization strategy, or unique wedge into the market. "
            "Do not ask generic questions. They must be directly related to the provided idea.\n\n"
            "Return EXACTLY 3 questions as a structured JSON array of strings under the key 'questions'."
        )

        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=request.startup_idea,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                response_mime_type="application/json",
                response_schema=QuestionsResponse,
            ),
        )

        data = json.loads(response.text)
        return data

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/validate-idea", response_model=GTMAnalysis)
async def validate_idea(request: IdeaRequest, background_tasks: BackgroundTasks, authorization: Optional[str] = Header(None)):
    if not os.environ.get("GEMINI_API_KEY"):
        raise HTTPException(
            status_code=500,
            detail="GEMINI_API_KEY environment variable is not set."
        )

    try:
        # Build bounded evidence package deterministically from local data lake & Python revenue engine
        packager = BoundedEvidencePackager()
        evidence_pkg = packager.build_evidence_package(
            startup_idea=request.startup_idea,
            geography=request.geography or "IND",
            assumed_market_size=request.assumed_market_size or 100000,
            assumed_monthly_price=request.assumed_monthly_price or 499.0
        )

        client = genai.Client()

        system_instruction = (
            "You are an elite, evidence-driven venture analyst and startup strategist.\n\n"
            "CORE PRINCIPLE: Gemini must explain evidence, not invent evidence.\n"
            "Calculations and verified macroeconomic statistics are provided deterministically in the EVIDENCE PACKAGE.\n\n"
            "Rules:\n"
            "1. Ground your analysis strictly in the verified facts provided in the EVIDENCE PACKAGE (World Bank macro indicators, digital adoption metrics, deterministic revenue scenarios).\n"
            "2. In your markdown_text, explicitly label and distinguish:\n"
            "   - **[Observed Evidence]**: Facts directly cited from the evidence package with source, year, and value.\n"
            "   - **[Calculated Metric]**: Deterministic revenue scenarios (Low, Base, High) provided in the package.\n"
            "   - **[Assumption]**: Reachable market base, conversion rate, and pricing assumptions.\n"
            "   - **[AI Strategic Interpretation]**: Your qualitative founder advice, competitive moats, and execution risks.\n"
            "3. DO NOT invent fake market share percentages, fake statistics, or claim TAM numbers not supported by evidence.\n\n"
            "Produce a structured JSON response conforming strictly to the GTMAnalysis schema with markdown_text and chart_data."
        )

        user_prompt = f"Startup Idea: {request.startup_idea}\nTarget Geography: {request.geography or 'IND'}\n\n"
        user_prompt += f"EVIDENCE PACKAGE:\n{json.dumps(evidence_pkg, indent=2)}\n\n"
        if request.questions and request.answers and len(request.questions) == len(request.answers):
            user_prompt += "Founder's Deep Dive Answers:\n"
            for q, a in zip(request.questions, request.answers):
                user_prompt += f"- Question: {q}\n  Answer: {a}\n"

        response = client.models.generate_content(
            model='gemini-2.5-flash',
            contents=user_prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                response_mime_type="application/json",
                response_schema=GeminiGTMResponse,
            ),
        )

        analysis_data = json.loads(response.text)

        # Ensure deterministic revenue projections from the data pipeline override any AI estimations
        if "chart_data" in analysis_data:
            analysis_data["chart_data"]["revenue_projection"] = evidence_pkg["chart_revenue_projection"]

        # Attach complete evidence package for frontend provenance and citations
        analysis_data["evidence_package"] = evidence_pkg

        # Extract user_id securely if token is provided
        extracted_user_id = None
        if authorization:
            try:
                extracted_user_id = await _verify_user_token(authorization)
            except Exception as auth_err:
                print(f"Auth error during validate-idea: {auth_err}")
                pass

        # Save analysis to Supabase if configured and user is identified
        if supabase and extracted_user_id:
            try:
                supabase.table("startup_ideas").insert({
                    "original_idea": request.startup_idea,
                    "viability_score": analysis_data.get("chart_data", {}).get("viability_score", 50),
                    "analysis_json": analysis_data,
                    "user_id": extracted_user_id,
                }).execute()
                print(f"[/validate-idea] Successfully persisted analysis to database for user {extracted_user_id}")
            except Exception as db_err:
                print(f"[/validate-idea] Warning: failed to save analysis to DB: {db_err}")

        return analysis_data

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
