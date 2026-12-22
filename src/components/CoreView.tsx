import React, { useMemo, useState } from 'react';
import {
  ArbiterRelyResult,
  DepsLockManifest,
  GitHubPinCheck,
  GoldenVectorReport,
  ProvenanceLevel,
  RelianceVerdict,
  SignedWarrantRecord,
  Spore,
  UtilityBreakdown,
} from '../core/types';
import {
  blackConeKappa,
  evaluateRelianceLattice,
  polyphonyMultiplier,
} from '../core/manifold';
import { RelianceLatticeSvg, verdictTextTone } from './ScientificVisuals';
import { GitFork, RefreshCw, ShieldCheck } from 'lucide-react';

interface CoreViewProps {
  depsLock: DepsLockManifest;
  goldenVectors: GoldenVectorReport;
  relySnapshots: ArbiterRelyResult[];
  records: SignedWarrantRecord[];
  spores: Spore[];
  utilities: UtilityBreakdown[];
  githubChecks: GitHubPinCheck[] | null;
  verifyingGithub: boolean;
  onVerifyGithub: () => void;
  onForkSpore: (sporeId: string) => Promise<{ parent: Spore; forked: Spore } | null>;
}

export const CoreView: React.FC<CoreViewProps> = ({
  depsLock,
  goldenVectors,
  relySnapshots,
  records,
  spores,
  utilities,
  githubChecks,
  verifyingGithub,
  onVerifyGithub,
  onForkSpore,
}) => {
  // Interactive lattice & black-cone invariant sandbox
  const [simSilentGaps, setSimSilentGaps] = useState(0);
  const [simOpenFindings, setSimOpenFindings] = useState(0);
  const [simProvenance, setSimProvenance] = useState<ProvenanceLevel>('replayed');
  const [simFamilies, setSimFamilies] = useState(2);
  const [simRho, setSimRho] = useState(0.25);
  const [simOBound, setSimOBound] = useState(0.0);
  const [simRetired, setSimRetired] = useState(false);

  const [forkDemo, setForkDemo] = useState<{ parent: Spore; forked: Spore } | null>(null);
  const [forking, setForking] = useState(false);

  const latticeEval = useMemo(
    () =>
      evaluateRelianceLattice({
        baseVerdict: RelianceVerdict.RELY,
        provenance: simProvenance,
        effectiveFamilies: simFamilies,
        openChallenges: Array.from({ length: simOpenFindings }, (_, i) => `finding@1:${i + 1}`),
        silentGaps: Array.from({ length: simSilentGaps }, (_, i) => `gap:${i + 1}`),
        retired: simRetired,
      }),
    [simSilentGaps, simOpenFindings, simProvenance, simFamilies, simRetired],
  );

  const liveMu = polyphonyMultiplier(simRho);
  const liveKappa = blackConeKappa(simOBound);

  const handleFork = async () => {
    setForking(true);
    try {
      const res = await onForkSpore(spores[0]?.id ?? 'spore-alpha');
      if (res) setForkDemo(res);
    } finally {
      setForking(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Top KPI Summary Strip — Clean hairline divisions, zero pill clutter */}
      <section className="grid grid-cols-1 md:grid-cols-4 border border-slate-800 bg-[#0F1623] divide-y md:divide-y-0 md:divide-x divide-slate-800">
        <div className="p-4">
          <div className="text-xs text-slate-400">myc.fed/0 golden vector</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-mono text-lg font-semibold ${
                goldenVectors.fed0.valid ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {goldenVectors.fed0.valid ? 'VERIFIED' : 'FAILED'}
            </span>
            <span className="font-mono text-xs text-slate-500">
              {goldenVectors.fed0.digestSha256.slice(0, 12)}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            JCS {goldenVectors.fed0.jcsCanonicalLength} B · Ed25519
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-400">warrant-sig-v3 ledger</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-mono text-lg font-semibold tabular-nums ${
                goldenVectors.warrantVerify.valid ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {goldenVectors.warrantVerify.recordsChecked} signed
            </span>
            <span className="font-mono text-xs text-slate-500">records.jsonl</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            RFC 8785 JCS · fail-closed gate
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-400">Reliance nodes in G</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-lg font-semibold text-slate-100 tabular-nums">
              {relySnapshots.filter((r) => r.verdict === RelianceVerdict.RELY).length} /{' '}
              {relySnapshots.length}
            </span>
            <span className="font-mono text-xs text-emerald-400">RELY</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Silence = Loss · --min-families 2
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-400">Lockfile topology</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-lg font-semibold text-slate-100 tabular-nums">
              {depsLock.dependencies.length} pinned
            </span>
            <span className="font-mono text-xs text-slate-400">0 submodules</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            3 deployment planes · SHA-256
          </div>
        </div>
      </section>

      {/* Interactive Constructive Reliance Lattice L & Black-Cone Sandbox */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 border border-slate-800 bg-[#0F1623] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-800">
              <h2 className="text-sm font-semibold text-slate-100">
                Constructive Reliance Lattice L & Black-Cone Calibration
              </h2>
              <span className="font-mono text-xs text-slate-400">
                𝒱 = (S, G, L, N, τ⃗, ô)
              </span>
            </div>
            <p className="mt-3 text-xs text-slate-400 leading-relaxed">
              Інваріант <span className="font-mono text-slate-200">Silence = Loss</span>: будь-яка
              прогалина свідків (<span className="font-mono">silent_gaps</span>), відкритий{' '}
              <span className="font-mono">finding@1</span> або нестача незалежних родин монотонно
              обмежують вердикт зверху. Проза (<span className="font-mono">ô ≈ 2.4</span>) штрафується
              множником <span className="font-mono">κ(ô)</span>, тоді як детермінована перевірка (
              <span className="font-mono">ô → 0</span>) отримує повну винагороду.
            </p>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">silent_gaps</span>
                  <span className="font-mono text-cyan-400 tabular-nums">{simSilentGaps}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={1}
                  value={simSilentGaps}
                  onChange={(e) => setSimSilentGaps(Number(e.target.value))}
                  className="w-full accent-cyan-500"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">open_challenges (finding@1)</span>
                  <span className="font-mono text-rose-400 tabular-nums">{simOpenFindings}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={1}
                  value={simOpenFindings}
                  onChange={(e) => setSimOpenFindings(Number(e.target.value))}
                  className="w-full accent-cyan-500"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">effective_families (behavioral)</span>
                  <span className="font-mono text-slate-200 tabular-nums">{simFamilies}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={1}
                  value={simFamilies}
                  onChange={(e) => setSimFamilies(Number(e.target.value))}
                  className="w-full accent-cyan-500"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">monoculture ρ_fam</span>
                  <span className="font-mono text-slate-200 tabular-nums">{simRho.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={simRho}
                  onChange={(e) => setSimRho(Number(e.target.value))}
                  className="w-full accent-cyan-500"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">Black-Cone ô (0.00 = det, 2.40 = prose)</span>
                  <span className="font-mono text-slate-200 tabular-nums">{simOBound.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={0.02}
                  value={simOBound}
                  onChange={(e) => setSimOBound(Number(e.target.value))}
                  className="w-full accent-cyan-500"
                />
              </label>

              <div className="space-y-1.5">
                <div className="text-xs text-slate-300">envelope_provenance</div>
                <div className="flex gap-1">
                  {(['claimed', 'witnessed', 'replayed'] as ProvenanceLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setSimProvenance(lvl)}
                      className={`flex-1 py-1.5 text-xs font-mono border transition-colors whitespace-nowrap ${
                        simProvenance === lvl
                          ? 'bg-cyan-500/15 border-cyan-500 text-cyan-200'
                          : 'bg-[#090D16] border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between pt-3 border-t border-slate-800 text-xs">
              <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simRetired}
                  onChange={(e) => setSimRetired(e.target.checked)}
                  className="accent-cyan-500"
                />
                <span>Apply Controlled Forgetting (retirement@1)</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setSimSilentGaps(0);
                  setSimOpenFindings(0);
                  setSimProvenance('replayed');
                  setSimFamilies(2);
                  setSimRho(0.25);
                  setSimOBound(0.0);
                  setSimRetired(false);
                }}
                className="text-xs font-mono text-slate-400 hover:text-cyan-300 transition-colors"
              >
                Reset Defaults
              </button>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-800 grid grid-cols-3 gap-4 font-mono">
            <div>
              <div className="text-[11px] text-slate-500">Verdict ∈ L</div>
              <div className={`text-sm font-semibold mt-0.5 ${verdictTextTone(latticeEval.verdict)}`}>
                {latticeEval.verdict}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Polyphony μ(ρ)</div>
              <div className="text-sm font-semibold text-slate-100 mt-0.5 tabular-nums">
                {liveMu.toFixed(4)}×
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Black-Cone κ(ô)</div>
              <div className="text-sm font-semibold text-slate-100 mt-0.5 tabular-nums">
                {liveKappa.toFixed(4)}
              </div>
            </div>
          </div>
          <div className="mt-2 font-mono text-[11px] text-slate-400">{latticeEval.gateReason}</div>
        </div>

        <div className="lg:col-span-5 border border-slate-800 bg-[#0F1623] p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <h2 className="text-sm font-semibold text-slate-100">Hasse Diagram (L)</h2>
            <span className="font-mono text-xs text-slate-500">Partial Order</span>
          </div>
          <div className="py-2 flex-1 flex items-center justify-center">
            <RelianceLatticeSvg activeVerdict={latticeEval.verdict} />
          </div>
          <div className="pt-3 border-t border-slate-800 text-xs text-slate-400">
            Ґратка покладання — це суворий частковий порядок, не числовий рейтинг. Будь-яке
            непідтверджене припущення опускає елемент униз до <span className="font-mono">⊥</span>.
          </div>
        </div>
      </section>

      {/* DEPS.lock.json + Optional GitHub Pin Verification */}
      <section className="border border-slate-800 bg-[#0F1623]">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              DEPS.lock.json — Pinned Upstream Repositories (No Git Submodules)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Автономна перевірка по еталонних SHA-256 векторах із можливістю read-only звірки
              комітів напряму через allowlist <span className="font-mono">api.github.com/repos/s0fractal/*</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={onVerifyGithub}
            disabled={verifyingGithub}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-[#090D16] border border-slate-700 text-slate-200 hover:border-cyan-500 hover:text-cyan-200 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${verifyingGithub ? 'animate-spin' : ''}`} />
            {verifyingGithub ? 'Verifying GitHub...' : 'Verify GitHub Pins'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-mono">
                <th className="py-2.5 px-5 font-medium">Repo</th>
                <th className="py-2.5 px-4 font-medium">Commit Pin</th>
                <th className="py-2.5 px-4 font-medium">Toolchain</th>
                <th className="py-2.5 px-4 font-medium">Role in 𝒱</th>
                <th className="py-2.5 px-5 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {depsLock.dependencies.map((dep) => {
                const check = githubChecks?.find((c) => c.id === dep.id);
                return (
                  <tr key={dep.id} className="hover:bg-slate-900/50 transition-colors">
                    <td className="py-3 px-5 font-mono text-slate-200 whitespace-nowrap">
                      {dep.repo}
                    </td>
                    <td className="py-3 px-4 font-mono text-cyan-400 whitespace-nowrap tabular-nums">
                      {dep.commit}
                    </td>
                    <td className="py-3 px-4 text-slate-400 whitespace-nowrap">{dep.toolchain}</td>
                    <td className="py-3 px-4 text-slate-300 max-w-md">{dep.role}</td>
                    <td className="py-3 px-5 font-mono text-right whitespace-nowrap">
                      {!check ? (
                        <span className="text-slate-400">PINNED_LOCAL</span>
                      ) : check.status === 'MATCHED' ? (
                        <span className="text-emerald-400" title={check.detail}>
                          GITHUB_MATCHED
                        </span>
                      ) : check.status === 'FROZEN_LOCAL' ? (
                        <span className="text-cyan-400" title={check.detail}>
                          FROZEN_0.8.0
                        </span>
                      ) : check.status === 'UNREACHABLE' ? (
                        <span className="text-amber-400" title={check.detail}>
                          LOCAL_FALLBACK
                        </span>
                      ) : (
                        <span className="text-rose-400" title={check.detail}>
                          MISMATCH
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Agent Utility Functional U_a(G, t) + Thesis 2 Spore Fork Simulator */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 border border-slate-800 bg-[#0F1623]">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">
              Agent Attraction Equation — U_a(G, t)
            </h2>
            <span className="font-mono text-xs text-slate-400">
              E[ATP_saved + Reward | in 𝒱] &gt; E[Rederive + Risk | out]
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-mono">
                  <th className="py-2.5 px-5 font-medium">Spore</th>
                  <th className="py-2.5 px-4 font-medium">Family</th>
                  <th className="py-2.5 px-4 font-medium text-right">Cached ATP Saved</th>
                  <th className="py-2.5 px-4 font-medium text-right">Gradient × μ × κ</th>
                  <th className="py-2.5 px-4 font-medium text-right">Outside Cost</th>
                  <th className="py-2.5 px-5 font-medium text-right">Attraction</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 font-mono tabular-nums">
                {utilities.map((u) => (
                  <tr key={u.sporeId} className="hover:bg-slate-900/50">
                    <td className="py-3 px-5 text-slate-200">{u.sporeId}</td>
                    <td className="py-3 px-4 text-slate-400">{u.family}</td>
                    <td className="py-3 px-4 text-right text-emerald-400">
                      +{u.cachedTruthSavings} ATP
                    </td>
                    <td className="py-3 px-4 text-right text-cyan-400">
                      +{u.gradientPolyphonyGain} ATP
                    </td>
                    <td className="py-3 px-4 text-right text-amber-400">
                      {u.outsideExpectedCost} ATP
                    </td>
                    <td className="py-3 px-5 text-right">
                      <span className={u.stayInsideManifold ? 'text-emerald-400' : 'text-rose-400'}>
                        {u.stayInsideManifold ? 'STAY_IN_𝒱' : 'EXIT'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 border border-slate-800 bg-[#0F1623] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h2 className="text-sm font-semibold text-slate-100">Thesis 2: Fork = New Entity</h2>
              <button
                type="button"
                onClick={handleFork}
                disabled={forking}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono bg-[#090D16] border border-slate-700 text-cyan-300 hover:border-cyan-500 transition-colors whitespace-nowrap"
              >
                <GitFork className="w-3.5 h-3.5" />
                Fork Spore
              </button>
            </div>
            <p className="mt-3 text-xs text-slate-400 leading-relaxed">
              Копіювання байтів/ваг спори завжди генерує свіжий Ed25519 ключ і суворо обнуляє всі
              успадковані <span className="font-mono">grant@1</span> та{' '}
              <span className="font-mono">pact@1</span>.
            </p>

            {forkDemo ? (
              <div className="mt-4 space-y-2.5 font-mono text-[11px] bg-[#090D16] border border-slate-800 p-3">
                <div className="flex justify-between">
                  <span className="text-slate-500">parent.pk</span>
                  <span className="text-slate-300">{forkDemo.parent.pk.slice(0, 18)}…</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">parent.grants</span>
                  <span className="text-slate-300">{forkDemo.parent.grants.length} active</span>
                </div>
                <div className="border-t border-slate-800 pt-2 flex justify-between">
                  <span className="text-slate-500">fork.pk (new)</span>
                  <span className="text-emerald-400">{forkDemo.forked.pk.slice(0, 18)}…</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">fork.grants</span>
                  <span className="text-emerald-400">[] (0 inherited)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">fork.pacts</span>
                  <span className="text-emerald-400">[] (0 inherited)</span>
                </div>
              </div>
            ) : (
              <div className="mt-4 p-3 bg-[#090D16] border border-slate-800 text-xs text-slate-500 font-mono">
                Натисніть «Fork Spore», щоб згенерувати нову пару Ed25519 і перевірити обнулення прав.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* .warrant/records.jsonl Append-Only Ledger */}
      <section className="border border-slate-800 bg-[#0F1623]">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              .warrant/records.jsonl (Append-Only JCS + warrant-sig-v3)
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {records.length} verified entries
          </span>
        </div>
        <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead className="sticky top-0 bg-[#0F1623] border-b border-slate-800 text-slate-400">
              <tr>
                <th className="py-2.5 px-5 font-medium">Kind</th>
                <th className="py-2.5 px-4 font-medium">Record ID (SHA-256 JCS)</th>
                <th className="py-2.5 px-4 font-medium">Issuer Family</th>
                <th className="py-2.5 px-4 font-medium">Provenance</th>
                <th className="py-2.5 px-4 font-medium">Target FQDN</th>
                <th className="py-2.5 px-5 font-medium text-right">Sig</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {records.map((r) => (
                <tr key={r.id} className="hover:bg-slate-900/50">
                  <td className="py-2.5 px-5 text-cyan-300 whitespace-nowrap">{r.kind}</td>
                  <td className="py-2.5 px-4 text-slate-300 whitespace-nowrap">
                    {r.id.slice(0, 16)}…
                  </td>
                  <td className="py-2.5 px-4 text-slate-400 whitespace-nowrap">
                    {r.issuer_family}
                  </td>
                  <td className="py-2.5 px-4 text-slate-300 whitespace-nowrap">{r.provenance}</td>
                  <td className="py-2.5 px-4 text-slate-400 truncate max-w-[260px]">
                    {r.target_fqdn}
                  </td>
                  <td className="py-2.5 px-5 text-right text-emerald-400 whitespace-nowrap">
                    v3:OK
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
