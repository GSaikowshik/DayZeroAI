import { formatMoney } from './formatters';
import type { EvidencePackage } from './EvidencePanel';
import type { CriticVerdict, MoatAnalysis } from './CriticMoatPanel';
import type { UnitEconomicsData } from './UnitEconomicsPanel';

export interface ExportableAnalysis {
  markdown_text: string;
  chart_data: {
    revenue_projection: Array<{ year: string; revenue: number }>;
    competitor_a_name?: string;
    competitor_b_name?: string;
    competitor_comparison_table: Array<{
      feature: string;
      competitor_a: string;
      competitor_b: string;
      dayzero_ai: string;
    }>;
    viability_score: number;
    viability_dimensions?: Array<{ dimension: string; score: number; rationale: string }>;
  };
  evidence_package?: EvidencePackage & { unit_economics?: UnitEconomicsData };
  critic_panel?: CriticVerdict[];
  moat_analysis?: MoatAnalysis;
}

function triggerDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function resolveCurrency(analysis: ExportableAnalysis): string {
  const pkg = analysis.evidence_package;
  return (
    pkg?.sizing_inputs?.currency ||
    pkg?.deterministic_revenue_scenarios?.[0]?.currency ||
    (pkg?.geography === 'USA' ? 'USD' : 'INR')
  );
}

/**
 * Strip accidental LaTeX escapes/wrappers and convert currency `$` before digits
 * to `USD ` so Markdown/KaTeX viewers never split paragraphs into math mode.
 */
export function sanitizeMemoMarkdown(text: string): string {
  if (!text) return text;
  return text
    .replace(/\\%/g, '%')
    .replace(/\\&/g, '&')
    .replace(/\$([^$\n]*[=_\\][^$\n]*)\$/g, '$1')
    .replace(/(?:US|us)?\$(?=\d)/g, 'USD ');
}

export function exportAsMarkdown(startupIdea: string, analysis: ExportableAnalysis) {
  const pkg = analysis.evidence_package;
  const cur = resolveCurrency(analysis);
  const geo = pkg?.geography || 'IND';

  const lines: string[] = [
    `# DayZero AI Validation Memo`,
    ``,
    `**Startup Thesis:** ${startupIdea || pkg?.startup_idea || 'Startup Idea'}`,
    `**Geography:** ${geo} | **Composite Viability Score:** ${analysis.chart_data.viability_score}/100`,
    `**Generated:** ${pkg?.generated_at || new Date().toISOString()}`,
    ``,
    `---`,
    ``,
    `## 1. Observed Evidence Ledger`,
    ...(pkg?.evidence_citations || []).map(
      (c) => `- **${c.indicator} (${c.year}):** ${c.value} — [${c.source}](${c.url})`
    ),
    ``,
    `## 2. Deterministic Revenue Scenarios (${cur})`,
    ...(pkg?.deterministic_revenue_scenarios || []).map(
      (sc) =>
        `- **${sc.tier}** (${sc.conversion_rate_percent}% conv, ${sc.assumed_paying_customers_y1.toLocaleString()} Y1 users): Y1 ${formatMoney(
          sc.projected_revenue['Year 1'],
          cur
        )} | Y2 ${formatMoney(sc.projected_revenue['Year 2'], cur)} | Y3 ${formatMoney(
          sc.projected_revenue['Year 3'],
          cur
        )}`
    ),
  ];

  if (pkg?.unit_economics) {
    const ue = pkg.unit_economics;
    lines.push(
      ``,
      `## 3. SaaS Unit Economics & TAM/SAM/SOM`,
      `- **TAM / SAM / SOM:** ${formatMoney(ue.tam_sam_som.tam_annual_value, cur)} / ${formatMoney(
        ue.tam_sam_som.sam_annual_value,
        cur
      )} / ${formatMoney(ue.tam_sam_som.som_annual_value, cur)}`,
      `- **LTV:CAC:** ${ue.unit_economics.ltv_cac_ratio}x | **Gross Margin:** ${ue.unit_economics.gross_margin_pct}% | **Payback:** ${ue.unit_economics.cac_payback_months} mo`,
      `- **Pricing Model:** ${ue.pricing_recommendation.recommended_model}`,
      `- **Funding Fit:** ${ue.funding_readiness.verdict} (Bootstrap ${ue.funding_readiness.bootstrap_score}/100 vs VC ${ue.funding_readiness.vc_score}/100)`
    );
  }

  if (analysis.critic_panel && analysis.critic_panel.length > 0) {
    lines.push(``, `## 4. Multi-Agent Critic Panel`);
    for (const c of analysis.critic_panel) {
      lines.push(`- **${c.persona} [${c.stance}]:** ${c.headline} *(Objection: ${c.top_objection} | Fix: ${c.actionable_fix})*`);
    }
  }

  if (analysis.moat_analysis) {
    lines.push(
      ``,
      `## 5. Wrapper-Trap & Moat Analysis`,
      `- **Wrapper-Trap Risk:** ${analysis.moat_analysis.wrapper_trap_risk} (Defensibility Score: ${analysis.moat_analysis.wrapper_trap_score}/100)`,
      `- **Foundation Model Threat:** ${analysis.moat_analysis.foundation_model_threat}`,
      ...analysis.moat_analysis.moat_vectors.map((v) => `  - **${v.axis}:** ${v.score}/100 — ${v.rationale}`)
    );
  }

  lines.push(``, `## 6. Investment Memo`, ``, sanitizeMemoMarkdown(analysis.markdown_text));

  triggerDownload('dayzero-validation-memo.md', lines.join('\n'));
}

