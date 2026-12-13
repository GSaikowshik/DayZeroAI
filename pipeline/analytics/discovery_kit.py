"""
Customer Discovery & Synthetic Validation Engine (Sprint 3).
Provides:
1. Synthetic ICP Focus Group (3 buyer personas + interactive pitch chat)
2. Mom-Test Interview Script Generator
3. Interview Transcript Analyzer (pain points, WTP signals, score delta)
4. Cold Outreach & Waitlist Copy Kit (Reddit, LinkedIn DM, Cold Email, Hero Copy)
"""

import json
import re
from typing import Any, Dict, List, Optional
from pydantic import BaseModel
from google import genai
from google.genai import types
from pipeline.analytics.llm_config import get_gemini_models, build_generate_config


class ICPPersona(BaseModel):
    id: str
    name: str
    role: str
    company_profile: str
    monthly_budget: str
    current_workaround: str
    top_objection: str


class OutreachKit(BaseModel):
    hero_headline: str
    hero_subheadline: str
    reddit_post: str
    linkedin_dm: str
    cold_email_subject: str
    cold_email_body: str


class DiscoveryKitResponse(BaseModel):
    personas: List[ICPPersona]
    mom_test_questions: List[str]
    mom_test_traps_to_avoid: List[str]
    outreach_kit: OutreachKit


class ICPChatResponse(BaseModel):
    reply: str
    objection_strength: str  # "Mild" | "Firm" | "Blocker"
    follow_up_hint: str


class TranscriptAnalysisResponse(BaseModel):
    recurring_pain_points: List[str]
    willingness_to_pay_signals: List[str]
    feature_requests: List[str]
    score_delta: int
    adjusted_score_reason: str
    next_experiment: str


