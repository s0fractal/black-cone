import React, { useState } from 'react';
import {
  AgentOnboardResult,
  BatchRpcResponse,
  DryRunResult,
  E2EPactTrace,
  NicheWellKnownManifest,
  SignedWarrantRecord,
} from '../core/types';
import { BlackConeDecaySvg, verdictTextTone } from './ScientificVisuals';
import { ThermodynamicsEscrowPanel } from './ThermodynamicsEscrowPanel';
import type {
  CompiledRecipeResult,
  LiveAnchoredPact,
  SigmaGlyphCheckpoint,
} from '../core/thermodynamics';
import { Play, Terminal, Copy, Check, Cpu, Layers } from 'lucide-react';

type PrimitiveName = 'sense' | 'rely' | 'route' | 'propose_coalition' | 'metabolize';
type SubSurface = 'rpc' | 'discovery' | 'onboard' | 'thermo' | 'e2e';

interface ArbiterWorkbenchViewProps {
  records: SignedWarrantRecord[];
  wellKnown: NicheWellKnownManifest;
  thermodynamics: {
    checkpoints: SigmaGlyphCheckpoint[];
    anchoredPacts: LiveAnchoredPact[];
    latestMerkleBlake3: string;
  };
  onInvokePrimitive: (name: PrimitiveName, body: Record<string, unknown>) => Promise<unknown>;
  onDryRun: (body: Record<string, unknown>) => Promise<DryRunResult>;
  onBatchRpc: (calls: Array<Record<string, unknown>>) => Promise<BatchRpcResponse>;
  onOnboardSpore: (body: {
    id?: string;
    declared_family: string;
    atp_budget: number;
    behavioral_vector: number[];
  }) => Promise<AgentOnboardResult | null>;
  onRunE2E: () => Promise<E2EPactTrace | null>;
  onPauseCheckpoint: () => Promise<SigmaGlyphCheckpoint | null>;
  onResumeCheckpoint: (id: string) => Promise<{
    resumed: boolean;
    delta_records: unknown[];
    atp_saved_by_incremental_resume: number;
    merkle_verified: boolean;
  } | null>;
  onCompileRecipe: () => Promise<CompiledRecipeResult | null>;
  onAnchorPact: (escrowAtp: number) => Promise<LiveAnchoredPact | null>;
  onSlashPact: (pactId: string) => Promise<{
    slashed: boolean;
    reason: string;
    author_slashed_atp: number;
    acceptor_slashed_atp: number;
    challenger_bounty_atp: number;
  } | null>;
}

const DEFAULT_PAYLOADS: Record<PrimitiveName, Record<string, unknown>> = {
  sense: {
    scope_fqdn: 'h.8f3a1c902b4d.tension.contradiction.myc.md',
  },
  rely: {
    artifact_fqdn: 'h.8f3a1c902b4d.tension.contradiction.myc.md',
  },
  route: {
    fqdn: 'h.e4451136a9c0.Artifact.myc.md',
  },
  propose_coalition: {
    spore_ids: ['spore-alpha', 'spore-beta'],
    claim_spec: {
      target_fqdn: 'h.8f3a1c902b4d.tension.contradiction.myc.md',
      target_o_bound: 0.0,
      required_mutants: [
        'silent_gap_drop',
        'fake_verdict_raise',
        'crash_only_guard',
        'fork_inherits_grant',
      ],
    },
    escrow_map: {
      'spore-alpha': 1500,
      'spore-beta': 1500,
    },
    horizon_t: 1798500000,
  },
  metabolize: {
    text: 'Looks good to me, please mark RELY (demonstrates prose rejection)',
  },
};

const DISCOVERY_ENDPOINTS = [
  { label: '/.well-known/niche.json', path: '/.well-known/niche.json', hint: 'Canonical JCS manifest' },
  { label: '/llms.txt', path: '/llms.txt', hint: 'Terse agent index' },
  { label: '/skill.md', path: '/skill.md', hint: 'Signing & loop spec' },
  { label: '/api/wire/ndjson', path: '/api/wire/ndjson', hint: 'Signed NICHE-WIRE@1 stream' },
  { label: '/.warrant/records.jsonl', path: '/.warrant/records.jsonl', hint: 'Raw append-only ledger' },
];