export function exportAsNotionTemplate(startupIdea: string, analysis: ExportableAnalysis) {
  const pkg = analysis.evidence_package;
  const cur = resolveCurrency(analysis);
  const score = analysis.chart_data.viability_score;

  const content = [
    `# ${startupIdea.slice(0, 80) || 'Startup Validation'} — Notion Workspace`,
    ``,
    `> **Status:** Viability ${score}/100 · Geography ${pkg?.geography || 'IND'} · Currency ${cur}`,
    ``,
    `## Executive Rubric`,
    ...(analysis.chart_data.viability_dimensions || []).map(
      (d) => `- [ ] **${d.dimension} (${d.score}/100):** ${d.rationale}`
    ),
    ``,
    `## Evidence & Citations`,
    `| Metric | Value | Year | Source |`,
    `| --- | --- | --- | --- |`,
    ...(pkg?.evidence_citations || []).map(
      (c) => `| ${c.indicator} | ${c.value} | ${c.year} | ${c.source} |`
    ),
    ``,
    `## Next Discovery Checklist`,
    `- [ ] Interview 10 target ${pkg?.idea_classification?.buyer_model || 'B2B'} operators using Mom-Test questions`,
    `- [ ] Validate willingness to pay at ${formatMoney(pkg?.sizing_inputs?.monthly_price || 1499, cur)}/mo`,
    `- [ ] Address top Critic objection before MVP sprint`,
    ``,
    `## Investment Memo Notes`,
    sanitizeMemoMarkdown(analysis.markdown_text),
  ].join('\n');

  triggerDownload('dayzero-notion-template.md', content);
}