def build_deterministic_discovery_kit(
    startup_idea: str,
    geography: str = "IND",
    evidence_pkg: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Build deterministic ICP personas, Mom-Test questions, and outreach copy without inventing stats."""
    pkg = evidence_pkg or {}
    cls = pkg.get("idea_classification") or {}
    sizing = pkg.get("sizing_inputs") or {}

    sector = cls.get("sector", "b2b_saas_ai").replace("_", " ")
    buyer_model = cls.get("buyer_model", "B2B / SMB")
    geo = (geography or "IND").upper()
    currency = sizing.get("currency", "INR" if geo == "IND" else "USD")
    monthly_price = float(sizing.get("monthly_price") or (1499 if geo == "IND" else 49))
    price_str = f"{currency} {monthly_price:,.0f}/mo"

    short_idea = (startup_idea or "").strip()
    if len(short_idea) > 120:
        short_idea = short_idea[:117].rsplit(" ", 1)[0] + "..."

    if "Enterprise" in buyer_model:
        personas = [
            {
                "id": "ops-vp",
                "name": "Meera Nair" if geo == "IND" else "Hannah Brooks",
                "role": f"VP of Operations ({sector})",
                "company_profile": "250+ employee multi-site enterprise",
                "monthly_budget": price_str,
                "current_workaround": "ERP exports stitched with weekly spreadsheet macros and audit sign-offs",
                "top_objection": "Needs SOC 2 / data-privacy assurances and zero disruption to existing ERP permissions.",
            },
            {
                "id": "finance-ctrl",
                "name": "Raghav Kulkarni" if geo == "IND" else "David Chen",
                "role": "Head of Finance & Compliance",
                "company_profile": "Mid-to-large regulated organization",
                "monthly_budget": price_str,
                "current_workaround": "Manual month-end reconciliation with external auditors",
                "top_objection": "Refuses new tools unless ROI pays back implementation effort within 1 quarter.",
            },
            {
                "id": "team-lead",
                "name": "Ananya Iyer" if geo == "IND" else "Rachel Diaz",
                "role": "Operations Systems Lead",
                "company_profile": "Internal tooling & workflow owner",
                "monthly_budget": "Team discretionary trial",
                "current_workaround": "Custom scripts + email escalations across teams",
                "top_objection": "Worried about API fragility and maintenance overhead on an already small ops team.",
            },
        ]
    elif "Consumer" in buyer_model:
        personas = [
            {
                "id": "busy-pro",
                "name": "Kabir Verma" if geo == "IND" else "Jordan Patel",
                "role": "Urban Working Professional",
                "company_profile": "Mobile-first, price-sensitive daily user",
                "monthly_budget": price_str,
                "current_workaround": "Free notes apps, reminders, and ad-hoc web searches",
                "top_objection": "Won't enter a card unless the free workflow saves time in under 2 minutes.",
            },
            {
                "id": "power-user",
                "name": "Neha Kapoor" if geo == "IND" else "Taylor Reed",
                "role": "Early Adopter / Habit Builder",
                "company_profile": "Tries new productivity & lifestyle tools monthly",
                "monthly_budget": price_str,
                "current_workaround": "Notion templates and spreadsheets",
                "top_objection": "Drops apps within 14 days if setup feels heavy or notifications feel generic.",
            },
            {
                "id": "skeptical-switch",
                "name": "Arjun Mehta" if geo == "IND" else "Chris Kim",
                "role": "Value-Driven Subscriber",
                "company_profile": "Already pays for 2-3 subscriptions max",
                "monthly_budget": price_str,
                "current_workaround": "Existing incumbent free tier + WhatsApp/text reminders",
                "top_objection": "Subscription fatigue — prefers paying only when a concrete outcome happens.",
            },
        ]
    else:
        personas = [
            {
                "id": "founder-owner",
                "name": "Vikram Sethi" if geo == "IND" else "Alex Rivera",
                "role": f"Founder / Managing Partner ({sector} SMB)",
                "company_profile": "15-60 person business managing thin margins",
                "monthly_budget": price_str,
                "current_workaround": "Excel sheets + WhatsApp/email approvals tracked by an admin",
                "top_objection": "No time to train staff on complex software during peak operating hours.",
            },
            {
                "id": "ops-manager",
                "name": "Priya Deshmukh" if geo == "IND" else "Samira Al-Mansoor",
                "role": "Operations & Accounts Manager",
                "company_profile": "Daily operator dealing with billing/reconciliation exceptions",
                "monthly_budget": price_str,
                "current_workaround": "Manual cross-checking between accounting software and vendor PDFs",
                "top_objection": "Will abandon immediately if exceptions still have to be fixed manually.",
            },
            {
                "id": "it-advisor",
                "name": "Rohan Joshi" if geo == "IND" else "Ben Carter",
                "role": "External Consultant / Fractional Advisor",
                "company_profile": "Advises 10-20 SMB clients on tooling & compliance",
                "monthly_budget": price_str,
                "current_workaround": "Standard spreadsheet checklists per client",
                "top_objection": "Needs multi-client visibility and clean audit exports before recommending.",
            },
        ]

    mom_test_questions = [
        f"Walk me through the last time you ran into a problem around {sector} workflow bottlenecks — what triggered it?",
        "What tools, spreadsheets, or manual workarounds are you using right now to patch this together?",
        "Roughly how many hours or team handoffs did that workaround cost you last week?",
        "What happens if this task gets delayed or handled wrong — who notices first and what does it cost?",
        "Have you searched for or tried any software to solve this in the past 6 months? What made you stop using it?",
        "Where does the budget for tooling like this sit today, and who else has to sign off?",
        "If you could fix only the most painful 20% of this workflow tomorrow, which exact step would you automate first?",
        "Who else in your role deals with this weekly that I should talk to?",
    ]

    mom_test_traps = [
        "Avoid: 'Would you pay X/month for an AI tool that solves this?' (People say yes to be polite).",
        "Avoid pitching your UI features before hearing how they currently handle failures.",
        "Avoid hypothetical future promises ('When we launch...') instead of asking about past spend and actions.",
    ]

    outreach_kit = {
        "hero_headline": f"Cut manual {sector} rework without replacing your existing stack.",
        "hero_subheadline": f"Built for {buyer_model} teams in {geo}: turns scattered records into verified outputs in minutes, starting at {price_str}.",
        "reddit_post": (
            f"Title: How are {buyer_model} teams handling {sector} bottlenecks without burning hours in spreadsheets?\n\n"
            f"I'm researching how operators handle this today (specifically around: {short_idea}). "
            "Not selling anything yet — just trying to understand where manual workarounds break down most often "
            "and what tools you've already tried and abandoned. Happy to share a summary of anonymized patterns I collect."
        ),
        "linkedin_dm": (
            f"Hi [Name] — I noticed you oversee operations in {sector}. I'm mapping how teams handle "
            f"manual exceptions before month-end ({short_idea}). Not pitching a product — could I ask 3 quick "
            "questions about what breaks in your current workflow?"
        ),
        "cold_email_subject": f"Quick question on your {sector} workflow workaround",
        "cold_email_body": (
            "Hi [First Name],\n\n"
            f"Teams in {buyer_model} tell us the hardest part of {sector} operations isn't missing data — "
            "it's reconciling discrepancies across spreadsheets and legacy tools before deadlines.\n\n"
            f"We're validating a lightweight workflow for this ({short_idea}). "
            "If you have 10 minutes this week, I'd love to learn what you use today and share early benchmarks "
            "from peers in your space.\n\n"
            "Best,\n[Your Name]"
        ),
    }

    return {
        "personas": personas,
        "mom_test_questions": mom_test_questions,
        "mom_test_traps_to_avoid": mom_test_traps,
        "outreach_kit": outreach_kit,
    }


def generate_discovery_kit_with_ai(
    client: genai.Client,
    startup_idea: str,
    geography: str,
    evidence_pkg: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Generate ICP personas, Mom-Test script, and Outreach kit via Gemini with deterministic fallback."""
    pkg = evidence_pkg or {}
    system_instruction = (
        "You are a B2B/B2C customer discovery coach.\n"
        "Generate:\n"
        "1. 3 distinct, realistic ICPPersona objects (different buyer roles, budgets grounded in the idea's price/currency, real workarounds, sharp objections).\n"
        "2. 8 non-leading Mom-Test interview questions asking strictly about past behavior and costs (never 'would you use/buy').\n"
        "3. 3 common Mom-Test interview traps to avoid.\n"
        "4. An OutreachKit with hero copy, a non-spammy Reddit discovery post, a LinkedIn DM, and a short cold email.\n"
        "Stay concrete and avoid hype."
    )
    contents = (
        f"Startup Idea: {startup_idea}\n"
        f"Geography: {geography}\n"
        f"Sizing/Sector Context: {json.dumps(pkg.get('sizing_inputs') or {}, indent=2)}\n"
        f"Classification: {json.dumps(pkg.get('idea_classification') or {}, indent=2)}"
    )
    for model_name in get_gemini_models():
        try:
            resp = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=build_generate_config(
                    model_name=model_name,
                    system_instruction=system_instruction,
                    response_schema=DiscoveryKitResponse,
                ),
            )
            parsed = json.loads(resp.text)
            if parsed.get("personas") and parsed.get("mom_test_questions"):
                return parsed
        except Exception as exc:
            print(f"[DiscoveryKit] Gemini model {model_name} failed ({exc}); using fallback.")

    return build_deterministic_discovery_kit(startup_idea, geography, evidence_pkg)


