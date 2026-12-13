import React, { useState } from 'react';
import { ShieldAlert, Users, Loader2, Sparkles } from 'lucide-react';
import type { EvidencePackage } from './EvidencePanel';

export interface CriticVerdict {
  persona: string;
  role_focus: string;
  stance: string;
  headline: string;
  top_objection: string;
  evidence_cited: string;
  actionable_fix: string;
}

export interface MoatVector {
  axis: string;
  score: number;
  rationale: string;
}

export interface MoatAnalysis {
  wrapper_trap_risk: string;
  wrapper_trap_score: number;
  foundation_model_threat: string;
  moat_vectors: MoatVector[];
  recommended_defensibility_play: string;
}

interface CriticMoatPanelProps {
  criticPanel?: CriticVerdict[];
  moatAnalysis?: MoatAnalysis;
  startupIdea: string;
  geography: string;
  evidencePackage?: EvidencePackage;
  backendUrl: string;
}

function getStanceClasses(stance: string): string {
  const s = stance.toLowerCase();
  if (s === 'bullish') {
    return 'bg-[#1a4be0]/10 text-[#1a4be0] border-[#1a4be0]/25';
  }
  if (s === 'skeptical' || s === 'bearish') {
    return 'bg-red-50 text-red-800 border-red-200';
  }
  if (s === 'warning') {
    return 'bg-amber-50 text-amber-900 border-amber-200';
  }
  return 'bg-[#f4f4f4] text-[#111111] border-black/15';
}

function getTrapBadgeClasses(risk: string): string {
  const r = risk.toLowerCase();
  if (r === 'low') {
    return 'bg-[#1a4be0]/10 text-[#1a4be0] border-[#1a4be0]/25';
  }
  if (r === 'high') {
    return 'bg-red-50 text-red-800 border-red-200';
  }
  return 'bg-[#f4f4f4] text-[#111111] border-black/15';
}

