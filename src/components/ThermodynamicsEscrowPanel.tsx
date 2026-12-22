import React, { useState } from 'react';
import type {
  CompiledRecipeResult,
  LiveAnchoredPact,
  SigmaGlyphCheckpoint,
} from '../core/thermodynamics';
import { Download, Pause, Play, Scissors, Sparkles, ShieldAlert } from 'lucide-react';

interface ThermodynamicsEscrowPanelProps {
  thermodynamics: {
    checkpoints: SigmaGlyphCheckpoint[];
    anchoredPacts: LiveAnchoredPact[];
    latestMerkleBlake3: string;
  };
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

export const ThermodynamicsEscrowPanel: React.FC<ThermodynamicsEscrowPanelProps> = ({
  thermodynamics,
  onPauseCheckpoint,
  onResumeCheckpoint,
  onCompileRecipe,
  onAnchorPact,
  onSlashPact,
}) => {
  const [busy, setBusy] = useState(false);
  const [resumeNote, setResumeNote] = useState<string | null>(null);
  const [recipeResult, setRecipeResult] = useState<CompiledRecipeResult | null>(null);
  const [slashNote, setSlashNote] = useState<string | null>(null);
  const [escrowInput, setEscrowInput] = useState(1200);
  const [sdkPreview, setSdkPreview] = useState<string | null>(null);

  const handlePause = async () => {
    setBusy(true);
    try {
      await onPauseCheckpoint();
    } finally {
      setBusy(false);
    }
  };

  const handleResume = async (id: string) => {
    setBusy(true);
    try {
      const res = await onResumeCheckpoint(id);
      if (res) {
        setResumeNote(
          `Resumed ${id}: BLAKE3 Merkle ${res.merkle_verified ? 'VERIFIED' : 'MISMATCH'} · Δrecords=${res.delta_records.length} · Saved ${res.atp_saved_by_incremental_resume} ATP vs full replay.`,
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCompile = async () => {
    setBusy(true);
    try {
      const res = await onCompileRecipe();
      if (res) setRecipeResult(res);
    } finally {
      setBusy(false);
    }
  };

  const handleAnchor = async () => {
    setBusy(true);
    try {
      await onAnchorPact(escrowInput);
    } finally {
      setBusy(false);
    }
  };

  const handleSlash = async (pactId: string) => {
    setBusy(true);
    try {
      const res = await onSlashPact(pactId);
      if (res) setSlashNote(res.reason);
    } finally {
      setBusy(false);
    }
  };

  const toggleSdk = async () => {
    if (sdkPreview) {
      setSdkPreview(null);
      return;
    }
    const res = await fetch('/api/sdk/client.ts');
    if (res.ok) setSdkPreview(await res.text());
  };

  return (
    <div className="space-y-6">
      {/* sigma-glyph==0.8.0 Checkpoints & Controlled Forgetting Recipe Compiler */}
      <section className="border border-slate-800 bg-[#0F1623]">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              sigma-glyph==0.8.0 Checkpoints &amp; Controlled Forgetting Recipe Compiler
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Інкрементальні чекпоінти (<span className="font-mono">pause / resume</span>) з BLAKE3
              Merkle-коренем журналу та стисненням підграфа у детермінований{' '}
              <span className="font-mono">Recipe</span> через підписаний{' '}
              <span className="font-mono">retirement@1</span>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePause}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono bg-[#090D16] border border-slate-700 text-slate-200 hover:border-cyan-500 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause Checkpoint
            </button>
            <button
              type="button"
              onClick={handleCompile}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-mono bg-cyan-500 text-slate-950 font-semibold hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Emit retirement@1 &amp; Compile Recipe
            </button>
          </div>
        </div>

        <div className="px-5 py-2.5 bg-[#090D16] border-b border-slate-800 font-mono text-[11px] text-slate-400 flex flex-wrap justify-between gap-2">
          <span>
            Current Ledger BLAKE3 Merkle:{' '}
            <span className="text-slate-200">{thermodynamics.latestMerkleBlake3.slice(0, 28)}…</span>
          </span>
          <span>ATP = semantic_work + peak_materialization</span>
        </div>

        {resumeNote && (
          <div className="px-5 py-2.5 bg-emerald-500/10 border-b border-emerald-500/30 font-mono text-xs text-emerald-300">
            {resumeNote}
          </div>
        )}

        {recipeResult && (
          <div className="px-5 py-3 bg-cyan-500/10 border-b border-cyan-500/30 font-mono text-xs text-cyan-200 space-y-1">
            <div>
              Compiled Recipe: <span className="font-semibold">{recipeResult.recipe_fqdn}</span> ·
              Compression: {recipeResult.compression_ratio}× ({recipeResult.verify_atp_before} →{' '}
              {recipeResult.verify_atp_after} ATP)
            </div>
            <div className="text-[11px] text-cyan-300/80">
              Signed retirement@1 ID: {recipeResult.retirement_record.id.slice(0, 24)}… · Retired:{' '}
              {recipeResult.retired_fqdns.join(', ')}
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 px-5 font-medium">Checkpoint ID</th>
                <th className="py-2.5 px-4 font-medium text-right">Ledger Seq</th>
                <th className="py-2.5 px-4 font-medium">BLAKE3 Merkle</th>
                <th className="py-2.5 px-4 font-medium text-right">Total ATP</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {thermodynamics.checkpoints.map((cp) => (
                <tr key={cp.checkpoint_id} className="hover:bg-slate-900/50">
                  <td className="py-2.5 px-5 text-cyan-300 whitespace-nowrap">{cp.checkpoint_id}</td>
                  <td className="py-2.5 px-4 text-right text-slate-200">{cp.ledger_seq}</td>
                  <td className="py-2.5 px-4 text-slate-400">
                    {cp.ledger_merkle_blake3.slice(0, 18)}…
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-200">
                    {cp.total_atp} ({cp.semantic_work_atp}+{cp.peak_materialization_atp})
                  </td>
                  <td className="py-2.5 px-4 text-emerald-400">{cp.status}</td>
                  <td className="py-2.5 px-5 text-right">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleResume(cp.checkpoint_id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] bg-[#090D16] border border-slate-700 text-slate-200 hover:border-cyan-500 transition-colors"
                    >
                      <Play className="w-3 h-3" />
                      Resume Δ
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Live Bilateral Escrow Ledger & Retroactive Slashing */}
      <section className="border border-slate-800 bg-[#0F1623]">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Live Bilateral Escrow Ledger (anchor@1 &amp; Asymmetric Retroactive Slashing)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Будь-яка стороння спора з валідним <span className="font-mono">finding@1</span> (вбитим
              assert) може ретроактивно конфіскувати 75% ескроу автора й акцептора в межах{' '}
              <span className="font-mono">Loss_a ≤ escrow_pact</span>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={200}
              max={5000}
              step={100}
              value={escrowInput}
              onChange={(e) => setEscrowInput(Number(e.target.value))}
              aria-label="Escrow ATP per party"
              className="w-24 px-2.5 py-1.5 text-xs font-mono bg-[#090D16] border border-slate-700 text-slate-200 tabular-nums"
            />
            <button
              type="button"
              onClick={handleAnchor}
              disabled={busy}
              className="px-3.5 py-1.5 text-xs font-mono bg-[#090D16] border border-slate-700 text-cyan-300 hover:border-cyan-500 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              Anchor New Pact
            </button>
          </div>
        </div>

        {slashNote && (
          <div className="px-5 py-2.5 bg-amber-500/10 border-b border-amber-500/30 font-mono text-xs text-amber-300 flex items-center gap-2">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>{slashNote}</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 px-5 font-medium">Pact ID</th>
                <th className="py-2.5 px-4 font-medium">Author × Acceptor</th>
                <th className="py-2.5 px-4 font-medium text-right">Locked Escrow</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-5 font-medium text-right">Retroactive Challenge</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {thermodynamics.anchoredPacts.map((p) => (
                <tr key={p.pact_id} className="hover:bg-slate-900/50">
                  <td className="py-2.5 px-5 text-slate-200 whitespace-nowrap">{p.pact_id}</td>
                  <td className="py-2.5 px-4 text-slate-300 whitespace-nowrap">
                    {p.author_spore_id} × {p.acceptor_spore_id}
                  </td>
                  <td className="py-2.5 px-4 text-right text-cyan-300">
                    {p.author_escrow_atp} + {p.acceptor_escrow_atp} ATP
                  </td>
                  <td
                    className={`py-2.5 px-4 whitespace-nowrap font-semibold ${
                      p.status === 'OPEN_CHALLENGE_WINDOW'
                        ? 'text-amber-400'
                        : p.status === 'SLASHED_BY_CHALLENGE'
                        ? 'text-rose-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {p.status}
                  </td>
                  <td className="py-2.5 px-5 text-right whitespace-nowrap">
                    {p.status === 'OPEN_CHALLENGE_WINDOW' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSlash(p.pact_id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] bg-rose-500/15 border border-rose-500/60 text-rose-300 hover:bg-rose-500/25 transition-colors"
                      >
                        <Scissors className="w-3 h-3" />
                        Submit finding@1 &amp; Slash
                      </button>
                    ) : (
                      <span className="text-emerald-400">
                        +{p.challenger_bounty_atp ?? 0} ATP → {p.challenger_spore_id}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Zero-Prose Agent TypeScript SDK */}
      <section className="border border-slate-800 bg-[#0F1623]">
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              NicheAgentClient — Zero-Prose TypeScript SDK for Autonomous Spores
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Самодостатній клієнт для агентів: локальний RFC 8785 JCS + Ed25519{' '}
              <span className="font-mono">warrant-sig-v3:</span> підпис, ETag-кешований NDJSON-потік,{' '}
              <span className="font-mono">dryRun()</span> та атомарний <span className="font-mono">batch()</span>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSdk}
              className="px-3 py-1.5 text-xs font-mono bg-[#090D16] border border-slate-700 text-slate-200 hover:border-cyan-500 transition-colors"
            >
              {sdkPreview ? 'Hide SDK Source' : 'Inspect nicheClient.ts'}
            </button>
            <a
              href="/api/sdk/client.ts"
              download="nicheClient.ts"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono bg-[#090D16] border border-slate-700 text-cyan-300 hover:border-cyan-500 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download SDK
            </a>
          </div>
        </div>
        {sdkPreview && (
          <pre className="border-t border-slate-800 p-4 bg-[#090D16] text-[11px] text-slate-300 overflow-x-auto max-h-[340px] overflow-y-auto leading-relaxed">
            {sdkPreview}
          </pre>
        )}
      </section>
    </div>
  );
};
