import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from './supabaseClient';
import { AuthModal, type AuthModalMode } from './AuthModal';

interface LandingPageProps {
  initialAuthMode?: AuthModalMode | null;
}

export default function LandingPage({ initialAuthMode = null }: LandingPageProps) {
  const [activeSet, setActiveSet] = useState(0);
  const [collagePaused, setCollagePaused] = useState(false);
  const [marqueePaused, setMarqueePaused] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode | null>(initialAuthMode);
  const [hasSession, setHasSession] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    document.documentElement.classList.add('m-enter-done');
    document.documentElement.dataset.ready = '1';
    supabase.auth.getSession().then(({ data: { session } }) => {
      setHasSession(Boolean(session));
      if (session && initialAuthMode) {
        navigate('/dashboard', { replace: true });
      }
    });
  }, [initialAuthMode, navigate]);

  const openAuth = (mode: AuthModalMode) => {
    setMobileNavOpen(false);
    if (hasSession) {
      navigate('/dashboard');
      return;
    }
    setAuthModalMode(mode);
  };

  useEffect(() => {
    if (collagePaused) return;
    const timer = setInterval(() => {
      setActiveSet((prev) => (prev + 1) % 3);
    }, 3400);
    return () => clearInterval(timer);
  }, [collagePaused]);

  const slideLabels = ['Market numbers', 'Revenue tiers', 'Clear labels'];

  return (
    <div className="dz-landing ground-base min-h-screen flex flex-col">
      {/* Fixed single-bar navigation */}
      <header className="dz-nav">
        <div className="dz-wrap dz-nav__bar">
          <Link className="dz-logo" to="/" onClick={() => setMobileNavOpen(false)}>
            <span className="mark" data-mark="dots" aria-hidden="true" />
            <span>DayZero AI</span>
          </Link>

          <nav className="dz-nav__links" aria-label="Main">
            <a className="dz-nav__link" href="#product">
              Product
            </a>
            <a className="dz-nav__link" href="#signals">
              Signals
            </a>
            <a className="dz-nav__link" href="#workflow">
              Workflow
            </a>
            <a className="dz-nav__link" href="#questions">
              Questions
            </a>
          </nav>

          <div className="hidden lg:flex items-center gap-3">
            {hasSession ? (
              <button type="button" onClick={() => navigate('/dashboard')} className="dz-btn-primary">
                Open workspace
                <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                  <path className="m-arrow__stem" d="M1 6h8" />
                  <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
                </svg>
              </button>
            ) : (
              <>
                <button type="button" onClick={() => openAuth('signin')} className="dz-nav__link cursor-pointer">
                  Sign in
                </button>
                <button type="button" onClick={() => openAuth('signup')} className="dz-btn-primary cursor-pointer">
                  Start validation
                  <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                    <path className="m-arrow__stem" d="M1 6h8" />
                    <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
                  </svg>
                </button>
              </>
            )}
          </div>

          <div className="flex lg:hidden items-center gap-2">
            <button
              type="button"
              onClick={() => openAuth(hasSession ? 'signin' : 'signup')}
              className="dz-btn-primary text-sm px-4 h-10 cursor-pointer"
            >
              {hasSession ? 'Workspace' : 'Start'}
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen((o) => !o)}
              aria-expanded={mobileNavOpen}
              aria-label="Toggle navigation menu"
              className="inline-grid place-items-center w-10 h-10 rounded-full border border-black/15 text-[#111111] cursor-pointer"
            >
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                {mobileNavOpen ? (
                  <path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                ) : (
                  <path d="M2 5h14M2 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="lg:hidden bg-white border-b border-black/12 px-5 py-5 space-y-3 shadow-md">
            <div className="flex flex-col divide-y divide-black/8">
              <a className="py-3 text-base font-medium text-[#111111]" href="#product" onClick={() => setMobileNavOpen(false)}>
                Product
              </a>
              <a className="py-3 text-base font-medium text-[#111111]" href="#signals" onClick={() => setMobileNavOpen(false)}>
                Signals
              </a>
              <a className="py-3 text-base font-medium text-[#111111]" href="#workflow" onClick={() => setMobileNavOpen(false)}>
                Workflow
              </a>
              <a className="py-3 text-base font-medium text-[#111111]" href="#questions" onClick={() => setMobileNavOpen(false)}>
                Questions
              </a>
            </div>
            <div className="pt-2 flex flex-col gap-2">
              {hasSession ? (
                <button type="button" className="dz-btn-primary w-full cursor-pointer" onClick={() => { setMobileNavOpen(false); navigate('/dashboard'); }}>
                  Open workspace
                </button>
              ) : (
                <>
                  <button type="button" className="dz-btn-secondary w-full cursor-pointer" onClick={() => openAuth('signin')}>
                    Sign in
                  </button>
                  <button type="button" className="dz-btn-primary w-full cursor-pointer" onClick={() => openAuth('signup')}>
                    Start validation
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {/* SCREEN 1: HERO */}
        <section className="dz-hero" aria-labelledby="hero-h">
          <div className="dz-wrap">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              {/* Left Copy */}
              <div className="lg:col-span-5 space-y-6">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#f4f4f4] border border-black/10 text-[13px] font-medium text-[#111111]">
                  <span className="w-2 h-2 rounded-full bg-[#1a4be0]" />
                  Live evidence pipeline
                </div>

                <h1 id="hero-h">Startup validation grounded in live data</h1>

                <p className="dz-lead max-w-[44ch]">
                  Checks your pitch against live market data and calculates clear, editable revenue scenarios.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <button
                    type="button"
                    onClick={() => openAuth('signup')}
                    className="dz-btn-primary h-12 px-6 text-base cursor-pointer"
                  >
                    {hasSession ? 'Open workspace' : 'Start validation'}
                    <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                      <path className="m-arrow__stem" d="M1 6h8" />
                      <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
                    </svg>
                  </button>
                  <a className="dz-link text-[15px]" href="#workflow">
                    See pipeline steps
                  </a>
                </div>

                <dl className="grid grid-cols-3 gap-4 pt-6 border-t border-black/10">
                  <div>
                    <dt className="text-[12px] text-[#6b6b6b]">Public sources</dt>
                    <dd className="dz-mono text-base font-medium text-[#111111] mt-0.5">WB · HN · OA</dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[#6b6b6b]">Regions</dt>
                    <dd className="dz-mono text-base font-medium text-[#111111] mt-0.5">IND · USA · WLD</dd>
                  </div>
                  <div>
                    <dt className="text-[12px] text-[#6b6b6b]">Revenue tiers</dt>
                    <dd className="dz-mono text-base font-medium text-[#111111] mt-0.5">3 scenarios</dd>
                  </div>
                </dl>
              </div>

              {/* Right Non-Overlapping Evidence Collage */}
              <div className="lg:col-span-7">
                <div
                  className="dz-collage-stage"
                  role="region"
                  aria-label="Live validation outputs showing World Bank market facts, online discussions, and clear revenue estimates"
                >
                  {/* Top Bar of Collage Stage */}
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div className="flex flex-wrap items-center gap-1.5 bg-white/85 backdrop-blur-xs p-1 rounded-full border border-black/10">
                      {slideLabels.map((label, idx) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => setActiveSet(idx)}
                          className={`px-3 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                            activeSet === idx
                              ? 'bg-[#111111] text-white'
                              : 'text-[#4d5964] hover:text-[#111111]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      className="loop-pause"
                      aria-label={collagePaused ? 'Play preview rotation' : 'Pause preview rotation'}
                      onClick={() => setCollagePaused((p) => !p)}
                    >
                      <svg viewBox="0 0 14 14" aria-hidden="true">
                        {collagePaused ? (
                          <path d="M4 2l8 5-8 5z" />
                        ) : (
                          <path d="M3 2h3v10H3zM8 2h3v10H8z" />
                        )}
                      </svg>
                    </button>
                  </div>

                  {/* Active Slide 0: Macro Baseline & Composite Score */}
                  {activeSet === 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
                      <div className="sm:col-span-7 dz-collage-card flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-black/10">
                            <span className="text-[15px] font-medium text-[#111111]">Macro baseline · IND</span>
                            <span className="dz-mono text-[11px] text-[#1a4be0]">World Bank API</span>
                          </div>
                          <div className="divide-y divide-black/8 text-[13px]">
                            <div className="py-2.5 flex items-baseline justify-between gap-3">
                              <div>
                                <div className="font-medium text-[#111111]">Total population</div>
                                <div className="dz-mono text-[11px] text-[#6b6b6b]">SP.POP.TOTL · 2025</div>
                              </div>
                              <span className="dz-mono font-medium text-[#111111]">1,463.9M</span>
                            </div>
                            <div className="py-2.5 flex items-baseline justify-between gap-3">
                              <div>
                                <div className="font-medium text-[#111111]">Internet users</div>
                                <div className="dz-mono text-[11px] text-[#6b6b6b]">IT.NET.USER.ZS · 2025</div>
                              </div>
                              <span className="dz-mono font-medium text-[#1a4be0]">70.0%</span>
                            </div>
                            <div className="py-2.5 flex items-baseline justify-between gap-3">
                              <div>
                                <div className="font-medium text-[#111111]">Annual GDP growth</div>
                                <div className="dz-mono text-[11px] text-[#6b6b6b]">NY.GDP.MKTP.KD.ZG · 2025</div>
                              </div>
                              <span className="dz-mono font-medium text-[#111111]">7.57%</span>
                            </div>
                            <div className="pt-2.5 flex items-baseline justify-between gap-3">
                              <div>
                                <div className="font-medium text-[#111111]">Mobile cellular</div>
                                <div className="dz-mono text-[11px] text-[#6b6b6b]">IT.CEL.SETS.P2 · 2025</div>
                              </div>
                              <span className="dz-mono font-medium text-[#111111]">79.4 / 100</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="sm:col-span-5 flex flex-col gap-4 justify-between">
                        <div className="dz-collage-dark space-y-2.5">
                          <div className="text-[12px] text-[#a3a3a3]">Evaluation rubric</div>
                          <div className="dz-mono text-2xl font-medium text-white">5 scored areas</div>
                          <div className="text-[12px] text-[#d4d4d4] leading-relaxed">
                            Market Timing · Readiness · Edge · Unit Economics · Risk
                          </div>
                        </div>

                        <div className="dz-collage-card space-y-2.5 text-[13px]">
                          <div className="font-medium text-[#111111]">Live endpoints queried</div>
                          <div className="divide-y divide-black/8">
                            <div className="py-1.5 flex justify-between gap-2">
                              <span className="text-[#6b6b6b]">World Bank v2</span>
                              <span className="dz-mono text-[#1a4be0] font-medium">Macro + sector</span>
                            </div>
                            <div className="py-1.5 flex justify-between gap-2">
                              <span className="text-[#6b6b6b]">HN Algolia</span>
                              <span className="dz-mono text-[#111111] font-medium">Discussions</span>
                            </div>
                            <div className="pt-1.5 flex justify-between gap-2">
                              <span className="text-[#6b6b6b]">OpenAlex</span>
                              <span className="dz-mono text-[#111111] font-medium">2019+ research</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Active Slide 1: Clear Revenue Scenarios */}
                  {activeSet === 1 && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
                      <div className="sm:col-span-7 dz-collage-card">
                        <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-black/10">
                          <span className="text-[15px] font-medium text-[#111111]">Sample math · Year 1</span>
                          <span className="dz-mono text-[11px] text-[#1a4be0]">[Example formula]</span>
                        </div>
                        <div className="divide-y divide-black/8 text-[13px]">
                          <div className="py-3 flex items-baseline justify-between gap-3">
                            <div>
                              <div className="font-medium text-[#111111]">Low (0.5% conversion)</div>
                              <div className="dz-mono text-[11px] text-[#6b6b6b]">50 accounts · 50 &times; 1,000 &times; 12</div>
                            </div>
                            <span className="dz-mono font-medium text-[#111111]">INR 6.0L</span>
                          </div>
                          <div className="py-3 flex items-baseline justify-between gap-3">
                            <div>
                              <div className="font-medium text-[#111111]">Base (1.5% conversion)</div>
                              <div className="dz-mono text-[11px] text-[#6b6b6b]">150 accounts · 150 &times; 1,000 &times; 12</div>
                            </div>
                            <span className="dz-mono font-medium text-[#1a4be0]">INR 18.0L</span>
                          </div>
                          <div className="pt-3 flex items-baseline justify-between gap-3">
                            <div>
                              <div className="font-medium text-[#111111]">High (3.0% conversion)</div>
                              <div className="dz-mono text-[11px] text-[#6b6b6b]">300 accounts · 300 &times; 1,000 &times; 12</div>
                            </div>
                            <span className="dz-mono font-medium text-[#111111]">INR 36.0L</span>
                          </div>
                        </div>
                      </div>

                      <div className="sm:col-span-5 flex flex-col gap-4 justify-between">
                        <div className="dz-collage-card space-y-2.5 text-[13px]">
                          <div className="font-medium text-[#111111]">Example inputs</div>
                          <div className="divide-y divide-black/8">
                            <div className="py-2 flex justify-between gap-2">
                              <span className="text-[#6b6b6b]">Target accounts</span>
                              <span className="dz-mono text-[#111111] font-medium">10,000</span>
                            </div>
                            <div className="pt-2 flex justify-between gap-2">
                              <span className="text-[#6b6b6b]">Monthly price</span>
                              <span className="dz-mono text-[#1a4be0] font-medium">INR 1,000</span>
                            </div>
                          </div>
                        </div>

                        <div className="dz-collage-dark space-y-1.5 text-[13px]">
                          <div className="text-[#a3a3a3] text-[12px]">Editable inside workspace</div>
                          <div className="font-medium text-white">Swap target accounts, monthly price, or conversion rates live</div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Active Slide 2: Claim Provenance */}
                  {activeSet === 2 && (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
                      <div className="sm:col-span-5 dz-collage-dark flex flex-col justify-between space-y-3">
                        <div>
                          <div className="text-[12px] text-[#a3a3a3]">Clear labels</div>
                          <div className="dz-mono text-3xl font-medium text-white mt-1">4 tags</div>
                        </div>
                        <div className="space-y-1.5 dz-mono text-[12px] text-[#d4d4d4]">
                          <div>[Observed Evidence]</div>
                          <div>[Calculated Metric]</div>
                          <div>[Assumption]</div>
                          <div>[AI Interpretation]</div>
                        </div>
                      </div>

                      <div className="sm:col-span-7 dz-collage-card space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/10">
                          <span className="text-[15px] font-medium text-[#111111]">Saved securely</span>
                          <span className="dz-mono text-[11px] text-[#1a4be0]">Supabase + Backup</span>
                        </div>
                        <div className="divide-y divide-black/8 text-[13px]">
                          <div className="py-2.5 flex items-baseline justify-between gap-3">
                            <div>
                              <div className="font-medium text-[#111111]">Market data backup</div>
                              <div className="text-[12px] text-[#6b6b6b]">Local Parquet snapshot fallback</div>
                            </div>
                            <span className="dz-mono text-[#1a4be0] font-medium">Automatic</span>
                          </div>
                          <div className="pt-2.5 flex items-baseline justify-between gap-3">
                            <div>
                              <div className="font-medium text-[#111111]">User history</div>
                              <div className="text-[12px] text-[#6b6b6b]">Private per authenticated account</div>
                            </div>
                            <span className="dz-mono text-[#111111] font-medium">Protected</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SCREEN 2: PRODUCT WORKSPACE PREVIEW */}
        <section className="dz-section bg-dots border-t border-black/8" id="product" aria-labelledby="product-h">
          <div className="dz-wrap">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
              <div className="lg:col-span-5">
                <h2 id="product-h">One memo per idea.</h2>
              </div>
              <div className="lg:col-span-7 space-y-4">
                <p className="dz-lead">
                  Every validation pairs live World Bank, Hacker News, and research records with editable revenue scenarios inside a single review sheet.
                </p>
                <p>
                  <button type="button" onClick={() => openAuth('signin')} className="dz-link cursor-pointer">
                    Open validation workspace &rarr;
                  </button>
                </p>
              </div>
            </div>

            <div className="ui app" role="img" aria-label="DayZero AI workspace showing saved validation memos beside an evidence-tagged analysis">
              <div className="app__pane app__pane--list">
                <div className="ui ui-panel ui-win" data-ui="window">
                  <div className="ui-win__bar">
                    <span className="ui-dots" aria-hidden="true"><i /><i /><i /></span>
                    <span className="ui-win__crumb">DayZero <i>/</i> <b>Sample Workspace</b></span>
                    <span className="ui-spacer" />
                    <span className="ui-win__search" aria-hidden="true">
                      <svg className="ui-icon" viewBox="0 0 16 16"><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3 3" /></svg>
                      <span className="ui-win__ph">Filter memos</span>
                      <span className="ui-kbd">/</span>
                    </span>
                  </div>
                  <div className="ui-win__body">
                    <nav className="ui-win__side" aria-hidden="true">
                      <span className="ui-win__nav is-on">All</span>
                      <span className="ui-win__nav">India</span>
                      <span className="ui-win__nav">USA</span>
                      <span className="ui-win__nav">Global</span>
                      <span className="ui-win__label">Sectors</span>
                      <span className="ui-win__nav"><span className="ui-win__hash">#</span>fintech</span>
                      <span className="ui-win__nav"><span className="ui-win__hash">#</span>healthtech</span>
                    </nav>
                    <div className="ui-win__main">
                      <div className="ui-win__cols" aria-hidden="true">
                        <span>Region</span><span>Sample thesis</span><span>Mode</span><span>Stage</span>
                      </div>
                      <ul className="ui-win__rows">
                        <li className="ui-win__row is-sel">
                          <span className="ui-avatar" data-tone="1">IN</span>
                          <span className="ui-win__who">GST reconciliation tool</span>
                          <span className="ui-win__sub">Fintech · SMB</span>
                          <span className="ui-win__st is-done">Sample</span>
                          <span className="ui-win__age">Ready</span>
                        </li>
                        <li className="ui-win__row">
                          <span className="ui-avatar" data-tone="3">IN</span>
                          <span className="ui-win__who">Kirana credit ledger</span>
                          <span className="ui-win__sub">Retail · SMB</span>
                          <span className="ui-win__st is-done">Sample</span>
                          <span className="ui-win__age">Ready</span>
                        </li>
                        <li className="ui-win__row">
                          <span className="ui-avatar" data-tone="4">US</span>
                          <span className="ui-win__who">Clinic prior-auth copilot</span>
                          <span className="ui-win__sub">Healthtech</span>
                          <span className="ui-win__st is-done">Sample</span>
                          <span className="ui-win__age">Ready</span>
                        </li>
                        <li className="ui-win__row">
                          <span className="ui-avatar" data-tone="2">GL</span>
                          <span className="ui-win__who">Waste sorting vision API</span>
                          <span className="ui-win__sub">Climate · B2B</span>
                          <span className="ui-win__st is-work">Sample</span>
                          <span className="ui-win__age">Draft</span>
                        </li>
                        <li className="ui-win__row">
                          <span className="ui-avatar" data-tone="5">IN</span>
                          <span className="ui-win__who">Cold-chain milk monitor</span>
                          <span className="ui-win__sub">Agritech</span>
                          <span className="ui-win__st is-done">Sample</span>
                          <span className="ui-win__age">Ready</span>
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>

              <div className="app__pane app__pane--open">
                <div className="ui ui-panel ui-chat" data-ui="chat">
                  <div className="ui-head">
                    <span className="ui-agent" aria-hidden="true" />
                    <div className="ui-title">Evidence synthesis preview</div>
                    <span className="ui-chat__online">Example</span>
                    <span className="ui-spacer" />
                  </div>
                  <div className="ui-chat__body">
                    <div className="ui-chat__day">Sample validation workflow · IND</div>
                    <div className="ui-msg ui-msg--me">
                      <span className="ui-msg__text">
                        Check India digital readiness, live public discussions, and revenue at INR 1,000/mo.
                      </span>
                    </div>
                    <div className="ui-msg ui-msg--bot">
                      <span className="ui-agent ui-msg__av" aria-hidden="true" />
                      <span className="ui-msg__col">
                        <span className="ui-chat__answer">
                          <b>[Observed Evidence]</b> India internet adoption reached <b>70.0%</b> (World Bank, 2025) alongside live HN &amp; OpenAlex checks. <b>[Calculated Metric]</b> At 1.5% conversion across 10,000 target accounts, Year 1 gross revenue equals <b>INR 18.0L</b>.
                        </span>
                        <span className="ui-chat__srcs">
                          <span className="ui-chat__src">World Bank · IND</span>
                          <span className="ui-chat__src">Formula math</span>
                        </span>
                      </span>
                    </div>
                  </div>
                  <div className="ui-chat__input">
                    <span className="ui-chat__ph">Adjust target accounts or monthly price</span>
                    <span className="ui-chat__send" aria-hidden="true">
                      <svg viewBox="0 0 16 16" width="14" height="14">
                        <path d="M8 13V3.5M3.8 7.5 8 3.3l4.2 4.2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SCREEN 3: FOUR SIGNALS / CAPABILITIES + MARQUEE */}
        <section className="dz-section ground-surface border-t border-black/8" id="signals" aria-labelledby="signals-h">
          <div className="dz-wrap">
            <div className="max-w-3xl mb-10">
              <h2 id="signals-h">
                Every number cites its source. <span className="text-[#6b6b6b]">Four checks on every validation run.</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-12">
              <article className="card dz-card-open m-nolift">
                <h3>Pulls live market feeds</h3>
                <p>Queries World Bank sector data, Hacker News threads, and OpenAlex works on each pitch.</p>
                <div className="panel">
                  <div className="stage stage--fade-b">
                    <div className="at-rise fit" style={{ '--fit-max': '400px', '--ax': 'max(24px, 50% - 200px)', '--ay': '28px' } as React.CSSProperties}>
                      <div className="ui ui-panel ui-stat" data-ui="stat">
                        <div className="ui-stat__head">
                          <div className="ui-stat__top">
                            <span className="ui-stat__label">Macro + live sector feeds</span>
                            <span className="ui-stat__range">3 regions</span>
                          </div>
                          <div className="ui-stat__line">
                            <span className="ui-stat__num">3 APIs</span>
                            <span className="ui-chip ui-chip--plain ui-stat__delta">Deduplicated</span>
                            <span className="ui-stat__sub">World Bank · HN · OpenAlex</span>
                          </div>
                        </div>
                        <div className="ui-stat__chart">
                          <svg className="ui-stat__svg" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true">
                            <path className="ui-stat__grid" d="M0 30.5H400M0 60.5H400M0 90.5H400" />
                            <g className="ui-stat__bars">
                              <rect rx="3" x="8" y="64" width="24" height="56" />
                              <rect rx="3" x="48" y="54" width="24" height="66" />
                              <rect rx="3" x="88" y="58" width="24" height="62" />
                              <rect rx="3" x="128" y="42" width="24" height="78" />
                              <rect rx="3" x="168" y="48" width="24" height="72" />
                              <rect rx="3" x="208" y="34" width="24" height="86" />
                              <rect rx="3" x="248" y="38" width="24" height="82" />
                              <rect rx="3" x="288" y="26" width="24" height="94" />
                              <rect rx="3" x="328" y="28" width="24" height="92" />
                              <rect rx="3" x="368" y="16" width="24" height="104" />
                            </g>
                          </svg>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </article>

              <article className="card dz-card-open m-nolift">
                <h3>Calibrates reachable demand</h3>
                <p>Derives initial target accounts from online population and buyer model rather than fixed defaults.</p>
                <div className="panel">
                  <div className="stage stage--fade-b">
                    <div className="at-right to-edge" style={{ '--ax': '28px', '--ay': '28px' } as React.CSSProperties}>
                      <div className="ui ui-panel ui-toggles" data-ui="toggles">
                        <div className="ui-head">
                          <div className="ui-title">Sizing inputs</div>
                          <span className="ui-spacer" />
                          <div className="ui-meta">3 of 3 on</div>
                        </div>
                        <ul className="ui-toggles__list">
                          <li className="ui-tg">
                            <span className="ui-tg__text">
                              <span className="ui-tg__label">Population &times; Internet %</span>
                              <span className="ui-tg__sub">World Bank baseline</span>
                            </span>
                            <span className="ui-switch is-on" aria-hidden="true"><i /></span>
                          </li>
                          <li className="ui-tg">
                            <span className="ui-tg__text">
                              <span className="ui-tg__label">Business / Consumer target</span>
                              <span className="ui-tg__sub">Matched to your pitch</span>
                            </span>
                            <span className="ui-switch is-on" aria-hidden="true"><i /></span>
                          </li>
                          <li className="ui-tg">
                            <span className="ui-tg__text">
                              <span className="ui-tg__label">Editable price override</span>
                              <span className="ui-tg__sub">INR or USD per month</span>
                            </span>
                            <span className="ui-switch is-on" aria-hidden="true"><i /></span>
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </article>

              <article className="card dz-card-open m-nolift">
                <h3>Calculates three revenue tiers</h3>
                <p>Runs Low, Base, and High estimates and lets you test different conversion rates live.</p>
                <div className="panel">
                  <div className="stage stage--fade-b">
                    <div className="at-rise fit" style={{ '--fit-max': '380px', '--ax': '24px', '--ay': '24px' } as React.CSSProperties}>
                      <div className="ui ui-notify" data-ui="notify">
                        <ul className="ui-notify__list">
                          <li className="ui-note">
                            <span className="ui-agent ui-note__av" aria-hidden="true" />
                            <span className="ui-note__text">
                              <span className="ui-note__title">Base tier (sample: 10k &times; INR 1k)<time>1.5% rate</time></span>
                              <span className="ui-note__body">150 paying &middot; Year 1 INR 18.0L</span>
                            </span>
                          </li>
                          <li className="ui-note">
                            <span className="ui-note__ico">
                              <svg className="ui-icon" viewBox="0 0 16 16"><path d="m3.5 8.4 2.8 2.8 6.2-6.4" /></svg>
                            </span>
                            <span className="ui-note__text">
                              <span className="ui-note__title">Conservative tier<time>0.5% rate</time></span>
                              <span className="ui-note__body">50 paying &middot; Year 1 INR 6.0L</span>
                            </span>
                          </li>
                          <li className="ui-note">
                            <span className="ui-note__ico">
                              <svg className="ui-icon" viewBox="0 0 16 16"><path d="m3.5 8.4 2.8 2.8 6.2-6.4" /></svg>
                            </span>
                            <span className="ui-note__text">
                              <span className="ui-note__title">High tier<time>3.0% rate</time></span>
                              <span className="ui-note__body">300 paying &middot; Year 1 INR 36.0L</span>
                            </span>
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </article>

              <article className="card dz-card-open m-nolift">
                <h3>Logs source &amp; date per number</h3>
                <p>Every statistic records its source link, fetch time, and observation year with offline backup.</p>
                <div className="panel">
                  <div className="stage stage--fade-b">
                    <div className="at-rise fit" style={{ '--fit-max': '380px', '--ax': '24px', '--ay': '28px' } as React.CSSProperties}>
                      <div className="ui ui-panel ui-checks" data-ui="checklist">
                        <div className="ui-checks__head">
                          <div className="ui-title">Quality audit</div>
                          <span className="ui-spacer" />
                          <div className="ui-meta">4 of 4</div>
                        </div>
                        <div className="ui-checks__bar"><i style={{ '--k': '1' } as React.CSSProperties} /></div>
                        <ul className="ui-checks__list">
                          <li className="ui-check is-done"><span className="ui-check__box"><svg viewBox="0 0 16 16"><path d="m4.5 8.2 2.3 2.3 4.7-5" /></svg></span><span className="ui-check__label">Verified source link &amp; fetch date</span></li>
                          <li className="ui-check is-done"><span className="ui-check__box"><svg viewBox="0 0 16 16"><path d="m4.5 8.2 2.3 2.3 4.7-5" /></svg></span><span className="ui-check__label">Missing-value &amp; type checks</span></li>
                          <li className="ui-check is-done"><span className="ui-check__box"><svg viewBox="0 0 16 16"><path d="m4.5 8.2 2.3 2.3 4.7-5" /></svg></span><span className="ui-check__label">Duplicate prevention</span></li>
                          <li className="ui-check is-done"><span className="ui-check__box"><svg viewBox="0 0 16 16"><path d="m4.5 8.2 2.3 2.3 4.7-5" /></svg></span><span className="ui-check__label">Automatic offline backup</span></li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            </div>

            {/* Marquee strip */}
            <div className="mt-12 pt-8 border-t border-black/8">
              <div
                className={`mo-mq is-live is-on ${marqueePaused ? 'is-paused' : ''}`}
                style={{ '--mo-gap': '56px', '--mo-dur': '34s', '--mo-w': '1400px' } as React.CSSProperties}
              >
                <div className="mo-mq__rail">
                  <ul className="mo-mq__track">
                    <li>World Bank API v2</li>
                    <li>Hacker News Algolia</li>
                    <li>OpenAlex Works</li>
                    <li>Supabase PostgreSQL</li>
                    <li>India (IND &middot; INR)</li>
                    <li>United States (USA &middot; USD)</li>
                    <li>Global (WLD &middot; USD)</li>
                    <li>Fintech &amp; Payments</li>
                    <li>Healthtech &amp; Clinics</li>
                    <li>B2B SaaS &amp; Developer Tools</li>
                  </ul>
                  <ul className="mo-mq__track mo-mq__clone" aria-hidden="true">
                    <li>World Bank API v2</li>
                    <li>Hacker News Algolia</li>
                    <li>OpenAlex Works</li>
                    <li>Supabase PostgreSQL</li>
                    <li>India (IND &middot; INR)</li>
                    <li>United States (USA &middot; USD)</li>
                    <li>Global (WLD &middot; USD)</li>
                    <li>Fintech &amp; Payments</li>
                    <li>Healthtech &amp; Clinics</li>
                    <li>B2B SaaS &amp; Developer Tools</li>
                  </ul>
                </div>
                <button
                  type="button"
                  className="loop-pause mo-mq__pause"
                  aria-label={marqueePaused ? 'Play market feed marquee' : 'Pause market feed marquee'}
                  onClick={() => setMarqueePaused((p) => !p)}
                >
                  <svg viewBox="0 0 14 14" aria-hidden="true">
                    {marqueePaused ? (
                      <path d="M4 2l8 5-8 5z" />
                    ) : (
                      <path d="M3 2h3v10H3zM8 2h3v10H8z" />
                    )}
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* SCREEN 4: WORKFLOW */}
        <section className="dz-section ground-base border-t border-black/8" id="workflow" aria-labelledby="workflow-h">
          <div className="dz-wrap">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-5 space-y-6">
                <h2 id="workflow-h">From pitch to verified ledger</h2>
                <p className="dz-lead">
                  Describe your startup idea and target geography. DayZero AI runs the live evidence pipeline before writing a word of strategy.
                </p>
                <div className="space-y-4 pt-2 border-t border-black/10 text-[15px] leading-relaxed text-[#262626]">
                  <p>
                    <strong className="font-medium text-[#111111]">1. Pitch and calibrate.</strong> Enter your idea, pick India, USA, or Global, and optionally set target customer count and price.
                  </p>
                  <p>
                    <strong className="font-medium text-[#111111]">2. Answer three follow-ups.</strong> Check whether buyers will pay, how you reach them, and what could slow growth.
                  </p>
                  <p>
                    <strong className="font-medium text-[#111111]">3. Stress-test the numbers.</strong> Inspect cited market facts and adjust customer counts or pricing interactively.
                  </p>
                </div>
                <p className="pt-1">
                  <button type="button" onClick={() => openAuth('signup')} className="dz-link cursor-pointer">
                    Run a validation now &rarr;
                  </button>
                </p>
              </div>

              <div className="lg:col-span-7">
                <div className="dz-lit-frame">
                  <div className="ui ui-panel ui-pipe" data-ui="pipeline-board">
                    <div className="ui-pipe__head">
                      <span className="ui-pipe__repo">dayzero/evidence</span>
                      <i className="ui-pipe__slash">/</i>
                      <code className="ui-pipe__ref">validate</code>
                      <span className="ui-spacer" />
                      <span className="ui-pipe__total">
                        <span>Concurrent</span>
                      </span>
                      <span className="ui-chip ui-chip--ink ui-chip--live ui-pipe__chip">
                        Pipeline
                      </span>
                    </div>
                    <ol className="ui-pipe__steps">
                      <li className="ui-pipe__step is-done">
                        <span className="ui-pipe__ico"><svg viewBox="0 0 16 16"><path d="m4.5 8.2 2.3 2.3 4.7-5" /></svg></span>
                        <span className="ui-pipe__name"><span className="ui-pipe__nm">World Bank</span></span>
                        <code className="ui-pipe__cmd">macro + sector</code>
                        <span className="ui-pipe__time">Step 1</span>
                        <span className="ui-pipe__bar"><i /></span>
                      </li>
                      <li className="ui-pipe__step is-done">
                        <span className="ui-pipe__ico"><svg viewBox="0 0 16 16"><path d="m4.5 8.2 2.3 2.3 4.7-5" /></svg></span>
                        <span className="ui-pipe__name"><span className="ui-pipe__nm">HN Algolia</span></span>
                        <code className="ui-pipe__cmd">discussions</code>
                        <span className="ui-pipe__time">Step 1</span>
                        <span className="ui-pipe__bar"><i /></span>
                      </li>
                      <li className="ui-pipe__step is-run" style={{ '--k': '0.65' } as React.CSSProperties}>
                        <span className="ui-pipe__ico"><svg viewBox="0 0 16 16"><path d="m4.5 8.2 2.3 2.3 4.7-5" /></svg></span>
                        <span className="ui-pipe__name"><span className="ui-pipe__nm">OpenAlex</span></span>
                        <code className="ui-pipe__cmd">2019+ works</code>
                        <span className="ui-pipe__time">Step 1</span>
                        <span className="ui-pipe__bar"><i /></span>
                      </li>
                      <li className="ui-pipe__step">
                        <span className="ui-pipe__ico"><svg viewBox="0 0 16 16"><path d="m4.5 8.2 2.3 2.3 4.7-5" /></svg></span>
                        <span className="ui-pipe__name"><span className="ui-pipe__nm">Revenue &amp; Memo</span></span>
                        <code className="ui-pipe__cmd">3 scenarios</code>
                        <span className="ui-pipe__time">Step 2</span>
                        <span className="ui-pipe__bar"><i /></span>
                      </li>
                    </ol>
                    <div className="ui-pipe__log" aria-hidden="true">
                      <span className="ui-pipe__line is-on"><b>$</b>evidence_pkg &rarr; deterministic_scenarios &rarr; memo</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SCREEN 5: QUESTIONS */}
        <section className="dz-section bg-band border-t border-black/8" id="questions" aria-labelledby="faq-h">
          <div className="dz-wrap">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5 space-y-4">
                <h2 id="faq-h">Questions</h2>
                <p className="dz-lead">
                  How DayZero AI sources evidence, calculates revenue, and handles missing or lagged data.
                </p>
                <p>
                  <button type="button" onClick={() => openAuth('signin')} className="dz-link cursor-pointer">
                    Sign in to validate an idea &rarr;
                  </button>
                </p>
              </div>

              <div className="lg:col-span-7">
                <div className="dz-faq">
                  <div className="dz-faq__item">
                    <h3>Where do the market numbers come from?</h3>
                    <p>
                      National and industry stats come from the World Bank Indicators API, backed up in our database. Live startup discussions and research trends come from Hacker News and OpenAlex on each check.
                    </p>
                  </div>
                  <div className="dz-faq__item">
                    <h3>Are the revenue projections guaranteed forecasts?</h3>
                    <p>
                      No. They are transparent math computed from your target customers, monthly price, and three conversion rates (0.5%, 1.5%, and 3.0%). You can edit every input right inside the dashboard.
                    </p>
                  </div>
                  <div className="dz-faq__item">
                    <h3>Why do some World Bank indicators show 2024 instead of 2025?</h3>
                    <p>
                      Official national statistics lag the calendar year. DayZero AI never invents missing years&mdash;it picks the latest verified observation and prints the exact year on every card.
                    </p>
                  </div>
                  <div className="dz-faq__item">
                    <h3>What happens if an external data source times out?</h3>
                    <p>
                      Market stats fall back automatically to our verified local dataset, while timed-out live feeds are marked offline rather than made up.
                    </p>
                  </div>
                  <div className="dz-faq__item">
                    <h3>How are my saved startup validations protected?</h3>
                    <p>
                      Sign-in uses secure authentication, and your saved reports are private to your account on every read and write.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* SCREEN 6: DARK CLOSING FOOTER */}
      <footer className="dz-section ground-inverse" id="contact" aria-labelledby="close-h">
        <div className="dz-wrap space-y-14">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-12 border-b border-white/15">
            <div className="space-y-3 max-w-2xl">
              <h2 id="close-h" className="text-white">
                Check your next startup idea against live data
              </h2>
              <p className="text-sm text-[#a3a3a3]">
                Free workspace. Real public sources, clear revenue math, and saved validation history.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAuth('signup')}
              className="dz-btn-primary h-14 px-8 text-base self-start lg:self-auto cursor-pointer"
            >
              {hasSession ? 'Open workspace' : 'Start validation'}
              <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                <path className="m-arrow__stem" d="M1 6h8" />
                <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
              </svg>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-5 space-y-3">
              <a className="dz-logo text-white" href="#top">
                <span className="mark" data-mark="dots" aria-hidden="true" />
                <span>DayZero AI</span>
              </a>
              <p className="text-sm text-[#a3a3a3] max-w-xs">
                Startup validation grounded in public market data.
              </p>
            </div>
            <div className="md:col-span-2 md:col-start-7 space-y-3 text-sm">
              <h3 className="text-[#a3a3a3] font-medium text-xs uppercase tracking-wider">Product</h3>
              <ul className="space-y-2 text-[#e5e5e5]">
                <li><a className="hover:text-white" href="#product">Evidence memo</a></li>
                <li><a className="hover:text-white" href="#signals">Live signals</a></li>
                <li><a className="hover:text-white" href="#workflow">Pipeline</a></li>
              </ul>
            </div>
            <div className="md:col-span-2 space-y-3 text-sm">
              <h3 className="text-[#a3a3a3] font-medium text-xs uppercase tracking-wider">Sources</h3>
              <ul className="space-y-2 text-[#e5e5e5]">
                <li><a className="hover:text-white" href="https://data.worldbank.org/" target="_blank" rel="noopener noreferrer">World Bank</a></li>
                <li><a className="hover:text-white" href="https://hn.algolia.com/" target="_blank" rel="noopener noreferrer">HN Algolia</a></li>
                <li><a className="hover:text-white" href="https://openalex.org/" target="_blank" rel="noopener noreferrer">OpenAlex</a></li>
              </ul>
            </div>
            <div className="md:col-span-2 space-y-3 text-sm">
              <h3 className="text-[#a3a3a3] font-medium text-xs uppercase tracking-wider">Workspace</h3>
              <ul className="space-y-2 text-[#e5e5e5]">
                <li>
                  <button type="button" onClick={() => openAuth('signin')} className="hover:text-white cursor-pointer">
                    {hasSession ? 'Open workspace' : 'Sign in'}
                  </button>
                </li>
                <li><Link className="hover:text-white" to="/dashboard">Dashboard</Link></li>
                <li><a className="hover:text-white" href="#questions">Questions</a></li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-white/15 flex flex-wrap items-center justify-between gap-4 text-xs text-[#9a9a9a]">
            <span>
              &copy; 2026 DayZero AI &middot; Built by{' '}
              <a
                className="text-white underline underline-offset-4"
                href="https://www.linkedin.com/in/gandikotasaikowshik/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Gandikota Saikowshik
              </a>
            </span>
            <span>Public feeds: World Bank (CC-BY 4.0), Hacker News Algolia, OpenAlex (CC0)</span>
          </div>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalMode !== null}
        initialMode={authModalMode ?? 'signin'}
        onClose={() => setAuthModalMode(null)}
      />
    </div>
  );
}
