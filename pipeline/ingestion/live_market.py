"""
DayZero AI - Live Current Market Data & Sector Intelligence Engine
Queries real-time public APIs (World Bank Sector Indicators, Hacker News Algolia, OpenAlex)
and derives transparent, non-fixed market-sizing baselines from collected observations.
"""

import re
import time
import socket
import asyncio
import logging
from datetime import datetime, timezone
from typing import Dict, List, Any, Optional, Tuple
import httpx

from pipeline.ingestion.world_bank import WorldBankIngestionAdapter

logger = logging.getLogger("live_market")
_SIGNAL_CACHE: Dict[tuple[str, str], tuple[float, Dict[str, Any]]] = {}
_SIGNAL_TTL_SECONDS = 300.0

# Sector-specific World Bank indicators mapped to startup domains
SECTOR_INDICATORS: Dict[str, List[Tuple[str, str]]] = {
    "fintech": [
        ("FX.OWN.TOTL.ZS", "Account Ownership (% of Population Ages 15+)"),
        ("NY.GDP.PCAP.CD", "GDP Per Capita (Current US$)"),
    ],
    "healthtech": [
        ("SH.XPD.CHEX.GD.ZS", "Current Health Expenditure (% of GDP)"),
        ("SH.XPD.CHEX.PC.CD", "Current Health Expenditure Per Capita (US$)"),
    ],
    "edtech": [
        ("SE.XPD.TOTL.GD.ZS", "Government Expenditure on Education (% of GDP)"),
        ("SE.TER.ENRR", "School Enrollment, Tertiary (% Gross)"),
    ],
    "agritech": [
        ("NV.AGR.TOTL.ZS", "Agriculture, Forestry, and Fishing Value Added (% of GDP)"),
        ("SL.AGR.EMPL.ZS", "Employment in Agriculture (% of Total Employment)"),
    ],
    "ecommerce_retail": [
        ("NE.TRD.GNFS.ZS", "Trade (% of GDP)"),
        ("NY.GDP.PCAP.CD", "GDP Per Capita (Current US$)"),
    ],
    "climate_energy": [
        ("EG.FEC.RNEW.ZS", "Renewable Energy Consumption (% of Total Final Energy)"),
        ("EG.USE.ELEC.KH.PC", "Electric Power Consumption (kWh Per Capita)"),
    ],
    "logistics_supply": [
        ("NE.TRD.GNFS.ZS", "Trade (% of GDP)"),
        ("NV.IND.TOTL.ZS", "Industry Value Added (% of GDP)"),
    ],
    "b2b_saas_ai": [
        ("NV.SRV.TOTL.ZS", "Services Value Added (% of GDP)"),
        ("NY.GDP.PCAP.CD", "GDP Per Capita (Current US$)"),
    ],
    "consumer_app": [
        ("NY.GDP.PCAP.CD", "GDP Per Capita (Current US$)"),
        ("SP.URB.TOTL.IN.ZS", "Urban Population (% of Total Population)"),
    ],
}

SECTOR_KEYWORDS: Dict[str, List[str]] = {
    "fintech": ["fintech", "payment", "bank", "invoice", "accounting", "tax", "credit", "loan", "upi", "lending", "payroll", "wealth", "insurance", "ledger", "finance"],
    "healthtech": ["health", "clinic", "hospital", "medical", "doctor", "patient", "diagnostic", "pharma", "telehealth", "mental", "wellness", "biotech"],
    "edtech": ["edtech", "education", "student", "school", "university", "tutor", "learning", "course", "skill", "exam", "classroom", "teacher"],
    "agritech": ["agri", "farm", "farmer", "crop", "soil", "harvest", "dairy", "livestock", "tractor", "mandi", "irrigation"],
    "climate_energy": ["climate", "solar", "energy", "ev", "electric", "battery", "carbon", "recycl", "waste", "water", "sustainability", "grid"],
    "logistics_supply": ["logistics", "freight", "supply chain", "warehouse", "fleet", "shipping", "delivery", "truck", "procurement", "export", "import"],
    "ecommerce_retail": ["ecommerce", "e-commerce", "shopify", "kirana", "retail", "store", "merchant", "marketplace", "d2c", "commerce", "coffee", "restaurant"],
    "b2b_saas_ai": ["saas", "b2b", "enterprise", "workflow", "ats", "hiring", "recruiting", "crm", "erp", "developer", "api", "devops", "compliance", "security", "automation", "ai"],
}

