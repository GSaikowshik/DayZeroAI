import React, { useState, useEffect } from 'react';
import {
  ListChecks,
  FileCode2,
  Terminal,
  CalendarDays,
  Copy,
  Check,
  Loader2,
  Sparkles,
  Download,
} from 'lucide-react';
import type { EvidencePackage } from './EvidencePanel';

interface MVPFeatureItem {
  feature: string;
  moscow: string;
  reach: number;
  impact: number;
  confidence: number;
  effort_days: number;
  rice_score: number;
  rationale: string;
}

interface PRDArchitecture {
  product_title: string;
  problem_statement: string;
  primary_user_flow: string[];
  non_goals_v1: string[];
  postgres_schema_sql: string;
  api_endpoints: Array<{ method: string; path: string; purpose: string }>;
  free_tier_stack: string[];
}

interface CodingPromptPack {
  antigravity_prompt: string;
  cursor_rules_prompt: string;
  claude_code_prompt: string;
}

interface GTMPhaseTask {
  id: string;
  weeks: string;
  phase: string;
  task: string;
  success_metric: string;
}

interface MVPBlueprint {
  ship_in_14_days_summary: string;
  features: MVPFeatureItem[];
  prd_architecture: PRDArchitecture;
  coding_prompt_pack: CodingPromptPack;
  gtm_playbook_90d: GTMPhaseTask[];
}

interface ExecutionBlueprintPanelProps {
  startupIdea: string;
  geography: string;
  evidencePackage?: EvidencePackage;
  backendUrl: string;
}

type BlueprintTab = 'moscow' | 'prd' | 'prompts' | 'gtm';

function getMoscowBadge(moscow: string): string {
  const m = moscow.toLowerCase();
  if (m.includes('must')) {
    return 'bg-[#1a4be0]/10 text-[#1a4be0] border-[#1a4be0]/25';
  }
  if (m.includes('scope') || m.includes('defer') || m.includes('won')) {
    return 'bg-red-50 text-red-800 border-red-200';
  }
  return 'bg-[#f4f4f4] text-[#111111] border-black/15';
}

