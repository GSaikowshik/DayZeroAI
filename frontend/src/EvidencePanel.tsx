import React, { useState } from 'react';
import { Database, Calculator, ExternalLink, Activity, BookOpen, RefreshCw, Globe, MessageSquare } from 'lucide-react';
import { formatMoney } from './formatters';

export interface EvidenceCitation {
  evidence_id: string;
  indicator: string;
  value: number;
  year: string;
  source: string;
  url: string;
  fetched_at?: string;
}

export interface DeterministicScenario {
  tier: string;
  conversion_rate_percent: number;
  assumed_paying_customers_y1: number;
  monthly_price: number;
  currency: string;
  projected_revenue: {
    'Year 1': number;
    'Year 2': number;
    'Year 3': number;
  };
  assumptions: string[];
}

export interface LiveMarketSignals {
  query: string;
  fetched_at: string;
  hacker_news: {
    status: string;
    total_discussions: number;
    source_url: string;
    recent_stories: Array<{
      title: string;
      url: string;
      points: number;
      comments: number;
      date: string;
    }>;
  };
  openalex_research: {
    status: string;
    total_publications: number;
    source_url: string;
    recent_papers: Array<{
      title: string;
      year: number | null;
      citations: number;
      url: string;
    }>;
  };
  reddit?: {
    status: string;
    total_discussions: number;
    source_url: string;
    recent_posts: Array<{
      title: string;
      subreddit: string;
      score: number;
      comments: number;
      url: string;
      date: string;
    }>;
  };
}

export interface EvidencePackage {
  startup_idea: string;
  geography: string;
  generated_at?: string;
  storage_engine?: string;
  idea_classification?: {
    sector: string;
    buyer_model: string;
    keywords: string[];
    search_query: string;
  };
  sizing_inputs?: {
    reachable_market_size: number;
    monthly_price: number;
    currency: string;
    is_user_override: boolean;
    digital_population: number;
    derivation_notes: string[];
  };
  live_market_signals?: LiveMarketSignals;
  evidence_sources: Array<{ source_name: string; url: string; license: string; coverage: string }>;
  verified_indicators: Record<string, { name: string; data: Record<string, { year: string; value: number }> }>;
  evidence_citations: EvidenceCitation[];
  deterministic_revenue_scenarios: DeterministicScenario[];
  chart_revenue_projection?: Array<{ year: string; revenue: number }>;
}

interface EvidencePanelProps {
  evidencePackage?: EvidencePackage;
  backendUrl: string;
  onScenariosUpdated?: (
    scenarios: DeterministicScenario[],
    chartProjection: Array<{ year: string; revenue: number }>,
    currency: string
  ) => void;
}