export const CriticMoatPanel: React.FC<CriticMoatPanelProps> = ({
  criticPanel: initialCritics,
  moatAnalysis: initialMoat,
  startupIdea,
  geography,
  evidencePackage,
  backendUrl,
}) => {
  const [critics, setCritics] = useState<CriticVerdict[] | undefined>(initialCritics);
  const [moat, setMoat] = useState<MoatAnalysis | undefined>(initialMoat);
  const [activePersona, setActivePersona] = useState<string>('ALL');
  const [loadingAudit, setLoadingAudit] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const handleRunAudit = async () => {
    setLoadingAudit(true);
    setAuditError(null);
    try {
      const resp = await fetch(`${backendUrl}/critic-panel`, {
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
        throw new Error(err?.detail || 'Failed to run Critic & Moat audit.');
      }
      const data = await resp.json();
      setCritics(data.critic_panel);
      setMoat(data.moat_analysis);
    } catch (err: unknown) {
      const eObj = err as { message?: string };
      setAuditError(eObj?.message || 'Unable to run audit.');
    } finally {
      setLoadingAudit(false);
    }
  };

  if (!critics || critics.length === 0 || !moat) {
    return (
      <section className="dz-sheet p-6 md:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="dz-mono text-[12px] text-[#1a4be0] font-medium">
            HONEST CRITIQUE &amp; BIG-TECH RISK
          </span>
          <h3 className="text-lg font-medium text-[#111111]">
            4-Perspective Review &amp; Copycat Protection Check
          </h3>
          <p className="text-sm text-[#6b6b6b]">
            Test your idea from 4 tough angles (investor, buyer, engineer, legal) and check whether big AI platforms could easily copy it.
          </p>
          {auditError && <p className="text-xs text-red-700 pt-1">{auditError}</p>}
        </div>
        <button
          type="button"
          onClick={handleRunAudit}
          disabled={loadingAudit}
          className="dz-btn-primary shrink-0"
        >
          {loadingAudit ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Checking...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Run Risk &amp; Copycat Check
            </>
          )}
        </button>
      </section>
    );
  }

  const visibleCritics =
    activePersona === 'ALL' ? critics : critics.filter((c) => c.persona === activePersona);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left 7 cols: Multi-Agent Critic Panel */}
      <section className="lg:col-span-7 dz-sheet p-6 md:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-black/10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Users className="w-4 h-4 text-[#1a4be0]" />
              <span className="dz-mono text-[12px] font-medium text-[#1a4be0]">
                4-PERSPECTIVE REVIEW
              </span>
            </div>
            <h3 className="text-xl font-medium text-[#111111]">Tough questions before you build</h3>
          </div>

          <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-[#f4f4f4] border border-black/10">
            <button
              type="button"
              onClick={() => setActivePersona('ALL')}
              className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                activePersona === 'ALL'
                  ? 'bg-white text-[#111111] border border-black/10'
                  : 'text-[#6b6b6b] hover:text-[#111111]'
              }`}
            >
              All ({critics.length})
            </button>
            {critics.map((c) => (
              <button
                key={c.persona}
                type="button"
                onClick={() => setActivePersona(c.persona)}
                className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer transition-colors ${
                  activePersona === c.persona
                    ? 'bg-white text-[#111111] border border-black/10'
                    : 'text-[#6b6b6b] hover:text-[#111111]'
                }`}
              >
                {c.persona.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {visibleCritics.map((critic, idx) => (
            <article
              key={idx}
              className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-medium text-[#111111]">{critic.persona}</span>
                  <span className="text-xs text-[#6b6b6b] ml-2">&middot; {critic.role_focus}</span>
                </div>
                <span
                  className={`dz-mono text-[11px] font-medium px-2 py-0.5 rounded border ${getStanceClasses(
                    critic.stance
                  )}`}
                >
                  {critic.stance}
                </span>
              </div>

              <p className="text-sm font-medium text-[#111111] leading-snug">{critic.headline}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[13px] pt-1">
                <div className="bg-white p-3 rounded border border-black/8">
                  <div className="dz-mono text-[11px] text-[#6b6b6b] mb-1">TOP OBJECTION</div>
                  <p className="text-[#262626] leading-relaxed">{critic.top_objection}</p>
                </div>
                <div className="bg-white p-3 rounded border border-black/8">
                  <div className="dz-mono text-[11px] text-[#1a4be0] mb-1">ACTIONABLE MITIGATION</div>
                  <p className="text-[#262626] leading-relaxed">{critic.actionable_fix}</p>
                </div>
              </div>

              <div className="dz-mono text-[11px] text-[#6b6b6b]">
                Evidence cited: {critic.evidence_cited}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Right 5 cols: Wrapper-Trap & Moat Analyzer */}
      <section className="lg:col-span-5 dz-sheet p-6 md:p-8 flex flex-col justify-between gap-6">
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-black/10">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <ShieldAlert className="w-4 h-4 text-[#1a4be0]" />
                <span className="dz-mono text-[12px] font-medium text-[#1a4be0]">
                  COPYCAT &amp; BIG-TECH RISK CHECK
                </span>
              </div>
              <h3 className="text-xl font-medium text-[#111111]">How hard is this to copy?</h3>
            </div>
            <div className="text-right shrink-0">
              <div className="dz-mono text-2xl font-medium text-[#111111]">
                {moat.wrapper_trap_score}
                <span className="text-sm text-[#6b6b6b]"> / 100</span>
              </div>
              <span
                className={`inline-block mt-1 dz-mono text-[11px] font-medium px-2 py-0.5 rounded border ${getTrapBadgeClasses(
                  moat.wrapper_trap_risk
                )}`}
              >
                {moat.wrapper_trap_risk} Copycat Risk
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-[#f4f4f4] border border-black/10 text-[13px] space-y-1">
            <div className="dz-mono text-[11px] font-medium text-[#111111]">
              COULD OPENAI OR GOOGLE REPLACE THIS?
            </div>
            <p className="text-[#262626] leading-relaxed">{moat.foundation_model_threat}</p>
          </div>

          <div className="space-y-3.5">
            {moat.moat_vectors.map((vec, i) => (
              <div key={i} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-[#111111]">{vec.axis}</span>
                  <span className="dz-mono text-[13px] font-medium text-[#1a4be0]">
                    {vec.score} / 100
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#f4f4f4] border border-black/8 overflow-hidden">
                  <div
                    className="h-full bg-[#1a4be0] rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(4, Math.min(100, vec.score))}%` }}
                  />
                </div>
                <p className="text-[12px] text-[#6b6b6b] leading-snug">{vec.rationale}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-lg bg-[#111111] text-white space-y-1.5">
          <div className="dz-mono text-[11px] text-[#a3a3a3]">HOW TO PROTECT YOUR EDGE</div>
          <p className="text-[13px] text-[#f4f4f4] leading-relaxed">
            {moat.recommended_defensibility_play}
          </p>
        </div>
      </section>
    </div>
  );
};
