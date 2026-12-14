import React, { useState, useEffect, useCallback } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  Loader2,
  AlertTriangle,
  X,
  LogOut,
  History,
  SlidersHorizontal,
  FileText,
  TrendingUp,
  BarChart3,
  CheckCircle2,
  Scale,
  Download,
  Printer,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';
import { useNavigate, Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import { EvidencePanel } from './EvidencePanel';
import type { EvidencePackage, DeterministicScenario } from './EvidencePanel';
import { CriticMoatPanel } from './CriticMoatPanel';
import type { CriticVerdict, MoatAnalysis } from './CriticMoatPanel';
import { UnitEconomicsPanel } from './UnitEconomicsPanel';
import type { UnitEconomicsData } from './UnitEconomicsPanel';
import { DiscoveryWorkspacePanel } from './DiscoveryWorkspacePanel';
import { ExecutionBlueprintPanel } from './ExecutionBlueprintPanel';
import { IdeaComparatorPanel } from './IdeaComparatorPanel';
import { GrowthPlatformPanel } from './GrowthPlatformPanel';
import type { GraveyardMatch } from './GrowthPlatformPanel';
import {
  exportAsMarkdown,
  exportAsNotionTemplate,
  exportAsPitchDeckOutline,
  sanitizeMemoMarkdown,
} from './exportUtils';
import { formatMoney } from './formatters';
import { AuthModal } from './AuthModal';

interface RevenueProjection {
  year: string;
  revenue: number;
}

interface MarketShare {
  name: string;
  share: number;
}

interface CompetitorComparison {
  feature: string;
  competitor_a: string;
  competitor_b: string;
  dayzero_ai: string;
}

interface ViabilityDimension {
  dimension: string;
  score: number;
  rationale: string;
}

interface ChartData {
  revenue_projection: RevenueProjection[];
  market_share_pie: MarketShare[];
  competitor_comparison_table: CompetitorComparison[];
  competitor_a_name?: string;
  competitor_b_name?: string;
  viability_score: number;
  viability_dimensions?: ViabilityDimension[];
}

interface GTMAnalysis {
  markdown_text: string;
  chart_data: ChartData;
  evidence_package?: EvidencePackage & { unit_economics?: UnitEconomicsData };
  critic_panel?: CriticVerdict[];
  moat_analysis?: MoatAnalysis;
  graveyard_matches?: GraveyardMatch[];
  saved_to_db?: boolean;
  saved_idea_id?: string | number | null;
}

interface ProblemFeedItem {
  title: string;
  sector: string;
  geography: 'IND' | 'WLD' | 'USA';
  source: string;
  why_now: string;
  idea: string;
}

interface SavedHistoryRow {
  id: string | number;
  original_idea: string;
  viability_score: number;
  created_at: string;
  analysis_json: GTMAnalysis;
}

const PIPELINE_STEPS = [
  'Fetching World Bank market indicators...',
  'Checking live discussions and research trends...',
  'Estimating target customers and revenue tiers...',
  'Writing your evidence-backed report...',
];

const EXAMPLES = [
  {
    title: 'GST & compliance automation for Indian SMBs',
    idea: 'An automated GST reconciliation and tax compliance SaaS for Indian mid-market distributors. Connects directly to Tally and Zoho Books to catch mismatched vendor invoices before monthly filing.',
    geo: 'IND' as const,
  },
  {
    title: 'Direct-trade coffee sourcing ledger',
    idea: 'A B2B procurement and quality-grading SaaS for independent specialty coffee roasters to contract directly with smallholder farms, tracking moisture logs, harvest lots, and landed costs.',
    geo: 'USA' as const,
  },
  {
    title: 'Real-time MRF sorting computer vision API',
    idea: 'A computer vision API for municipal recycling facilities that identifies PET, HDPE, and aluminum contamination on optical conveyor belts in real time.',
    geo: 'WLD' as const,
  },
];

const CHART_COLORS = ['#111111', '#1a4be0', '#6b6b6b', '#a3a3a3'];

function ErrorBanner({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 6000);
    return () => clearTimeout(timer);
  }, [onClose, message]);

  return (
    <div
      role="alert"
      className="fixed bottom-6 right-6 z-50 flex items-start gap-3 bg-white border border-red-300 shadow-lg text-[#111111] px-4 py-3.5 rounded-lg max-w-md w-full"
    >
      <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
      <p className="flex-1 text-sm leading-relaxed">{message}</p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss error"
        className="p-1 text-[#6b6b6b] hover:text-[#111111] rounded"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

function LivePipelineLoader() {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setStepIdx((cur) => (cur + 1) % PIPELINE_STEPS.length);
    }, 1800);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="dz-sheet p-8 max-w-2xl mx-auto w-full space-y-5">
      <div className="flex items-center gap-3">
        <Loader2 className="w-5 h-5 text-[#1a4be0] animate-spin" />
        <h2 className="text-lg font-medium text-[#111111]">Running live market validation</h2>
      </div>
      <div className="space-y-2.5 pt-2 border-t border-black/10">
        {PIPELINE_STEPS.map((label, i) => (
          <div key={label} className="flex items-center gap-3 text-sm">
            <span
              className={`dz-mono text-[12px] w-5 text-right ${
                i === stepIdx ? 'text-[#1a4be0] font-medium' : 'text-[#6b6b6b]'
              }`}
            >
              0{i + 1}
            </span>
            <span className={i === stepIdx ? 'text-[#111111] font-medium' : 'text-[#6b6b6b]'}>
              {label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function MarketShareChart({ data }: { data: MarketShare[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={58}
            outerRadius={82}
            paddingAngle={3}
            dataKey="share"
            stroke="#ffffff"
            strokeWidth={2}
          >
            {data.map((_, index) => (
              <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              backgroundColor: '#ffffff',
              borderColor: 'rgba(17,17,17,0.15)',
              borderRadius: '8px',
              fontSize: '13px',
            }}
            formatter={(value) => [`${String(value ?? 0)}%`, 'Estimated share']}
          />
          <Legend
            verticalAlign="bottom"
            height={36}
            iconType="square"
            formatter={(value) => <span className="text-[#111111] text-xs font-medium">{value}</span>}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

function Dashboard({
  analysis,
  startupIdea,
  backendUrl,
}: {
  analysis: GTMAnalysis;
  startupIdea: string;
  backendUrl: string;
}) {
  const safeChartData = analysis.chart_data || {
    revenue_projection: [],
    market_share_pie: [],
    competitor_comparison_table: [],
    viability_score: 50,
  };
  const [chartRev, setChartRev] = useState<RevenueProjection[]>(safeChartData.revenue_projection || []);
  const [currency, setCurrency] = useState<string>(
    analysis.evidence_package?.sizing_inputs?.currency ||
      analysis.evidence_package?.deterministic_revenue_scenarios?.[0]?.currency ||
      (analysis.evidence_package?.geography === 'USA' ? 'USD' : 'INR')
  );
  const [activeTool, setActiveTool] = useState<
    'critics' | 'economics' | 'discovery' | 'blueprint' | 'lessons'
  >('critics');

  const handleScenariosUpdated = (
    _scenarios: DeterministicScenario[],
    newChartProjection: RevenueProjection[],
    newCurrency: string
  ) => {
    if (newChartProjection.length > 0) {
      setChartRev(newChartProjection);
    }
    setCurrency(newCurrency);
  };

  const score = safeChartData.viability_score ?? 50;
  const compA = safeChartData.competitor_a_name || 'Incumbent A';
  const compB = safeChartData.competitor_b_name || 'Alternative B';
  const dimensions = safeChartData.viability_dimensions;
  const marketSharePie = safeChartData.market_share_pie || [];
  const competitorTable = safeChartData.competitor_comparison_table || [];

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6">
      {/* Top Executive Score & Dimension Sheet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 dz-sheet p-6 md:p-8 flex flex-col justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b border-black/10">
            <div className="space-y-1.5">
              <span className="dz-mono text-[12px] text-[#1a4be0] font-medium">
                IDEA SCORE
              </span>
              <h2 className="text-2xl font-medium text-[#111111]">
                Overall score &amp; breakdown
              </h2>
              <p className="text-sm text-[#6b6b6b]">
                Scored across market readiness, demand signals, and profit potential.
              </p>
            </div>
            <div className="shrink-0 flex items-baseline gap-1.5 bg-[#f4f4f4] px-4 py-3 rounded-lg border border-black/10">
              <span className="dz-mono text-4xl font-medium text-[#111111]">{score}</span>
              <span className="dz-mono text-sm text-[#6b6b6b]">/ 100</span>
            </div>
          </div>

          {dimensions && dimensions.length > 0 ? (
            <div className="space-y-4">
              {dimensions.map((dim, idx) => (
                <div key={idx} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-[#111111]">{dim.dimension}</span>
                    <span className="dz-mono font-medium text-[#1a4be0]">{dim.score} / 100</span>
                  </div>
                  <div className="h-2 rounded-full bg-[#f4f4f4] overflow-hidden border border-black/8">
                    <div
                      className="h-full bg-[#1a4be0] rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(4, Math.min(100, dim.score))}%` }}
                    />
                  </div>
                  <p className="text-[13px] text-[#6b6b6b]">{dim.rationale}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[#6b6b6b]">
              Scores above 70 indicate stronger market readiness and execution clarity based on the retrieved evidence.
            </p>
          )}
        </div>

        {/* Market Share Split */}
        <div className="lg:col-span-5 dz-sheet p-6 md:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <BarChart3 className="w-4 h-4 text-[#1a4be0]" />
              <h3 className="text-lg font-medium text-[#111111]">Market share split</h3>
            </div>
            <p className="text-[13px] text-[#6b6b6b] mb-4">
              Existing players vs. your realistic starting share
            </p>
          </div>
          <MarketShareChart data={marketSharePie} />
        </div>
      </div>

      {/* Relevant Market Data & Revenue Calculator */}
      <EvidencePanel
        key={analysis.evidence_package?.generated_at ?? analysis.evidence_package?.startup_idea ?? 'ev'}
        evidencePackage={analysis.evidence_package}
        backendUrl={backendUrl}
        onScenariosUpdated={handleScenariosUpdated}
      />

      {/* Focused Deep-Dive Tools Switcher (shows 1 relevant module at a time) */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="dz-mono text-[12px] font-medium text-[#6b6b6b]">
            FOCUSED TOOLS FOR THIS IDEA
          </span>
          <div className="flex flex-wrap gap-1.5 p-1 rounded-lg bg-white border border-black/12">
            {[
              { id: 'critics' as const, label: 'Critique & Copycat Risk' },
              { id: 'economics' as const, label: 'Profitability & Market Size' },
              { id: 'discovery' as const, label: 'Customer Interviews' },
              { id: 'blueprint' as const, label: '14-Day Build Plan' },
              { id: 'lessons' as const, label: 'Past Startup Lessons' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTool(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  activeTool === tab.id
                    ? 'bg-[#111111] text-white'
                    : 'text-[#6b6b6b] hover:text-[#111111]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activeTool === 'critics' && (
          <CriticMoatPanel
            key={`cm-${analysis.evidence_package?.generated_at ?? startupIdea.slice(0, 24)}`}
            criticPanel={analysis.critic_panel}
            moatAnalysis={analysis.moat_analysis}
            startupIdea={analysis.evidence_package?.startup_idea || startupIdea}
            geography={analysis.evidence_package?.geography || 'IND'}
            evidencePackage={analysis.evidence_package}
            backendUrl={backendUrl}
          />
        )}

        {activeTool === 'economics' && (
          <UnitEconomicsPanel
            key={`ue-${analysis.evidence_package?.generated_at ?? startupIdea.slice(0, 24)}`}
            evidencePackage={analysis.evidence_package}
            backendUrl={backendUrl}
          />
        )}

        {activeTool === 'discovery' && (
          <DiscoveryWorkspacePanel
            key={`dw-${analysis.evidence_package?.generated_at ?? startupIdea.slice(0, 24)}`}
            startupIdea={analysis.evidence_package?.startup_idea || startupIdea}
            geography={analysis.evidence_package?.geography || 'IND'}
            currentScore={score}
            evidencePackage={analysis.evidence_package}
            backendUrl={backendUrl}
          />
        )}

        {activeTool === 'blueprint' && (
          <ExecutionBlueprintPanel
            key={`eb-${analysis.evidence_package?.generated_at ?? startupIdea.slice(0, 24)}`}
            startupIdea={analysis.evidence_package?.startup_idea || startupIdea}
            geography={analysis.evidence_package?.geography || 'IND'}
            evidencePackage={analysis.evidence_package}
            backendUrl={backendUrl}
          />
        )}

        {activeTool === 'lessons' && (
          <GrowthPlatformPanel
            key={`gp-${analysis.evidence_package?.generated_at ?? startupIdea.slice(0, 24)}`}
            startupIdea={analysis.evidence_package?.startup_idea || startupIdea}
            sector={analysis.evidence_package?.idea_classification?.sector}
            score={score}
            graveyardMatches={analysis.graveyard_matches}
            backendUrl={backendUrl}
          />
        )}
      </div>

      {/* Charts & Competitive Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 dz-sheet p-6 md:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#1a4be0]" />
                <h3 className="text-lg font-medium text-[#111111]">
                  {chartRev.length}-Year Base Revenue ({currency})
                </h3>
              </div>
            </div>
            <p className="text-[13px] text-[#6b6b6b] mb-6">
              Reflects live simulator inputs above
            </p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartRev}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(17,17,17,0.08)" vertical={false} />
                <XAxis dataKey="year" stroke="#6b6b6b" tick={{ fill: '#6b6b6b', fontSize: 12 }} />
                <YAxis
                  stroke="#6b6b6b"
                  tick={{ fill: '#6b6b6b', fontSize: 12 }}
                  tickFormatter={(val) => formatMoney(Number(val), currency)}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: 'rgba(17,17,17,0.15)',
                    borderRadius: '8px',
                    fontSize: '13px',
                  }}
                  formatter={(val) => [formatMoney(Number(val ?? 0), currency), 'Base Revenue']}
                />
                <Bar dataKey="revenue" fill="#1a4be0" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Competitor Comparison Table */}
        <div className="lg:col-span-7 dz-sheet p-6 md:p-8 overflow-x-auto">
          <div className="mb-5">
            <h3 className="text-lg font-medium text-[#111111]">Competitive comparison</h3>
            <p className="text-[13px] text-[#6b6b6b]">
              Positioned against current alternatives in this category
            </p>
          </div>
          <table className="w-full text-left border-collapse min-w-[480px]">
            <thead>
              <tr className="border-b border-black/15 text-[12px] font-medium text-[#6b6b6b]">
                <th className="py-3 pr-4">Capability</th>
                <th className="py-3 px-3">{compA}</th>
                <th className="py-3 px-3">{compB}</th>
                <th className="py-3 pl-3 text-[#1a4be0] font-semibold">Proposed product</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/8 text-sm">
              {competitorTable.map((row, i) => (
                <tr key={i}>
                  <td className="py-3.5 pr-4 font-medium text-[#111111]">{row.feature}</td>
                  <td className="py-3.5 px-3 text-[#6b6b6b]">{row.competitor_a}</td>
                  <td className="py-3.5 px-3 text-[#6b6b6b]">{row.competitor_b}</td>
                  <td className="py-3.5 pl-3 text-[#111111] font-medium">{row.dayzero_ai}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Written Investment Memo */}
      <article className="dz-sheet p-6 md:p-10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 mb-6 border-b border-black/10">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#1a4be0]" />
            <h3 className="text-xl font-medium text-[#111111]">Go-To-Market Investment Memo</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => exportAsMarkdown(startupIdea, analysis)}
              className="dz-btn-secondary h-8 px-3 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Markdown
            </button>
            <button
              type="button"
              onClick={() => exportAsNotionTemplate(startupIdea, analysis)}
              className="dz-btn-secondary h-8 px-3 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Notion
            </button>
            <button
              type="button"
              onClick={() => exportAsPitchDeckOutline(startupIdea, analysis)}
              className="dz-btn-secondary h-8 px-3 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              10-Slide Deck
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="dz-btn-primary h-8 px-3.5 text-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
          </div>
        </div>
        <div className="max-w-[70ch] text-[#111111]">
          <ReactMarkdown
            components={{
              h2: ({ ...props }) => (
                <h2 className="text-xl font-medium text-[#111111] mt-8 mb-3 pb-1 border-b border-black/10" {...props} />
              ),
              h3: ({ ...props }) => (
                <h3 className="text-lg font-medium text-[#111111] mt-6 mb-2" {...props} />
              ),
              p: ({ ...props }) => <p className="text-[#262626] leading-relaxed mb-4 text-base" {...props} />,
              ul: ({ ...props }) => <ul className="list-disc pl-5 space-y-2 mb-4" {...props} />,
              ol: ({ ...props }) => <ol className="list-decimal pl-5 space-y-2 mb-4" {...props} />,
              li: ({ ...props }) => <li className="text-[#262626] leading-relaxed" {...props} />,
              strong: ({ ...props }) => <strong className="font-semibold text-[#1a4be0]" {...props} />,
            }}
          >
            {sanitizeMemoMarkdown(analysis.markdown_text)}
          </ReactMarkdown>
        </div>
      </article>
    </div>
  );
}

function App() {
  const BACKEND_URL =
    import.meta.env.VITE_BACKEND_URL ||
    (window.location.hostname.includes('localhost') || window.location.hostname.includes('127.0.0.1')
      ? 'http://localhost:8000'
      : 'https://founderiq-backend.onrender.com');

  const [originalIdea, setOriginalIdea] = useState('');
  const [geography, setGeography] = useState<'IND' | 'WLD' | 'USA'>('IND');
  const [showCustomAssumptions, setShowCustomAssumptions] = useState(false);
  const [customMarketSize, setCustomMarketSize] = useState('');
  const [customMonthlyPrice, setCustomMonthlyPrice] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [generatedQuestions, setGeneratedQuestions] = useState<string[] | null>(null);
  const [userAnswers, setUserAnswers] = useState<string[]>([]);
  const [isGeneratingQuestions, setIsGeneratingQuestions] = useState(false);
  const navigate = useNavigate();

  const [analysis, setAnalysis] = useState<GTMAnalysis | null>(null);
  const [selectedIdeaId, setSelectedIdeaId] = useState<string | number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState<SavedHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [problemFeed, setProblemFeed] = useState<ProblemFeedItem[]>([]);

  useEffect(() => {
    if (!session) return;
    const ctrl = new AbortController();
    fetch(`${BACKEND_URL}/problem-feed`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.problems) setProblemFeed(d.problems);
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [BACKEND_URL, session]);

  const fetchHistory = useCallback(
    async (token: string, userId?: string) => {
      setHistoryLoading(true);
      try {
        const res = await fetch(`${BACKEND_URL}/history`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.history)) {
            setHistoryItems(data.history);
            return;
          }
        }
        // Fallback: read directly from Supabase via RLS if backend /history fails
        let q = supabase
          .from('startup_ideas')
          .select('id, original_idea, viability_score, analysis_json, created_at')
          .order('created_at', { ascending: false })
          .limit(50);
        if (userId) q = q.eq('user_id', userId);
        const { data: rows } = await q;
        if (rows) setHistoryItems(rows as SavedHistoryRow[]);
      } catch {
        try {
          let q = supabase
            .from('startup_ideas')
            .select('id, original_idea, viability_score, analysis_json, created_at')
            .order('created_at', { ascending: false })
            .limit(50);
          if (userId) q = q.eq('user_id', userId);
          const { data: rows } = await q;
          if (rows) setHistoryItems(rows as SavedHistoryRow[]);
        } catch {
          // Non-blocking
        }
      } finally {
        setHistoryLoading(false);
      }
    },
    [BACKEND_URL]
  );

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setAuthLoading(false);
      if (s?.access_token) {
        fetchHistory(s.access_token, s.user?.id);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (s?.access_token) {
        fetchHistory(s.access_token, s.user?.id);
      }
    });
    return () => subscription.unsubscribe();
  }, [fetchHistory]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setAnalysis(null);
    setOriginalIdea('');
    navigate('/', { replace: true });
  };

  const handleDeepDive = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!originalIdea.trim()) return;
    setIsGeneratingQuestions(true);
    setError(null);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;

      const response = await fetch(`${BACKEND_URL}/generate-questions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          startup_idea: originalIdea,
          geography,
          user_id: session?.user?.id ?? null,
        }),
      });
      if (!response.ok) {
        const errBody = await response.json().catch(() => null);
        throw new Error(errBody?.detail || 'Failed to generate clarifying questions.');
      }
      const data = await response.json();
      setGeneratedQuestions(data.questions);
      setUserAnswers(new Array(data.questions.length).fill(''));
    } catch (err: unknown) {
      const eObj = err as { message?: string };
      setError(eObj?.message || 'Unable to generate questions.');
    } finally {
      setIsGeneratingQuestions(false);
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!originalIdea.trim()) return;
    setIsLoading(true);
    setError(null);
    setAnalysis(null);

    try {
      // Refresh session if needed so JWT is never stale before backend call
      const { data: freshSessionData } = await supabase.auth.getSession();
      const activeSession = freshSessionData.session ?? session;

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (activeSession?.access_token) headers['Authorization'] = `Bearer ${activeSession.access_token}`;

      const parsedSize = customMarketSize ? parseInt(customMarketSize, 10) : undefined;
      const parsedPrice = customMonthlyPrice ? parseFloat(customMonthlyPrice) : undefined;

      const payload = {
        startup_idea: originalIdea,
        geography,
        user_id: activeSession?.user?.id ?? null,
        assumed_market_size: parsedSize && parsedSize > 0 ? parsedSize : undefined,
        assumed_monthly_price: parsedPrice && parsedPrice > 0 ? parsedPrice : undefined,
        questions: generatedQuestions ?? undefined,
        answers: generatedQuestions ? userAnswers : undefined,
      };

      const response = await fetch(`${BACKEND_URL}/validate-idea`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => null);
        throw new Error(
          errBody?.detail || 'Analysis failed. Verify the backend server and GEMINI_API_KEY are active.'
        );
      }

      const data: GTMAnalysis = await response.json();
      setSelectedIdeaId(data.saved_idea_id ?? null);
      setAnalysis(data);
      setGeneratedQuestions(null);
      setUserAnswers([]);

      // Guarantee persistence: if backend did not save to DB (e.g. token race or missing server key),
      // save directly through the authenticated Supabase user session (RLS policy: Users can insert own ideas).
      if (activeSession?.user?.id && data.saved_to_db !== true) {
        const scoreInt = Math.max(0, Math.min(100, Math.round(Number(data.chart_data?.viability_score ?? 50))));
        const { data: insertedRow, error: insertErr } = await supabase
          .from('startup_ideas')
          .insert({
            original_idea: originalIdea,
            viability_score: scoreInt,
            analysis_json: data,
            user_id: activeSession.user.id,
          })
          .select('id, original_idea, viability_score, analysis_json, created_at')
          .single();

        if (insertErr) {
          setError(`Report generated, but saving to history failed: ${insertErr.message}`);
        } else if (insertedRow) {
          const savedRow = insertedRow as SavedHistoryRow;
          setSelectedIdeaId(savedRow.id);
          setHistoryItems((prev) => [savedRow, ...prev.filter((item) => item.id !== savedRow.id)]);
        }
      }

      if (activeSession?.access_token) {
        await fetchHistory(activeSession.access_token, activeSession.user?.id);
      }
    } catch (err: unknown) {
      const eObj = err as { message?: string };
      setError(eObj?.message || 'An unexpected error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#f4f4f4] flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-[#1a4be0] animate-spin" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-[#f4f4f4]">
        <AuthModal
          isOpen={true}
          initialMode="signin"
          onClose={() => navigate('/')}
          onSuccess={() => {}}
        />
      </div>
    );
  }

  if (!session) return null;

  return (
    <div className="min-h-screen bg-[#f4f4f4] text-[#111111] flex flex-col">
      {/* Workspace Header */}
      <header className="sticky top-0 z-40 w-full bg-white border-b border-black/10">
        <div className="max-w-7xl mx-auto px-6 h-[72px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="dz-logo text-[#111111]">
              <span className="mark" data-mark="dots" aria-hidden="true" />
              DayZero AI
            </Link>
            <span className="hidden md:inline-flex items-center gap-1.5 dz-mono text-[12px] text-[#6b6b6b] bg-[#f4f4f4] px-2.5 py-1 rounded border border-black/10">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1a4be0]" />
              Live Market Pipeline
            </span>
          </div>

          <div className="flex items-center gap-3">
            {historyItems.length >= 2 && (
              <button
                type="button"
                onClick={() => {
                  setCompareOpen(!compareOpen);
                  setHistoryOpen(false);
                }}
                className="dz-btn-secondary h-9 text-sm px-3.5"
              >
                <Scale className="w-4 h-4 mr-1.5" />
                Compare
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setHistoryOpen(!historyOpen);
                setCompareOpen(false);
              }}
              className="dz-btn-secondary h-9 text-sm px-3.5"
            >
              <History className="w-4 h-4 mr-1.5" />
              Saved ({historyItems.length})
            </button>
            <span className="hidden sm:block text-xs text-[#6b6b6b] truncate max-w-[160px]">
              {session.user?.email}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-black/15 text-sm font-medium text-[#111111] hover:bg-[#f4f4f4] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-6 py-10 space-y-10">
        {/* Saved History Ledger Drawer */}
        {historyOpen && (
          <section className="dz-sheet p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-black/10">
              <div>
                <h2 className="text-lg font-medium text-[#111111]">Saved validation history</h2>
                <p className="text-xs text-[#6b6b6b]">Stored in Supabase PostgreSQL for your account</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="text-sm text-[#6b6b6b] hover:text-[#111111]"
              >
                Close
              </button>
            </div>
            {historyLoading ? (
              <p className="text-sm text-[#6b6b6b]">Loading saved memos...</p>
            ) : historyItems.length === 0 ? (
              <p className="text-sm text-[#6b6b6b]">No saved validations yet. Run your first analysis below.</p>
            ) : (
              <div className="divide-y divide-black/8">
                {historyItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setOriginalIdea(item.original_idea);
                      setSelectedIdeaId(item.id);
                      setAnalysis(item.analysis_json);
                      setHistoryOpen(false);
                    }}
                    className="w-full text-left py-3 px-2 hover:bg-[#f4f4f4] rounded flex items-center justify-between gap-4 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#111111] truncate">{item.original_idea}</div>
                      <div className="dz-mono text-[12px] text-[#6b6b6b]">
                        {new Date(item.created_at).toLocaleDateString()}
                      </div>
                    </div>
                    <span className="dz-mono text-sm font-medium text-[#1a4be0] shrink-0">
                      {item.viability_score} / 100
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Side-by-Side Idea Comparator */}
        {compareOpen && historyItems.length >= 2 && (
          <IdeaComparatorPanel
            historyItems={historyItems}
            onSelectIdea={(item) => {
              setOriginalIdea(item.original_idea);
              setSelectedIdeaId(item.id);
              setAnalysis(item.analysis_json as GTMAnalysis);
              setCompareOpen(false);
            }}
            onClose={() => setCompareOpen(false)}
          />
        )}

        {/* Validation Composer Sheet */}
        <section id="hero-section" className="max-w-4xl mx-auto w-full space-y-6">
          <div className="space-y-2">
            <p className="dz-mono text-[13px] font-medium text-[#1a4be0]">
              EVIDENCE VALIDATION WORKSPACE
            </p>
            <h1 className="text-3xl md:text-4xl font-medium tracking-tight text-[#111111]">
              Test an idea against live market data
            </h1>
            <p className="text-[#6b6b6b] text-base">
              Describe what you want to build. DayZero AI checks real World Bank statistics, online discussions, and research trends, then estimates your revenue.
            </p>
          </div>

          <form onSubmit={handleAnalyze} className="dz-sheet p-6 md:p-8 space-y-6">
            {!generatedQuestions && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label htmlFor="originalIdea" className="text-sm font-medium text-[#111111]">
                    Startup idea, target customer, and pricing
                  </label>

                  {/* Geography Toggle */}
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#f4f4f4] border border-black/10">
                    {(['IND', 'USA', 'WLD'] as const).map((geo) => (
                      <button
                        key={geo}
                        type="button"
                        onClick={() => setGeography(geo)}
                        className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          geography === geo
                            ? 'bg-white text-[#111111] border border-black/10 shadow-xs'
                            : 'text-[#6b6b6b] hover:text-[#111111]'
                        }`}
                      >
                        {geo === 'IND' ? 'India (INR)' : geo === 'USA' ? 'USA (USD)' : 'Global (USD)'}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  id="originalIdea"
                  rows={4}
                  value={originalIdea}
                  onChange={(e) => setOriginalIdea(e.target.value)}
                  className="dz-input w-full p-4 resize-none leading-relaxed"
                  placeholder="Describe what you are building, who buys it, and how it saves or makes them money..."
                  required
                />

                {/* Optional Calibration Inputs */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCustomAssumptions(!showCustomAssumptions)}
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1a4be0] hover:underline cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    {showCustomAssumptions
                      ? 'Hide custom sizing inputs'
                      : 'Optional: set custom reachable accounts & monthly price'}
                  </button>

                  {showCustomAssumptions && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3 p-4 rounded-lg bg-[#f4f4f4] border border-black/10">
                      <div>
                        <label htmlFor="custom-size" className="block text-[13px] font-medium text-[#111111] mb-1">
                          Reachable target accounts (blank = auto-calibrated)
                        </label>
                        <input
                          id="custom-size"
                          type="number"
                          min={100}
                          placeholder="Auto from World Bank + sector"
                          value={customMarketSize}
                          onChange={(e) => setCustomMarketSize(e.target.value)}
                          className="dz-input dz-mono w-full px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="custom-price" className="block text-[13px] font-medium text-[#111111] mb-1">
                          Monthly price in {geography === 'IND' ? 'INR' : 'USD'} (blank = segment default)
                        </label>
                        <input
                          id="custom-price"
                          type="number"
                          min={1}
                          placeholder="Auto from B2B/B2C tier"
                          value={customMonthlyPrice}
                          onChange={(e) => setCustomMonthlyPrice(e.target.value)}
                          className="dz-input dz-mono w-full px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Deep Dive Questions */}
            {generatedQuestions && generatedQuestions.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-black/10">
                  <h2 className="text-base font-medium text-[#111111]">
                    Clarifying VC questions
                  </h2>
                  <button
                    type="button"
                    onClick={() => setGeneratedQuestions(null)}
                    className="text-xs text-[#6b6b6b] hover:text-[#111111]"
                  >
                    Edit idea
                  </button>
                </div>
                {generatedQuestions.map((q, i) => (
                  <div key={i}>
                    <label className="block text-sm font-medium text-[#111111] mb-1.5">{q}</label>
                    <textarea
                      rows={2}
                      value={userAnswers[i] || ''}
                      onChange={(e) => {
                        const next = [...userAnswers];
                        next[i] = e.target.value;
                        setUserAnswers(next);
                      }}
                      className="dz-input w-full p-3 text-sm resize-none"
                      placeholder="Your answer..."
                      required
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row justify-between items-center gap-3 pt-2 border-t border-black/10">
              <span className="text-xs text-[#6b6b6b]">
                {generatedQuestions
                  ? 'Your answers refine the strategy report and competitor comparison.'
                  : 'Revenue estimates use clear math; live data is never made up.'}
              </span>
              <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                {!generatedQuestions ? (
                  <>
                    <button
                      type="button"
                      onClick={handleDeepDive}
                      disabled={isGeneratingQuestions || isLoading || !originalIdea.trim()}
                      className="dz-btn-secondary justify-center w-full sm:w-auto"
                    >
                      {isGeneratingQuestions ? 'Generating...' : 'Ask 3 follow-ups'}
                    </button>
                    <button
                      type="submit"
                      disabled={isGeneratingQuestions || isLoading || !originalIdea.trim()}
                      className="dz-btn-primary justify-center w-full sm:w-auto"
                    >
                      Run live validation
                    </button>
                  </>
                ) : (
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="dz-btn-primary justify-center w-full sm:w-auto"
                  >
                    Submit validation
                  </button>
                )}
              </div>
            </div>
          </form>

          {/* Sample Prompts & Daily Problem Feed */}
          {!analysis && !isLoading && !generatedQuestions && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {EXAMPLES.map((ex, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setOriginalIdea(ex.idea);
                      setGeography(ex.geo);
                    }}
                    className="dz-sheet p-4 text-left hover:border-[#1a4be0]/50 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
                  >
                    <div>
                      <div className="dz-mono text-[11px] text-[#1a4be0] mb-1">{ex.geo}</div>
                      <div className="text-sm font-medium text-[#111111] mb-1.5">{ex.title}</div>
                      <p className="text-xs text-[#6b6b6b] line-clamp-3 leading-relaxed">{ex.idea}</p>
                    </div>
                    <span className="text-xs font-medium text-[#1a4be0]">Load prompt &rarr;</span>
                  </button>
                ))}
              </div>

              {problemFeed.length > 0 && (
                <div className="dz-sheet p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="dz-mono text-[11px] font-medium text-[#1a4be0]">
                        DAILY STARTUP PROBLEM FEED
                      </span>
                      <h2 className="text-sm font-medium text-[#111111]">
                        Uncrowded pain points &amp; live Ask HN threads — clone &amp; validate
                      </h2>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {problemFeed.slice(0, 4).map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setOriginalIdea(p.idea);
                          setGeography(p.geography === 'USA' || p.geography === 'WLD' ? p.geography : 'IND');
                        }}
                        className="p-3.5 rounded-lg bg-[#f4f4f4] border border-black/10 hover:border-[#1a4be0]/50 text-left transition-colors flex flex-col justify-between gap-2 cursor-pointer"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="dz-mono text-[11px] text-[#1a4be0]">{p.sector}</span>
                            <span className="dz-mono text-[11px] text-[#6b6b6b]">{p.source}</span>
                          </div>
                          <div className="text-xs font-medium text-[#111111] line-clamp-2">{p.title}</div>
                          <p className="text-[11px] text-[#6b6b6b] mt-1 line-clamp-2">{p.why_now}</p>
                        </div>
                        <span className="text-[11px] font-medium text-[#1a4be0]">
                          Clone &amp; validate &rarr;
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Loading or Result */}
        {isLoading && <LivePipelineLoader />}
        {analysis && !isLoading && (
          <Dashboard
            key={`${selectedIdeaId ?? 'live'}-${analysis.evidence_package?.generated_at ?? analysis.markdown_text.slice(0, 24)}`}
            analysis={analysis}
            startupIdea={originalIdea}
            backendUrl={BACKEND_URL}
          />
        )}
      </main>

      {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
    </div>
  );
}

export default App;
