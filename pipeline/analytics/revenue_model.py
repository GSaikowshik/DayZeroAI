"""
DayZero AI - Deterministic Revenue Modeling, Bottom-Up TAM/SAM/SOM & SaaS Unit Economics Engine
Calculates explicit scenario-based projections and unit economics in Python.
"Gemini must explain evidence, not invent evidence."
"""

from typing import Dict, Any, Optional


class DeterministicRevenueEngine:
    @staticmethod
    def calculate_scenarios(
        reachable_market_size: int = 100_000,
        monthly_price_inr: float = 499.0,
        currency: str = "INR",
        low_conv: float = 0.005,
        base_conv: float = 0.015,
        high_conv: float = 0.030,
    ) -> Dict[str, Any]:
        """
        Calculates Low, Base, and High scenarios with transparent assumptions:
        - Low: Conservative conversion rate (default 0.5%)
        - Base: Moderate conversion rate (default 1.5%)
        - High: Optimistic conversion rate (default 3.0%)
        """
        scenarios_config = [
            {"tier": "Low (Conservative)", "conversion_rate": low_conv, "growth_y2": 1.25, "growth_y3": 1.40},
            {"tier": "Base (Target)", "conversion_rate": base_conv, "growth_y2": 1.50, "growth_y3": 1.80},
            {"tier": "High (Aggressive)", "conversion_rate": high_conv, "growth_y2": 1.80, "growth_y3": 2.20},
        ]

        results = []
        for sc in scenarios_config:
            paying_users_y1 = int(reachable_market_size * sc["conversion_rate"])
            annual_rev_y1 = int(paying_users_y1 * monthly_price_inr * 12)
            annual_rev_y2 = int(annual_rev_y1 * sc["growth_y2"])
            annual_rev_y3 = int(annual_rev_y2 * sc["growth_y3"])

            results.append({
                "tier": sc["tier"],
                "conversion_rate_percent": round(sc["conversion_rate"] * 100, 2),
                "assumed_paying_customers_y1": paying_users_y1,
                "monthly_price": monthly_price_inr,
                "currency": currency,
                "projected_revenue": {
                    "Year 1": annual_rev_y1,
                    "Year 2": annual_rev_y2,
                    "Year 3": annual_rev_y3,
                },
                "assumptions": [
                    f"Reachable market base: {reachable_market_size:,} target users/businesses",
                    f"Conversion rate: {sc['conversion_rate']*100:.1f}%",
                    f"Pricing: {currency} {monthly_price_inr:,.2f} per month",
                    "Excludes payment gateway fees, taxes, and customer churn",
                ]
            })

        base_scenario = results[1]
        chart_projections = [
            {"year": "Year 1", "revenue": base_scenario["projected_revenue"]["Year 1"]},
            {"year": "Year 2", "revenue": base_scenario["projected_revenue"]["Year 2"]},
            {"year": "Year 3", "revenue": base_scenario["projected_revenue"]["Year 3"]},
        ]

        return {
            "currency": currency,
            "inputs": {
                "reachable_market_size": reachable_market_size,
                "monthly_price": monthly_price_inr,
            },
            "scenarios": results,
            "chart_revenue_projection": chart_projections,
        }

    @staticmethod
    def default_economics_inputs(
        monthly_price: float,
        currency: str = "INR",
        buyer_model: str = "B2B / SMB",
    ) -> Dict[str, float]:
        """Calibrate sensible initial CAC, monthly churn, and AI/API COGS defaults."""
        if "Enterprise" in buyer_model:
            cac = max(monthly_price * 2.5, 25_000.0 if currency == "INR" else 900.0)
            churn_pct = 2.0
            api_cost = round(monthly_price * 0.12, 2)
        elif "Consumer" in buyer_model:
            cac = max(monthly_price * 1.8, 450.0 if currency == "INR" else 18.0)
            churn_pct = 7.5
            api_cost = round(monthly_price * 0.15, 2)
        else:
            cac = max(monthly_price * 2.2, 4_500.0 if currency == "INR" else 140.0)
            churn_pct = 3.8
            api_cost = round(monthly_price * 0.10, 2)

        return {
            "cac": round(cac, 2),
            "monthly_churn_pct": churn_pct,
            "api_cost_per_user_month": api_cost,
        }

    @staticmethod
    def calculate_unit_economics(
        reachable_market_size: int,
        monthly_price: float,
        currency: str = "INR",
        cac: Optional[float] = None,
        monthly_churn_pct: Optional[float] = None,
        api_cost_per_user_month: Optional[float] = None,
        base_conv_pct: float = 1.5,
        buyer_model: str = "B2B / SMB",
    ) -> Dict[str, Any]:
        """
        Compute transparent bottom-up TAM/SAM/SOM, SaaS LTV:CAC, gross margin,
        CAC payback months, pricing recommendation, and Bootstrap vs VC fit.
        """
        defaults = DeterministicRevenueEngine.default_economics_inputs(
            monthly_price=monthly_price,
            currency=currency,
            buyer_model=buyer_model,
        )
        eff_cac = float(cac) if cac is not None and cac >= 0 else defaults["cac"]
        eff_churn = float(monthly_churn_pct) if monthly_churn_pct is not None and monthly_churn_pct > 0 else defaults["monthly_churn_pct"]
        eff_api_cost = float(api_cost_per_user_month) if api_cost_per_user_month is not None and api_cost_per_user_month >= 0 else defaults["api_cost_per_user_month"]
        eff_conv = max(0.05, min(50.0, float(base_conv_pct)))

        # Bottom-Up TAM / SAM / SOM arithmetic
        sam_accounts = max(100, int(reachable_market_size))
        tam_accounts = sam_accounts * 5
        som_accounts = max(1, int(round(sam_accounts * (eff_conv / 100.0))))

        acv = monthly_price * 12.0
        tam_value = int(round(tam_accounts * acv))
        sam_value = int(round(sam_accounts * acv))
        som_value = int(round(som_accounts * acv))

        # Unit economics math
        gross_profit_month = monthly_price - eff_api_cost
        gross_margin_pct = round(
            max(0.0, (gross_profit_month / max(0.01, monthly_price)) * 100.0),
            1,
        )
        avg_lifetime_months = round(100.0 / max(0.1, eff_churn), 1)
        ltv = round(max(0.0, gross_profit_month * avg_lifetime_months), 2)
        ltv_cac_ratio = round(ltv / max(1.0, eff_cac), 2) if eff_cac > 0 else round(ltv, 2)
        cac_payback_months = (
            round(eff_cac / gross_profit_month, 1)
            if gross_profit_month > 0
            else 999.0
        )

        # Pricing strategy recommender
        if gross_margin_pct < 55.0:
            pricing_model = "Base Platform Fee + Metered Usage"
            pricing_rationale = (
                f"API/compute COGS consume {100.0 - gross_margin_pct:.1f}% of revenue; pure flat-rate pricing "
                "risks negative margins on power users. Meter heavy AI runs above included quotas."
            )
        elif "Enterprise" in buyer_model:
            pricing_model = "Annual Tiered Contract + Implementation Seat Floor"
            pricing_rationale = (
                f"With {gross_margin_pct:.1f}% gross margin and {currency} {eff_cac:,.0f} CAC, annual upfront "
                "contracts compress CAC payback and lock in multi-seat expansion."
            )
        elif "Consumer" in buyer_model:
            pricing_model = "Freemium Entry + Monthly/Annual Pro Upgrade"
            pricing_rationale = (
                f"Lower ARPU ({currency} {monthly_price:,.0f}/mo) requires low-CAC organic loops; use a free wedge "
                "to qualify users into a capped-cost Pro subscription."
            )
        else:
            pricing_model = "Tiered Workflow SaaS (Starter / Growth / Team)"
            pricing_rationale = (
                f"Strong {gross_margin_pct:.1f}% software margin supports predictable per-workspace subscriptions "
                "with higher-tier audit and team-seat expansion."
            )

        # Bootstrap vs VC Funding Readiness Check
        # Convert SOM value approximately to USD scale for venture-scale ceiling heuristic
        som_usd_approx = (som_value / 84.0) if currency == "INR" else float(som_value)
        tam_usd_approx = (tam_value / 84.0) if currency == "INR" else float(tam_value)

        vc_score = 40
        bootstrap_score = 45

        if tam_usd_approx >= 500_000_000:
            vc_score += 25
        elif tam_usd_approx >= 100_000_000:
            vc_score += 15
        else:
            bootstrap_score += 20

        if ltv_cac_ratio >= 3.0:
            vc_score += 15
            bootstrap_score += 20
        elif ltv_cac_ratio >= 1.5:
            bootstrap_score += 10

        if cac_payback_months <= 6.0:
            bootstrap_score += 20
            vc_score += 10
        elif cac_payback_months <= 12.0:
            vc_score += 15
            bootstrap_score += 5
        else:
            vc_score -= 10
            bootstrap_score -= 15

        if gross_margin_pct >= 75.0:
            vc_score += 10
            bootstrap_score += 10
        elif gross_margin_pct < 50.0:
            vc_score -= 10
            bootstrap_score -= 15

        vc_score = max(10, min(95, vc_score))
        bootstrap_score = max(10, min(95, bootstrap_score))

        if gross_margin_pct < 45.0 or ltv_cac_ratio < 1.2:
            funding_verdict = "Re-tune Unit Economics First"
            funding_reason = (
                f"LTV:CAC ({ltv_cac_ratio:.2f}x) or gross margin ({gross_margin_pct:.1f}%) is too tight today; "
                "raise ARPU or reduce API COGS/CAC before scaling acquisition."
            )
        elif vc_score > bootstrap_score and som_usd_approx >= 2_500_000:
            funding_verdict = "Venture-Backable Trajectory"
            funding_reason = (
                f"Large bottom-up market ceiling (TAM ~{currency} {tam_value:,}) and healthy {ltv_cac_ratio:.1f}x LTV:CAC "
                "can absorb upfront GTM investment if net retention scales."
            )
        else:
            funding_verdict = "Bootstrap / Capital-Efficient Micro-SaaS"
            funding_reason = (
                f"Fast {cac_payback_months:.1f}-month CAC payback and {gross_margin_pct:.1f}% gross margin favor "
                "reaching profitability early without diluting equity."
            )

        return {
            "currency": currency,
            "inputs": {
                "reachable_market_size": sam_accounts,
                "monthly_price": round(monthly_price, 2),
                "cac": round(eff_cac, 2),
                "monthly_churn_pct": round(eff_churn, 2),
                "api_cost_per_user_month": round(eff_api_cost, 2),
                "base_conv_pct": round(eff_conv, 2),
                "buyer_model": buyer_model,
            },
            "tam_sam_som": {
                "tam_accounts": tam_accounts,
                "sam_accounts": sam_accounts,
                "som_accounts": som_accounts,
                "tam_annual_value": tam_value,
                "sam_annual_value": sam_value,
                "som_annual_value": som_value,
                "methodology": (
                    f"Bottom-up: SAM ({sam_accounts:,} calibrated accounts) x {currency} {monthly_price:,.0f} x 12 mos; "
                    f"SOM = {eff_conv:.2f}% initial wedge ({som_accounts:,} accounts); TAM = 5x broad category universe."
                ),
            },
            "unit_economics": {
                "arpu_monthly": round(monthly_price, 2),
                "gross_margin_pct": gross_margin_pct,
                "gross_profit_per_user_month": round(gross_profit_month, 2),
                "avg_lifetime_months": avg_lifetime_months,
                "ltv": ltv,
                "cac": round(eff_cac, 2),
                "ltv_cac_ratio": ltv_cac_ratio,
                "cac_payback_months": cac_payback_months,
            },
            "pricing_recommendation": {
                "recommended_model": pricing_model,
                "rationale": pricing_rationale,
            },
            "funding_readiness": {
                "verdict": funding_verdict,
                "bootstrap_score": bootstrap_score,
                "vc_score": vc_score,
                "rationale": funding_reason,
            },
        }


if __name__ == "__main__":
    calc = DeterministicRevenueEngine.calculate_scenarios()
    print("Deterministic Revenue Engine Output:")
    for sc in calc["scenarios"]:
        print(f"[{sc['tier']}] Year 1: {calc['currency']} {sc['projected_revenue']['Year 1']:,}")
    ue = DeterministicRevenueEngine.calculate_unit_economics(15000, 1499.0, "INR")
    print("Unit Economics Sample:", ue["unit_economics"], ue["funding_readiness"]["verdict"])
