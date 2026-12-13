import React, { useState } from 'react';
import {
  MessageCircle,
  ClipboardList,
  FileSearch,
  Send,
  Copy,
  Check,
  Loader2,
  Sparkles,
} from 'lucide-react';
import type { EvidencePackage } from './EvidencePanel';

interface ICPPersona {
  id: string;
  name: string;
  role: string;
  company_profile: string;
  monthly_budget: string;
  current_workaround: string;
  top_objection: string;
}

interface OutreachKit {
  hero_headline: string;
  hero_subheadline: string;
  reddit_post: string;
  linkedin_dm: string;
  cold_email_subject: string;
  cold_email_body: string;
}

interface DiscoveryKit {
  personas: ICPPersona[];
  mom_test_questions: string[];
  mom_test_traps_to_avoid: string[];
  outreach_kit: OutreachKit;
}

interface ChatTurn {
  role: 'founder' | 'persona';
  content: string;
  objection_strength?: string;
  follow_up_hint?: string;
}

interface TranscriptResult {
  recurring_pain_points: string[];
  willingness_to_pay_signals: string[];
  feature_requests: string[];
  score_delta: number;
  adjusted_score_reason: string;
  next_experiment: string;
}

interface DiscoveryWorkspacePanelProps {
  startupIdea: string;
  geography: string;
  currentScore: number;
  evidencePackage?: EvidencePackage;
  backendUrl: string;
}

type DiscoveryTab = 'icp' | 'momtest' | 'transcript' | 'outreach';

