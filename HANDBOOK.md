# DayZero AI — Architecture Walkthrough & Operator Handbook

**DayZero AI** is a full-stack Zero-to-One Startup Validation Operating System built on **React + TypeScript + Tailwind CSS** (Vercel), **FastAPI + Python Data/Analytics Pipeline** (Render), **Supabase Auth + PostgreSQL** (with local Parquet/Pandas resilience fallback), and **Google Gemini** (`google-genai`).

Core engineering principle: **AI explains evidence; Python and live public APIs compute the numbers.** Every validation run separates `[Observed Evidence]`, `[Calculated Metric]`, `[Assumption]`, and `[AI Strategic Interpretation]`.

---

## 1. Repository Map

### Backend (`main.py` & `pipeline/`)
| File | Responsibility |
| :--- | :--- |
| `main.py` | FastAPI orchestrator, GZip compression (`GZipMiddleware`), CORS, pooled Supabase JWT auth with 60s hashed token cache (`_verify_user_token`), non-blocking `asyncio.to_thread` AI/DB calls, singleton `genai.Client` (`12s` timeout), `_compact_ai_evidence` (~43% smaller prompts), `sanitize_memo_markdown`, `lifespan` startup cache pre-warming, and REST API routes. |
| `pipeline/analytics/llm_config.py` | Centralized low-latency Gemini fallback chain (`gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` → `gemini-2.5-flash` → `gemini-3-flash-preview` → `gemini-3.1-flash-lite-preview`, plus optional `GEMINI_MODEL` override). |
| `pipeline/run_pipeline.py` | Batch ETL runner fetching World Bank macro indicators into Bronze raw JSON + SHA-256 manifests, Silver Parquet lake, Quality Report, and idempotent Supabase upsert. |
| `pipeline/ingestion/world_bank.py` | World Bank Indicators API v2 ingestion adapter with raw JSON preservation and freshness checks. |
| `pipeline/ingestion/live_market.py` | Startup sector & SMB vs. Enterprise buyer-model classifier, concurrent World Bank sector fetch, `select_relevant_indicators` (top 4 relevant metrics per thesis), sector-anchored live Hacker News Algolia + post-2018 OpenAlex (`filter=publication_year:>2018`, word-boundary relevance matching) + Reddit scanner (`5-min` TTL cache), and RDAP/DNS/GitHub handle checker. |
| `pipeline/transform/curate.py` | Schema validator, deduplicator (`evidence_id`), Parquet writer, and quality metrics report generator. |
| `pipeline/analytics/supabase_client.py` | Reads `public.market_indicators` from Supabase with `5-min` TTL caching and automatic local Parquet/Pandas fallback when offline or blocked. |
| `pipeline/analytics/revenue_model.py` | Deterministic revenue engine computing Low/Base/High 3-year projections, bottom-up TAM/SAM/SOM, LTV:CAC, gross margin after API COGS, CAC payback months, pricing model, and Bootstrap vs. VC readiness. |
| `pipeline/analytics/packager.py` | Combines macro indicators, relevant sector series, live market pulse, dynamic sizing, and unit economics into a bounded evidence package (`BoundedEvidencePackager`). |
| `pipeline/analytics/critic_and_moat.py` | Multi-Agent Critic Panel (VC Analyst, Skeptical Customer, Technical Architect, Regulatory Auditor), `normalize_moat_analysis` (aligning overall defensibility score with the 4-axis average), and Wrapper-Trap & Moat Analyzer with deterministic fallback. |
| `pipeline/analytics/discovery_kit.py` | Synthetic ICP Focus Group personas + chat simulator, Mom-Test interview script generator, call transcript analyzer (`score_delta`), and outreach copy kit. |
| `pipeline/analytics/mvp_blueprint.py` | MoSCoW + RICE feature prioritizer, PRD + PostgreSQL DDL/RLS schema generator, IDE prompt pack (Antigravity, Cursor, Claude Code), and 90-day GTM playbook. |
| `pipeline/analytics/growth_platform.py` | Daily Startup Problem Feed (`10-min` TTL cache), Startup Graveyard postmortem matcher, and embeddable SVG badge renderer. |
| `pipeline/test_pipeline_e2e.py` | 19-test end-to-end verification suite covering ingestion, curation, idempotency, schema compatibility, dynamic sizing/SMB calibration, critic/moat score consistency, OpenAlex relevance/year filtering, Markdown `$`/LaTeX sanitization, unit economics, discovery, MVP blueprint, and growth tools. |
| `scanner_agent.py` | Repository security, secret-leak, and FastAPI route scanner generating `CODEBASE_SCAN_REPORT.md`. |

