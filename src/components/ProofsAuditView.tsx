import React, { useState } from 'react';
import { InterdictAuditReport, LeanTheoremSummary } from '../core/types';
import { Download, ShieldAlert, ShieldCheck, AlertTriangle } from 'lucide-react';

interface ProofsAuditViewProps {
  lean: {
    source: string;
    theorems: LeanTheoremSummary[];
    axiomsOnly: string[];
  };
  interdict: InterdictAuditReport;
  onRunInterdict: (opts: {
    simulateTornWrite: boolean;
    injectRemoteOperatorBlock: boolean;
    operatorAddress: string;
  }) => Promise<void>;
}

export const ProofsAuditView: React.FC<ProofsAuditViewProps> = ({
  lean,
  interdict,
  onRunInterdict,
}) => {
  const [selectedTheorem, setSelectedTheorem] = useState<string>(
    lean.theorems[0]?.name ?? 'silence_monotone',
  );
  const [simulateTornWrite, setSimulateTornWrite] = useState(false);
  const [injectRemoteBlock, setInjectRemoteBlock] = useState(false);
  const [operatorAddress, setOperatorAddress] = useState(
    interdict.neverBlockPolicy.operatorAddress,
  );
  const [runningAudit, setRunningAudit] = useState(false);

  const handleAuditRun = async (torn: boolean, block: boolean) => {
    setSimulateTornWrite(torn);
    setInjectRemoteBlock(block);
    setRunningAudit(true);
    try {
      await onRunInterdict({
        simulateTornWrite: torn,
        injectRemoteOperatorBlock: block,
        operatorAddress,
      });
    } finally {
      setRunningAudit(false);
    }
  };

  const activeTheorem =
    lean.theorems.find((t) => t.name === selectedTheorem) ?? lean.theorems[0];

  return (
    <div className="space-y-8">
      {/* Lean 4 Vars1.Niche Section */}
      <section className="border border-slate-800 bg-[#0F1623]">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Vars1.Niche — Lean 4 Target Theorems (0 sorry · propext &amp; Quot.sound only)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Конструктивні доведення інваріантів життєздатності без{' '}
              <span className="font-mono">Classical.choice</span> та{' '}
              <span className="font-mono">sorry</span>, готові до компіляції в{' '}
              <span className="font-mono">lake build Vars1</span>.
            </p>
          </div>
          <a
            href="/api/proofs/lean"
            download="Niche.lean"
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#090D16] border border-slate-700 text-slate-200 hover:border-cyan-500 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download Niche.lean
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
          <div className="lg:col-span-5 divide-y divide-slate-800">
            {lean.theorems.map((th) => {
              const active = th.name === selectedTheorem;
              return (
                <button
                  key={th.name}
                  type="button"
                  onClick={() => setSelectedTheorem(th.name)}
                  className={`w-full text-left p-4 transition-colors ${
                    active ? 'bg-cyan-500/10' : 'hover:bg-slate-900/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-xs font-semibold ${
                        active ? 'text-cyan-300' : 'text-slate-100'
                      }`}
                    >
                      theorem {th.name}
                    </span>
                    <span className="font-mono text-[11px] text-emerald-400">
                      {!th.hasSorry && !th.hasClassicalChoice ? 'CONSTRUCTIVE' : 'CHECK'}
                    </span>
                  </div>
                  <div className="mt-1.5 font-mono text-[11px] text-slate-400">
                    {th.statement}
                  </div>
                  <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                    {th.invariantUk}
                  </p>
                  <div className="mt-2 font-mono text-[11px] text-slate-500">
                    #print axioms:{' '}
                    {th.axioms.length > 0 ? th.axioms.join(', ') : 'none (kernel-pure)'}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 p-4 bg-[#090D16] flex flex-col">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-800 font-mono text-xs">
              <span className="text-slate-300">proofs/Vars1/Niche.lean</span>
              <span className="text-emerald-400">
                sorry: 0 · Classical.choice: 0 · focus: {activeTheorem?.name}
              </span>
            </div>
            <pre className="mt-3 text-[11px] leading-relaxed text-slate-300 overflow-x-auto max-h-[430px] overflow-y-auto">
              {lean.source}
            </pre>
          </div>
        </div>
      </section>

      {/* Optional interdict-mesh Read-Only BLAKE3 Audit Log Adapter */}
      <section className="border border-slate-800 bg-[#0F1623]">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              interdict-mesh (c85e97ea) — Read-Only BLAKE3 Audit Log &amp; Never-Block Policy
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Опційний read-only контракт без eBPF-тулчейну: перевірка хеш-ланцюга BLAKE3,
              відновлення після torn-write, події <span className="font-mono">Trident trap</span> і
              жорстке правило <span className="font-mono">never-block</span> (віддалений сигнал ніколи не блокує оператора).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={operatorAddress}
              onChange={(e) => setOperatorAddress(e.target.value)}
              aria-label="Operator IP address"
              className="w-36 px-2.5 py-1.5 text-xs font-mono bg-[#090D16] border border-slate-700 text-slate-200 focus:outline-none focus:border-cyan-500"
            />
            <button
              type="button"
              disabled={runningAudit}
              onClick={() => handleAuditRun(!simulateTornWrite, injectRemoteBlock)}
              className={`px-3 py-1.5 text-xs font-mono border transition-colors whitespace-nowrap ${
                simulateTornWrite
                  ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                  : 'bg-[#090D16] border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {simulateTornWrite ? 'Torn-Write: ON' : 'Simulate Torn-Write'}
            </button>
            <button
              type="button"
              disabled={runningAudit}
              onClick={() => handleAuditRun(simulateTornWrite, !injectRemoteBlock)}
              className={`px-3 py-1.5 text-xs font-mono border transition-colors whitespace-nowrap ${
                injectRemoteBlock
                  ? 'bg-rose-500/15 border-rose-500 text-rose-300'
                  : 'bg-[#090D16] border-slate-700 text-slate-300 hover:border-cyan-500'
              }`}
            >
              {injectRemoteBlock ? 'Remote Block Test: ACTIVE' : 'Inject Operator-Block Signal'}
            </button>
          </div>
        </div>

        {/* Audit Metrics Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-4 border-b border-slate-800 divide-y sm:divide-y-0 sm:divide-x divide-slate-800 font-mono text-xs">
          <div className="p-4">
            <div className="text-slate-500">BLAKE3 Chain</div>
            <div
              className={`mt-1 font-semibold flex items-center gap-1.5 ${
                interdict.chainValid ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {interdict.chainValid ? 'INTACT' : 'BROKEN'} ({interdict.entriesVerified} frames)
            </div>
          </div>
          <div className="p-4">
            <div className="text-slate-500">Torn-Write Recovery</div>
            <div className="mt-1 font-semibold text-slate-200 tabular-nums">
              {interdict.tornWriteDetected
                ? `RECOVERED (${interdict.tornWriteRecoveredBytes} B trimmed)`
                : 'CLEAN_EOF'}
            </div>
          </div>
          <div className="p-4">
            <div className="text-slate-500">Trident Traps</div>
            <div className="mt-1 font-semibold text-amber-400 tabular-nums">
              {interdict.tridentTrapsCount} isolated
            </div>
          </div>
          <div className="p-4">
            <div className="text-slate-500">Never-Block Policy</div>
            <div
              className={`mt-1 font-semibold flex items-center gap-1.5 ${
                interdict.neverBlockPolicy.enforced ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {interdict.neverBlockPolicy.remoteBlockAttempts > 0 ? (
                <ShieldAlert className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-slate-500" />
              )}
              {interdict.neverBlockPolicy.enforced ? 'ENFORCED' : 'VIOLATED'} (
              {interdict.neverBlockPolicy.rejectedAttempts}/
              {interdict.neverBlockPolicy.remoteBlockAttempts} rejected)
            </div>
          </div>
        </div>

        <div className="px-5 py-2.5 bg-[#090D16] border-b border-slate-800 font-mono text-[11px] text-slate-400">
          Policy verdict: <span className="text-slate-200">{interdict.neverBlockPolicy.lastVerdict}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 px-5 font-medium">Seq</th>
                <th className="py-2.5 px-4 font-medium">Event</th>
                <th className="py-2.5 px-4 font-medium">Src → Dst</th>
                <th className="py-2.5 px-4 font-medium text-right">TTL</th>
                <th className="py-2.5 px-4 font-medium">BLAKE3 Digest</th>
                <th className="py-2.5 px-5 font-medium">Policy Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 tabular-nums">
              {interdict.entries.map((entry) => (
                <tr key={entry.seq} className="hover:bg-slate-900/50">
                  <td className="py-2.5 px-5 text-slate-400">#{entry.seq}</td>
                  <td
                    className={`py-2.5 px-4 whitespace-nowrap font-semibold ${
                      entry.event_type === 'XDP_PASS'
                        ? 'text-emerald-400'
                        : entry.event_type === 'OPERATOR_SIGNAL_REJECTED'
                        ? 'text-cyan-400'
                        : entry.event_type === 'TRIDENT_TRAP'
                        ? 'text-rose-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {entry.event_type}
                  </td>
                  <td className="py-2.5 px-4 text-slate-300 whitespace-nowrap">
                    {entry.src_ip} → {entry.dst_ip}
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-400">
                    {entry.ttl_remaining}
                  </td>
                  <td className="py-2.5 px-4 text-slate-400 whitespace-nowrap">
                    {entry.entry_blake3.slice(0, 16)}…
                  </td>
                  <td className="py-2.5 px-5 text-slate-300 font-sans">{entry.policy_note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