def simulate_icp_chat_with_ai(
    client: Optional[genai.Client],
    persona: Dict[str, Any],
    startup_idea: str,
    user_message: str,
    history: Optional[List[Dict[str, str]]] = None,
) -> Dict[str, Any]:
    """Simulate a realistic ICP focus-group response to the founder's pitch or question."""
    if client:
        system_instruction = (
            f"You are role-playing strictly as this buyer persona in a realistic customer discovery call:\n"
            f"- Name & Role: {persona.get('name')} ({persona.get('role')})\n"
            f"- Company/Profile: {persona.get('company_profile')}\n"
            f"- Monthly Budget Cap: {persona.get('monthly_budget')}\n"
            f"- Current Workaround: {persona.get('current_workaround')}\n"
            f"- Primary Objection: {persona.get('top_objection')}\n\n"
            "Do NOT flatter the founder. Respond concisely (2-4 sentences) like a busy buyer testing whether "
            "this solves a real problem worth switching away from your current workaround. Also provide a 1-line "
            "follow_up_hint coaching the founder on what Mom-Test question to ask next."
        )
        transcript_text = f"Product being pitched: {startup_idea}\n"
        for turn in (history or [])[-6:]:
            transcript_text += f"{turn.get('role', 'user').upper()}: {turn.get('content', '')}\n"
        transcript_text += f"FOUNDER: {user_message}"

        for model_name in get_gemini_models():
            try:
                resp = client.models.generate_content(
                    model=model_name,
                    contents=transcript_text,
                    config=build_generate_config(
                        model_name=model_name,
                        system_instruction=system_instruction,
                        response_schema=ICPChatResponse,
                    ),
                )
                parsed = json.loads(resp.text)
                if parsed.get("reply"):
                    return parsed
            except Exception as exc:
                print(f"[ICPChat] Gemini model {model_name} failed ({exc}); using deterministic reply.")

    # Deterministic persona fallback
    msg_l = (user_message or "").lower()
    if any(w in msg_l for w in ("price", "cost", "pay", "free", "trial", "budget", "roi")):
        return {
            "reply": (
                f"Right now we spend close to nothing in license fees using {persona.get('current_workaround', 'spreadsheets')}. "
                f"To justify {persona.get('monthly_budget', 'that monthly spend')}, show me how it removes manual hours in week one without migration risk."
            ),
            "objection_strength": "Firm",
            "follow_up_hint": "Ask how many staff hours/week their current workaround consumes and what an error costs.",
        }
    return {
        "reply": (
            f"Interesting pitch, though my main worry as {persona.get('role', 'a buyer')} is this: {persona.get('top_objection', 'switching cost')}. "
            f"We already limp along on {persona.get('current_workaround', 'manual tools')} — what breaks today that makes switching urgent?"
        ),
        "objection_strength": "Firm",
        "follow_up_hint": "Ask them to describe the last time their current workaround broke and how they fixed it.",
    }


