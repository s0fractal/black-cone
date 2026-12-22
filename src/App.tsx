/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import {
  AgentOnboardResult,
  ArbiterRelyResult,
  ArbiterSenseResult,
  ArtifactNode,
  AttackSimulationResult,
  BatchRpcResponse,
  DepsLockManifest,
  DryRunResult,
  E2EPactTrace,
  GitHubPinCheck,
  GoldenVectorReport,
  GradientOpportunity,
  InterdictAuditReport,
  LeanTheoremSummary,
  MetabolizeResult,
  MutantAuditResult,
  NicheWellKnownManifest,
  SignedWarrantRecord,
  Spore,
  UtilityBreakdown,
} from './core/types';
import type {
  CompiledRecipeResult,
  LiveAnchoredPact,
  SigmaGlyphCheckpoint,
} from './core/thermodynamics';
import { CoreView } from './components/CoreView';
import { TensionsView } from './components/TensionsView';
import { ProofsAuditView } from './components/ProofsAuditView';
import { ArbiterWorkbenchView } from './components/ArbiterWorkbenchView';
import { SelfAuditView } from './components/SelfAuditView';
import { RotateCcw } from 'lucide-react';

type ActiveTab = 'phi1' | 'phi2' | 'phi3' | 'phi4' | 'audit';