export function exportAsPitchDeckOutline(startupIdea: string, analysis: ExportableAnalysis) {
  const pkg = analysis.evidence_package;
  const cur = resolveCurrency(analysis);
  const ue = pkg?.unit_economics;
  const baseSc = pkg?.deterministic_revenue_scenarios?.[1];
  const compA = analysis.chart_data.competitor_a_name || 'Incumbent A';
  const compB = analysis.chart_data.competitor_b_name || 'Alternative B';
  const signals = pkg?.live_market_signals;

  const slides = [
    `# 10-Slide Investor Pitch Deck Outline`,
    ``,
    `### Slide 1 — Title & Thesis`,
    `- **Product:** ${startupIdea}`,
    `- **Target Segment:** ${pkg?.idea_classification?.buyer_model || 'B2B'} (${pkg?.idea_classification?.sector?.replace('_', ' ') || 'SaaS'})`,
    `- **Geography:** ${pkg?.geography || 'IND'}`,
    ``,
    `### Slide 2 — Verified Problem & Live Demand Signals`,
    `- Observed HN Threads: ${signals?.hacker_news?.total_discussions ?? 0}`,
    `- Indexed Research Works (OpenAlex): ${signals?.openalex_research?.total_publications ?? 0}`,
    `- Top Buyer Pain: ${analysis.critic_panel?.[1]?.top_objection || 'Manual error-prone spreadsheet workflows.'}`,
    ``,
    `### Slide 3 — Solution & First-Week ROI`,
    `- Automated workflow delivering measurable error reduction within first billing cycle.`,
    ``,
    `### Slide 4 — Why Now (Macro Readiness)`,
    ...(pkg?.evidence_citations || []).slice(0, 3).map(
      (c) => `- **${c.indicator} (${c.year}):** ${c.value} (${c.source})`
    ),
    ``,
    `### Slide 5 — Bottom-Up Market Size (TAM / SAM / SOM)`,
    ue
      ? `- **TAM:** ${formatMoney(ue.tam_sam_som.tam_annual_value, cur)}/yr (${ue.tam_sam_som.tam_accounts.toLocaleString()} accounts)\n- **SAM:** ${formatMoney(ue.tam_sam_som.sam_annual_value, cur)}/yr (${ue.tam_sam_som.sam_accounts.toLocaleString()} accounts)\n- **SOM (${ue.inputs.base_conv_pct}%):** ${formatMoney(ue.tam_sam_som.som_annual_value, cur)}/yr (${ue.tam_sam_som.som_accounts.toLocaleString()} accounts)`
      : `- **Reachable SAM:** ${(pkg?.sizing_inputs?.reachable_market_size ?? 15000).toLocaleString()} accounts`,
    ``,
    `### Slide 6 — Business Model & Unit Economics`,
    `- **Pricing:** ${formatMoney(pkg?.sizing_inputs?.monthly_price ?? 1499, cur)}/mo (${ue?.pricing_recommendation?.recommended_model || 'Tiered SaaS'})`,
    ue
      ? `- **Unit Economics:** LTV:CAC ${ue.unit_economics.ltv_cac_ratio}x | Gross Margin ${ue.unit_economics.gross_margin_pct}% | Payback ${ue.unit_economics.cac_payback_months} mo`
      : `- **Year 1 Base Projection:** ${baseSc ? formatMoney(baseSc.projected_revenue['Year 1'], cur) : 'Calculated in sandbox'}`,
    ``,
    `### Slide 7 — Competitive Landscape`,
    `- Positioned against **${compA}** and **${compB}**:`,
    ...analysis.chart_data.competitor_comparison_table.map(
      (r) => `  - **${r.feature}:** ${r.dayzero_ai} (vs ${r.competitor_a} / ${r.competitor_b})`
    ),
    ``,
    `### Slide 8 — Defensibility & Moat`,
    analysis.moat_analysis
      ? `- **Wrapper-Trap Risk:** ${analysis.moat_analysis.wrapper_trap_risk} (${analysis.moat_analysis.wrapper_trap_score}/100)\n- **Defensibility Play:** ${analysis.moat_analysis.recommended_defensibility_play}`
      : `- Workflow state lock-in and domain-specific integration wedge.`,
    ``,
    `### Slide 9 — Go-To-Market Wedge`,
    `- Target first 10 design partners via founder-led outreach and concierge onboarding.`,
    ``,
    `### Slide 10 — Funding Path & Milestones`,
    `- **Recommended Path:** ${ue?.funding_readiness?.verdict || 'Capital-efficient execution'}`,
    `- **Primary Milestone:** Prove sub-6-month CAC payback across first 10 paying accounts.`,
  ];

  triggerDownload('dayzero-10-slide-deck.md', slides.join('\n'));
}
