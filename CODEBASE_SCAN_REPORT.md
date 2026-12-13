# 🛡️ DayZeroAI - Automated Codebase Scan Report

## 📊 Summary Statistics

- **Total Files Scanned:** 3356
- **Total Lines of Code:** 1728749
- **Critical Findings:** 0
- **High Findings:** 0
- **Medium Findings:** 2
- **Low/Info Findings:** 0

### 🔌 Detected Backend API Routes

- `GET / -> healthcheck()`
- `GET /health -> healthcheck()`
- `GET /history -> get_history()`
- `GET /ideas -> get_ideas()`
- `GET /ideas/{idea_id} -> get_idea()`
- `POST /generate-questions -> generate_questions()`
- `POST /recalculate-scenarios -> recalculate_scenarios()`
- `POST /critic-panel -> run_critic_panel()`
- `POST /recalculate-unit-economics -> recalculate_unit_economics()`
- `POST /check-handles -> check_handles()`
- `POST /discovery-kit -> create_discovery_kit()`
- `POST /icp-chat -> icp_focus_group_chat()`
- `POST /analyze-transcript -> analyze_interview_transcript()`
- `POST /blueprint-mvp -> create_mvp_blueprint()`
- `GET /problem-feed -> get_problem_feed()`
- `POST /graveyard-match -> get_graveyard_match()`
- `GET /badge.svg -> get_validation_badge()`
- `POST /v1/validate -> public_api_validate()`
- `POST /validate-idea -> validate_idea()`

## 🔍 Detailed Findings & Recommendations

### 🟡 [MEDIUM] Security / Secrets - `README.md:46`
**Issue:** Hardcoded Supabase Project URL detected: `https://your-pr...`
**Recommendation:** Extract this sensitive configuration into environment variables (.env / VITE_*).

### 🟡 [MEDIUM] Security / Secrets - `README.md:53`
**Issue:** Hardcoded Supabase Project URL detected: `https://your-pr...`
**Recommendation:** Extract this sensitive configuration into environment variables (.env / VITE_*).