SECTOR_OA_ANCHORS: Dict[str, List[str]] = {
    "fintech": ["fintech", "accounting", "invoice"],
    "healthtech": ["healthcare", "clinical", "medical"],
    "edtech": ["edtech", "education", "learning"],
    "agritech": ["agriculture", "farming", "crop"],
    "ecommerce_retail": ["ecommerce", "retail", "commerce"],
    "climate_energy": ["renewable", "energy", "carbon"],
    "logistics_supply": ["logistics", "supply", "freight"],
    "b2b_saas_ai": ["software", "automation", "enterprise"],
    "consumer_app": ["consumer", "mobile", "digital"],
}

_OA_NOISE_TERMS = {
    "whatsapp", "telegram", "slack", "discord", "chrome", "mobile", "web", "email", "sms",
    "quotation", "quote", "quotes", "book", "first", "paper", "story", "note", "notes",
    "manage", "manager", "clinics", "contractors", "agencies",
}


def _build_openalex_query(
    query: str,
    sector: str = "",
    keywords: Optional[List[str]] = None,
) -> Tuple[str, List[str]]:
    """Build a sector-anchored OpenAlex query excluding ambiguous literary/channel words."""
    raw_kws = [w.strip().lower() for w in (keywords or query.split()) if len(w.strip()) >= 3]
    clean_kws = [w for w in raw_kws if w not in _OA_NOISE_TERMS]
    anchor_terms = SECTOR_OA_ANCHORS.get(sector, [])
    oa_terms: List[str] = []
    if anchor_terms:
        oa_terms.append(anchor_terms[0])
    for kw in clean_kws:
        if kw not in oa_terms:
            oa_terms.append(kw)
        if len(oa_terms) >= 3:
            break
    if not oa_terms:
        oa_terms = anchor_terms[:2] or raw_kws[:2]
    oa_query = " ".join(oa_terms[:2] if len(oa_terms) > 2 else oa_terms)
    match_terms = list(dict.fromkeys([*clean_kws[:3], *anchor_terms[:2]])) or oa_terms
    return oa_query, match_terms

STOP_WORDS = {
    "a", "an", "the", "and", "or", "for", "to", "of", "in", "on", "with", "by", "from",
    "that", "this", "is", "are", "be", "using", "based", "platform", "app", "tool", "system",
    "software", "startup", "idea", "helps", "help", "can", "into", "specifically", "focus",
    "focused", "target", "targeting", "users", "customers", "companies", "businesses", "real",
    "time", "ai", "powered", "saas", "b2b", "b2c", "provide", "provides", "built",
    "small", "large", "new", "best", "modern", "automated", "smart", "simple", "easy",
    "india", "indian", "usa", "american", "global",
}


def classify_startup_idea(startup_idea: str) -> Dict[str, Any]:
    """Classify startup idea sector, buyer model, and extract clean search keywords."""
    text_lower = startup_idea.lower()

    # Score sectors
    best_sector = "b2b_saas_ai"
    best_hits = 0
    for sector, kws in SECTOR_KEYWORDS.items():
        hits = sum(1 for kw in kws if kw in text_lower)
        if hits > best_hits:
            best_hits = hits
            best_sector = sector

    if best_hits == 0:
        # Check if clearly consumer oriented
        if any(w in text_lower for w in ["consumer", "dating", "social", "fitness", "game", "travel", "music", "creator"]):
            best_sector = "consumer_app"

    # Detect buyer model (SMB / Enterprise / Consumer) cleanly without misclassifying SMB compliance tools
    smb_cues = [
        "smb", "small", "msme", "clinic", "clinics", "agency", "agencies", "contractor",
        "contractors", "freelancer", "freelancers", "whatsapp", "kirana", "merchant",
        "shop", "restaurant", "distributor", "distributors", "startup", "team",
    ]
    enterprise_cues = [
        "enterprise", "fortune 500", "multinational", "hospital chain", "municipal",
        "facility", "facilities", "factory", "plant", "bank-grade",
    ]
    has_smb = any(w in text_lower for w in smb_cues)
    is_enterprise = any(w in text_lower for w in enterprise_cues) and not has_smb
    is_b2b = is_enterprise or has_smb or any(
        w in text_lower for w in ["b2b", "saas", "recruiter", "hr", "farmer", "vendor", "api", "business", "company", "companies", "store", "invoice", "gst", "tax"]
    )
    buyer_model = "Enterprise B2B" if is_enterprise else ("B2B / SMB" if is_b2b else "Consumer B2C")

    # Extract up to 4 meaningful domain keywords for live search APIs
    tokens = re.findall(r"[a-z]{3,}", text_lower)
    keywords: List[str] = []
    for tok in tokens:
        if tok not in STOP_WORDS and tok not in keywords:
            keywords.append(tok)
        if len(keywords) >= 4:
            break

    if not keywords:
        keywords = [best_sector.replace("_", " ")]

    return {
        "sector": best_sector,
        "buyer_model": buyer_model,
        "keywords": keywords,
        "search_query": " ".join(keywords[:3]),
    }