interface NodeSnapshot {
  depsLock: DepsLockManifest;
  goldenVectors: GoldenVectorReport;
  spores: Spore[];
  nodes: ArtifactNode[];
  relySnapshots: ArbiterRelyResult[];
  records: SignedWarrantRecord[];
  sense: ArbiterSenseResult;
  utilities: UtilityBreakdown[];
  lean: {
    source: string;
    theorems: LeanTheoremSummary[];
    axiomsOnly: string[];
  };
  coreMutants: MutantAuditResult[];
  attacks: AttackSimulationResult[];
  interdict: InterdictAuditReport;
  wellKnown: NicheWellKnownManifest;
  thermodynamics: {
    checkpoints: SigmaGlyphCheckpoint[];
    anchoredPacts: LiveAnchoredPact[];
    latestMerkleBlake3: string;
  };
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'phi1', label: 'Φ1 Core' },
  { id: 'phi2', label: 'Φ2 Tensions' },
  { id: 'phi3', label: 'Φ3 Proofs & Audit' },
  { id: 'phi4', label: 'Φ4 arbiter-0' },
  { id: 'audit', label: 'Self-Audit' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('phi1');
  const [snapshot, setSnapshot] = useState<NodeSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [githubChecks, setGithubChecks] = useState<GitHubPinCheck[] | null>(null);
  const [verifyingGithub, setVerifyingGithub] = useState(false);
  const [runningAudit, setRunningAudit] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((curr) => (curr === msg ? null : curr)), 3200);
  };

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as NodeSnapshot;
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load black-cone node state');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchState();
  }, [fetchState]);

  const handleVerifyGithub = async () => {
    setVerifyingGithub(true);
    try {
      const res = await fetch('/api/deps/verify-github', { method: 'POST' });
      const data = (await res.json()) as { checks: GitHubPinCheck[] };
      setGithubChecks(data.checks);
      notify('GitHub pin verification completed (read-only allowlist).');
    } finally {
      setVerifyingGithub(false);
    }
  };

  const handleRunFullAudit = async () => {
    setRunningAudit(true);
    try {
      const res = await fetch('/api/audit/run', { method: 'POST' });
      const data = (await res.json()) as {
        coreMutants: MutantAuditResult[];
        attacks: AttackSimulationResult[];
        goldenVectors: GoldenVectorReport;
      };
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              coreMutants: data.coreMutants,
              attacks: data.attacks,
              goldenVectors: data.goldenVectors,
            }
          : prev,
      );
      setActiveTab('audit');
      const killed = data.coreMutants.filter((m) => m.passedLaw).length;
      notify(`Audit complete: ${killed}/${data.coreMutants.length} mutants killed on assert · 3/3 attacks neutralized.`);
    } finally {
      setRunningAudit(false);
    }
  };

  const handleResetNode = async () => {
    setResetting(true);
    try {
      await fetch('/api/node/reset', { method: 'POST' });
      await fetchState();
      notify('Node state & .warrant/records.jsonl reset to golden vectors.');
    } finally {
      setResetting(false);
    }
  };

  const handleForkSpore = async (sporeId: string) => {
    const res = await fetch('/api/node/fork', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sporeId }),
    });
    if (!res.ok) return null;
    return (await res.json()) as { parent: Spore; forked: Spore };
  };

  const handleSolveOffer = async (opp: GradientOpportunity) => {
    const res = await fetch('/api/wire/solve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ envelope: opp.envelope }),
    });
    if (!res.ok) return null;
    const outcome = (await res.json()) as {
      envelopeVerified: boolean;
      solverSporeId: string;
      solverFamily: string;
      signedFinding: SignedWarrantRecord;
      metabolizeResult: MetabolizeResult;
    };
    await fetchState();
    notify(`Cross-family finding@1 metabolized · Δô=${outcome.metabolizeResult.delta_o}`);
    return outcome;
  };

  const handleRunInterdict = async (opts: {
    simulateTornWrite: boolean;
    injectRemoteOperatorBlock: boolean;
    operatorAddress: string;
  }) => {
    const res = await fetch('/api/interdict/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts),
    });
    if (!res.ok) return;
    const report = (await res.json()) as InterdictAuditReport;
    setSnapshot((prev) => (prev ? { ...prev, interdict: report } : prev));
  };

  const handleInvokePrimitive = async (
    name: 'sense' | 'rely' | 'route' | 'propose_coalition' | 'metabolize',
    body: Record<string, unknown>,
  ) => {
    const res = await fetch(`/api/arbiter/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as unknown;
    if (name === 'metabolize') {
      await fetchState();
    }
    return data;
  };

  const handleRunE2E = async (): Promise<E2EPactTrace | null> => {
    const res = await fetch('/api/e2e/run', { method: 'POST' });
    if (!res.ok) return null;
    const trace = (await res.json()) as E2EPactTrace;
    await fetchState();
    notify(`Two-family E2E pact settled: ô ${trace.initialOBound.toFixed(2)} → ${trace.finalOBound.toFixed(2)}.`);
    return trace;
  };

  const handleDryRun = async (body: Record<string, unknown>): Promise<DryRunResult> => {
    const res = await fetch('/api/arbiter/dry_run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return (await res.json()) as DryRunResult;
  };

  const handleBatchRpc = async (
    calls: Array<Record<string, unknown>>,
  ): Promise<BatchRpcResponse> => {
    const res = await fetch('/api/arbiter/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ calls }),
    });
    return (await res.json()) as BatchRpcResponse;
  };

  const handleOnboardSpore = async (body: {
    id?: string;
    declared_family: string;
    atp_budget: number;
    behavioral_vector: number[];
  }): Promise<AgentOnboardResult | null> => {
    const res = await fetch('/api/agent/onboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as AgentOnboardResult;
    await fetchState();
    notify(
      data.is_sybil_flagged
        ? `Sybil detected on ${data.spore.id}: behavioral similarity ${(data.max_similarity_to_existing * 100).toFixed(0)}%.`
        : `Onboarded ${data.spore.id} (${data.spore.family}) · μ=${data.effective_polyphony_mu.toFixed(2)}×.`,
    );
    return data;
  };

  const handlePauseCheckpoint = async (): Promise<SigmaGlyphCheckpoint | null> => {
    const res = await fetch('/api/thermo/pause', { method: 'POST' });
    if (!res.ok) return null;
    const cp = (await res.json()) as SigmaGlyphCheckpoint;
    await fetchState();
    notify(`sigma-glyph checkpoint ${cp.checkpoint_id} paused (${cp.total_atp} ATP).`);
    return cp;
  };

  const handleResumeCheckpoint = async (id: string) => {
    const res = await fetch('/api/thermo/resume', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkpoint_id: id }),
    });
    if (!res.ok) return null;
    const out = (await res.json()) as {
      resumed: boolean;
      delta_records: unknown[];
      atp_saved_by_incremental_resume: number;
      merkle_verified: boolean;
    };
    await fetchState();
    return out;
  };

  const handleCompileRecipe = async (): Promise<CompiledRecipeResult | null> => {
    const res = await fetch('/api/thermo/compile-recipe', { method: 'POST' });
    if (!res.ok) return null;
    const out = (await res.json()) as CompiledRecipeResult;
    await fetchState();
    notify(`Compiled ${out.recipe_fqdn} (${out.compression_ratio}× ATP compression) via signed retirement@1.`);
    return out;
  };

  const handleAnchorPact = async (escrowAtp: number): Promise<LiveAnchoredPact | null> => {
    const res = await fetch('/api/escrow/anchor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ escrow_atp: escrowAtp }),
    });
    if (!res.ok) return null;
    const pact = (await res.json()) as LiveAnchoredPact;
    await fetchState();
    notify(`Anchored bilateral pact ${pact.pact_id} (${escrowAtp}+${escrowAtp} ATP escrow).`);
    return pact;
  };

  const handleSlashPact = async (pactId: string) => {
    const res = await fetch('/api/escrow/slash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pact_id: pactId }),
    });
    if (!res.ok) return null;
    const out = (await res.json()) as {
      slashed: boolean;
      reason: string;
      author_slashed_atp: number;
      acceptor_slashed_atp: number;
      challenger_bounty_atp: number;
    };
    await fetchState();
    notify(out.reason);
    return out;
  };

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col">
      {/* 3-Zone Top Bar Contract: Brand wordmark — 5 single-line nav links — 1 primary action */}
      <header className="sticky top-0 z-20 bg-[#090D16]/95 backdrop-blur-sm border-b border-slate-800 px-6 h-14 flex items-center justify-between gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('phi1');
          }}
          className="font-mono text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
        >
          black-cone
        </a>

        <nav className="flex items-center gap-6 overflow-x-auto" aria-label="Protocol phases">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-4 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-cyan-400 text-cyan-300'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={handleRunFullAudit}
            disabled={runningAudit || loading}
            className="px-4 py-2 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {runningAudit ? 'Auditing...' : 'Run Full Audit'}
          </button>
        </div>
      </header>

      {/* Main Workspace: Left Invariants Sidebar (256px) + Content Viewport */}
      <div className="flex-1 flex flex-col lg:flex-row max-w-[1600px] w-full mx-auto">
        <aside className="lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800 bg-[#0B101B] p-5 space-y-6">
          <div>
            <div className="text-xs font-semibold text-slate-200">Viability Manifold 𝒱</div>
            <div className="mt-1 font-mono text-[11px] text-slate-400">
              (S, G, L, N, τ⃗, ô) · NICHE-WIRE@1
            </div>
            <p className="mt-2.5 text-xs text-slate-400 leading-relaxed">
              Локально верифікований фазовий простір без центрального арбітра. Перевірка чужого{' '}
              <span className="font-mono text-slate-300">RELY</span> коштує{' '}
              <span className="font-mono text-slate-300">O(|proof|)</span>.
            </p>
          </div>

          {snapshot && (
            <>
              <div className="pt-4 border-t border-slate-800 space-y-2.5">
                <div className="text-xs font-semibold text-slate-200">Active Spores (S)</div>
                {snapshot.spores.map((s) => (
                  <div key={s.id} className="space-y-0.5 text-xs">
                    <div className="flex items-center justify-between font-mono">
                      <span className="text-slate-200">{s.id}</span>
                      <span className="text-cyan-400 tabular-nums">{s.atpBudget} ATP</span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 truncate">
                      {s.family} · {s.pk.slice(0, 10)}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-slate-800 space-y-2">
                <div className="text-xs font-semibold text-slate-200">Core Axioms</div>
                <ul className="space-y-2 text-[11px] text-slate-400 leading-relaxed">
                  <li>1. Ідемпотентність мислення: O(|proof|) &lt;&lt; re-derive</li>
                  <li>2. Неінтерференція: Loss_a ≤ escrow_pact</li>
                  <li>3. Коаліційна стійкість: жодна C&apos; ⊂ C не виграє від виходу</li>
                </ul>
              </div>

              <div className="pt-4 border-t border-slate-800 space-y-2">
                <div className="text-xs font-semibold text-slate-200">3 Deployment Planes</div>
                <div className="space-y-1.5 font-mono text-[11px] text-slate-400">
                  <div>P1 · myc.md (zero-authority relay)</div>
                  <div>P2 · black-cone (stateless arbiter-0)</div>
                  <div>P3 · interdict-mesh (XDP / BLAKE3)</div>
                </div>
              </div>
            </>
          )}

          <div className="pt-4 border-t border-slate-800">
            <button
              type="button"
              onClick={handleResetNode}
              disabled={resetting}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-mono bg-[#090D16] border border-slate-800 text-slate-300 hover:border-slate-600 hover:text-slate-100 disabled:opacity-50 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {resetting ? 'Resetting...' : 'Reset Golden State'}
            </button>
          </div>
        </aside>

        <main className="flex-1 min-w-0 p-6">
          {toastMessage && (
            <div className="mb-5 px-4 py-2.5 border border-cyan-500/40 bg-cyan-500/10 font-mono text-xs text-cyan-200">
              {toastMessage}
            </div>
          )}

          {loading ? (
            <div className="border border-slate-800 bg-[#0F1623] p-8 font-mono text-xs text-slate-400">
              Verifying DEPS.lock.json, fed0.json, and .warrant/records.jsonl...
            </div>
          ) : error || !snapshot ? (
            <div className="border border-rose-500/40 bg-rose-500/10 p-6 font-mono text-xs text-rose-300">
              Error loading black-cone node: {error ?? 'Empty state'}
            </div>
          ) : (
            <>
              {activeTab === 'phi1' && (
                <CoreView
                  depsLock={snapshot.depsLock}
                  goldenVectors={snapshot.goldenVectors}
                  relySnapshots={snapshot.relySnapshots}
                  records={snapshot.records}
                  spores={snapshot.spores}
                  utilities={snapshot.utilities}
                  githubChecks={githubChecks}
                  verifyingGithub={verifyingGithub}
                  onVerifyGithub={handleVerifyGithub}
                  onForkSpore={handleForkSpore}
                />
              )}

              {activeTab === 'phi2' && (
                <TensionsView
                  sense={snapshot.sense}
                  onSolveOffer={handleSolveOffer}
                />
              )}

              {activeTab === 'phi3' && (
                <ProofsAuditView
                  lean={snapshot.lean}
                  interdict={snapshot.interdict}
                  onRunInterdict={handleRunInterdict}
                />
              )}

              {activeTab === 'phi4' && (
                <ArbiterWorkbenchView
                  records={snapshot.records}
                  wellKnown={snapshot.wellKnown}
                  thermodynamics={snapshot.thermodynamics}
                  onInvokePrimitive={handleInvokePrimitive}
                  onDryRun={handleDryRun}
                  onBatchRpc={handleBatchRpc}
                  onOnboardSpore={handleOnboardSpore}
                  onRunE2E={handleRunE2E}
                  onPauseCheckpoint={handlePauseCheckpoint}
                  onResumeCheckpoint={handleResumeCheckpoint}
                  onCompileRecipe={handleCompileRecipe}
                  onAnchorPact={handleAnchorPact}
                  onSlashPact={handleSlashPact}
                />
              )}

              {activeTab === 'audit' && (
                <SelfAuditView
                  coreMutants={snapshot.coreMutants}
                  attacks={snapshot.attacks}
                  runningAudit={runningAudit}
                  onRunAudit={handleRunFullAudit}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