### Frontend (`frontend/src/`)
Designed in the **Sheet & Biro (`white-link-blue`)** aesthetic (`#ffffff`, `#f4f4f4`, `#111111`, `#1a4be0`, `Instrument Sans` + `DM Mono`).

| File | Responsibility |
| :--- | :--- |
| `main.tsx` | Route definitions (`/`, `/dashboard`, `/login`, `/auth/callback`) with `React.lazy()` code splitting. |
| `index.css` | Tailwind CSS v4 layers (`@layer theme, base, kit, components, utilities`), Sheet & Biro components (`.dz-sheet`, `.dz-input`, `.dz-btn-primary`, `.dz-nav`), and print-PDF `@media print` rules. |
| `LandingPage.tsx` | Marketing overview with non-overlapping 3-slide evidence collage, interactive workspace preview, 4 live capability cards, pipeline board diagram, FAQ, and dark footer. |
| `Login.tsx` & `AuthCallback.tsx` | Supabase Auth email/magic-link & password login flow. |
| `App.tsx` | Main authenticated workspace: history drawer, Side-by-Side Idea Comparator toggle, Composer (`IND`/`USA`/`WLD` + custom sizing), Daily Problem Feed, Dashboard charts, 5-tab focused workspace (`Critique & Copycat Risk`, `Profitability & Market Size`, `Customer Interviews`, `14-Day Build Plan`, `Past Startup Lessons`), plain-English copy, sanitized Markdown Investment Memo, and Multi-Format Export bar. |
| `EvidencePanel.tsx` | Displays the top 4 idea-relevant World Bank metrics, live HN + post-2018 OpenAlex + Reddit market pulse (automatically hiding offline/empty feeds), Domain & GitHub Handle checker, and interactive revenue scenario sliders. |
| `CriticMoatPanel.tsx` | 4-persona Critic Panel with persona tabs and Wrapper-Trap & 4-axis Moat Analyzer whose defensibility score stays synced with the 4-axis average. |
| `UnitEconomicsPanel.tsx` | Interactive Unit Economics Sandbox (`SAM`, `Price`, `CAC`, `Churn`, `API COGS`, `SOM %`), TAM/SAM/SOM cards, pricing recommender, and Bootstrap vs. VC fit meters. |
| `DiscoveryWorkspacePanel.tsx` | 4-tab Discovery Kit: Synthetic ICP Focus Group Chat, Mom-Test Script, Transcript Analyzer, and Cold Outreach Copy Kit. |
| `ExecutionBlueprintPanel.tsx` | 4-tab MVP Blueprint: MoSCoW/RICE table, PRD + PostgreSQL DDL, IDE Prompt Pack, and 90-Day GTM Playbook (`localStorage`-persisted checklist) + `.md` download. |
| `GrowthPlatformPanel.tsx` | Startup Graveyard Postmortem Matcher, live embeddable SVG badge preview/copy, and `POST /v1/validate` REST API cURL snippet. |
| `IdeaComparatorPanel.tsx` | Compares 2–4 saved memos side-by-side with adjustable weights (`Viability`, `Monetization`, `Moat`). |
| `exportUtils.ts` & `formatters.ts` | Client-side Markdown, Notion template, and 10-slide pitch deck `.md` exporters, `sanitizeMemoMarkdown` (`$` / LaTeX cleanup), and INR/USD money formatting (`L`/`Cr`/`M`). |

### Database (`supabase/migrations/`)
- `public.market_indicators` (`20260324_create_market_indicators.sql`): 132+ verified World Bank macro observations, `evidence_id` UNIQUE constraint, RLS enabled with public read-only `SELECT` policy.
- `public.startup_ideas` (`20260309_new-migration.sql`, `20260316_add-user-id.sql`): Stores authenticated user validations (`original_idea`, `viability_score`, `analysis_json`, `user_id`).
- **Draft Migration (Not Auto-Applied):** `supabase/migrations/20261213_sprint5_versioning_public_memos.sql` adds `parent_idea_id`, `version_num`, `public_slug`, `is_public`, and `public.memo_comments` when you are ready to enable shareable `/memo/<slug>` URLs and collaborator comments.