export const DiscoveryWorkspacePanel: React.FC<DiscoveryWorkspacePanelProps> = ({
  startupIdea,
  geography,
  currentScore,
  evidencePackage,
  backendUrl,
}) => {
  const [kit, setKit] = useState<DiscoveryKit | null>(null);
  const [loadingKit, setLoadingKit] = useState(false);
  const [kitError, setKitError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DiscoveryTab>('icp');

  // Synthetic ICP Focus Group Chat state
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>('');
  const [chatInput, setChatInput] = useState<string>('');
  const [chatHistories, setChatHistories] = useState<Record<string, ChatTurn[]>>({});
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Transcript Analyzer state
  const [transcriptText, setTranscriptText] = useState('');
  const [transcriptResult, setTranscriptResult] = useState<TranscriptResult | null>(null);
  const [analyzingTranscript, setAnalyzingTranscript] = useState(false);
  const [transcriptError, setTranscriptError] = useState<string | null>(null);

  // Clipboard state
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    });
  };

  const handleGenerateKit = async () => {
    setLoadingKit(true);
    setKitError(null);
    try {
      const resp = await fetch(`${backendUrl}/discovery-kit`, {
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
        throw new Error(err?.detail || 'Failed to generate discovery workspace.');
      }
      const data: DiscoveryKit = await resp.json();
      setKit(data);
      if (data.personas.length > 0) {
        setSelectedPersonaId(data.personas[0].id);
      }
    } catch (err: unknown) {
      const eObj = err as { message?: string };
      setKitError(eObj?.message || 'Unable to generate discovery kit.');
    } finally {
      setLoadingKit(false);
    }
  };

  const selectedPersona = kit?.personas.find((p) => p.id === selectedPersonaId) || kit?.personas[0];
  const currentChat = selectedPersona ? chatHistories[selectedPersona.id] || [] : [];

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPersona || !chatInput.trim()) return;

    const msg = chatInput.trim();
    setChatInput('');
    const prevTurns = chatHistories[selectedPersona.id] || [];
    const updatedTurns: ChatTurn[] = [...prevTurns, { role: 'founder', content: msg }];
    setChatHistories((prev) => ({ ...prev, [selectedPersona.id]: updatedTurns }));
    setChatLoading(true);
    setChatError(null);

    try {
      const resp = await fetch(`${backendUrl}/icp-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startup_idea: startupIdea,
          persona: selectedPersona,
          user_message: msg,
          history: prevTurns.map((t) => ({ role: t.role, content: t.content })),
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => null);
        throw new Error(err?.detail || 'ICP chat failed.');
      }
      const data = await resp.json();
      setChatHistories((prev) => ({
        ...prev,
        [selectedPersona.id]: [
          ...updatedTurns,
          {
            role: 'persona',
            content: data.reply,
            objection_strength: data.objection_strength,
            follow_up_hint: data.follow_up_hint,
          },
        ],
      }));
    } catch (err: unknown) {
      const eObj = err as { message?: string };
      setChatError(eObj?.message || 'Unable to get buyer reply right now.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleAnalyzeTranscript = async (e: React.FormEvent) => {
    e.preventDefault();
    if (transcriptText.trim().length < 20) {
      setTranscriptError('Paste at least a few sentences of call notes or interview transcript.');
      return;
    }
    setAnalyzingTranscript(true);
    setTranscriptError(null);
    try {
      const resp = await fetch(`${backendUrl}/analyze-transcript`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startup_idea: startupIdea,
          transcript: transcriptText,
          current_score: currentScore,
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => null);
        throw new Error(err?.detail || 'Transcript analysis failed.');
      }
      const data: TranscriptResult = await resp.json();
      setTranscriptResult(data);
    } catch (err: unknown) {
      const eObj = err as { message?: string };
      setTranscriptError(eObj?.message || 'Unable to analyze transcript.');
    } finally {
      setAnalyzingTranscript(false);
    }
  };

  if (!kit) {
    return (
      <section className="dz-sheet p-6 md:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="dz-mono text-[12px] text-[#1a4be0] font-medium">
            CUSTOMER INTERVIEWS &amp; MESSAGE TEMPLATES
          </span>
          <h3 className="text-lg font-medium text-[#111111]">
            Test Buyers, Interview Questions, Call Notes &amp; Outreach Drafts
          </h3>
          <p className="text-sm text-[#6b6b6b]">
            Practice pitching 3 realistic customers, get unbiased interview questions, turn call notes into insights, and copy outreach messages.
          </p>
          {kitError && <p className="text-xs text-red-700 pt-1">{kitError}</p>}
        </div>
        <button
          type="button"
          onClick={handleGenerateKit}
          disabled={loadingKit}
          className="dz-btn-primary shrink-0"
        >
          {loadingKit ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Preparing workspace...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Open Discovery Kit
            </>
          )}
        </button>
      </section>
    );
  }

  const tabs: Array<{ id: DiscoveryTab; label: string; icon: React.ReactNode }> = [
    { id: 'icp', label: 'Practice With Buyers', icon: <MessageCircle className="w-3.5 h-3.5" /> },
    { id: 'momtest', label: 'Interview Questions', icon: <ClipboardList className="w-3.5 h-3.5" /> },
    { id: 'transcript', label: 'Analyze Call Notes', icon: <FileSearch className="w-3.5 h-3.5" /> },
    { id: 'outreach', label: 'Outreach Messages', icon: <Send className="w-3.5 h-3.5" /> },
  ];

  return (
    <section className="dz-sheet p-6 md:p-8 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-black/10">
        <div>
          <span className="dz-mono text-[12px] text-[#1a4be0] font-medium">
            TALK TO REAL &amp; TEST BUYERS · {geography}
          </span>
          <h3 className="text-xl font-medium text-[#111111] mt-0.5">
            Test your pitch, interview questions &amp; call notes
          </h3>
        </div>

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
      </div>

      {/* TAB 1: SYNTHETIC ICP FOCUS GROUP */}
      {activeTab === 'icp' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-3">
            {kit.personas.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPersonaId(p.id)}
                className={`w-full text-left p-4 rounded-lg border transition-colors cursor-pointer space-y-2 ${
                  selectedPersona?.id === p.id
                    ? 'bg-white border-[#1a4be0]'
                    : 'bg-[#f4f4f4] border-black/10 hover:border-black/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[#111111]">{p.name}</span>
                  <span className="dz-mono text-[11px] text-[#1a4be0]">{p.monthly_budget}</span>
                </div>
                <div className="text-xs font-medium text-[#262626]">{p.role}</div>
                <div className="text-xs text-[#6b6b6b]">{p.company_profile}</div>
                <div className="text-[12px] text-[#6b6b6b] pt-1 border-t border-black/8">
                  <strong className="text-[#111111] font-medium">Workaround:</strong> {p.current_workaround}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between p-4 rounded-lg bg-[#f4f4f4] border border-black/10 min-h-[340px]">
            {selectedPersona && (
              <>
                <div className="pb-3 mb-3 border-b border-black/10 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium text-[#111111]">
                      Pitching {selectedPersona.name} ({selectedPersona.role})
                    </div>
                    <div className="text-xs text-[#6b6b6b]">
                      Primary pushback: {selectedPersona.top_objection}
                    </div>
                  </div>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto max-h-[260px] pr-1 mb-3">
                  {currentChat.length === 0 ? (
                    <div className="text-xs text-[#6b6b6b] bg-white p-3.5 rounded border border-black/10">
                      Test your value proposition or pricing anchor below. Expect realistic buyer skepticism rather than polite praise.
                    </div>
                  ) : (
                    currentChat.map((turn, idx) => (
                      <div
                        key={idx}
                        className={`p-3 rounded-lg text-sm ${
                          turn.role === 'founder'
                            ? 'bg-[#111111] text-white ml-8'
                            : 'bg-white text-[#111111] border border-black/10 mr-8 space-y-2'
                        }`}
                      >
                        <div className="leading-relaxed">{turn.content}</div>
                        {turn.follow_up_hint && (
                          <div className="text-[11px] text-[#1a4be0] pt-1.5 border-t border-black/8">
                            Mom-Test tip ({turn.objection_strength}): {turn.follow_up_hint}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {chatError && <p className="text-xs text-red-700 mb-2">{chatError}</p>}
                <form onSubmit={handleSendChat} className="flex gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={`Pitch ${selectedPersona.name} or ask about switching from spreadsheets...`}
                    className="dz-input flex-1 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={chatLoading || !chatInput.trim()}
                    className="dz-btn-primary h-10 px-4 text-sm shrink-0"
                  >
                    {chatLoading ? 'Thinking...' : 'Ask'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MOM-TEST INTERVIEW SCRIPT */}
      {activeTab === 'momtest' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-medium text-[#111111]">Non-leading discovery questions</h4>
              <button
                type="button"
                onClick={() => handleCopy('mom', kit.mom_test_questions.map((q, i) => `${i + 1}. ${q}`).join('\n'))}
                className="dz-btn-secondary h-8 px-3 text-xs"
              >
                {copiedKey === 'mom' ? <Check className="w-3.5 h-3.5 text-[#1a4be0]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'mom' ? 'Copied' : 'Copy script'}
              </button>
            </div>
            <ol className="divide-y divide-black/8 rounded-lg border border-black/10 bg-[#f4f4f4]">
              {kit.mom_test_questions.map((q, idx) => (
                <li key={idx} className="p-3.5 text-sm text-[#111111] flex gap-3">
                  <span className="dz-mono text-xs text-[#1a4be0] font-medium pt-0.5">0{idx + 1}</span>
                  <span>{q}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="lg:col-span-4 space-y-3">
            <h4 className="text-sm font-medium text-[#111111]">False-positive traps to avoid</h4>
            <div className="p-4 rounded-lg bg-[#111111] text-white space-y-3 text-[13px]">
              {kit.mom_test_traps_to_avoid.map((trap, i) => (
                <p key={i} className="text-[#e5e5e5] leading-relaxed pb-2.5 border-b border-white/10 last:border-0 last:pb-0">
                  {trap}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: INTERVIEW TRANSCRIPT ANALYZER */}
      {activeTab === 'transcript' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleAnalyzeTranscript} className="lg:col-span-6 space-y-3">
            <label htmlFor="call-transcript" className="block text-sm font-medium text-[#111111]">
              Paste customer discovery notes or call transcript
            </label>
            <textarea
              id="call-transcript"
              rows={7}
              value={transcriptText}
              onChange={(e) => setTranscriptText(e.target.value)}
              placeholder="Example: Talked to CFO at a 40-person distributor. Spends 6 hours every month-end matching GST invoices manually in Excel and already pays INR 2,000/mo for an accountant plugin that misses GSTR-2B mismatches..."
              className="dz-input w-full p-3.5 text-sm leading-relaxed"
            />
            {transcriptError && <p className="text-xs text-red-700">{transcriptError}</p>}
            <button type="submit" disabled={analyzingTranscript} className="dz-btn-primary text-sm">
              {analyzingTranscript ? 'Extracting evidence...' : 'Analyze transcript & update score'}
            </button>
          </form>

          <div className="lg:col-span-6">
            {transcriptResult ? (
              <div className="p-5 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-black/10">
                  <div>
                    <div className="dz-mono text-[11px] text-[#6b6b6b]">EVIDENCE-ADJUSTED VIABILITY</div>
                    <div className="dz-mono text-2xl font-medium text-[#111111]">
                      {Math.max(5, Math.min(98, currentScore + transcriptResult.score_delta))} / 100
                      <span
                        className={`ml-2 text-sm ${
                          transcriptResult.score_delta >= 0 ? 'text-[#1a4be0]' : 'text-red-700'
                        }`}
                      >
                        ({transcriptResult.score_delta >= 0 ? '+' : ''}
                        {transcriptResult.score_delta})
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[#262626]">{transcriptResult.adjusted_score_reason}</p>

                <div className="space-y-3 text-xs">
                  <div className="bg-white p-3 rounded border border-black/8 space-y-1">
                    <div className="dz-mono text-[11px] font-medium text-[#111111]">RECURRING PAIN POINTS</div>
                    {transcriptResult.recurring_pain_points.map((pt, i) => (
                      <div key={i} className="text-[#262626]">&bull; {pt}</div>
                    ))}
                  </div>
                  <div className="bg-white p-3 rounded border border-black/8 space-y-1">
                    <div className="dz-mono text-[11px] font-medium text-[#1a4be0]">PROOF BUYERS WILL PAY</div>
                    {transcriptResult.willingness_to_pay_signals.map((w, i) => (
                      <div key={i} className="text-[#262626]">&bull; {w}</div>
                    ))}
                  </div>
                  <div className="bg-white p-3 rounded border border-black/8 space-y-1">
                    <div className="dz-mono text-[11px] font-medium text-[#111111]">NEXT EXPERIMENT</div>
                    <div className="text-[#262626]">{transcriptResult.next_experiment}</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-5 rounded-lg bg-[#f4f4f4] border border-black/10 text-sm text-[#6b6b6b] h-full flex items-center">
                Paste notes from a real founder call to extract concrete pain points, budget proof, and compute an updated viability delta.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: COLD OUTREACH & WAITLIST COPY KIT */}
      {activeTab === 'outreach' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="dz-mono text-[11px] font-medium text-[#1a4be0]">WAITLIST HERO COPY</span>
              <button
                type="button"
                onClick={() =>
                  handleCopy('hero', `${kit.outreach_kit.hero_headline}\n\n${kit.outreach_kit.hero_subheadline}`)
                }
                className="text-xs text-[#111111] hover:text-[#1a4be0] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'hero' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'hero' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="text-sm font-medium text-[#111111]">{kit.outreach_kit.hero_headline}</div>
            <p className="text-xs text-[#262626] leading-relaxed">{kit.outreach_kit.hero_subheadline}</p>
          </div>

          <div className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="dz-mono text-[11px] font-medium text-[#1a4be0]">LINKEDIN DISCOVERY DM</span>
              <button
                type="button"
                onClick={() => handleCopy('li', kit.outreach_kit.linkedin_dm)}
                className="text-xs text-[#111111] hover:text-[#1a4be0] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'li' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'li' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="text-xs text-[#262626] leading-relaxed whitespace-pre-line">{kit.outreach_kit.linkedin_dm}</p>
          </div>

          <div className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="dz-mono text-[11px] font-medium text-[#1a4be0]">REDDIT THREAD DRAFT</span>
              <button
                type="button"
                onClick={() => handleCopy('reddit', kit.outreach_kit.reddit_post)}
                className="text-xs text-[#111111] hover:text-[#1a4be0] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'reddit' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'reddit' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="text-xs text-[#262626] leading-relaxed whitespace-pre-line">{kit.outreach_kit.reddit_post}</p>
          </div>

          <div className="p-4 rounded-lg bg-[#f4f4f4] border border-black/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="dz-mono text-[11px] font-medium text-[#1a4be0]">COLD EMAIL</span>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    'email',
                    `Subject: ${kit.outreach_kit.cold_email_subject}\n\n${kit.outreach_kit.cold_email_body}`
                  )
                }
                className="text-xs text-[#111111] hover:text-[#1a4be0] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === 'email' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'email' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <div className="text-xs font-medium text-[#111111]">Subject: {kit.outreach_kit.cold_email_subject}</div>
            <p className="text-xs text-[#262626] leading-relaxed whitespace-pre-line">{kit.outreach_kit.cold_email_body}</p>
          </div>
        </div>
      )}
    </section>
  );
};
