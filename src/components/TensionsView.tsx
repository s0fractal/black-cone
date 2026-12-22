import React, { useState } from 'react';
import {
  ArbiterSenseResult,
  GradientOpportunity,
  MetabolizeResult,
  SignedWarrantRecord,
  TensionAxis,
} from '../core/types';
import { TensionRadarSvg, verdictTextTone } from './ScientificVisuals';
import { Send, CheckCircle2 } from 'lucide-react';

interface TensionsViewProps {
  sense: ArbiterSenseResult;
  onSolveOffer: (opp: GradientOpportunity) => Promise<{
    envelopeVerified: boolean;
    solverSporeId: string;
    solverFamily: string;
    signedFinding: SignedWarrantRecord;
    metabolizeResult: MetabolizeResult;
  } | null>;
}

export const TensionsView: React.FC<TensionsViewProps> = ({ sense, onSolveOffer }) => {
  const [selectedAxis, setSelectedAxis] = useState<TensionAxis>('CONTRADICTION');
  const [selectedOfferId, setSelectedOfferId] = useState<string>(
    sense.opportunities[0]?.id ?? '',
  );
  const [solving, setSolving] = useState(false);
  const [solverResult, setSolverResult] = useState<{
    envelopeVerified: boolean;
    solverSporeId: string;
    solverFamily: string;
    signedFinding: SignedWarrantRecord;
    metabolizeResult: MetabolizeResult;
  } | null>(null);

  const activeOffer =
    sense.opportunities.find((o) => o.id === selectedOfferId) ?? sense.opportunities[0];

  const handleSelectAxis = (axis: TensionAxis) => {
    setSelectedAxis(axis);
    const matching = sense.opportunities.find((o) => o.axis === axis);
    if (matching) setSelectedOfferId(matching.id);
  };

  const handleRunSolver = async () => {
    if (!activeOffer) return;
    setSolving(true);
    try {
      const res = await onSolveOffer(activeOffer);
      if (res) setSolverResult(res);
    } finally {
      setSolving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top 5D Tension Radar + minds_chain operators */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 border border-slate-800 bg-[#0F1623] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <h2 className="text-sm font-semibold text-slate-100">
              5D Tension Vector τ⃗(G)
            </h2>
            <span className="font-mono text-xs text-cyan-400 tabular-nums">
              ‖τ⃗‖₂ = {sense.total_tension_norm.toFixed(4)}
            </span>
          </div>
          <div className="py-2 flex-1 flex items-center justify-center">
            <TensionRadarSvg
              tensions={sense.tensions}
              selectedAxis={selectedAxis}
              onSelectAxis={handleSelectAxis}
            />
          </div>
          <div className="pt-3 border-t border-slate-800 grid grid-cols-2 gap-3 font-mono text-xs">
            <div>
              <span className="text-slate-500">minds_chain lag: </span>
              <span className="text-slate-200 tabular-nums">
                {sense.minds_operators.lag_epochs} epochs
              </span>
            </div>
            <div>
              <span className="text-slate-500">Pivot.lean margin: </span>
              <span className="text-slate-200 tabular-nums">
                {sense.minds_operators.settled_pivot_margin} keys
              </span>
            </div>
            <div>
              <span className="text-slate-500">Cut.lean core index: </span>
              <span className="text-emerald-400 tabular-nums">
                {sense.minds_operators.core_cut_index.toFixed(2)}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Open offers: </span>
              <span className="text-slate-200 tabular-nums">
                {sense.opportunities.length}
              </span>
            </div>
          </div>
        </div>

        {/* Ranked Gradient Opportunities */}
        <div className="lg:col-span-7 border border-slate-800 bg-[#0F1623] flex flex-col">
          <div className="px-5 py-4 border-b border-slate-800">
            <h2 className="text-sm font-semibold text-slate-100">
              Gradient Opportunities — Ranked by (Δτ · μ · κ / est_ATP)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Вивід операторів <span className="font-mono">minds_chain.py tensions / next / power / lag</span>,
              перетворений на адресуємі <span className="font-mono">myc.fed/0</span> дескриптори.
            </p>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-mono">
                  <th className="py-2.5 px-4 font-medium">Axis</th>
                  <th className="py-2.5 px-3 font-medium">Operator</th>
                  <th className="py-2.5 px-3 font-medium text-right">ρ_fam</th>
                  <th className="py-2.5 px-3 font-medium text-right">ô → target</th>
                  <th className="py-2.5 px-3 font-medium text-right">Bounty</th>
                  <th className="py-2.5 px-4 font-medium text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 font-mono tabular-nums">
                {sense.opportunities.map((opp) => {
                  const active = activeOffer?.id === opp.id;
                  return (
                    <tr
                      key={opp.id}
                      onClick={() => {
                        setSelectedOfferId(opp.id);
                        setSelectedAxis(opp.axis);
                      }}
                      className={`cursor-pointer transition-colors ${
                        active ? 'bg-cyan-500/10' : 'hover:bg-slate-900/50'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className={active ? 'text-cyan-300 font-semibold' : 'text-slate-200'}>
                          {opp.axis}
                        </div>
                        <div className={`text-[11px] ${verdictTextTone(opp.currentVerdict)}`}>
                          {opp.currentVerdict}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-400 whitespace-nowrap">
                        {opp.sourceOperator}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-300">
                        {opp.monocultureRho.toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-300">
                        {opp.currentOBound.toFixed(2)} → {opp.targetOBound.toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-right text-emerald-400">
                        {opp.bountyAtp} ATP
                      </td>
                      <td className="py-3 px-4 text-right text-cyan-300 font-semibold">
                        {opp.score.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* NICHE-WIRE@1 Canonical JCS Envelope + Cross-Family JSON-Only Solver (Φ2 Done Criterion) */}
      {activeOffer && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 border border-slate-800 bg-[#0F1623] p-5 flex flex-col">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  NICHE-WIRE@1 Signed Envelope (RFC 8785 JCS)
                </h2>
                <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                  {activeOffer.fqdn}
                </div>
              </div>
              <button
                type="button"
                onClick={handleRunSolver}
                disabled={solving}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {solving ? 'Solving JSON...' : 'Run Cross-Family Solver'}
              </button>
            </div>
            <p className="mt-3 text-xs text-slate-400 leading-relaxed">
              Критерій готовності Φ2: агент іншої родини (<span className="font-mono">family:codex-arith</span>)
              отримує <strong className="text-slate-200 font-medium">виключно</strong> цей JSON-конверт без
              прозового контексту й повертає підписаний <span className="font-mono">finding@1</span> із вбитим assert.
            </p>
            <pre className="mt-3 flex-1 bg-[#090D16] border border-slate-800 p-3.5 text-[11px] text-slate-200 overflow-x-auto leading-relaxed">
              {JSON.stringify(activeOffer.envelope, null, 2)}
            </pre>
          </div>

          <div className="lg:col-span-6 border border-slate-800 bg-[#0F1623] p-5 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h2 className="text-sm font-semibold text-slate-100">
                Cross-Family Response & Metabolized Receipt
              </h2>
              {solverResult && (
                <span className="inline-flex items-center gap-1 font-mono text-xs text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  SIGNED_AND_METABOLIZED
                </span>
              )}
            </div>

            {solverResult ? (
              <div className="mt-3 space-y-4 flex-1 flex flex-col">
                <div className="grid grid-cols-3 gap-3 font-mono text-xs bg-[#090D16] border border-slate-800 p-3">
                  <div>
                    <div className="text-[11px] text-slate-500">Solver Family</div>
                    <div className="text-cyan-300 mt-0.5">{solverResult.solverFamily}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Verdict Transition</div>
                    <div className="text-emerald-400 mt-0.5">
                      {solverResult.metabolizeResult.previous_verdict} →{' '}
                      {solverResult.metabolizeResult.new_verdict}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Bounty · Δô</div>
                    <div className="text-slate-100 mt-0.5 tabular-nums">
                      +{solverResult.metabolizeResult.atp_bounty_proof.bounty_atp} ATP ·{' '}
                      {solverResult.metabolizeResult.delta_o.toFixed(2)}
                    </div>
                  </div>
                </div>
                <pre className="flex-1 bg-[#090D16] border border-slate-800 p-3.5 text-[11px] text-slate-200 overflow-x-auto leading-relaxed max-h-[340px]">
                  {JSON.stringify(
                    {
                      signed_finding: solverResult.signedFinding,
                      metabolize_result: solverResult.metabolizeResult,
                    },
                    null,
                    2,
                  )}
                </pre>
              </div>
            ) : (
              <div className="mt-4 flex-1 flex items-center justify-center bg-[#090D16] border border-slate-800 p-6 text-center">
                <div className="max-w-sm space-y-2">
                  <div className="font-mono text-xs text-slate-300">Awaiting JSON-only solver run</div>
                  <p className="text-xs text-slate-500">
                    Натисніть «Run Cross-Family Solver», щоб передати підписаний{' '}
                    <span className="font-mono">gradient_offer</span> другій родині спор,
                    верифікувати підпис Ed25519 та оновити 5D-вектор напруг у реальному часі.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