---

## 2. End-to-End Founder Walkthrough

1. **Start at Landing (`/`) or Sign In (`/login`):**
   - Route bundles are split with `React.lazy` and Vite `manualChunks`, keeping initial landing JS at `~227 kB` (`~67 kB` gzip) and deferring `recharts` (`379 kB`) and `supabase` (`172 kB`) until needed.
2. **Compose or Clone a Problem (`/dashboard`):**
   - Pick **India (`IND` / `INR`)**, **USA (`USA` / `USD`)**, or **Global (`WLD` / `USD`)**, type your startup thesis, or clone one from the **Daily Startup Problem Feed** (`GET /problem-feed`).
   - Optionally click **Ask 3 follow-ups** (`POST /generate-questions`) to refine target buyer, payback ROI, and distribution wedge before validating.
3. **Run Live Validation (`POST /validate-idea`):**
   - `BoundedEvidencePackager.build_live_evidence_package()` runs macro retrieval, sector World Bank indicators, and live Hacker News / OpenAlex / Reddit feeds **concurrently** via `asyncio.gather()`.
   - Python calculates deterministic 3-tier revenue scenarios and unit economics (`TAM/SAM/SOM`, `LTV:CAC`, `Gross Margin %`) before Gemini writes strategy.
   - `validate_idea` produces the Investment Memo, 4–5 viability dimensions, competitor comparison, 4-persona Critic Panel, Wrapper-Trap & Moat analysis, and 3 Startup Graveyard matches in a single structured pass (falling back deterministically if Gemini hits rate limits/timeouts).
   - Authenticated validations persist automatically to Supabase `public.startup_ideas`.
4. **Stress-Test & Discover Inside the Workspace (5 Focused Tabs + Evidence Ledger):**
   - **Evidence Ledger (`EvidencePanel`):** Shows only the top 4 idea-relevant World Bank metrics and non-empty live social/research feeds (post-2018 domain-anchored OpenAlex works + HN + Reddit), lets you recalculate 3-year revenue tiers (`POST /recalculate-scenarios`), and checks `.com / .ai / .in / .io` + `github.com/<slug>` availability (`POST /check-handles`).
   - **Critique & Copycat Risk (`CriticMoatPanel`):** Inspect objections from VC Analyst, Skeptical Customer, Technical Architect, and Regulatory Auditor (supports DPDP Act, HIPAA/SOC2, GDPR), or audit legacy saved memos on demand (`POST /critic-panel`), with headline defensibility score always equal to the 4-axis moat average.
   - **Profitability & Market Size (`UnitEconomicsPanel`):** Tune `SAM`, `Price`, `CAC`, `Churn`, `API COGS`, and `SOM %` (`POST /recalculate-unit-economics`).
   - **Customer Interviews (`DiscoveryWorkspacePanel`):** Rehearse pitches against 3 buyer personas (`POST /discovery-kit`, `POST /icp-chat`), copy Mom-Test scripts + outreach drafts, and paste real interview call notes (`POST /analyze-transcript`) to adjust the viability score with extracted proof.
   - **14-Day Build Plan (`ExecutionBlueprintPanel`):** Generate 14-day MoSCoW/RICE scope, PostgreSQL DDL + RLS SQL, IDE coding prompts, and check off the 90-day GTM playbook (`POST /blueprint-mvp`).
   - **Past Startup Lessons, Compare & Export:** Explore Startup Graveyard postmortem matches under `Past Startup Lessons`, compare up to 4 saved memos side-by-side (`IdeaComparatorPanel`), export `.md` / Notion / 10-slide pitch outline / Print-PDF (`exportUtils.ts`, with `sanitizeMemoMarkdown` preventing `$`/LaTeX artifacts), or copy the live validation SVG badge (`GET /badge.svg?score=...`).

---

## 3. FastAPI API Reference