def analyze_transcript_with_ai(
    client: Optional[genai.Client],
    startup_idea: str,
    transcript: str,
    current_score: int = 65,
) -> Dict[str, Any]:
    """Analyze customer interview transcript/notes and output pain points, WTP proof, and score delta."""
    if client:
        system_instruction = (
            "You are a customer discovery analyst reviewing real interview notes/transcripts.\n"
            "Extract ONLY points evidenced in the provided transcript:\n"
            "- recurring_pain_points (concise bullets)\n"
            "- willingness_to_pay_signals (concrete past spend, budget quotes, or lack thereof)\n"
            "- feature_requests (explicit workflows requested)\n"
            "- score_delta: integer between -15 and +15 shifting the validation score based on real evidence strength "
            "(positive when buyers describe urgent painful frequency + budget; negative when polite/indifferent or zero workaround cost).\n"
            "- adjusted_score_reason and next_experiment."
        )
        contents = (
            f"Startup Idea: {startup_idea}\nCurrent Viability Score: {current_score}/100\n\n"
            f"INTERVIEW TRANSCRIPT / NOTES:\n{transcript}"
        )
        for model_name in get_gemini_models():
            try:
                resp = client.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=build_generate_config(
                        model_name=model_name,
                        system_instruction=system_instruction,
                        response_schema=TranscriptAnalysisResponse,
                    ),
                )
                parsed = json.loads(resp.text)
                if "score_delta" in parsed:
                    parsed["score_delta"] = max(-15, min(15, int(parsed["score_delta"])))
                    return parsed
            except Exception as exc:
                print(f"[Transcript] Gemini model {model_name} failed ({exc}); using deterministic parser.")

    # Deterministic heuristic transcript parser
    text_l = (transcript or "").lower()
    sentences = [s.strip() for s in re.split(r"[.\n!?]+", transcript or "") if len(s.strip()) > 12]

    pain_kws = ("manual", "broken", "slow", "hours", "error", "mistake", "spreadsheet", "excel", "hate", "annoying", "waste", "delay")
    wtp_kws = ("pay", "budget", "cost", "spent", "price", "$", "inr", "rupee", "expensive", "worth", "contract")
    req_kws = ("need", "wish", "export", "integrate", "tally", "zoho", "alert", "report", "automate", "dashboard")
    neg_kws = ("fine", "happy with", "don't need", "not a priority", "no budget", "free only", "maybe later")

    pains = [s for s in sentences if any(k in s.lower() for k in pain_kws)][:4]
    wtps = [s for s in sentences if any(k in s.lower() for k in wtp_kws)][:3]
    reqs = [s for s in sentences if any(k in s.lower() for k in req_kws)][:3]
    neg_hits = sum(1 for k in neg_kws if k in text_l)

    delta = min(15, max(-15, len(pains) * 3 + len(wtps) * 3 - neg_hits * 4))
    return {
        "recurring_pain_points": pains or ["No explicit recurring workflow friction extracted — probe past failure frequency."],
        "willingness_to_pay_signals": wtps or ["No clear past spend or budget owner mentioned in notes yet."],
        "feature_requests": reqs or ["Ask which manual step they would eliminate first tomorrow."],
        "score_delta": delta,
        "adjusted_score_reason": (
            f"Detected {len(pains)} concrete pain statement(s), {len(wtps)} budget/cost reference(s), and {neg_hits} pushback cue(s)."
        ),
        "next_experiment": (
            "Ask 3 more buyers for a 15-minute screen-share of their current spreadsheet/tool workflow and test a paid pilot LOI."
        ),
    }
