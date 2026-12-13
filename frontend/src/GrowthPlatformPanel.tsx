import React, { useState } from 'react';
import { Archive, Award, Code2, Copy, Check, Loader2 } from 'lucide-react';

export interface GraveyardMatch {
  company: string;
  sector: string;
  year_closed: number;
  match_reason: string;
  summary: string;
  root_mistake: string;
  safeguard: string;
}

interface GrowthPlatformPanelProps {
  startupIdea: string;
  sector?: string;
  score: number;
  graveyardMatches?: GraveyardMatch[];
  backendUrl: string;
}

export const GrowthPlatformPanel: React.FC<GrowthPlatformPanelProps> = ({
  startupIdea,
  sector,
  score,
  graveyardMatches: initialMatches,
  backendUrl,
}) => {
  const [matches, setMatches] = useState<GraveyardMatch[] | undefined>(initialMatches);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const badgeUrl = `${backendUrl}/badge.svg?score=${Math.round(score)}`;
  const mdSnippet = `[![Validated on DayZero AI](${badgeUrl})](https://dayzeroai.vercel.app)`;
  const htmlSnippet = `<a href="https://dayzeroai.vercel.app" target="_blank" rel="noopener noreferrer"><img src="${badgeUrl}" alt="Validated on DayZero AI (${score}/100)" /></a>`;
  const curlSnippet = `curl -X POST ${backendUrl}/v1/validate \\\n  -H "Content-Type: application/json" \\\n  -d '{"startup_idea": "${startupIdea.replace(/"/g, '').slice(0, 80)}", "geography": "IND"}'`;

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    });
  };

  const handleFetchMatches = async () => {
    setLoadingMatches(true);
    try {
      const resp = await fetch(`${backendUrl}/graveyard-match`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startup_idea: startupIdea, sector }),
      });
      if (resp.ok) {
        const data = await resp.json();
        setMatches(data.matches || []);
      }
    } finally {
      setLoadingMatches(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 no-print">
      {/* Left 7 cols: Startup Graveyard / Postmortem Matcher */}
      <section className="lg:col-span-7 dz-sheet p-6 md:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-black/10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Archive className="w-4 h-4 text-[#1a4be0]" />
              <span className="dz-mono text-[12px] font-medium text-[#1a4be0]">
                LESSONS FROM FAILED STARTUPS
              </span>
            </div>
            <h3 className="text-xl font-medium text-[#111111]">
              Similar past startups &amp; mistakes to avoid
            </h3>
          </div>
          {(!matches || matches.length === 0) && (
            <button
              type="button"
              onClick={handleFetchMatches}
              disabled={loadingMatches}
              className="dz-btn-secondary h-9 px-3.5 text-xs shrink-0"
            >
              {loadingMatches ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              {loadingMatches ? 'Matching...' : 'Show Past Mistakes'}
            </button>
          )}
        </div>

        {matches && matches.length > 0 ? (
          <div className="space-y-3.5">
            {matches.map((m, idx) => (
              <article
                key={idx}
                className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-medium text-[#111111]">{m.company}</span>
                    <span className="dz-mono text-xs text-[#6b6b6b] ml-2">
                      &middot; Closed {m.year_closed} &middot; {m.sector}
                    </span>
                  </div>
                  <span className="dz-mono text-[11px] px-2 py-0.5 rounded bg-white border border-black/12 text-[#111111]">
                    {m.match_reason}
                  </span>
                </div>
                <p className="text-xs text-[#6b6b6b]">{m.summary}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
                  <div className="p-3 rounded bg-white border border-black/8">
                    <div className="dz-mono text-[11px] text-red-700 mb-1">MISTAKE TO AVOID</div>
                    <p className="text-[#262626] leading-relaxed">{m.root_mistake}</p>
                  </div>
                  <div className="p-3 rounded bg-white border border-black/8">
                    <div className="dz-mono text-[11px] text-[#1a4be0] mb-1">YOUR SAFEGUARD</div>
                    <p className="text-[#262626] leading-relaxed">{m.safeguard}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#6b6b6b]">
            Click Show Past Mistakes to compare your idea against similar startups that shut down.
          </p>
        )}
      </section>

      {/* Right 5 cols: Embeddable Validation Badge + Programmatic REST API */}
      <section className="lg:col-span-5 dz-sheet p-6 md:p-8 flex flex-col justify-between gap-6">
        <div className="space-y-4">
          <div className="pb-4 border-b border-black/10">
            <div className="flex items-center gap-2 mb-1">
              <Award className="w-4 h-4 text-[#1a4be0]" />
              <span className="dz-mono text-[12px] font-medium text-[#1a4be0]">
                EMBEDDABLE BADGE &amp; API
              </span>
            </div>
            <h3 className="text-xl font-medium text-[#111111]">Share score or automate</h3>
          </div>

          <div className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-3">
            <div className="text-xs font-medium text-[#111111]">Live SVG badge preview</div>
            <div className="bg-white p-3 rounded border border-black/10 inline-block">
              <img src={badgeUrl} alt={`Validated on DayZero AI (${score}/100)`} className="h-7 w-auto" />
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleCopy('md-badge', mdSnippet)}
                className="dz-btn-secondary h-8 px-3 text-xs"
              >
                {copiedKey === 'md-badge' ? <Check className="w-3.5 h-3.5 text-[#1a4be0]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'md-badge' ? 'Copied MD' : 'Copy Markdown'}
              </button>
              <button
                type="button"
                onClick={() => handleCopy('html-badge', htmlSnippet)}
                className="dz-btn-secondary h-8 px-3 text-xs"
              >
                {copiedKey === 'html-badge' ? <Check className="w-3.5 h-3.5 text-[#1a4be0]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'html-badge' ? 'Copied HTML' : 'Copy HTML'}
              </button>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[#111111] text-white space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Code2 className="w-4 h-4 text-[#93c5fd]" />
                <span className="dz-mono text-[11px] text-[#a3a3a3]">PROGRAMMATIC REST API</span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy('curl', curlSnippet)}
                className="text-xs text-white hover:text-[#93c5fd] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'curl' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'curl' ? 'Copied' : 'Copy cURL'}
              </button>
            </div>
            <p className="text-xs text-[#a3a3a3]">
              Incubator &amp; hackathon webhook endpoint (<code className="text-white">POST /v1/validate</code>):
            </p>
            <pre className="text-[11px] dz-mono text-[#e5e5e5] bg-black/40 p-2.5 rounded overflow-x-auto leading-relaxed">
              {curlSnippet}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
};