def select_relevant_indicators(
    citations: List[Dict[str, Any]],
    sector: str,
    max_items: int = 4,
) -> List[Dict[str, Any]]:
    """Keep only the World Bank indicators most relevant to the startup's sector & buyer readiness."""
    sector_codes = [code.lower() for code, _ in SECTOR_INDICATORS.get(sector, [])]
    priority_order = sector_codes + ["it.net.user.zs", "sp.pop.totl", "ny.gdp.mktp.kd.zg"]

    ranked: List[tuple[int, Dict[str, Any]]] = []
    for cite in citations:
        eid = str(cite.get("evidence_id", "")).lower()
        score = 99
        for idx, code in enumerate(priority_order):
            if code in eid:
                score = idx
                break
        if score < 99:
            ranked.append((score, cite))

    ranked.sort(key=lambda pair: pair[0])
    selected = [cite for _, cite in ranked[:max_items]]
    return selected if selected else citations[:max_items]


def _is_relevant_title(title: str, keywords: List[str]) -> bool:
    t_lower = (title or "").lower()
    return any(
        re.search(rf"\b{re.escape(kw)}", t_lower)
        for kw in keywords
        if len(kw) >= 3
    )


def derive_dynamic_assumptions(
    classification: Dict[str, Any],
    verified_indicators: Dict[str, Any],
    geography: str,
    user_market_size: Optional[int] = None,
    user_monthly_price: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Derive transparent, geography- and sector-calibrated market sizing and pricing
    from live World Bank macro figures (never hardcoded 100k x 499).
    User-supplied values always take precedence.
    """
    currency = "INR" if geography == "IND" else "USD"
    buyer_model = classification["buyer_model"]
    sector = classification["sector"]

    # Extract live population & internet % from collected World Bank evidence
    pop_entry = verified_indicators.get("SP.POP.TOTL", {}).get("data", {}).get(geography, {})
    net_entry = verified_indicators.get("IT.NET.USER.ZS", {}).get("data", {}).get(geography, {})
    gdp_pc_entry = verified_indicators.get("NY.GDP.PCAP.CD", {}).get("data", {}).get(geography, {})

    total_pop = float(pop_entry.get("value") or 100_000_000)
    internet_pct = float(net_entry.get("value") or 55.0)
    digital_population = total_pop * (internet_pct / 100.0)

    # Derive reachable wedge factor transparently based on buyer model & sector
    if buyer_model == "Enterprise B2B":
        # Narrow high-ACV enterprise/institutional segment
        wedge_ratio = 0.000015  # ~0.0015% of digital pop as organizations
        min_cap, max_cap = 1_500, 35_000
        default_price = 14_999.0 if currency == "INR" else 299.0
    elif buyer_model == "B2B / SMB":
        # SMB/merchant reachable digital wedge
        wedge_ratio = 0.00018
        min_cap, max_cap = 15_000, 250_000
        default_price = 1_499.0 if currency == "INR" else 49.0
        if sector in ("fintech", "healthtech", "logistics_supply"):
            default_price = 2_499.0 if currency == "INR" else 79.0
    else:
        # Consumer B2C addressable digital segment
        wedge_ratio = 0.0012
        min_cap, max_cap = 80_000, 1_500_000
        default_price = 199.0 if currency == "INR" else 12.0

    # Calibrate price gently with GDP per capita if available for non-IND
    if currency == "USD" and gdp_pc_entry.get("value"):
        gdp_pc = float(gdp_pc_entry["value"])
        if gdp_pc < 15_000:  # WLD global blend vs USA
            default_price = round(default_price * 0.65, 2)

    computed_market_size = int(max(min_cap, min(max_cap, round(digital_population * wedge_ratio, -2))))
    final_market_size = int(user_market_size) if user_market_size and user_market_size > 0 else computed_market_size
    final_price = float(user_monthly_price) if user_monthly_price and user_monthly_price > 0 else default_price

    derivation_notes = [
        f"Geography digital population: {int(digital_population):,} ({internet_pct:.1f}% online of {int(total_pop):,} total pop, World Bank {pop_entry.get('year', 'latest')})",
        f"Buyer segment model: {buyer_model} in {sector.replace('_', ' ')} (wedge multiplier {wedge_ratio:.6f})",
        f"Market size input: {'User-specified' if user_market_size else 'Model-calibrated'} = {final_market_size:,} target accounts",
        f"Monthly pricing input: {'User-specified' if user_monthly_price else 'Segment-calibrated'} = {currency} {final_price:,.2f}/mo",
    ]

    return {
        "reachable_market_size": final_market_size,
        "monthly_price": final_price,
        "currency": currency,
        "is_user_override": bool(user_market_size or user_monthly_price),
        "digital_population": int(digital_population),
        "derivation_notes": derivation_notes,
    }


async def fetch_live_sector_world_bank(
    sector: str,
    geography: str = "IND",
    ttl_days: int = 7,
) -> Dict[str, Any]:
    """Fetch sector-specific World Bank indicators concurrently (short cache + 5s live HTTP)."""
    import json
    import hashlib
    from pipeline.ingestion.world_bank import BASE_URL

    indicators = SECTOR_INDICATORS.get(sector, SECTOR_INDICATORS["b2b_saas_ai"])
    adapter = WorldBankIngestionAdapter()
    fetched_items: List[Dict[str, Any]] = []
    formatted_indicators: Dict[str, Any] = {}
    now_iso = datetime.now(timezone.utc).isoformat()
    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    async def _fetch_one(client: httpx.AsyncClient, ind_code: str, ind_label: str):
        cached = adapter._find_recent_cached_file(ind_code, geography, days=ttl_days)
        if cached:
            try:
                payload = json.loads(cached.read_text(encoding="utf-8"))
                return ind_code, ind_label, payload, "cached_recent"
            except Exception:
                pass

        url = BASE_URL.format(country=geography, indicator=ind_code)
        params = {"format": "json", "date": "2018:2026", "per_page": 100}
        try:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            payload = resp.json()
            # Persist raw response & manifest to Bronze layer
            partition_dir = adapter.raw_data_dir / f"fetched_date={today_str}"
            partition_dir.mkdir(parents=True, exist_ok=True)
            target_file = partition_dir / f"{ind_code}_{geography}.json"
            manifest_file = partition_dir / f"{ind_code}_{geography}_manifest.json"
            target_file.write_text(json.dumps(payload, indent=2), encoding="utf-8")
            manifest = {
                "source_name": "World Bank Indicators API",
                "source_url": url,
                "indicator": ind_code,
                "country": geography,
                "date_range": "2018:2026",
                "fetched_at": now_iso,
                "status_code": resp.status_code,
                "content_sha256": hashlib.sha256(resp.content).hexdigest(),
                "raw_file": str(target_file.relative_to(adapter.root_dir)),
                "pipeline_version": "0.1.0",
            }
            manifest_file.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
            return ind_code, ind_label, payload, "live_api"
        except Exception as exc:
            logger.info(f"World Bank sector fetch skipped for {ind_code}/{geography}: {exc}")
            return ind_code, ind_label, None, "unavailable"

    async with httpx.AsyncClient(timeout=2.5, headers={"User-Agent": "DayZeroAI/1.0"}) as client:
        results = await asyncio.gather(*[_fetch_one(client, c, lbl) for c, lbl in indicators])

    for ind_code, ind_label, payload, freshness in results:
        if not isinstance(payload, list) or len(payload) < 2 or not isinstance(payload[1], list):
            continue
        valid_obs = [o for o in payload[1] if o.get("value") is not None and o.get("date")]
        valid_obs.sort(key=lambda x: str(x["date"]), reverse=True)
        if not valid_obs:
            continue
        latest = valid_obs[0]
        yr = str(latest["date"])
        val = float(latest["value"])
        name = latest.get("indicator", {}).get("value") or ind_label

        formatted_indicators[ind_code] = {
            "name": name,
            "data": {geography: {"year": yr, "value": val}},
        }
        fetched_items.append({
            "evidence_id": f"wb_{ind_code}_{geography}_{yr}".lower(),
            "indicator": name,
            "value": val,
            "year": yr,
            "source": f"World Bank Indicators API ({freshness.replace('_', ' ')})",
            "url": f"https://data.worldbank.org/indicator/{ind_code}?locations={geography}",
            "fetched_at": now_iso,
        })

    return {
        "indicators": formatted_indicators,
        "evidence_items": fetched_items,
    }


async def fetch_live_market_signals(
    query: str,
    geography: str = "IND",
    sector: str = "",
    keywords: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Query live free public endpoints (Hacker News Algolia + OpenAlex + Reddit) for current market activity,
    competitor/builder momentum, and recent R&D volume matching the startup idea (5-min TTL cache).
    """
    cache_key = (query.strip().lower(), geography.upper(), sector.strip().lower())
    now_mono = time.monotonic()
    cached = _SIGNAL_CACHE.get(cache_key)
    if cached and now_mono < cached[0]:
        return cached[1]

    now_iso = datetime.now(timezone.utc).isoformat()
    kw_list = [w.strip().lower() for w in (keywords or query.split()) if len(w.strip()) >= 3]
    hn_query = " ".join(kw_list[:3]) or query
    oa_query, oa_match_terms = _build_openalex_query(query, sector=sector, keywords=kw_list)

    hn_url = "https://hn.algolia.com/api/v1/search"
    oa_url = "https://api.openalex.org/works"
    reddit_url = "https://www.reddit.com/search.json"

    signals: Dict[str, Any] = {
        "query": query,
        "fetched_at": now_iso,
        "hacker_news": {"status": "unavailable", "total_discussions": 0, "recent_stories": [], "source_url": ""},
        "openalex_research": {"status": "unavailable", "total_publications": 0, "recent_papers": [], "source_url": ""},
        "reddit": {"status": "unavailable", "total_discussions": 0, "recent_posts": [], "source_url": ""},
    }

    async with httpx.AsyncClient(timeout=2.5, headers={"User-Agent": "DayZeroAI/1.0 (market-validation-research)"}) as client:
        async def _get_hn():
            try:
                r = await client.get(hn_url, params={"query": hn_query, "tags": "story", "hitsPerPage": 5})
                r.raise_for_status()
                data = r.json()
                hits = data.get("hits", [])
                filtered_hits = [h for h in hits if _is_relevant_title(h.get("title") or "", kw_list)] or hits
                signals["hacker_news"] = {
                    "status": "live",
                    "total_discussions": int(data.get("nbHits", 0)),
                    "source_url": f"https://hn.algolia.com/?q={httpx.QueryParams({'q': hn_query})['q']}",
                    "recent_stories": [
                        {
                            "title": h.get("title") or "Untitled discussion",
                            "url": h.get("url") or f"https://news.ycombinator.com/item?id={h.get('objectID')}",
                            "points": int(h.get("points") or 0),
                            "comments": int(h.get("num_comments") or 0),
                            "date": (h.get("created_at") or "")[:10],
                        }
                        for h in filtered_hits[:3]
                    ],
                }
            except Exception as exc:
                logger.info(f"HN Algolia live fetch unavailable: {exc}")

        async def _get_oa():
            try:
                r = await client.get(
                    oa_url,
                    params={
                        "search": oa_query,
                        "filter": "publication_year:>2018",
                        "per-page": 8,
                        "sort": "relevance_score:desc",
                    },
                )
                r.raise_for_status()
                data = r.json()
                meta = data.get("meta", {})
                results = data.get("results", [])
                filtered_oa = [
                    w for w in results
                    if int(w.get("publication_year") or 0) > 2018
                    and _is_relevant_title(w.get("title") or "", oa_match_terms)
                ]
                if not filtered_oa:
                    signals["openalex_research"] = {
                        "status": "unavailable",
                        "total_publications": int(meta.get("count", 0)),
                        "source_url": f"https://openalex.org/works?search={httpx.QueryParams({'s': oa_query})['s']}",
                        "recent_papers": [],
                    }
                    return
                signals["openalex_research"] = {
                    "status": "live",
                    "total_publications": int(meta.get("count", 0)),
                    "source_url": f"https://openalex.org/works?search={httpx.QueryParams({'s': oa_query})['s']}",
                    "recent_papers": [
                        {
                            "title": w.get("title") or "Untitled publication",
                            "year": w.get("publication_year"),
                            "citations": int(w.get("cited_by_count") or 0),
                            "url": w.get("id") or "",
                        }
                        for w in filtered_oa[:3]
                    ],
                }
            except Exception as exc:
                logger.info(f"OpenAlex live fetch unavailable: {exc}")

        async def _get_reddit():
            try:
                r = await client.get(
                    reddit_url,
                    params={"q": hn_query, "sort": "relevance", "t": "year", "limit": 5},
                )
                if r.status_code != 200:
                    return
                data = r.json()
                children = data.get("data", {}).get("children", [])
                posts = []
                for child in children[:4]:
                    p = child.get("data", {})
                    title = p.get("title") or ""
                    if not _is_relevant_title(title, keywords):
                        continue
                    created_utc = p.get("created_utc")
                    dt_str = (
                        datetime.fromtimestamp(float(created_utc), tz=timezone.utc).strftime("%Y-%m-%d")
                        if created_utc
                        else ""
                    )
                    permalink = p.get("permalink") or ""
                    posts.append({
                        "title": title or "Untitled thread",
                        "subreddit": p.get("subreddit_name_prefixed") or "r/startups",
                        "score": int(p.get("score") or 0),
                        "comments": int(p.get("num_comments") or 0),
                        "url": f"https://www.reddit.com{permalink}" if permalink else "",
                        "date": dt_str,
                    })
                if posts:
                    signals["reddit"] = {
                        "status": "live",
                        "total_discussions": len(posts),
                        "source_url": f"https://www.reddit.com/search/?q={httpx.QueryParams({'q': hn_query})['q']}",
                        "recent_posts": posts[:3],
                    }
            except Exception as exc:
                logger.info(f"Reddit public search unavailable: {exc}")

        await asyncio.gather(_get_hn(), _get_oa(), _get_reddit())

    _SIGNAL_CACHE[cache_key] = (now_mono + _SIGNAL_TTL_SECONDS, signals)
    return signals


async def check_domain_and_handle_availability(name: str) -> Dict[str, Any]:
    """
    Check domain (.com, .ai, .in, .io) availability via RDAP/DNS and GitHub handle
    availability cleanly without paid registrar keys.
    """
    clean_slug = re.sub(r"[^a-z0-9-]+", "", (name or "").lower().strip()).strip("-")[:32]
    if not clean_slug:
        clean_slug = "dayzero-app"

    domains = [f"{clean_slug}.{tld}" for tld in ("com", "ai", "in", "io")]
    checked_at = datetime.now(timezone.utc).isoformat()

    async with httpx.AsyncClient(
        timeout=2.8,
        follow_redirects=True,
        headers={"User-Agent": "DayZeroAI/1.0"},
    ) as client:
        async def _check_domain(domain: str) -> Dict[str, Any]:
            try:
                resp = await client.get(f"https://rdap.org/domain/{domain}")
                if resp.status_code == 404:
                    return {"target": domain, "kind": "domain", "status": "available", "detail": "RDAP 404 (unregistered)"}
                if resp.status_code == 200:
                    return {"target": domain, "kind": "domain", "status": "taken", "detail": "RDAP active registration"}
            except Exception:
                pass

            # Lightweight DNS fallback if RDAP rate-limits or TLD lacks RDAP redirect
            try:
                await asyncio.to_thread(socket.getaddrinfo, domain, None)
                return {"target": domain, "kind": "domain", "status": "taken", "detail": "DNS A/AAAA record resolved"}
            except socket.gaierror:
                return {"target": domain, "kind": "domain", "status": "unknown", "detail": "No DNS record; verify registrar"}
            except Exception:
                return {"target": domain, "kind": "domain", "status": "unknown", "detail": "Check timed out"}

        async def _check_github() -> Dict[str, Any]:
            url = f"https://api.github.com/users/{clean_slug}"
            try:
                resp = await client.get(url)
                if resp.status_code == 404:
                    return {"target": f"github.com/{clean_slug}", "kind": "handle", "status": "available", "detail": "Handle not claimed"}
                if resp.status_code == 200:
                    return {"target": f"github.com/{clean_slug}", "kind": "handle", "status": "taken", "detail": "Active GitHub account/org"}
                return {"target": f"github.com/{clean_slug}", "kind": "handle", "status": "unknown", "detail": f"HTTP {resp.status_code}"}
            except Exception:
                return {"target": f"github.com/{clean_slug}", "kind": "handle", "status": "unknown", "detail": "Check timed out"}

        checks = await asyncio.gather(
            *[_check_domain(d) for d in domains],
            _check_github(),
        )

    return {
        "slug": clean_slug,
        "checked_at": checked_at,
        "checks": checks,
    }
