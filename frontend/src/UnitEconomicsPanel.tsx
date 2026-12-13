import React, { useState } from 'react';
import { Calculator, RefreshCw, Compass, Layers } from 'lucide-react';
import { formatMoney } from './formatters';
import type { EvidencePackage } from './EvidencePanel';

export interface UnitEconomicsData {
  currency: string;
  inputs: {
    reachable_market_size: number;
    monthly_price: number;
    cac: number;
    monthly_churn_pct: number;
    api_cost_per_user_month: number;
    base_conv_pct: number;
    buyer_model: string;
  };
  tam_sam_som: {
    tam_accounts: number;
    sam_accounts: number;
    som_accounts: number;
    tam_annual_value: number;
    sam_annual_value: number;
    som_annual_value: number;
    methodology: string;
  };
  unit_economics: {
    arpu_monthly: number;
    gross_margin_pct: number;
    gross_profit_per_user_month: number;
    avg_lifetime_months: number;
    ltv: number;
    cac: number;
    ltv_cac_ratio: number;
    cac_payback_months: number;
  };
  pricing_recommendation: {
    recommended_model: string;
    rationale: string;
  };
  funding_readiness: {
    verdict: string;
    bootstrap_score: number;
    vc_score: number;
    rationale: string;
  };
}

interface UnitEconomicsPanelProps {
  evidencePackage?: EvidencePackage & { unit_economics?: UnitEconomicsData };
  backendUrl: string;
}

