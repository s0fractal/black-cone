import React from 'react';
import { AttackSimulationResult, MutantAuditResult } from '../core/types';
import { CheckCircle2, XCircle, RefreshCw } from 'lucide-react';

interface SelfAuditViewProps {
  coreMutants: MutantAuditResult[];
  attacks: AttackSimulationResult[];
  runningAudit: boolean;
  onRunAudit: () => void;
}

export const SelfAuditView: React.FC<SelfAuditViewProps> = ({
  coreMutants,
  attacks,
  runningAudit,
  onRunAudit,
}) => {
  const killedCount = coreMutants.filter((m) => m.status === 'KILLED_BY_ASSERT').length;
  const defensesHeld = attacks.filter((a) => a.defenseVerified).length;

  return (
    <div className="space-y-8">
      {/* Header Summary Strip */}
      <section className="border border-slate-800 bg-[#0F1623] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Mandatory Self-Audit — Assertion-Killed Mutants &amp; 3 Adversarial Attacks
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Закон Warrant: мутант-гвард вважається доведеним{' '}
            <strong className="text-slate-200 font-medium">виключно</strong> якщо мутант падає на
            явному <span className="font-mono">assert</span>, а не на crash (TypeError/segfault).
          </p>
        </div>

        <div className="flex items-center gap-6">
          <div className="font-mono text-xs text-right tabular-nums">
            <div className="text-emerald-400 font-semibold">
              {killedCount}/{coreMutants.length} MUTANTS KILLED_BY_ASSERT
            </div>
            <div className="text-slate-400 mt-0.5">
              {defensesHeld}/{attacks.length} ATTACKS NEUTRALIZED
            </div>
          </div>
          <button
            type="button"
            onClick={onRunAudit}
            disabled={runningAudit}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#090D16] border border-slate-700 text-slate-200 hover:border-cyan-500 hover:text-cyan-200 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${runningAudit ? 'animate-spin' : ''}`} />
            Re-Run Audit Matrix
          </button>
        </div>
      </section>

      {/* Φ1 Core Mutant Guard Matrix */}
      <section className="border border-slate-800 bg-[#0F1623]">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-100">
            Φ1 Core Mutant Suite (≥4 Mutants Killed on Assert)
          </h3>
          <span className="font-mono text-xs text-slate-400">
            Warrant Law: assert-only kill
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-mono">
                <th className="py-2.5 px-5 font-medium">Mutant</th>
                <th className="py-2.5 px-4 font-medium">Assertion</th>
                <th className="py-2.5 px-4 font-medium">Invariant (UK)</th>
                <th className="py-2.5 px-4 font-medium">Exit Kind</th>
                <th className="py-2.5 px-5 font-medium text-right">Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {coreMutants.map((m) => (
                <tr key={m.id} className="hover:bg-slate-900/50">
                  <td className="py-3 px-5 font-mono text-slate-200 whitespace-nowrap">
                    <div>{m.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {m.evidenceHash.slice(0, 14)}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-cyan-300 whitespace-nowrap">
                    {m.assertionName}
                  </td>
                  <td className="py-3 px-4 text-slate-300 max-w-md">
                    <div>{m.invariantUk}</div>
                    <div className="mt-1 font-mono text-[11px] text-slate-500">
                      {m.observedFailure}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">
                    {m.exitKind}
                  </td>
                  <td className="py-3 px-5 font-mono text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold ${
                        m.passedLaw ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {m.passedLaw ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      {m.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* §6 Three Mandatory Attacks (Each = Simulation + Counter-Mutant) */}
      <section className="space-y-5">
        {attacks.map((atk) => (
          <article key={atk.id} className="border border-slate-800 bg-[#0F1623]">
            <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">{atk.title}</h3>
                <p className="mt-1 text-xs text-slate-300 leading-relaxed max-w-3xl">
                  {atk.summaryUk}
                </p>
              </div>
              <div className="font-mono text-xs text-right">
                <div
                  className={`font-semibold ${
                    atk.defenseVerified ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {atk.defenseVerified ? 'DEFENSE_VERIFIED' : 'DEFENSE_FAILED'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Counter-mutant: {atk.counterMutant.status}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
              <div className="lg:col-span-5 p-4 bg-[#090D16] space-y-2 font-mono text-xs">
                <div className="text-[11px] text-slate-500 pb-1 border-b border-slate-800">
                  Measured Invariant Metrics
                </div>
                {Object.entries(atk.metrics).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 tabular-nums">
                    <span className="text-slate-400">{k}</span>
                    <span className="text-slate-100 font-medium">{String(v)}</span>
                  </div>
                ))}
                <div className="pt-2 mt-2 border-t border-slate-800 text-[11px]">
                  <span className="text-slate-500">Counter-mutant assert: </span>
                  <span className="text-cyan-300">{atk.counterMutant.assertionName}</span>
                  <div className="text-slate-400 mt-1">{atk.counterMutant.observedFailure}</div>
                </div>
              </div>

              <div className="lg:col-span-7 p-4 space-y-1.5 font-mono text-[11px]">
                <div className="text-slate-500 pb-1 border-b border-slate-800">
                  Deterministic Execution Trace
                </div>
                {atk.trace.map((line, i) => (
                  <div key={i} className="flex gap-3 text-slate-300 leading-relaxed">
                    <span className="text-slate-600 tabular-nums shrink-0">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span>{line}</span>
                  </div>
                ))}
              </div>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
};