export const ExecutionBlueprintPanel: React.FC<ExecutionBlueprintPanelProps> = ({
  startupIdea,
  geography,
  evidencePackage,
  backendUrl,
}) => {
  const [blueprint, setBlueprint] = useState<MVPBlueprint | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<BlueprintTab>('moscow');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const storageKey = `dz_gtm_${startupIdea.slice(0, 48).replace(/\s+/g, '_')}`;
  const [completedTasks, setCompletedTasks] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setCompletedTasks(JSON.parse(saved));
    } catch {
      // Ignore storage errors
    }
  }, [storageKey]);

  const toggleTask = (id: string) => {
    setCompletedTasks((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    });
  };

  const handleDownloadBlueprint = () => {
    if (!blueprint) return;
    const md = [
      `# ${blueprint.prd_architecture.product_title}`,
      '',
      blueprint.ship_in_14_days_summary,
      '',
      '## Problem Statement',
      blueprint.prd_architecture.problem_statement,
      '',
      '## Primary User Flow',
      ...blueprint.prd_architecture.primary_user_flow,
      '',
      '## MVP Features (MoSCoW & RICE)',
      ...blueprint.features.map(
        (f) => `- [${f.moscow}] **${f.feature}** (RICE: ${f.rice_score}) — ${f.rationale}`
      ),
      '',
      '## PostgreSQL Schema',
      '```sql',
      blueprint.prd_architecture.postgres_schema_sql,
      '```',
      '',
      '## API Endpoints',
      ...blueprint.prd_architecture.api_endpoints.map((e) => `- \`${e.method} ${e.path}\` — ${e.purpose}`),
      '',
      '## 90-Day GTM Playbook',
      ...blueprint.gtm_playbook_90d.map(
        (t) => `- **${t.weeks} (${t.phase})**: ${t.task} *(Metric: ${t.success_metric})*`
      ),
    ].join('\n');

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dayzero-mvp-blueprint.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerateBlueprint = async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(`${backendUrl}/blueprint-mvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startup_idea: startupIdea,
          geography,
          evidence_package: evidencePackage ?? null,
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => null);
        throw new Error(err?.detail || 'Failed to generate MVP blueprint.');
      }
      const data: MVPBlueprint = await resp.json();
      setBlueprint(data);
    } catch (err: unknown) {
      const eObj = err as { message?: string };
      setError(eObj?.message || 'Unable to generate MVP blueprint.');
    } finally {
      setLoading(false);
    }
  };

  if (!blueprint) {
    return (
      <section className="dz-sheet p-6 md:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="dz-mono text-[12px] text-[#1a4be0] font-medium">
            BUILD &amp; LAUNCH PLAN
          </span>
          <h3 className="text-lg font-medium text-[#111111]">
            14-Day Build Priorities, Tech Plan, Coding Prompts &amp; 90-Day Launch Checklist
          </h3>
          <p className="text-sm text-[#6b6b6b]">
            See which features to build first, get a simple database &amp; app plan, copy ready-to-paste AI coding prompts, and track weekly launch steps.
          </p>
          {error && <p className="text-xs text-red-700 pt-1">{error}</p>}
        </div>
        <button
          type="button"
          onClick={handleGenerateBlueprint}
          disabled={loading}
          className="dz-btn-primary shrink-0"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Building blueprint...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Generate MVP Blueprint
            </>
          )}
        </button>
      </section>
    );
  }

  const tabs: Array<{ id: BlueprintTab; label: string; icon: React.ReactNode }> = [
    { id: 'moscow', label: 'Build Priority', icon: <ListChecks className="w-3.5 h-3.5" /> },
    { id: 'prd', label: 'App & DB Plan', icon: <FileCode2 className="w-3.5 h-3.5" /> },
    { id: 'prompts', label: 'Coding Prompts', icon: <Terminal className="w-3.5 h-3.5" /> },
    { id: 'gtm', label: '90-Day Launch Plan', icon: <CalendarDays className="w-3.5 h-3.5" /> },
  ];

  const completedCount = blueprint.gtm_playbook_90d.filter((t) => completedTasks[t.id]).length;

  return (
    <section className="dz-sheet p-6 md:p-8 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-black/10">
        <div>
          <span className="dz-mono text-[12px] text-[#1a4be0] font-medium">
            EXECUTION &amp; MVP BLUEPRINT · {geography}
          </span>
          <h3 className="text-xl font-medium text-[#111111] mt-0.5">
            {blueprint.prd_architecture.product_title}
          </h3>
          <p className="text-xs text-[#6b6b6b] mt-1">{blueprint.ship_in_14_days_summary}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-[#f4f4f4] border border-black/10">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium cursor-pointer transition-colors ${
                  activeTab === t.id
                    ? 'bg-white text-[#111111] border border-black/10'
                    : 'text-[#6b6b6b] hover:text-[#111111]'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleDownloadBlueprint}
            className="dz-btn-secondary h-9 px-3.5 text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            Export .md
          </button>
        </div>
      </div>

      {/* TAB 1: MOSCOW & RICE FEATURE PRIORITIZER */}
      {activeTab === 'moscow' && (
        <div className="overflow-x-auto rounded-lg border border-black/12 bg-white">
          <table className="w-full text-left text-sm min-w-[640px]">
            <thead className="bg-[#f4f4f4] text-[12px] font-medium text-[#6b6b6b] border-b border-black/10">
              <tr>
                <th className="px-4 py-3">Feature</th>
                <th className="px-4 py-3">When to Build</th>
                <th className="px-3 py-3 text-right">Users</th>
                <th className="px-3 py-3 text-right">Impact</th>
                <th className="px-3 py-3 text-right">Effort (d)</th>
                <th className="px-4 py-3 text-right">Priority Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/8">
              {blueprint.features.map((f, idx) => (
                <tr key={idx}>
                  <td className="px-4 py-3.5">
                    <div className="font-medium text-[#111111]">{f.feature}</div>
                    <div className="text-xs text-[#6b6b6b] mt-0.5">{f.rationale}</div>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className={`dz-mono text-[11px] font-medium px-2 py-0.5 rounded border ${getMoscowBadge(f.moscow)}`}>
                      {f.moscow}
                    </span>
                  </td>
                  <td className="px-3 py-3.5 dz-mono text-right text-[#6b6b6b]">{f.reach}</td>
                  <td className="px-3 py-3.5 dz-mono text-right text-[#6b6b6b]">{f.impact}</td>
                  <td className="px-3 py-3.5 dz-mono text-right text-[#6b6b6b]">{f.effort_days}d</td>
                  <td className="px-4 py-3.5 dz-mono text-right font-medium text-[#1a4be0]">
                    {f.rice_score}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: PRD & POSTGRESQL ARCHITECTURE */}
      {activeTab === 'prd' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-4">
            <div className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-2">
              <div className="dz-mono text-[11px] font-medium text-[#1a4be0]">PROBLEM STATEMENT</div>
              <p className="text-sm text-[#111111] leading-relaxed">
                {blueprint.prd_architecture.problem_statement}
              </p>
            </div>

            <div className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-2">
              <div className="dz-mono text-[11px] font-medium text-[#111111]">PRIMARY USER FLOW</div>
              <div className="space-y-1.5 text-sm text-[#262626]">
                {blueprint.prd_architecture.primary_user_flow.map((step, i) => (
                  <div key={i}>{step}</div>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-2">
              <div className="dz-mono text-[11px] font-medium text-[#111111]">SKIP IN VERSION 1</div>
              <ul className="space-y-1 text-xs text-[#6b6b6b]">
                {blueprint.prd_architecture.non_goals_v1.map((ng, i) => (
                  <li key={i}>&bull; {ng}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-2">
              <div className="dz-mono text-[11px] font-medium text-[#111111]">FREE-TIER STACK</div>
              <ul className="space-y-1 text-xs text-[#262626]">
                {blueprint.prd_architecture.free_tier_stack.map((st, i) => (
                  <li key={i}>&bull; {st}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="rounded-lg border border-black/12 bg-[#111111] text-white overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/15">
                <span className="dz-mono text-[11px] text-[#a3a3a3]">DATABASE TABLES</span>
                <button
                  type="button"
                  onClick={() => handleCopy('sql', blueprint.prd_architecture.postgres_schema_sql)}
                  className="text-xs text-white hover:text-[#93c5fd] inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === 'sql' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'sql' ? 'Copied' : 'Copy SQL'}
                </button>
              </div>
              <pre className="p-4 text-[12px] leading-relaxed dz-mono overflow-x-auto text-[#e5e5e5]">
                {blueprint.prd_architecture.postgres_schema_sql}
              </pre>
            </div>

            <div className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-2.5">
              <div className="dz-mono text-[11px] font-medium text-[#111111]">BACKEND API ROUTES</div>
              <div className="divide-y divide-black/8 bg-white rounded border border-black/10">
                {blueprint.prd_architecture.api_endpoints.map((ep, i) => (
                  <div key={i} className="p-3 text-xs space-y-1">
                    <div className="dz-mono font-medium text-[#111111]">
                      <span className="text-[#1a4be0] mr-2">{ep.method}</span>
                      {ep.path}
                    </div>
                    <div className="text-[#6b6b6b]">{ep.purpose}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: AI CODING PROMPT PACK */}
      {activeTab === 'prompts' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {[
            { key: 'agy', title: 'Antigravity IDE Prompt', body: blueprint.coding_prompt_pack.antigravity_prompt },
            { key: 'cursor', title: 'Cursor (.cursorrules)', body: blueprint.coding_prompt_pack.cursor_rules_prompt },
            { key: 'claude', title: 'Claude Code Prompt', body: blueprint.coding_prompt_pack.claude_code_prompt },
          ].map((item) => (
            <div key={item.key} className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="dz-mono text-[11px] font-medium text-[#1a4be0]">{item.title}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(item.key, item.body)}
                    className="text-xs text-[#111111] hover:text-[#1a4be0] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === item.key ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === item.key ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="p-3 rounded bg-white border border-black/10 text-[12px] leading-relaxed whitespace-pre-wrap dz-mono text-[#262626] max-h-[300px] overflow-y-auto">
                  {item.body}
                </pre>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: 90-DAY GTM PLAYBOOK */}
      {activeTab === 'gtm' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs text-[#6b6b6b]">
            <span>Click milestones to track execution progress (saved locally in your browser).</span>
            <span className="dz-mono font-medium text-[#1a4be0]">
              {completedCount} / {blueprint.gtm_playbook_90d.length} completed
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {blueprint.gtm_playbook_90d.map((item) => {
              const done = Boolean(completedTasks[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleTask(item.id)}
                  className={`text-left p-4 rounded-lg border transition-colors cursor-pointer space-y-2 ${
                    done
                      ? 'bg-white border-[#1a4be0]/40'
                      : 'bg-[#f4f4f4] border-black/10 hover:border-black/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="dz-mono text-[11px] font-medium text-[#1a4be0]">
                      {item.weeks} &middot; {item.phase}
                    </span>
                    <span
                      className={`dz-mono text-[11px] px-2 py-0.5 rounded border ${
                        done
                          ? 'bg-[#1a4be0] text-white border-[#1a4be0]'
                          : 'bg-white text-[#6b6b6b] border-black/15'
                      }`}
                    >
                      {done ? 'Done' : 'Pending'}
                    </span>
                  </div>
                  <p className={`text-sm font-medium ${done ? 'line-through text-[#6b6b6b]' : 'text-[#111111]'}`}>
                    {item.task}
                  </p>
                  <div className="text-xs text-[#6b6b6b]">
                    Success gate: <span className="text-[#111111] font-medium">{item.success_metric}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