function formatIndicatorValue(cite: EvidenceCitation, geography: string): string {
  const val = cite.value;
  if (typeof val !== 'number') return String(val);
  const nameLower = cite.indicator.toLowerCase();
  if (nameLower.includes('%') || nameLower.includes('percent') || nameLower.includes('growth')) {
    return `${val.toFixed(2)}%`;
  }
  if (nameLower.includes('per 100')) {
    return `${val.toFixed(1)} / 100`;
  }
  if (val > 10_000_000) {
    return geography === 'IND'
      ? `${(val / 10_000_000).toFixed(2)} Cr`
      : `${(val / 1_000_000).toFixed(1)}M`;
  }
  if (nameLower.includes('us$') || nameLower.includes('per capita')) {
    return `$${val.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  }
  return val.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export const EvidencePanel: React.FC<EvidencePanelProps> = ({
  evidencePackage,
  backendUrl,
  onScenariosUpdated,
}) => {
  const initSize =
    evidencePackage?.sizing_inputs?.reachable_market_size ??
    (evidencePackage?.deterministic_revenue_scenarios?.[1]?.assumed_paying_customers_y1
      ? Math.round(evidencePackage.deterministic_revenue_scenarios[1].assumed_paying_customers_y1 / 0.015)
      : 15000);
  const initPrice =
    evidencePackage?.sizing_inputs?.monthly_price ??
    evidencePackage?.deterministic_revenue_scenarios?.[0]?.monthly_price ??
    499;

  const [scenarios, setScenarios] = useState<DeterministicScenario[]>(
    evidencePackage?.deterministic_revenue_scenarios || []
  );
  const [marketSize, setMarketSize] = useState<number>(initSize);
  const [monthlyPrice, setMonthlyPrice] = useState<number>(initPrice);
  const [baseConvPct, setBaseConvPct] = useState<number>(
    evidencePackage?.deterministic_revenue_scenarios?.[1]?.conversion_rate_percent ?? 1.5
  );
  const [recalculating, setRecalculating] = useState(false);

  const defaultSlug = (evidencePackage?.idea_classification?.keywords?.[0] || 'dayzero')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
  const [brandSlug, setBrandSlug] = useState<string>(defaultSlug || 'dayzero');
  const [showHandleChecker, setShowHandleChecker] = useState(false);
  const [handleResults, setHandleResults] = useState<{
    slug: string;
    checks: Array<{ target: string; kind: string; status: string; detail: string }>;
  } | null>(null);
  const [checkingHandles, setCheckingHandles] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const [handleError, setHandleError] = useState<string | null>(null);

  if (!evidencePackage) return null;

  const {
    geography,
    evidence_citations,
    evidence_sources,
    live_market_signals,
    idea_classification,
    sizing_inputs,
    generated_at,
  } = evidencePackage;

  const currency = sizing_inputs?.currency || scenarios[0]?.currency || (geography === 'IND' ? 'INR' : 'USD');

  const handleRecalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(marketSize) || marketSize <= 0 || !Number.isFinite(monthlyPrice) || monthlyPrice <= 0) {
      setSimError('Enter positive numbers for accounts and monthly price.');
      return;
    }
    setRecalculating(true);
    setSimError(null);
    try {
      const safeConv = Number.isFinite(baseConvPct) && baseConvPct > 0 ? baseConvPct : 1.5;
      const baseRate = Math.max(0.001, Math.min(0.5, safeConv / 100));
      const lowRate = Math.max(0.0005, baseRate / 3);
      const highRate = Math.min(0.8, baseRate * 2);
      const resp = await fetch(`${backendUrl}/recalculate-scenarios`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reachable_market_size: Math.round(marketSize),
          monthly_price: Number(monthlyPrice),
          currency,
          low_conv: lowRate,
          base_conv: baseRate,
          high_conv: highRate,
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => null);
        throw new Error(err?.detail || 'Recalculation failed.');
      }
      const data = await resp.json();
      setScenarios(data.scenarios || []);
      if (onScenariosUpdated) {
        onScenariosUpdated(data.scenarios || [], data.chart_revenue_projection || [], currency);
      }
    } catch (err: unknown) {
      const eObj = err as { message?: string };
      setSimError(eObj?.message || 'Unable to recalculate scenarios.');
    } finally {
      setRecalculating(false);
    }
  };

  const handleCheckHandles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandSlug.trim()) return;
    setCheckingHandles(true);
    setHandleError(null);
    try {
      const resp = await fetch(`${backendUrl}/check-handles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: brandSlug.trim() }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => null);
        throw new Error(err?.detail || 'Domain check failed.');
      }
      const data = await resp.json();
      setHandleResults({ slug: data.slug, checks: data.checks || [] });
    } catch (err: unknown) {
      const eObj = err as { message?: string };
      setHandleError(eObj?.message || 'Unable to check domain availability right now.');
    } finally {
      setCheckingHandles(false);
    }
  };

  const hasHN =
    Boolean(live_market_signals?.hacker_news?.status === 'live' &&
      live_market_signals.hacker_news.recent_stories?.length > 0);
  const hasOA =
    Boolean(live_market_signals?.openalex_research?.status === 'live' &&
      live_market_signals.openalex_research.recent_papers?.length > 0);
  const hasReddit =
    Boolean(live_market_signals?.reddit?.status === 'live' &&
      live_market_signals.reddit.recent_posts?.length > 0);
  const liveFeedCount = (hasHN ? 1 : 0) + (hasOA ? 1 : 0) + (hasReddit ? 1 : 0);
  const liveGridCols =
    liveFeedCount >= 3 ? 'lg:grid-cols-3' : liveFeedCount === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-1';

  return (
    <div className="space-y-6">
      {/* 1. Relevant Market Data & Calculator */}
      <section className="dz-sheet p-6 md:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-black/10">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="dz-mono text-[13px] font-medium text-[#1a4be0]">
                RELEVANT MARKET DATA · {geography}
              </span>
              {idea_classification && (
                <span className="dz-mono text-[12px] px-2 py-0.5 rounded bg-[#f4f4f4] text-[#111111] border border-black/10">
                  {idea_classification.sector.replace('_', ' ')} · {idea_classification.buyer_model}
                </span>
              )}
            </div>
            <h3 className="text-xl font-medium text-[#111111]">
              Key indicators &amp; revenue estimates
            </h3>
          </div>
          {generated_at && (
            <div className="dz-mono text-[12px] text-[#6b6b6b]">
              Updated {new Date(generated_at).toLocaleDateString()}
            </div>
          )}
        </div>

        {/* World Bank Relevant Indicators (max 4 curated for this idea) */}
        {evidence_citations && evidence_citations.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Database className="w-4 h-4 text-[#1a4be0]" />
              <h4 className="text-sm font-medium text-[#111111]">
                Relevant market indicators ({geography})
              </h4>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {evidence_citations.map((cite) => (
                <div
                  key={cite.evidence_id}
                  className="p-4 rounded-lg bg-white border border-black/12 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="text-[13px] text-[#6b6b6b] leading-snug mb-1.5" title={cite.indicator}>
                      {cite.indicator}
                    </div>
                    <div className="dz-mono text-2xl font-medium text-[#111111] tracking-tight">
                      {formatIndicatorValue(cite, geography)}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2.5 border-t border-black/8 text-[12px] text-[#6b6b6b]">
                    <span className="dz-mono">Obs: {cite.year}</span>
                    <a
                      href={cite.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1a4be0] hover:underline inline-flex items-center gap-1 font-medium"
                    >
                      {cite.source.replace('World Bank Indicators API ', '')}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Only show live feeds that actually returned matching discussions or research */}
        {liveFeedCount > 0 && live_market_signals && (
          <div className={`grid grid-cols-1 ${liveGridCols} gap-5 pt-1`}>
            {hasHN && (
              <div className="p-5 rounded-lg bg-[#f4f4f4] border border-black/10 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-[#1a4be0]" />
                      <h4 className="text-sm font-medium text-[#111111]">Related Hacker News threads</h4>
                    </div>
                    <span className="dz-mono text-[12px] text-[#1a4be0]">
                      {live_market_signals.hacker_news.total_discussions.toLocaleString()} matches
                    </span>
                  </div>
                  <ul className="divide-y divide-black/8 bg-white rounded-md border border-black/10">
                    {live_market_signals.hacker_news.recent_stories.map((story, idx) => (
                      <li key={idx} className="p-3 flex items-start justify-between gap-3">
                        <a
                          href={story.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[13px] font-medium text-[#111111] hover:text-[#1a4be0] leading-snug line-clamp-2"
                        >
                          {story.title}
                        </a>
                        <span className="dz-mono text-[12px] text-[#6b6b6b] shrink-0">
                          {story.points}p · {story.date}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                {live_market_signals.hacker_news.source_url && (
                  <a
                    href={live_market_signals.hacker_news.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[12px] text-[#1a4be0] hover:underline inline-flex items-center gap-1"
                  >
                    See more on Hacker News <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}

            {hasOA && (
              <div className="p-5 rounded-lg bg-[#f4f4f4] border border-black/10 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[#1a4be0]" />
                      <h4 className="text-sm font-medium text-[#111111]">Related research papers</h4>
                    </div>
                    <span className="dz-mono text-[12px] text-[#1a4be0]">
                      {live_market_signals.openalex_research.total_publications.toLocaleString()} works
                    </span>
                  </div>
                  <ul className="divide-y divide-black/8 bg-white rounded-md border border-black/10">
                    {live_market_signals.openalex_research.recent_papers.map((paper, idx) => (
                      <li key={idx} className="p-3 flex items-start justify-between gap-3">
                        <a
                          href={paper.url || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[13px] font-medium text-[#111111] hover:text-[#1a4be0] leading-snug line-clamp-2"
                        >
                          {paper.title}
                        </a>
                        <span className="dz-mono text-[12px] text-[#6b6b6b] shrink-0">
                          {paper.year ?? '—'} · {paper.citations} cit
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                {live_market_signals.openalex_research.source_url && (
                  <a
                    href={live_market_signals.openalex_research.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[12px] text-[#1a4be0] hover:underline inline-flex items-center gap-1"
                  >
                    See research index <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}

            {hasReddit && live_market_signals.reddit && (
              <div className="p-5 rounded-lg bg-[#f4f4f4] border border-black/10 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-[#1a4be0]" />
                      <h4 className="text-sm font-medium text-[#111111]">Related Reddit threads</h4>
                    </div>
                    <span className="dz-mono text-[12px] text-[#1a4be0]">
                      {live_market_signals.reddit.total_discussions} matched
                    </span>
                  </div>
                  <ul className="divide-y divide-black/8 bg-white rounded-md border border-black/10">
                    {live_market_signals.reddit.recent_posts.map((post, idx) => (
                      <li key={idx} className="p-3 flex items-start justify-between gap-3">
                        <a
                          href={post.url || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[13px] font-medium text-[#111111] hover:text-[#1a4be0] leading-snug line-clamp-2"
                        >
                          {post.title}
                        </a>
                        <span className="dz-mono text-[11px] text-[#6b6b6b] shrink-0">
                          {post.subreddit} · {post.score}p
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                {live_market_signals.reddit.source_url && (
                  <a
                    href={live_market_signals.reddit.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[12px] text-[#1a4be0] hover:underline inline-flex items-center gap-1"
                  >
                    See Reddit threads <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* Interactive Python Revenue Scenarios */}
        {scenarios.length > 0 && (
          <div className="pt-2 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#1a4be0]" />
                <h4 className="text-sm font-medium text-[#111111]">
                  Interactive revenue scenarios (Editable calculator)
                </h4>
              </div>
              <span className="dz-mono text-[12px] text-[#6b6b6b]">
                Currency: {currency} · Stress-test assumptions below
              </span>
            </div>

            {sizing_inputs?.derivation_notes && sizing_inputs.derivation_notes.length > 0 && (
              <div className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 text-[13px] text-[#444444] space-y-1">
                <div className="dz-mono text-[12px] font-medium text-[#111111] mb-1">
                  Baseline derivation from collected World Bank observations:
                </div>
                {sizing_inputs.derivation_notes.map((note, idx) => (
                  <div key={idx}>&bull; {note}</div>
                ))}
              </div>
            )}

            {/* Live Assumption Adjuster Form */}
            <form
              onSubmit={handleRecalculate}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-lg bg-[#f4f4f4] border border-black/10 items-end"
            >
              <div>
                <label htmlFor="sim-market" className="block text-[13px] font-medium text-[#111111] mb-1">
                  Reachable accounts
                </label>
                <input
                  id="sim-market"
                  type="number"
                  min={100}
                  step={100}
                  value={marketSize}
                  onChange={(e) => setMarketSize(Number(e.target.value))}
                  className="dz-input dz-mono w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="sim-price" className="block text-[13px] font-medium text-[#111111] mb-1">
                  Monthly price ({currency})
                </label>
                <input
                  id="sim-price"
                  type="number"
                  min={1}
                  step={10}
                  value={monthlyPrice}
                  onChange={(e) => setMonthlyPrice(Number(e.target.value))}
                  className="dz-input dz-mono w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="sim-conv" className="block text-[13px] font-medium text-[#111111] mb-1">
                  Base conversion (%)
                </label>
                <input
                  id="sim-conv"
                  type="number"
                  min={0.1}
                  max={50}
                  step={0.1}
                  value={baseConvPct}
                  onChange={(e) => setBaseConvPct(Number(e.target.value))}
                  className="dz-input dz-mono w-full px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={recalculating}
                className="dz-btn-primary w-full justify-center text-sm"
              >
                <RefreshCw className={`w-4 h-4 mr-1.5 ${recalculating ? 'animate-spin' : ''}`} />
                {recalculating ? 'Updating...' : 'Recalculate'}
              </button>
            </form>
            {simError && <p className="text-xs text-red-700">{simError}</p>}

            {/* Scenario Table */}
            <div className="overflow-x-auto rounded-lg border border-black/12 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#f4f4f4] text-[12px] font-medium text-[#6b6b6b] border-b border-black/10">
                  <tr>
                    <th className="px-4 py-3">Scenario tier</th>
                    <th className="px-4 py-3">Conv. rate</th>
                    <th className="px-4 py-3">Y1 customers</th>
                    <th className="px-4 py-3">Year 1 revenue</th>
                    <th className="px-4 py-3">Year 2 revenue</th>
                    <th className="px-4 py-3">Year 3 revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/8">
                  {scenarios.map((sc, idx) => (
                    <tr key={idx} className={idx === 1 ? 'bg-[#1a4be0]/[0.03]' : ''}>
                      <td className="px-4 py-3 font-medium text-[#111111]">
                        {sc.tier}
                      </td>
                      <td className="px-4 py-3 dz-mono text-[#6b6b6b]">{sc.conversion_rate_percent}%</td>
                      <td className="px-4 py-3 dz-mono text-[#111111]">
                        {sc.assumed_paying_customers_y1.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 dz-mono font-medium text-[#1a4be0]">
                        {formatMoney(sc.projected_revenue['Year 1'], sc.currency)}
                      </td>
                      <td className="px-4 py-3 dz-mono text-[#111111]">
                        {formatMoney(sc.projected_revenue['Year 2'], sc.currency)}
                      </td>
                      <td className="px-4 py-3 dz-mono text-[#111111]">
                        {formatMoney(sc.projected_revenue['Year 3'], sc.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[12px] text-[#6b6b6b]">
              Excludes payment gateway fees, taxes, and customer churn. Mathematical calculation from stated inputs, not guaranteed sales.
            </p>
          </div>
        )}

        {/* Optional Domain & GitHub Handle Checker */}
        <div className="pt-2 border-t border-black/10">
          {!showHandleChecker ? (
            <button
              type="button"
              onClick={() => setShowHandleChecker(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1a4be0] hover:underline cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              Check domain (.com / .ai / .in / .io) &amp; GitHub name availability
            </button>
          ) : (
            <div className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-[#1a4be0]" />
                  <h4 className="text-sm font-medium text-[#111111]">
                    Domain &amp; GitHub name check
                  </h4>
                </div>
                <form onSubmit={handleCheckHandles} className="flex items-center gap-2 w-full sm:w-auto">
                  <input
                    type="text"
                    value={brandSlug}
                    onChange={(e) => setBrandSlug(e.target.value)}
                    placeholder="product-name"
                    aria-label="Brand or product slug"
                    className="dz-input dz-mono px-3 py-1.5 text-sm w-full sm:w-44"
                  />
                  <button
                    type="submit"
                    disabled={checkingHandles || !brandSlug.trim()}
                    className="dz-btn-primary h-9 px-4 text-sm shrink-0"
                  >
                    {checkingHandles ? 'Checking...' : 'Check'}
                  </button>
                </form>
              </div>

              {handleError && <p className="text-xs text-red-700">{handleError}</p>}

              {handleResults && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {handleResults.checks.map((chk) => (
                    <div
                      key={chk.target}
                      className="p-3 rounded-md bg-white border border-black/10 flex flex-col justify-between gap-1"
                    >
                      <div className="dz-mono text-xs font-medium text-[#111111] truncate">
                        {chk.target}
                      </div>
                      <span
                        className={`dz-mono text-[11px] font-medium ${
                          chk.status === 'available'
                            ? 'text-[#1a4be0]'
                            : chk.status === 'taken'
                            ? 'text-[#6b6b6b]'
                            : 'text-amber-700'
                        }`}
                      >
                        {chk.status === 'available'
                          ? 'Available'
                          : chk.status === 'taken'
                          ? 'Taken'
                          : 'Verify'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Provenance Footer */}
        {evidence_sources && evidence_sources.length > 0 && (
          <div className="pt-4 border-t border-black/10 flex flex-wrap items-center justify-between gap-4 text-[12px] text-[#6b6b6b]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-medium text-[#111111]">Sources:</span>
              {evidence_sources.map((s, idx) => (
                <a
                  key={idx}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#1a4be0] hover:underline inline-flex items-center gap-1"
                >
                  {s.source_name} ({s.coverage}) <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
            <span className="dz-mono">Verified Sources + Clear Math</span>
          </div>
        )}
      </section>
    </div>
  );
};
