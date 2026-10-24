"""
DayZero AI - Deterministic Revenue Modeling & Market Sizing Engine
Calculates explicit scenario-based projections in Python per Blueprint Section 13.
"Gemini must explain evidence, not invent evidence."
"""

from typing import Dict, List, Any, Optional

class DeterministicRevenueEngine:
    @staticmethod
    def calculate_scenarios(
        reachable_market_size: int = 100_000,
        monthly_price_inr: float = 499.0,
        currency: str = "INR"
    ) -> Dict[str, Any]:
        """
        Calculates Low, Base, and High scenarios with transparent assumptions:
        - Low: Conservative 0.5% conversion rate
        - Base: Moderate 1.5% conversion rate
        - High: Optimistic 3.0% conversion rate
        """
        scenarios_config = [
            {"tier": "Low (Conservative)", "conversion_rate": 0.005, "growth_y2": 1.25, "growth_y3": 1.40},
            {"tier": "Base (Target)", "conversion_rate": 0.015, "growth_y2": 1.50, "growth_y3": 1.80},
            {"tier": "High (Aggressive)", "conversion_rate": 0.030, "growth_y2": 1.80, "growth_y3": 2.20},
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

        # Chart-ready projection based on the Base scenario for existing frontend charts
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
            "chart_revenue_projection": chart_projections
        }

if __name__ == "__main__":
    calc = DeterministicRevenueEngine.calculate_scenarios()
    print("Deterministic Revenue Engine Output:")
    for sc in calc["scenarios"]:
        print(f"[{sc['tier']}] Year 1: {calc['currency']} {sc['projected_revenue']['Year 1']:,}")