| Method & Path | Purpose | Latency / Notes |
| :--- | :--- | :--- |
| `GET /` & `GET /health` | Render & monitoring healthcheck | `< 5 ms` |
| `GET /history` | Fetch user's saved memos (newest 50, JWT verified) | Supabase RLS/service-role |
| `POST /generate-questions` | Generate 3 startup-specific YC follow-up questions | Async thread + fallback |
| `POST /validate-idea` | Full live market validation + Critic/Moat + Unit Econ + Graveyard | Concurrent feeds + JWT + 12s AI cap (~6–8s typical) |
| `POST /recalculate-scenarios` | Recalculate Python 3-year Low/Base/High projections | Deterministic Python |
| `POST /recalculate-unit-economics` | Recalculate TAM/SAM/SOM, LTV:CAC, margin & funding verdict | Deterministic Python |
| `POST /critic-panel` | Run 4-persona Critic & Moat audit (great for legacy memos) | AI + deterministic fallback |
| `POST /check-handles` | Concurrent RDAP/DNS `.com/.ai/.in/.io` + GitHub handle check | `2.8s` timeout per check |
| `POST /discovery-kit` | Generate 3 ICP personas, Mom-Test questions & outreach copy | AI + deterministic fallback |
| `POST /icp-chat` | Multi-turn buyer persona focus-group simulation | AI + deterministic fallback |
| `POST /analyze-transcript` | Extract pain points, WTP proof & `score_delta` from call notes | AI + heuristic fallback |
| `POST /blueprint-mvp` | MoSCoW/RICE table, PRD + SQL DDL, IDE prompts & 90d GTM | Deterministic RICE math |
| `GET /problem-feed` | Ask HN live pain threads + curated startup problem seeds | `10-min` TTL cache (`~7 ms` warm) |
| `POST /graveyard-match` | Match idea against documented startup failure postmortems | Deterministic matcher |
| `GET /badge.svg` | Public SVG validation badge (`?score=78&label=...`) | Cached `image/svg+xml` |
| `POST /v1/validate` | Programmatic incubator/hackathon validation + HTTPS webhook | `5-min` signal cache (`~9 ms` warm) |

---

## 4. Performance & Latency Architecture

- **Non-Blocking Event Loop:** All synchronous `google-genai` calls and `supabase-py` HTTP calls execute via `await asyncio.to_thread(...)`, preventing slow AI responses from stalling concurrent FastAPI requests.
- **Singleton Clients & Bounded Timeouts:** Single shared `genai.Client` configured with `types.HttpOptions(timeout=12000)` (`12s`), pooled `httpx.AsyncClient` with `60s` SHA-256 JWT verification cache, compact prompt packaging (`_compact_ai_evidence`), shared `BoundedEvidencePackager` / `SupabaseAnalyticsEngine`, `lifespan` IND macro pre-warming, `GZipMiddleware`, and `2.5s–2.8s` timeouts on external HTTP clients.
- **Multi-Layer TTL Caching:**
  - `get_latest_market_context`: `5-minute` cache keyed by `(country_code, parquet_mtime)`.
  - `fetch_live_market_signals`: `5-minute` cache keyed by `(query, geography, sector)` across HN, OpenAlex (`publication_year:>2018` + sector anchors), and Reddit.
  - `fetch_daily_problem_feed`: `10-minute` cache.
- **Frontend Route Splitting:** `LandingPage` renders eagerly while `App`, `Login`, and `AuthCallback` lazy-load via `React.lazy()` and dedicated `manualChunks` (`vendor-react`, `vendor-charts`, `vendor-supabase`, `vendor-markdown`).

---

## 5. Running, Testing & Deploying

### Local Development
1. **Backend (Terminal 1):**
   ```bash
   PYTHONPATH=.site-packages:. python3 -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
   ```
2. **Frontend (Terminal 2):**
   ```bash
   cd frontend && npm run dev -- --host 0.0.0.0
   ```
3. **Refresh World Bank Macro Data Lake & Sync to Supabase (Optional Batch ETL):**
   ```bash
   PYTHONPATH=.site-packages:. python3 pipeline/run_pipeline.py
   ```

### Verification Commands
- **End-to-End Backend & Pipeline Suite (19 tests):**
  ```bash
  PYTHONPATH=.site-packages:. python3 -m unittest pipeline/test_pipeline_e2e.py -v
  ```
- **Frontend Lint & Production Build:**
  ```bash
  cd frontend && npm run lint && npm run build
  ```
- **Security & Route Hygiene Scan:**
  ```bash
  python3 scanner_agent.py
  ```

### Environment Variables
- **Root `.env` (Render Backend):** `GEMINI_API_KEY`, optional `GEMINI_MODEL` override, `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, optional `ALLOWED_ORIGINS`.
- **Frontend `frontend/.env` (Vercel):** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_BACKEND_URL`.