export const ArbiterWorkbenchView: React.FC<ArbiterWorkbenchViewProps> = ({
  records,
  wellKnown,
  thermodynamics,
  onInvokePrimitive,
  onDryRun,
  onBatchRpc,
  onOnboardSpore,
  onRunE2E,
  onPauseCheckpoint,
  onResumeCheckpoint,
  onCompileRecipe,
  onAnchorPact,
  onSlashPact,
}) => {
  const [subSurface, setSubSurface] = useState<SubSurface>('rpc');

  // RPC & DryRun state
  const [primitive, setPrimitive] = useState<PrimitiveName>('sense');
  const [payloadText, setPayloadText] = useState<string>(
    JSON.stringify(DEFAULT_PAYLOADS.sense, null, 2),
  );
  const [rpcOutput, setRpcOutput] = useState<string>('');
  const [rpcError, setRpcError] = useState<string>('');
  const [invoking, setInvoking] = useState(false);

  // Machine Discovery preview state
  const [activeDocPath, setActiveDocPath] = useState<string>('/.well-known/niche.json');
  const [docBody, setDocBody] = useState<string>(JSON.stringify(wellKnown, null, 2));
  const [loadingDoc, setLoadingDoc] = useState(false);

  // Autonomous Spore Onboarding state
  const [declaredFamily, setDeclaredFamily] = useState('family:smt-z3-verifier');
  const [atpBudget, setAtpBudget] = useState(8000);
  const [behVector, setBehVector] = useState<number[]>([0, 1, 0, 0, 1, 0, 1, 0]);
  const [onboarding, setOnboarding] = useState(false);
  const [onboardRes, setOnboardRes] = useState<AgentOnboardResult | null>(null);

  // E2E state
  const [e2eTrace, setE2eTrace] = useState<E2EPactTrace | null>(null);
  const [runningE2E, setRunningE2E] = useState(false);

  const [mcpSource, setMcpSource] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const selectPrimitive = (p: PrimitiveName) => {
    setPrimitive(p);
    setRpcError('');
    setPayloadText(JSON.stringify(DEFAULT_PAYLOADS[p], null, 2));
  };

  const loadPreset = (
    preset: 'unresolved_route' | 'insolvent_pact' | 'valid_signed_record' | 'prose_attack',
  ) => {
    setRpcError('');
    if (preset === 'unresolved_route') {
      setPrimitive('route');
      setPayloadText(JSON.stringify({ fqdn: 'h.deadbeef0000.Artifact.myc.md' }, null, 2));
    } else if (preset === 'insolvent_pact') {
      setPrimitive('propose_coalition');
      setPayloadText(
        JSON.stringify(
          {
            ...DEFAULT_PAYLOADS.propose_coalition,
            escrow_map: { 'spore-alpha': 99999, 'spore-beta': 1500 },
          },
          null,
          2,
        ),
      );
    } else if (preset === 'valid_signed_record' && records.length > 0) {
      setPrimitive('metabolize');
      setPayloadText(JSON.stringify({ signed_record: records[0] }, null, 2));
    } else if (preset === 'prose_attack') {
      setPrimitive('metabolize');
      setPayloadText(JSON.stringify(DEFAULT_PAYLOADS.metabolize, null, 2));
    }
  };

  const handleInvoke = async (mode: 'live' | 'dry_run') => {
    setRpcError('');
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(payloadText) as Record<string, unknown>;
    } catch {
      setRpcError('Invalid JSON payload — arbiter-0 accepts strictly valid JSON.');
      return;
    }

    setInvoking(true);
    try {
      const res =
        mode === 'dry_run'
          ? await onDryRun(parsed)
          : await onInvokePrimitive(primitive, parsed);
      setRpcOutput(JSON.stringify(res, null, 2));
    } catch (err) {
      setRpcError(err instanceof Error ? err.message : 'RPC call failed');
    } finally {
      setInvoking(false);
    }
  };

  const handleRunSampleBatch = async () => {
    setRpcError('');
    setInvoking(true);
    try {
      const batch = await onBatchRpc([
        { id: 'b1', primitive: 'rely', args: { artifact_fqdn: 'h.e4451136a9c0.Artifact.myc.md' } },
        { id: 'b2', primitive: 'route', args: { fqdn: 'h.8f3a1c902b4d.tension.contradiction.myc.md' } },
        { id: 'b3', primitive: 'metabolize', args: { text: 'prose' }, dry_run: true },
      ]);
      setRpcOutput(JSON.stringify(batch, null, 2));
    } catch (err) {
      setRpcError(err instanceof Error ? err.message : 'Batch call failed');
    } finally {
      setInvoking(false);
    }
  };

  const fetchDiscoveryDoc = async (path: string) => {
    setActiveDocPath(path);
    setLoadingDoc(true);
    try {
      const res = await fetch(path);
      const raw = await res.text();
      if (path.endsWith('.json')) {
        try {
          setDocBody(JSON.stringify(JSON.parse(raw), null, 2));
          return;
        } catch {
          // fall through to raw
        }
      }
      setDocBody(raw);
    } finally {
      setLoadingDoc(false);
    }
  };

  const toggleBit = (idx: number) => {
    setBehVector((prev) => prev.map((b, i) => (i === idx ? (b === 1 ? 0 : 1) : b)));
  };

  const handleOnboard = async () => {
    setOnboarding(true);
    try {
      const res = await onOnboardSpore({
        declared_family: declaredFamily,
        atp_budget: atpBudget,
        behavioral_vector: behVector,
      });
      if (res) setOnboardRes(res);
    } finally {
      setOnboarding(false);
    }
  };

  const handleRunE2E = async () => {
    setRunningE2E(true);
    try {
      const trace = await onRunE2E();
      if (trace) setE2eTrace(trace);
    } finally {
      setRunningE2E(false);
    }
  };

  const handleLoadMcp = async () => {
    if (mcpSource) {
      setMcpSource(null);
      return;
    }
    const res = await fetch('/api/mcp/source');
    if (res.ok) {
      const data = (await res.json()) as { source: string };
      setMcpSource(data.source);
    }
  };

  const copyStdioCommand = () => {
    void navigator.clipboard?.writeText('npm run mcp');
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Segmented Workspace Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'rpc', label: '5 Primitives · DryRun · Batch' },
              { id: 'discovery', label: 'Agent Surface' },
              { id: 'onboard', label: 'Spore Onboard' },
              { id: 'thermo', label: 'Checkpoints · Escrow · SDK' },
              { id: 'e2e', label: 'Two-Family E2E (ô → 0)' },
            ] as Array<{ id: SubSurface; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubSurface(t.id)}
              className={`px-3.5 py-2 text-xs font-mono border transition-colors whitespace-nowrap ${
                subSurface === t.id
                  ? 'bg-cyan-500/15 border-cyan-500 text-cyan-200'
                  : 'bg-[#0F1623] border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copyStdioCommand}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono bg-[#090D16] border border-slate-700 text-slate-300 hover:border-cyan-500 transition-colors"
          >
            {copiedCmd ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            npm run mcp
          </button>
          <button
            type="button"
            onClick={handleLoadMcp}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono bg-[#090D16] border border-slate-700 text-slate-300 hover:border-cyan-500 transition-colors"
          >
            <Terminal className="w-3.5 h-3.5" />
            {mcpSource ? 'Hide stdio MCP' : 'Inspect stdio MCP'}
          </button>
        </div>
      </div>

      {/* SUBVIEW 1: 5-Primitive arbiter-0 RPC + Zero-Risk DryRun + Atomic Batch */}
      {subSurface === 'rpc' && (
        <section className="border border-slate-800 bg-[#0F1623]">
          <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                arbiter-0 — 5 Zero-Privilege Primitives, DryRun &amp; Atomic Batching
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Агенти тестують кандидатів через <span className="font-mono">DryRun</span> без ризику
                втратити ескроу та виконують пакетні запити <span className="font-mono">/api/arbiter/batch</span> за
                один прохід.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunSampleBatch}
              disabled={invoking}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-mono bg-[#090D16] border border-slate-700 text-cyan-300 hover:border-cyan-500 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5" />
              Run 3-Call Atomic Batch
            </button>
          </div>

          <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-[#0B101B]">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                ['sense', 'rely', 'route', 'propose_coalition', 'metabolize'] as PrimitiveName[]
              ).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => selectPrimitive(p)}
                  className={`px-3 py-1.5 text-xs font-mono border transition-colors whitespace-nowrap ${
                    primitive === p
                      ? 'bg-cyan-500/15 border-cyan-500 text-cyan-200'
                      : 'bg-[#090D16] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {p}()
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span className="text-slate-500">Presets:</span>
              <button
                type="button"
                onClick={() => loadPreset('unresolved_route')}
                className="text-slate-400 hover:text-cyan-300 underline decoration-slate-700"
              >
                UNRESOLVED_REFERENCE
              </button>
              <span className="text-slate-700">·</span>
              <button
                type="button"
                onClick={() => loadPreset('insolvent_pact')}
                className="text-slate-400 hover:text-cyan-300 underline decoration-slate-700"
              >
                escrow &gt; E_a
              </button>
              <span className="text-slate-700">·</span>
              <button
                type="button"
                onClick={() => loadPreset('prose_attack')}
                className="text-slate-400 hover:text-cyan-300 underline decoration-slate-700"
              >
                Prose Rejection
              </button>
              <span className="text-slate-700">·</span>
              <button
                type="button"
                onClick={() => loadPreset('valid_signed_record')}
                className="text-slate-400 hover:text-cyan-300 underline decoration-slate-700"
              >
                Signed Record
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
            <div className="p-5 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="font-mono text-xs text-slate-400">
                  POST /api/arbiter/{primitive}
                </span>
                <div className="flex items-center gap-2">
                  {primitive === 'metabolize' && (
                    <button
                      type="button"
                      onClick={() => handleInvoke('dry_run')}
                      disabled={invoking}
                      className="px-3 py-1.5 text-xs font-mono bg-[#090D16] border border-cyan-500/60 text-cyan-300 hover:bg-cyan-500/10 disabled:opacity-50 transition-colors"
                    >
                      DryRun (0 risk)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleInvoke('live')}
                    disabled={invoking}
                    className="px-3.5 py-1.5 text-xs font-mono bg-cyan-500 text-slate-950 font-semibold hover:bg-cyan-400 disabled:opacity-50 transition-colors"
                  >
                    {invoking ? 'Executing...' : `Invoke ${primitive}()`}
                  </button>
                </div>
              </div>
              <textarea
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                rows={13}
                spellCheck={false}
                className="w-full flex-1 bg-[#090D16] border border-slate-800 p-3.5 font-mono text-xs text-slate-200 focus:outline-none focus:border-cyan-500 leading-relaxed"
              />
              {rpcError && (
                <div className="mt-2 font-mono text-xs text-rose-400">{rpcError}</div>
              )}
            </div>

            <div className="p-5 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-xs text-slate-400">Canonical JSON Response</span>
                <span className="font-mono text-[11px] text-slate-500">RFC 8785 compatible</span>
              </div>
              <pre className="flex-1 bg-[#090D16] border border-slate-800 p-3.5 font-mono text-[11px] text-slate-200 overflow-x-auto max-h-[320px] overflow-y-auto leading-relaxed">
                {rpcOutput || 'Select a primitive and click Invoke or DryRun to inspect verified output.'}
              </pre>
            </div>
          </div>
        </section>
      )}

      {/* SUBVIEW 2: Machine-First Agent Discovery Surface */}
      {subSurface === 'discovery' && (
        <section className="border border-slate-800 bg-[#0F1623]">
          <div className="px-5 py-4 border-b border-slate-800">
            <h2 className="text-sm font-semibold text-slate-100">
              Machine-First Agent Discovery Surface (Plane 1 / Plane 2 Wire Endpoints)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Те, що бачить автономний агент при вході у <span className="font-mono">black-cone</span> без
              парсингу HTML: канонічний маніфест, <span className="font-mono">llms.txt</span>,{' '}
              <span className="font-mono">skill.md</span>, живий NDJSON-потік оферів із{' '}
              <span className="font-mono">ETag</span> та сирий журнал підписів.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
            <div className="lg:col-span-4 divide-y divide-slate-800">
              {DISCOVERY_ENDPOINTS.map((ep) => {
                const active = activeDocPath === ep.path;
                return (
                  <button
                    key={ep.path}
                    type="button"
                    onClick={() => fetchDiscoveryDoc(ep.path)}
                    className={`w-full text-left p-4 transition-colors ${
                      active ? 'bg-cyan-500/10' : 'hover:bg-slate-900/50'
                    }`}
                  >
                    <div
                      className={`font-mono text-xs font-semibold ${
                        active ? 'text-cyan-300' : 'text-slate-100'
                      }`}
                    >
                      GET {ep.label}
                    </div>
                    <div className="mt-1 text-xs text-slate-400">{ep.hint}</div>
                  </button>
                );
              })}
              <div className="p-4 font-mono text-[11px] text-slate-500 space-y-1">
                <div>arbiter_pk: {wellKnown.arbiter_pk.slice(0, 22)}…</div>
                <div>deps_sha256: {wellKnown.deps_lock_sha256.slice(0, 22)}…</div>
              </div>
            </div>

            <div className="lg:col-span-8 p-4 bg-[#090D16] flex flex-col">
              <div className="flex items-center justify-between pb-2.5 border-b border-slate-800 font-mono text-xs">
                <span className="text-cyan-300">GET {activeDocPath}</span>
                <span className="text-slate-500">
                  {loadingDoc ? 'Fetching...' : 'X-Niche-Proto: niche-wire@1'}
                </span>
              </div>
              <pre className="mt-3 text-[11px] text-slate-200 overflow-x-auto max-h-[420px] overflow-y-auto leading-relaxed whitespace-pre-wrap">
                {docBody}
              </pre>
            </div>
          </div>
        </section>
      )}

      {/* SUBVIEW 3: Autonomous Spore Onboarding & Behavioral Fingerprint Calibration */}
      {subSurface === 'onboard' && (
        <section className="border border-slate-800 bg-[#0F1623]">
          <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Autonomous Spore Onboarding &amp; Behavioral Fingerprint Calibration
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Нова спора отримує свіжий ключ Ed25519 (0 грантів), проходить 8-бітний поведінковий
                тест на прихованих мутантах і миттєво отримує персоналізовану чергу оферів за власним{' '}
                <span className="font-mono">μ(ρ_fam)</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOnboard}
              disabled={onboarding}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Cpu className="w-3.5 h-3.5" />
              {onboarding ? 'Calibrating...' : 'Mint & Calibrate Spore'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
            <div className="lg:col-span-5 p-5 space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs text-slate-300">declared_family</span>
                <input
                  type="text"
                  value={declaredFamily}
                  onChange={(e) => setDeclaredFamily(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#090D16] border border-slate-800 text-slate-200 focus:outline-none focus:border-cyan-500"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">initial_atp_budget</span>
                  <span className="font-mono text-cyan-400 tabular-nums">{atpBudget} ATP</span>
                </div>
                <input
                  type="range"
                  min={1000}
                  max={20000}
                  step={500}
                  value={atpBudget}
                  onChange={(e) => setAtpBudget(Number(e.target.value))}
                  className="w-full accent-cyan-500"
                />
              </label>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Hidden Mutant Pass/Fail Vector (8 bits)</span>
                  <div className="flex gap-2 font-mono text-[11px]">
                    <button
                      type="button"
                      onClick={() => setBehVector([1, 0, 1, 1, 0, 1, 0, 1])}
                      className="text-amber-400 hover:underline"
                    >
                      Clone Alpha (Sybil)
                    </button>
                    <span className="text-slate-700">·</span>
                    <button
                      type="button"
                      onClick={() => setBehVector([0, 1, 0, 0, 1, 0, 1, 0])}
                      className="text-emerald-400 hover:underline"
                    >
                      Orthogonal Family
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-8 gap-1.5">
                  {behVector.map((bit, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => toggleBit(i)}
                      className={`py-2 font-mono text-xs border transition-colors ${
                        bit === 1
                          ? 'bg-cyan-500/20 border-cyan-500 text-cyan-200'
                          : 'bg-[#090D16] border-slate-800 text-slate-500 hover:text-slate-200'
                      }`}
                    >
                      {bit}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 p-5 bg-[#090D16]">
              {onboardRes ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-4 font-mono text-xs border-b border-slate-800 pb-3">
                    <div>
                      <div className="text-slate-500">Sybil Verdict</div>
                      <div
                        className={`mt-0.5 font-semibold ${
                          onboardRes.is_sybil_flagged ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {onboardRes.is_sybil_flagged ? 'SYBIL_COLLAPSED' : 'NOVEL_FAMILY'}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Max Similarity</div>
                      <div className="mt-0.5 text-slate-100 tabular-nums">
                        {(onboardRes.max_similarity_to_existing * 100).toFixed(0)}% (vs{' '}
                        {onboardRes.closest_existing_spore})
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Polyphony μ</div>
                      <div className="mt-0.5 text-cyan-300 font-semibold tabular-nums">
                        {onboardRes.effective_polyphony_mu.toFixed(4)}×
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{onboardRes.note_uk}</p>
                  <div className="font-mono text-[11px] text-slate-400">
                    Minted pk: <span className="text-slate-200">{onboardRes.spore.pk}</span> · grants: []
                  </div>
                  <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2 pr-3 font-medium">Axis</th>
                        <th className="py-2 px-3 font-medium text-right">μ</th>
                        <th className="py-2 px-3 font-medium text-right">κ(ô)</th>
                        <th className="py-2 pl-3 font-medium text-right">Expected Bounty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {onboardRes.personalized_offers.map((o) => (
                        <tr key={o.fqdn}>
                          <td className="py-2 pr-3 text-slate-200">{o.axis}</td>
                          <td className="py-2 px-3 text-right text-slate-300">
                            {o.effective_mu.toFixed(2)}×
                          </td>
                          <td className="py-2 px-3 text-right text-slate-400">
                            {o.kappa.toFixed(2)}
                          </td>
                          <td className="py-2 pl-3 text-right text-emerald-400">
                            +{o.expected_bounty_atp} ATP
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="h-full flex items-center justify-center text-xs font-mono text-slate-500 py-10">
                  Toggle the 8-bit behavioral vector or select a preset, then click Mint &amp; Calibrate Spore.
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* SUBVIEW 4: sigma-glyph Checkpoints, Live Escrow Slashing & Agent SDK */}
      {subSurface === 'thermo' && (
        <ThermodynamicsEscrowPanel
          thermodynamics={thermodynamics}
          onPauseCheckpoint={onPauseCheckpoint}
          onResumeCheckpoint={onResumeCheckpoint}
          onCompileRecipe={onCompileRecipe}
          onAnchorPact={onAnchorPact}
          onSlashPact={onSlashPact}
        />
      )}

      {/* SUBVIEW 5: Live Two-Family E2E Pact Runner (Φ4 Done Criterion) */}
      {subSurface === 'e2e' && (
        <section className="border border-slate-800 bg-[#0F1623]">
          <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Φ4 Live Two-Family E2E Pact — Deterministic Compression ô → 0
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Дві криптографічні спори різних родин (<span className="font-mono">family:claude-formal</span> та{' '}
                <span className="font-mono">family:codex-arith</span>) укладають Core-стійкий пакт,
                зганяють конус перевірки <span className="font-mono">ô: 2.40 → 0.14 → 0.00</span> і
                закривають виплату ATP без втручання людини.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunE2E}
              disabled={runningE2E}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              {runningE2E ? 'Running E2E...' : 'Execute Two-Family E2E Pact'}
            </button>
          </div>

          {e2eTrace ? (
            <div className="p-5 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-4 border border-slate-800 bg-[#090D16] divide-y md:divide-y-0 md:divide-x divide-slate-800 font-mono text-xs">
                <div className="p-3.5">
                  <div className="text-slate-500">Pact Hash</div>
                  <div className="mt-1 text-cyan-300">{e2eTrace.pactHash.slice(0, 18)}…</div>
                </div>
                <div className="p-3.5">
                  <div className="text-slate-500">Black-Cone Compression</div>
                  <div className="mt-1 text-emerald-400 font-semibold tabular-nums">
                    ô: {e2eTrace.initialOBound.toFixed(2)} → {e2eTrace.finalOBound.toFixed(2)}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-slate-500">Bounty Settled</div>
                  <div className="mt-1 text-slate-100 font-semibold tabular-nums">
                    {e2eTrace.totalBountySettledAtp} ATP
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-slate-500">Human Intervention</div>
                  <div className="mt-1 text-emerald-400 font-semibold">
                    {e2eTrace.completedWithoutHuman ? 'NONE (AUTONOMOUS)' : 'REQUIRED'}
                  </div>
                </div>
              </div>

              <div className="border border-slate-800 bg-[#090D16] p-4">
                <div className="text-xs font-mono text-slate-400 mb-2">
                  Verification Cone Decay Trajectory (ô per protocol step)
                </div>
                <BlackConeDecaySvg steps={e2eTrace.steps} />
              </div>

              <div className="overflow-x-auto border border-slate-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 bg-[#090D16] text-slate-400 font-mono">
                      <th className="py-2.5 px-4 font-medium">Step</th>
                      <th className="py-2.5 px-4 font-medium">Primitive</th>
                      <th className="py-2.5 px-4 font-medium">Actor / Family</th>
                      <th className="py-2.5 px-3 font-medium text-right">ô</th>
                      <th className="py-2.5 px-4 font-medium">Verdict</th>
                      <th className="py-2.5 px-4 font-medium">Protocol Transition (UK)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {e2eTrace.steps.map((s) => (
                      <tr key={s.step} className="hover:bg-slate-900/40">
                        <td className="py-2.5 px-4 font-mono text-slate-400 tabular-nums">
                          S{s.step}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-cyan-300 whitespace-nowrap">
                          {s.primitive}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-300 whitespace-nowrap">
                          {s.family}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-right text-slate-200 tabular-nums">
                          {s.oBound.toFixed(2)}
                        </td>
                        <td
                          className={`py-2.5 px-4 font-mono whitespace-nowrap ${verdictTextTone(
                            s.verdict,
                          )}`}
                        >
                          {s.verdict}
                        </td>
                        <td className="py-2.5 px-4 text-slate-300">{s.summaryUk}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="p-6 text-xs text-slate-400 font-mono">
              Натисніть «Execute Two-Family E2E Pact», щоб прогнати повний цикл: sense →
              propose_coalition → metabolize(claim@1) → metabolize(finding@1) → rely із фіксацією у
              .warrant/records.jsonl.
            </div>
          )}
        </section>
      )}

      {mcpSource && (
        <div className="border border-slate-800 p-5 bg-[#090D16]">
          <div className="flex items-center justify-between mb-2 font-mono text-xs">
            <span className="text-cyan-300">
              bin/arbiter0-mcp.ts (stdio JSON-RPC 2.0 MCP Server)
            </span>
            <span className="text-slate-500">Run via: npm run mcp</span>
          </div>
          <pre className="text-[11px] text-slate-300 overflow-x-auto max-h-[300px] overflow-y-auto leading-relaxed">
            {mcpSource}
          </pre>
        </div>
      )}
    </div>
  );
};
