import React, { useState } from 'react';
import { Scale, X, ArrowUpRight } from 'lucide-react';
import { formatMoney } from './formatters';
import type { ExportableAnalysis } from './exportUtils';

export interface ComparatorHistoryItem {
  id: string | number;
  original_idea: string;
  viability_score: number;
  created_at: string;
  analysis_json: ExportableAnalysis;
}

interface IdeaComparatorPanelProps {
  historyItems: ComparatorHistoryItem[];
  onSelectIdea: (item: ComparatorHistoryItem) => void;
  onClose: () => void;
}

export const IdeaComparatorPanel: React.FC<IdeaComparatorPanelProps> = ({
  historyItems,
  onSelectIdea,
  onClose,
}) => {
  const [selectedIds, setSelectedIds] = useState<Array<string | number>>(() =>
    historyItems.slice(0, Math.min(3, historyItems.length)).map((h) => h.id)
  );
  const [wViability, setWViability] = useState(40);
  const [wMonetization, setWMonetization] = useState(35);
  const [wMoat, setWMoat] = useState(25);

  const toggleSelect = (id: string | number) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const selectedItems = historyItems.filter((item) => selectedIds.includes(item.id));
  const totalWeight = Math.max(1, wViability + wMonetization + wMoat);

  const scoredItems = selectedItems.map((item) => {
    const pkg = item.analysis_json.evidence_package;
    const baseRev = pkg?.deterministic_revenue_scenarios?.[1]?.projected_revenue?.['Year 1'] ?? 0;
    const cur =
      pkg?.sizing_inputs?.currency ||
      pkg?.deterministic_revenue_scenarios?.[0]?.currency ||
      (pkg?.geography === 'USA' ? 'USD' : 'INR');
    const revUsd = cur === 'INR' ? baseRev / 84 : baseRev;
    // Normalize revenue signal cleanly onto 0-100 scale ($50k -> 55, $250k+ -> 90)
    const monetizationScore = pkg?.unit_economics
      ? Math.min(95, Math.round(pkg.unit_economics.unit_economics.gross_margin_pct * 0.5 + Math.min(45, pkg.unit_economics.unit_economics.ltv_cac_ratio * 8)))
      : Math.min(90, Math.max(40, Math.round(40 + Math.log10(Math.max(1000, revUsd)) * 9)));

    const moatScore = item.analysis_json.moat_analysis?.wrapper_trap_score ?? 58;
    const viability = item.viability_score ?? item.analysis_json.chart_data?.viability_score ?? 60;

    const weighted = Math.round(
      (viability * wViability + monetizationScore * wMonetization + moatScore * wMoat) / totalWeight
    );

    return {
      item,
      cur,
      baseRev,
      monthlyPrice: pkg?.sizing_inputs?.monthly_price ?? 0,
      buyerModel: pkg?.idea_classification?.buyer_model ?? 'B2B / SMB',
      geo: pkg?.geography ?? 'IND',
      viability,
      monetizationScore,
      moatScore,
      wrapperRisk: item.analysis_json.moat_analysis?.wrapper_trap_risk ?? 'Unscored',
      ltvCac: pkg?.unit_economics?.unit_economics?.ltv_cac_ratio,
      grossMargin: pkg?.unit_economics?.unit_economics?.gross_margin_pct,
      weighted,
    };
  });

  const bestScore = Math.max(...scoredItems.map((s) => s.weighted), 0);

  return (
    <section className="dz-sheet p-6 md:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-black/10">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Scale className="w-4 h-4 text-[#1a4be0]" />
            <span className="dz-mono text-[12px] font-medium text-[#1a4be0]">
              SIDE-BY-SIDE IDEA COMPARATOR
            </span>
          </div>
          <h2 className="text-xl font-medium text-[#111111]">
            Weighted decision matrix across saved validations
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="dz-btn-secondary h-9 px-3.5 text-xs self-start"
        >
          <X className="w-3.5 h-3.5" />
          Close comparator
        </button>
      </div>

      {/* Idea Picker Pills */}
      <div className="space-y-2">
        <div className="text-xs text-[#6b6b6b]">
          Select up to 4 saved ideas to compare ({selectedItems.length} selected):
        </div>
        <div className="flex flex-wrap gap-2">
          {historyItems.slice(0, 12).map((h) => {
            const active = selectedIds.includes(h.id);
            return (
              <button
                key={h.id}
                type="button"
                onClick={() => toggleSelect(h.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer max-w-[260px] truncate ${
                  active
                    ? 'bg-[#111111] text-white border-[#111111]'
                    : 'bg-[#f4f4f4] text-[#111111] border-black/10 hover:border-black/30'
                }`}
                title={h.original_idea}
              >
                {h.viability_score} &middot; {h.original_idea}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Matrix Weights */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-lg bg-[#f4f4f4] border border-black/10">
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="font-medium text-[#111111]">Market Demand Weight</span>
            <span className="dz-mono text-[#1a4be0]">{Math.round((wViability / totalWeight) * 100)}%</span>
          </div>
          <input
            type="range"
            min={10}
            max={80}
            value={wViability}
            onChange={(e) => setWViability(Number(e.target.value))}
            className="w-full accent-[#1a4be0]"
          />
        </div>
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="font-medium text-[#111111]">Profit &amp; Margin Weight</span>
            <span className="dz-mono text-[#1a4be0]">{Math.round((wMonetization / totalWeight) * 100)}%</span>
          </div>
          <input
            type="range"
            min={10}
            max={80}
            value={wMonetization}
            onChange={(e) => setWMonetization(Number(e.target.value))}
            className="w-full accent-[#1a4be0]"
          />
        </div>
        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="font-medium text-[#111111]">Hard-to-Copy Weight</span>
            <span className="dz-mono text-[#1a4be0]">{Math.round((wMoat / totalWeight) * 100)}%</span>
          </div>
          <input
            type="range"
            min={10}
            max={80}
            value={wMoat}
            onChange={(e) => setWMoat(Number(e.target.value))}
            className="w-full accent-[#1a4be0]"
          />
        </div>
      </div>

      {/* Side-by-side Table */}
      <div className="overflow-x-auto rounded-lg border border-black/12 bg-white">
        <table className="w-full text-left text-sm min-w-[600px]">
          <thead className="bg-[#f4f4f4] border-b border-black/10 text-xs">
            <tr>
              <th className="px-4 py-3 text-[#6b6b6b] font-medium w-44">Dimension</th>
              {scoredItems.map((s) => (
                <th key={s.item.id} className="px-4 py-3 text-[#111111] font-medium align-top">
                  <div className="line-clamp-2 max-w-[220px]">{s.item.original_idea}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-black/8">
            <tr className="bg-[#1a4be0]/[0.03]">
              <td className="px-4 py-3 font-medium text-[#111111]">Weighted Decision Score</td>
              {scoredItems.map((s) => (
                <td key={s.item.id} className="px-4 py-3 dz-mono font-medium">
                  <span className={s.weighted === bestScore ? 'text-[#1a4be0] text-base' : 'text-[#111111]'}>
                    {s.weighted} / 100
                  </span>
                  {s.weighted === bestScore && (
                    <span className="ml-2 text-[11px] px-1.5 py-0.5 rounded bg-[#1a4be0] text-white">
                      Top Rank
                    </span>
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <td className="px-4 py-3 text-[#6b6b6b]">Composite Viability</td>
              {scoredItems.map((s) => (
                <td key={s.item.id} className="px-4 py-3 dz-mono text-[#111111]">
                  {s.viability} / 100
                </td>
              ))}
            </tr>
            <tr>
              <td className="px-4 py-3 text-[#6b6b6b]">Geography &amp; Buyer</td>
              {scoredItems.map((s) => (
                <td key={s.item.id} className="px-4 py-3 text-[#111111]">
                  {s.geo} &middot; {s.buyerModel}
                </td>
              ))}
            </tr>
            <tr>
              <td className="px-4 py-3 text-[#6b6b6b]">Year 1 Base Revenue</td>
              {scoredItems.map((s) => (
                <td key={s.item.id} className="px-4 py-3 dz-mono text-[#111111]">
                  {s.baseRev > 0 ? formatMoney(s.baseRev, s.cur) : 'Legacy run'}
                </td>
              ))}
            </tr>
            <tr>
              <td className="px-4 py-3 text-[#6b6b6b]">Customer Value / Margin</td>
              {scoredItems.map((s) => (
                <td key={s.item.id} className="px-4 py-3 dz-mono text-[#111111]">
                  {s.ltvCac !== undefined
                    ? `${s.ltvCac}x / ${s.grossMargin}%`
                    : `${s.monetizationScore}/100 est.`}
                </td>
              ))}
            </tr>
            <tr>
              <td className="px-4 py-3 text-[#6b6b6b]">Copycat Protection</td>
              {scoredItems.map((s) => (
                <td key={s.item.id} className="px-4 py-3 dz-mono text-[#111111]">
                  {s.moatScore}/100 ({s.wrapperRisk})
                </td>
              ))}
            </tr>
            <tr>
              <td className="px-4 py-3 text-[#6b6b6b]">Action</td>
              {scoredItems.map((s) => (
                <td key={s.item.id} className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onSelectIdea(s.item)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1a4be0] hover:underline cursor-pointer"
                  >
                    Open memo <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
};