export const UnitEconomicsPanel: React.FC<UnitEconomicsPanelProps> = ({
  evidencePackage,
  backendUrl,
}) => {
  const initialUE = evidencePackage?.unit_economics;
  const fallbackCurrency =
    evidencePackage?.sizing_inputs?.currency ||
    (evidencePackage?.geography === 'USA' ? 'USD' : 'INR');
  const fallbackSize = evidencePackage?.sizing_inputs?.reachable_market_size ?? 15000;
  const fallbackPrice = evidencePackage?.sizing_inputs?.monthly_price ?? 1499;
  const fallbackBuyer = evidencePackage?.idea_classification?.buyer_model || 'B2B / SMB';

  const [ue, setUe] = useState<UnitEconomicsData | undefined>(initialUE);
  const [samSize, setSamSize] = useState<number>(initialUE?.inputs.reachable_market_size ?? fallbackSize);
  const [monthlyPrice, setMonthlyPrice] = useState<number>(initialUE?.inputs.monthly_price ?? fallbackPrice);
  const [cac, setCac] = useState<number>(
    initialUE?.inputs.cac ?? (fallbackCurrency === 'INR' ? 4500 : 140)
  );
  const [churnPct, setChurnPct] = useState<number>(initialUE?.inputs.monthly_churn_pct ?? 3.8);
  const [apiCost, setApiCost] = useState<number>(
    initialUE?.inputs.api_cost_per_user_month ?? Math.round(fallbackPrice * 0.1)
  );
  const [convPct, setConvPct] = useState<number>(initialUE?.inputs.base_conv_pct ?? 1.5);
  const [loading, setLoading] = useState(false);
  const [ueError, setUeError] = useState<string | null>(null);

  const currency = ue?.currency || fallbackCurrency;

  const handleCompute = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    setUeError(null);
    try {
      const safeSam = Number.isFinite(samSize) && samSize >= 100 ? Math.round(samSize) : 100;
      const safePrice = Number.isFinite(monthlyPrice) && monthlyPrice >= 1 ? Number(monthlyPrice) : 1;
      const safeCac = Number.isFinite(cac) && cac >= 0 ? Number(cac) : 0;
      const safeChurn = Number.isFinite(churnPct) ? Math.max(0.2, Math.min(40, Number(churnPct))) : 3.8;
      const safeApi = Number.isFinite(apiCost) && apiCost >= 0 ? Number(apiCost) : 0;
      const safeConv = Number.isFinite(convPct) ? Math.max(0.1, Math.min(25, Number(convPct))) : 1.5;

      const resp = await fetch(`${backendUrl}/recalculate-unit-economics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reachable_market_size: safeSam,
          monthly_price: safePrice,
          currency,
          cac: safeCac,
          monthly_churn_pct: safeChurn,
          api_cost_per_user_month: safeApi,
          base_conv_pct: safeConv,
          buyer_model: fallbackBuyer,
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => null);
        throw new Error(err?.detail || 'Unit economics update failed.');
      }
      const data: UnitEconomicsData = await resp.json();
      setUe(data);
    } catch (err: unknown) {
      const eObj = err as { message?: string };
      setUeError(eObj?.message || 'Unable to compute unit economics right now.');
    } finally {
      setLoading(false);
    }
  };

  if (!ue) {
    return (
      <section className="dz-sheet p-6 md:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="dz-mono text-[12px] text-[#1a4be0] font-medium">
            MARKET SIZE &amp; PROFITABILITY CHECK
          </span>
          <h3 className="text-lg font-medium text-[#111111]">
            Profitability Calculator &amp; Market Size Breakdown
          </h3>
          <p className="text-sm text-[#6b6b6b]">
            Check how much you earn per customer vs. what it costs to win them, and see if self-funding or raising money fits better.
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleCompute()}
          disabled={loading}
          className="dz-btn-primary shrink-0"
        >
          <Calculator className="w-4 h-4" />
          {loading ? 'Calculating...' : 'Load Unit Economics'}
        </button>
      </section>
    );
  }

  const ratioHealthy = ue.unit_economics.ltv_cac_ratio >= 3.0;

  return (
    <section className="dz-sheet p-6 md:p-8 space-y-7">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-black/10">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Calculator className="w-4 h-4 text-[#1a4be0]" />
            <span className="dz-mono text-[12px] font-medium text-[#1a4be0]">
              PROFITABILITY &amp; MARKET SIZE · {currency}
            </span>
          </div>
          <h3 className="text-xl font-medium text-[#111111]">
            Market size breakdown &amp; customer profit math
          </h3>
        </div>
        <span className="dz-mono text-[12px] text-[#6b6b6b]">
          Buyer model: {ue.inputs.buyer_model}
        </span>
      </div>

      {/* Interactive Sandbox Inputs */}
      <form
        onSubmit={handleCompute}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 p-4 rounded-lg bg-[#f4f4f4] border border-black/10 items-end"
      >
        <div>
          <label htmlFor="ue-sam" className="block text-[12px] font-medium text-[#111111] mb-1">
            Target buyers
          </label>
          <input
            id="ue-sam"
            type="number"
            min={100}
            step={500}
            value={samSize}
            onChange={(e) => setSamSize(Number(e.target.value))}
            className="dz-input dz-mono w-full px-2.5 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="ue-price" className="block text-[12px] font-medium text-[#111111] mb-1">
            Price/mo ({currency})
          </label>
          <input
            id="ue-price"
            type="number"
            min={1}
            step={50}
            value={monthlyPrice}
            onChange={(e) => setMonthlyPrice(Number(e.target.value))}
            className="dz-input dz-mono w-full px-2.5 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="ue-cac" className="block text-[12px] font-medium text-[#111111] mb-1">
            Cost to win 1 user
          </label>
          <input
            id="ue-cac"
            type="number"
            min={0}
            step={100}
            value={cac}
            onChange={(e) => setCac(Number(e.target.value))}
            className="dz-input dz-mono w-full px-2.5 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="ue-churn" className="block text-[12px] font-medium text-[#111111] mb-1">
            Monthly drop-off %
          </label>
          <input
            id="ue-churn"
            type="number"
            min={0.2}
            max={40}
            step={0.2}
            value={churnPct}
            onChange={(e) => setChurnPct(Number(e.target.value))}
            className="dz-input dz-mono w-full px-2.5 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="ue-api" className="block text-[12px] font-medium text-[#111111] mb-1">
            Tech cost / user
          </label>
          <input
            id="ue-api"
            type="number"
            min={0}
            step={10}
            value={apiCost}
            onChange={(e) => setApiCost(Number(e.target.value))}
            className="dz-input dz-mono w-full px-2.5 py-2 text-sm"
          />
        </div>
        <div>
          <label htmlFor="ue-conv" className="block text-[12px] font-medium text-[#111111] mb-1">
            Year-1 share (%)
          </label>
          <input
            id="ue-conv"
            type="number"
            min={0.1}
            max={25}
            step={0.1}
            value={convPct}
            onChange={(e) => setConvPct(Number(e.target.value))}
            className="dz-input dz-mono w-full px-2.5 py-2 text-sm"
          />
        </div>
        <button type="submit" disabled={loading} className="dz-btn-primary w-full justify-center text-sm h-10">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Updating' : 'Update'}
        </button>
      </form>
      {ueError && <p className="text-xs text-red-700">{ueError}</p>}

      {/* Core Unit Economics Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="p-4 rounded-lg bg-white border border-black/12">
          <div className="text-[12px] text-[#6b6b6b]">Value vs. ad cost</div>
          <div className={`dz-mono text-2xl font-medium mt-1 ${ratioHealthy ? 'text-[#1a4be0]' : 'text-[#111111]'}`}>
            {ue.unit_economics.ltv_cac_ratio.toFixed(2)}x
          </div>
          <div className="text-[11px] text-[#6b6b6b] mt-1">Healthy target &ge; 3.0x</div>
        </div>
        <div className="p-4 rounded-lg bg-white border border-black/12">
          <div className="text-[12px] text-[#6b6b6b]">Profit margin</div>
          <div className="dz-mono text-2xl font-medium text-[#111111] mt-1">
            {ue.unit_economics.gross_margin_pct.toFixed(1)}%
          </div>
          <div className="text-[11px] text-[#6b6b6b] mt-1">After AI &amp; server cost</div>
        </div>
        <div className="p-4 rounded-lg bg-white border border-black/12">
          <div className="text-[12px] text-[#6b6b6b]">Time to break even</div>
          <div className="dz-mono text-2xl font-medium text-[#111111] mt-1">
            {ue.unit_economics.cac_payback_months} mo
          </div>
          <div className="text-[11px] text-[#6b6b6b] mt-1">Months to earn back cost</div>
        </div>
        <div className="p-4 rounded-lg bg-white border border-black/12">
          <div className="text-[12px] text-[#6b6b6b]">Lifetime earnings / user</div>
          <div className="dz-mono text-2xl font-medium text-[#1a4be0] mt-1">
            {formatMoney(ue.unit_economics.ltv, currency)}
          </div>
          <div className="text-[11px] text-[#6b6b6b] mt-1">
            Stays ~{ue.unit_economics.avg_lifetime_months} months
          </div>
        </div>
        <div className="p-4 rounded-lg bg-white border border-black/12 col-span-2 lg:col-span-1">
          <div className="text-[12px] text-[#6b6b6b]">Profit kept / user</div>
          <div className="dz-mono text-2xl font-medium text-[#111111] mt-1">
            {formatMoney(ue.unit_economics.gross_profit_per_user_month, currency)}
          </div>
          <div className="text-[11px] text-[#6b6b6b] mt-1">Each active month</div>
        </div>
      </div>

      {/* Market Size Breakdown */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#1a4be0]" />
          <h4 className="text-sm font-medium text-[#111111]">How big is this market?</h4>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-1">
            <div className="dz-mono text-[11px] text-[#6b6b6b]">TOTAL MARKET (EVERYONE)</div>
            <div className="dz-mono text-xl font-medium text-[#111111]">
              {formatMoney(ue.tam_sam_som.tam_annual_value, currency)} / yr
            </div>
            <div className="text-xs text-[#6b6b6b]">
              {ue.tam_sam_som.tam_accounts.toLocaleString()} total businesses/users
            </div>
          </div>
          <div className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-1">
            <div className="dz-mono text-[11px] text-[#111111]">REACHABLE BUYERS (ONLINE)</div>
            <div className="dz-mono text-xl font-medium text-[#111111]">
              {formatMoney(ue.tam_sam_som.sam_annual_value, currency)} / yr
            </div>
            <div className="text-xs text-[#6b6b6b]">
              {ue.tam_sam_som.sam_accounts.toLocaleString()} realistic digital buyers
            </div>
          </div>
          <div className="p-4 rounded-lg bg-white border border-[#1a4be0]/30 space-y-1">
            <div className="dz-mono text-[11px] text-[#1a4be0]">YEAR-1 GOAL ({ue.inputs.base_conv_pct}% SHARE)</div>
            <div className="dz-mono text-xl font-medium text-[#1a4be0]">
              {formatMoney(ue.tam_sam_som.som_annual_value, currency)} / yr
            </div>
            <div className="text-xs text-[#6b6b6b]">
              {ue.tam_sam_som.som_accounts.toLocaleString()} paying customers
            </div>
          </div>
        </div>
        <p className="text-[12px] text-[#6b6b6b]">{ue.tam_sam_som.methodology}</p>
      </div>

      {/* Pricing Strategy & Bootstrap vs VC Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-2">
          <div className="dz-mono text-[11px] text-[#1a4be0] font-medium">
            HOW TO PRICE THIS PRODUCT
          </div>
          <div className="text-base font-medium text-[#111111]">
            {ue.pricing_recommendation.recommended_model}
          </div>
          <p className="text-[13px] text-[#262626] leading-relaxed">
            {ue.pricing_recommendation.rationale}
          </p>
        </div>

        <div className="p-5 rounded-lg bg-[#111111] text-white space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-white" />
              <span className="dz-mono text-[11px] text-[#a3a3a3]">
                SELF-FUNDED VS. INVESTOR PATH
              </span>
            </div>
            <span className="dz-mono text-[11px] px-2 py-0.5 rounded bg-white/10 text-white">
              {ue.funding_readiness.verdict}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[#a3a3a3]">Self-funded fit</span>
                <span className="dz-mono text-white">{ue.funding_readiness.bootstrap_score}/100</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-white rounded-full"
                  style={{ width: `${ue.funding_readiness.bootstrap_score}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-[#a3a3a3]">Investor-backed fit</span>
                <span className="dz-mono text-[#60a5fa]">{ue.funding_readiness.vc_score}/100</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-[#1a4be0] rounded-full"
                  style={{ width: `${ue.funding_readiness.vc_score}%` }}
                />
              </div>
            </div>
          </div>

          <p className="text-[13px] text-[#d4d4d4] leading-relaxed">
            {ue.funding_readiness.rationale}
          </p>
        </div>
      </div>
    </section>
  );
};
