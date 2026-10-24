import React from 'react';
import { ShieldCheck, Database, Calculator, ExternalLink, Info, CheckCircle2 } from 'lucide-react';

export interface EvidenceCitation {
  evidence_id: string;
  indicator: string;
  value: number;
  year: string;
  source: string;
  url: string;
}

export interface DeterministicScenario {
  tier: string;
  conversion_rate_percent: number;
  assumed_paying_customers_y1: number;
  monthly_price: number;
  currency: string;
  projected_revenue: {
    "Year 1": number;
    "Year 2": number;
    "Year 3": number;
  };
  assumptions: string[];
}

export interface EvidencePackage {
  startup_idea: string;
  geography: string;
  evidence_sources: Array<{ source_name: string; url: string; license: string; coverage: string }>;
  verified_indicators: Record<string, { name: string; data: Record<string, { year: string; value: number }> }>;
  evidence_citations: EvidenceCitation[];
  deterministic_revenue_scenarios: DeterministicScenario[];
}

interface EvidencePanelProps {
  evidencePackage?: EvidencePackage;
}

export const EvidencePanel: React.FC<EvidencePanelProps> = ({ evidencePackage }) => {
  if (!evidencePackage) {
    return null;
  }

  const { geography, evidence_citations, deterministic_revenue_scenarios, evidence_sources } = evidencePackage;

  return (
    <div className="space-y-8 mt-10">
      {/* Evidence & Provenance Header */}
      <div className="glass-card p-6 md:p-8 rounded-3xl border-t-cyan-500/50 shadow-xl bg-slate-900/80">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white tracking-wide">
                Evidence Provenance & Verification Layer
              </h3>
              <p className="text-sm text-slate-400">
                Grounding Region: <span className="text-cyan-300 font-semibold">{geography === 'IND' ? '🇮🇳 India' : geography}</span> • Verified Public Data Lake
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <CheckCircle2 className="w-3.5 h-3.5" /> 100% Deterministic Grounding
            </span>
          </div>
        </div>

        {/* Evidence Classification Badges Legend */}
        <div className="mt-6 pt-2">
          <h4 className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-3 flex items-center gap-2">
            <Info className="w-4 h-4 text-cyan-400" /> Evidence Classification Standard
          </h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-500/30 text-emerald-200">
              <span className="font-bold block text-emerald-400 mb-1">[Observed Evidence]</span>
              Verified data from official APIs/census without model extrapolation.
            </div>
            <div className="p-3 rounded-xl bg-cyan-950/30 border border-cyan-500/30 text-cyan-200">
              <span className="font-bold block text-cyan-400 mb-1">[Calculated Metric]</span>
              Deterministic arithmetic executed in Python code.
            </div>
            <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 text-amber-200">
              <span className="font-bold block text-amber-400 mb-1">[Assumption]</span>
              Explicit pricing, conversion, or target audience inputs.
            </div>
            <div className="p-3 rounded-xl bg-purple-950/30 border border-purple-500/30 text-purple-200">
              <span className="font-bold block text-purple-400 mb-1">[AI Interpretation]</span>
              Strategic insights and qualitative synthesis by Gemini.
            </div>
          </div>
        </div>

        {/* Verified Public Indicators Cards */}
        {evidence_citations && evidence_citations.length > 0 && (
          <div className="mt-8">
            <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wider mb-4 flex items-center gap-2">
              <Database className="w-4 h-4 text-cyan-400" /> Grounded Macro Indicators ({geography})
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {evidence_citations.map((cite) => (
                <div key={cite.evidence_id} className="p-4 rounded-2xl bg-slate-950/60 border border-white/10 hover:border-cyan-500/40 transition-colors">
                  <div className="text-xs text-slate-400 mb-1 truncate" title={cite.indicator}>
                    {cite.indicator}
                  </div>
                  <div className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white to-slate-200 mb-2">
                    {typeof cite.value === 'number'
                      ? (cite.value > 1000000 ? `${(cite.value / 10000000).toFixed(2)} Cr` : cite.value.toLocaleString())
                      : cite.value}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-white/5">
                    <span>Year: {cite.year}</span>
                    <a
                      href={cite.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cyan-400 hover:text-cyan-300 flex items-center gap-1 font-medium"
                    >
                      {cite.source.split(' ')[0]} <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Deterministic Revenue Scenarios Table */}
        {deterministic_revenue_scenarios && deterministic_revenue_scenarios.length > 0 && (
          <div className="mt-8">
            <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wider mb-4 flex items-center gap-2">
              <Calculator className="w-4 h-4 text-cyan-400" /> Deterministic Revenue Scenarios (Python Calculation)
            </h4>
            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-950/60">
              <table className="w-full text-left text-sm text-slate-300">
                <thead className="bg-slate-900/80 text-xs uppercase font-bold text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="px-5 py-4">Scenario Tier</th>
                    <th className="px-5 py-4">Assumed Conv. Rate</th>
                    <th className="px-5 py-4">Year 1 Paying Customers</th>
                    <th className="px-5 py-4">Year 1 Revenue</th>
                    <th className="px-5 py-4">Year 2 Revenue</th>
                    <th className="px-5 py-4">Year 3 Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {deterministic_revenue_scenarios.map((sc, idx) => (
                    <tr key={idx} className="hover:bg-white/5 transition-colors">
                      <td className="px-5 py-4 font-semibold text-white flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${idx === 0 ? 'bg-amber-400' : idx === 1 ? 'bg-cyan-400' : 'bg-emerald-400'}`} />
                        {sc.tier}
                      </td>
                      <td className="px-5 py-4">{sc.conversion_rate_percent}%</td>
                      <td className="px-5 py-4 font-mono">{sc.assumed_paying_customers_y1.toLocaleString()}</td>
                      <td className="px-5 py-4 font-bold text-cyan-300">
                        {sc.currency} {sc.projected_revenue['Year 1'].toLocaleString()}
                      </td>
                      <td className="px-5 py-4 text-slate-300">
                        {sc.currency} {sc.projected_revenue['Year 2'].toLocaleString()}
                      </td>
                      <td className="px-5 py-4 text-slate-300">
                        {sc.currency} {sc.projected_revenue['Year 3'].toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-400 mt-3 italic">
              * Calculations are mathematically computed from stated assumptions (500-3,000 paying users at {deterministic_revenue_scenarios[0]?.currency} {deterministic_revenue_scenarios[0]?.monthly_price}/mo). Not guaranteed sales forecasts.
            </p>
          </div>
        )}

        {/* Data Provenance Footer */}
        {evidence_sources && evidence_sources.length > 0 && (
          <div className="mt-6 pt-4 border-t border-white/5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-300">Primary Evidence Sources:</span>
              {evidence_sources.map((s, idx) => (
                <a
                  key={idx}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-400 hover:underline flex items-center gap-1"
                >
                  {s.source_name} ({s.coverage}) <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
            <div>License: CC-BY 4.0 Public Market Data</div>
          </div>
        )}
      </div>
    </div>
  );
};
