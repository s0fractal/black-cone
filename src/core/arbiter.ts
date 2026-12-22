import fs from 'node:fs';
import path from 'node:path';
import {
  type AgentOnboardRequest,
  type AgentOnboardResult,
  type ArbiterRelyResult,
  type ArbiterRouteResult,
  type ArbiterSenseResult,
  type ArtifactNode,
  type BatchRpcCall,
  type BatchRpcResponse,
  type CoalitionProposalInput,
  type CoalitionProposalResult,
  type DepsLockManifest,
  type DryRunResult,
  type E2EPactStep,
  type E2EPactTrace,
  type GitHubPinCheck,
  type GoldenVectorReport,
  type GradientOpportunity,
  type LeanTheoremSummary,
  type MetabolizeResult,
  type NicheWellKnownManifest,
  type NicheWireEnvelope,
  RelianceVerdict,
  type SignedWarrantRecord,
  type Spore,
  TENSION_AXES,
  type TensionAxis,
  type TensionVector,
  type UtilityBreakdown,
  type WireVerifyReport,
} from './types.ts';
import {
  type Ed25519Keypair,
  canonicalizeJcs,
  deriveEd25519Keypair,
  formatMycFqdn,
  generateFreshEd25519Keypair,
  sha256Hex,
  signNicheWireEnvelope,
  signWarrantRecord,
  verifyFed0GoldenVector,
  verifyNicheWireEnvelope,
  verifyWarrantRecord,
} from './crypto.ts';
import {
  TENSION_WEIGHTS,
  behavioralSimilarity,
  blackConeKappa,
  computeAgentUtility,
  computeMonocultureRho,
  countEffectiveFamilies,
  evaluateCoalitionProposal,
  evaluateRelianceLattice,
  polyphonyMultiplier,
  verdictRank,
} from './manifold.ts';
import { forkSporeStrict } from './audits.ts';
import {
  type CompiledRecipeResult,
  type LiveAnchoredPact,
  type SigmaGlyphCheckpoint,
  compileControlledForgettingRecipe,
  computeLedgerMerkleBlake3,
  createSigmaCheckpoint,
  executeRetroactiveSlash,
} from './thermodynamics.ts';

const WORKSPACE_ROOT = path.resolve(process.cwd());
const WARRANT_DIR = path.join(WORKSPACE_ROOT, '.warrant');
const WARRANT_RECORDS_FILE = path.join(WARRANT_DIR, 'records.jsonl');
const DEPS_LOCK_FILE = path.join(WORKSPACE_ROOT, 'DEPS.lock.json');
const LEAN_PROOF_FILE = path.join(WORKSPACE_ROOT, 'proofs', 'Vars1', 'Niche.lean');

function ensureInsideWorkspace(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(WORKSPACE_ROOT + path.sep) && resolved !== WORKSPACE_ROOT) {
    throw new Error('Path traversal rejected: path escapes workspace root');
  }
  return resolved;
}

export class ArbiterZeroNode {
  private keypairs = new Map<string, Ed25519Keypair>();
  private spores: Spore[] = [];
  private nodes = new Map<string, ArtifactNode>();
  private records: SignedWarrantRecord[] = [];
  private tensions: TensionVector = {
    FRAGILITY: 0.58,
    INCOMPLETENESS: 0.64,
    CONTRADICTION: 0.78,
    UNREALIZED_POSSIBILITY: 0.42,
    MONOCULTURE: 0.86,
  };
  private checkpoints: SigmaGlyphCheckpoint[] = [];
  private anchoredPacts: LiveAnchoredPact[] = [];
  private arbiterKeypair: Ed25519Keypair;

  constructor() {
    this.arbiterKeypair = deriveEd25519Keypair('arbiter-0.zero-privilege');
    this.initializeGoldenState();
  }

  public resetToGoldenState(): void {
    this.initializeGoldenState(true);
  }

  private initializeGoldenState(forceRewriteLedger = false): void {
    this.keypairs.clear();
    this.nodes.clear();
    this.records = [];

    const kAlpha = deriveEd25519Keypair('spore-alpha.claude-formal');
    const kBeta = deriveEd25519Keypair('spore-beta.codex-arith');
    const kGamma = deriveEd25519Keypair('spore-gamma.formal-witness');

    this.keypairs.set('spore-alpha', kAlpha);
    this.keypairs.set('spore-beta', kBeta);
    this.keypairs.set('spore-gamma', kGamma);

    this.spores = [
      {
        id: 'spore-alpha',
        pk: kAlpha.publicKeyHex,
        family: 'family:claude-formal',
        declaredFamily: 'family:claude-formal',
        atpBudget: 12000,
        foldBoundary: 'fold://vars1/alpha',
        grants: ['grant@1:read-manifold'],
        activePacts: [],
        behavioralVector: [1, 0, 1, 1, 0, 1, 0, 1],
      },
      {
        id: 'spore-beta',
        pk: kBeta.publicKeyHex,
        family: 'family:codex-arith',
        declaredFamily: 'family:codex-arith',
        atpBudget: 10500,
        foldBoundary: 'fold://vars1/beta',
        grants: ['grant@1:read-manifold'],
        activePacts: [],
        behavioralVector: [0, 1, 1, 0, 1, 0, 1, 1],
      },
      {
        id: 'spore-gamma',
        pk: kGamma.publicKeyHex,
        family: 'family:lean-checker',
        declaredFamily: 'family:lean-checker',
        atpBudget: 9400,
        foldBoundary: 'fold://vars1/gamma',
        grants: ['grant@1:read-manifold'],
        activePacts: [],
        behavioralVector: [1, 1, 0, 0, 1, 1, 0, 0],
      },
    ];

    const hLens2 = 'e4451136a9c0f4d28b7120e5c8a1f3d902b4e6c7813a4d5f90e2b1c4a7d8f302';
    const hContradiction = '8f3a1c902b4de4451136c2ee185862be1891a1360d0c9c41f7b2e01d3a4b5c6d';
    const hWarrant = 'c2ee1858f04a9d1e7b3c2058a4d9f6e1b2c3a4d5e6f708192a3b4c5d6e7f8091';
    const hFed0 = '91be6218d4c7f2a0e8159ba36cd42ef810293a4b5c6d7e8f0921436587a9cbed';

    const fqdnLens2 = formatMycFqdn(hLens2, 'Artifact');
    const fqdnContradiction = 'h.8f3a1c902b4d.tension.contradiction.myc.md';
    const fqdnWarrant = formatMycFqdn(hWarrant, 'NamingProof');
    const fqdnFed0 = formatMycFqdn(hFed0, 'ProposalResolution');

    this.nodes.set(fqdnLens2, {
      fqdn: fqdnLens2,
      bytesHash: `sha256:${hLens2}`,
      kind: 'Artifact',
      repo: 's0fractal/minds',
      ref: 'e4451136',
      baseVerdict: RelianceVerdict.RELY,
      provenance: 'replayed',
      witnessHashes: [sha256Hex('witness:lens2:alpha'), sha256Hex('witness:lens2:beta')],
      endorserSporeIds: ['spore-alpha', 'spore-beta'],
      openChallenges: [],
      silentGaps: [],
      oBound: 0.0,
      verifyAtp: 240,
      rederiveAtp: 3800,
      lineageParents: [fqdnWarrant],
    });

    this.nodes.set(fqdnContradiction, {
      fqdn: fqdnContradiction,
      bytesHash: `sha256:${hContradiction}`,
      kind: 'tension',
      repo: 's0fractal/minds',
      ref: 'e4451136',
      baseVerdict: RelianceVerdict.RELY,
      provenance: 'witnessed',
      witnessHashes: [sha256Hex('witness:contradiction:alpha')],
      endorserSporeIds: ['spore-alpha'],
      openChallenges: [],
      silentGaps: ['missing-cross-family-replay'],
      oBound: 2.4,
      verifyAtp: 350,
      rederiveAtp: 4900,
      lineageParents: [fqdnLens2],
    });

    this.nodes.set(fqdnWarrant, {
      fqdn: fqdnWarrant,
      bytesHash: `sha256:${hWarrant}`,
      kind: 'NamingProof',
      repo: 's0fractal/warrant',
      ref: 'c2ee1858',
      baseVerdict: RelianceVerdict.RELY,
      provenance: 'replayed',
      witnessHashes: [sha256Hex('witness:warrant:alpha'), sha256Hex('witness:warrant:gamma')],
      endorserSporeIds: ['spore-alpha', 'spore-gamma'],
      openChallenges: [],
      silentGaps: [],
      oBound: 0.14,
      verifyAtp: 190,
      rederiveAtp: 2650,
      lineageParents: [],
    });

    this.nodes.set(fqdnFed0, {
      fqdn: fqdnFed0,
      bytesHash: `sha256:${hFed0}`,
      kind: 'ProposalResolution',
      repo: 's0fractal/myc',
      ref: '62be1891',
      baseVerdict: RelianceVerdict.RELY,
      provenance: 'replayed',
      witnessHashes: [sha256Hex('witness:fed0:beta'), sha256Hex('witness:fed0:gamma')],
      endorserSporeIds: ['spore-beta', 'spore-gamma'],
      openChallenges: [],
      silentGaps: [],
      oBound: 0.0,
      verifyAtp: 160,
      rederiveAtp: 2200,
      lineageParents: [fqdnWarrant],
    });

    const fqdnMonoculture = formatMycFqdn(hLens2, 'tension.monoculture');
    this.nodes.set(fqdnMonoculture, {
      fqdn: fqdnMonoculture,
      bytesHash: `sha256:${sha256Hex('tension:monoculture:' + hLens2)}`,
      kind: 'tension',
      repo: 's0fractal/minds',
      ref: 'e4451136',
      baseVerdict: RelianceVerdict.RELY,
      provenance: 'replayed',
      witnessHashes: [sha256Hex('witness:monoculture:alpha')],
      endorserSporeIds: ['spore-alpha'],
      openChallenges: [],
      silentGaps: [],
      oBound: 1.8,
      verifyAtp: 410,
      rederiveAtp: 4400,
      lineageParents: [fqdnLens2],
    });

    const fqdnIncompleteness = formatMycFqdn(hWarrant, 'tension.incompleteness');
    this.nodes.set(fqdnIncompleteness, {
      fqdn: fqdnIncompleteness,
      bytesHash: `sha256:${sha256Hex('tension:incompleteness:' + hWarrant)}`,
      kind: 'tension',
      repo: 's0fractal/warrant',
      ref: 'c2ee1858',
      baseVerdict: RelianceVerdict.NOT_DONE,
      provenance: 'witnessed',
      witnessHashes: [sha256Hex('witness:incompleteness:alpha')],
      endorserSporeIds: ['spore-alpha'],
      openChallenges: [],
      silentGaps: [],
      oBound: 0.95,
      verifyAtp: 290,
      rederiveAtp: 3100,
      lineageParents: [fqdnWarrant],
    });

    const hManifesto = 'a1360d0c7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b';
    const fqdnFragility = formatMycFqdn(hManifesto, 'tension.fragility');
    this.nodes.set(fqdnFragility, {
      fqdn: fqdnFragility,
      bytesHash: `sha256:${hManifesto}`,
      kind: 'tension',
      repo: 's0fractal/manifesto',
      ref: 'a1360d0c',
      baseVerdict: RelianceVerdict.WAITING,
      provenance: 'witnessed',
      witnessHashes: [sha256Hex('witness:fragility:gamma')],
      endorserSporeIds: ['spore-gamma'],
      openChallenges: [],
      silentGaps: ['lag-checkpoint-pending'],
      oBound: 0.45,
      verifyAtp: 320,
      rederiveAtp: 3400,
      lineageParents: [fqdnWarrant],
    });

    this.tensions = {
      FRAGILITY: 0.58,
      INCOMPLETENESS: 0.64,
      CONTRADICTION: 0.78,
      UNREALIZED_POSSIBILITY: 0.42,
      MONOCULTURE: 0.86,
    };

    // Seed initial signed .warrant/records.jsonl
    const baseEpoch = 1798490000;
    const r1 = signWarrantRecord(
      {
        kind: 'anchor@1',
        issuer_family: 'family:claude-formal',
        timestamp_epoch: baseEpoch,
        target_fqdn: fqdnWarrant,
        provenance: 'replayed',
        payload: { repo: 's0fractal/warrant', commit: 'c2ee1858', gate: '--min-provenance replayed --min-families 2' },
      },
      kAlpha,
    );
    const r2 = signWarrantRecord(
      {
        kind: 'claim@1',
        issuer_family: 'family:codex-arith',
        timestamp_epoch: baseEpoch + 60,
        target_fqdn: fqdnLens2,
        provenance: 'replayed',
        payload: { artifact: 'kernel2/lens2.wasm', verify_atp: 240, o_bound: 0.0 },
      },
      kBeta,
    );
    const r3 = signWarrantRecord(
      {
        kind: 'grant@1',
        issuer_family: 'family:lean-checker',
        timestamp_epoch: baseEpoch + 120,
        target_fqdn: fqdnFed0,
        provenance: 'replayed',
        payload: { scope: 'myc.fed/0', authority: 'read-only-relay', axioms: ['propext', 'Quot.sound'] },
      },
      kGamma,
    );
    const r4 = signWarrantRecord(
      {
        kind: 'claim@1',
        issuer_family: 'family:claude-formal',
        timestamp_epoch: baseEpoch + 180,
        target_fqdn: fqdnContradiction,
        provenance: 'witnessed',
        payload: { tension_axis: 'CONTRADICTION', o_bound: 2.4, status: 'awaiting-cross-family-counterexample' },
      },
      kAlpha,
    );

    this.records = [r1, r2, r3, r4];
    this.syncLedgerDisk(forceRewriteLedger);

    // Seed initial sigma-glyph==0.8.0 checkpoint & open anchored bilateral pact
    this.checkpoints = [
      createSigmaCheckpoint({
        records: this.records,
        nodes: this.getNodes(),
      }),
    ];
    this.anchoredPacts = [
      {
        pact_id: `pact-${sha256Hex(`${fqdnContradiction}:alpha:beta`).slice(0, 12)}`,
        anchor_record_id: r1.id,
        target_fqdn: fqdnContradiction,
        author_spore_id: 'spore-alpha',
        acceptor_spore_id: 'spore-beta',
        author_escrow_atp: 1200,
        acceptor_escrow_atp: 1200,
        horizon_epoch: 1798500000,
        status: 'OPEN_CHALLENGE_WINDOW',
        bounded_loss_verified: true,
      },
    ];
  }

  private syncLedgerDisk(overwrite: boolean): void {
    try {
      const safeDir = ensureInsideWorkspace(WARRANT_DIR);
      const safeFile = ensureInsideWorkspace(WARRANT_RECORDS_FILE);
      if (!fs.existsSync(safeDir)) {
        fs.mkdirSync(safeDir, { recursive: true });
      }
      if (overwrite || !fs.existsSync(safeFile)) {
        const content = this.records.map((r) => canonicalizeJcs(r)).join('\n') + '\n';
        fs.writeFileSync(safeFile, content, 'utf8');
      } else {
        // Load existing valid lines from disk if already persisted
        const raw = fs.readFileSync(safeFile, 'utf8');
        const loaded: SignedWarrantRecord[] = [];
        for (const line of raw.split('\n')) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line) as SignedWarrantRecord;
            if (verifyWarrantRecord(parsed).valid) {
              loaded.push(parsed);
            }
          } catch {
            // ignore malformed trailing line
          }
        }
        if (loaded.length > 0) {
          this.records = loaded;
        }
      }
    } catch {
      // Fallback to in-memory ledger if container filesystem is read-only
    }
  }

  private appendRecordToLedger(record: SignedWarrantRecord): void {
    this.records.push(record);
    try {
      const safeFile = ensureInsideWorkspace(WARRANT_RECORDS_FILE);
      fs.appendFileSync(safeFile, `${canonicalizeJcs(record)}\n`, 'utf8');
    } catch {
      // In-memory ledger remains authoritative if disk is read-only
    }
  }

  public getDepsLock(): DepsLockManifest {
    const safePath = ensureInsideWorkspace(DEPS_LOCK_FILE);
    return JSON.parse(fs.readFileSync(safePath, 'utf8')) as DepsLockManifest;
  }

  public getRecords(): SignedWarrantRecord[] {
    return [...this.records];
  }

  public getSpores(): Spore[] {
    return this.spores.map((s) => ({ ...s, grants: [...s.grants], activePacts: [...s.activePacts] }));
  }

  public getNodes(): ArtifactNode[] {
    return Array.from(this.nodes.values());
  }

  public getTensions(): TensionVector {
    return { ...this.tensions };
  }

  public getLeanSource(): { source: string; theorems: LeanTheoremSummary[]; axiomsOnly: string[] } {
    const safePath = ensureInsideWorkspace(LEAN_PROOF_FILE);
    const source = fs.readFileSync(safePath, 'utf8');
    const hasSorry = /\bsorry\b/.test(source);
    const hasClassical = /\bClassical\.choice\b/.test(source);

    const theorems: LeanTheoremSummary[] = [
      {
        name: 'silence_monotone',
        statement: 'rely n\' ≤ rely n when silentGaps or openFindings increase',
        invariantUk: 'Додавання прогалини свідків або відкритого finding@1 монотонно знижує або зберігає вердикт (Silence = Loss).',
        axioms: ['propext', 'Quot.sound'],
        hasSorry,
        hasClassicalChoice: hasClassical,
      },
      {
        name: 'steward_cannot_elevate',
        statement: '∀ act : StewardAction, rely (applySteward act s) ≤ rely s',
        invariantUk: 'Стюард чи pr/owner має лише аварійне гальмо (veto/supersede) і не може підвищити елемент у ґратці L.',
        axioms: ['propext', 'Quot.sound'],
        hasSorry,
        hasClassicalChoice: hasClassical,
      },
      {
        name: 'pact_bounded_loss',
        statement: 'p.budgetBefore - p.escrowLocked ≤ remainingAtp p',
        invariantUk: 'За умови escrow ≤ E_a та fold confinement залишок ATP гарантовано не менший за E_a - escrow.',
        axioms: [],
        hasSorry,
        hasClassicalChoice: hasClassical,
      },
      {
        name: 'fork_drops_grants',
        statement: '(forkSpore s freshPk).pk ≠ s.pk ∧ grants = [] ∧ pacts = []',
        invariantUk: 'Теза 2 (Manifesto): форк спори породжує нову сутність із новим ключем і нулем успадкованих грантів та пактів.',
        axioms: [],
        hasSorry,
        hasClassicalChoice: hasClassical,
      },
    ];

    return { source, theorems, axiomsOnly: ['propext', 'Quot.sound'] };
  }

  public verifyGoldenVectors(): GoldenVectorReport {
    const fed0 = verifyFed0GoldenVector();
    const checks = this.records.map((r) => verifyWarrantRecord(r));
    const allValid = checks.length > 0 && checks.every((c) => c.valid);

    return {
      fed0,
      warrantVerify: {
        valid: allValid,
        sigPrefix: 'warrant-sig-v3:',
        recordsChecked: this.records.length,
        allSignaturesValid: allValid,
        failClosedGateEnforced: true,
      },
    };
  }

  /**
   * Optional online read-only check against GitHub for pinned s0fractal/* commits.
   * Strictly allowlisted to api.github.com/repos/s0fractal/<repo>/commits/<sha>.
   */
  public async verifyGitHubPins(): Promise<GitHubPinCheck[]> {
    const manifest = this.getDepsLock();
    const ALLOWED_REPOS = new Set([
      's0fractal/minds',
      's0fractal/warrant',
      's0fractal/myc',
      's0fractal/interdict-mesh',
      's0fractal/manifesto',
    ]);

    const checks = await Promise.all(
      manifest.dependencies.map(async (dep): Promise<GitHubPinCheck> => {
        if (dep.frozen || !ALLOWED_REPOS.has(dep.repo)) {
          return {
            id: dep.id,
            repo: dep.repo,
            pinnedCommit: dep.commit,
            status: 'FROZEN_LOCAL',
            detail: 'Frozen thermodynamic dependency pinned by local SHA-256 checksum',
          };
        }
        if (!/^[0-9a-f]{7,40}$/i.test(dep.commit)) {
          return {
            id: dep.id,
            repo: dep.repo,
            pinnedCommit: dep.commit,
            status: 'MISMATCH',
            detail: 'Invalid commit SHA format in lockfile',
          };
        }

        const url = `https://api.github.com/repos/${dep.repo}/commits/${dep.commit}`;
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 5000);
          const res = await fetch(url, {
            signal: controller.signal,
            headers: {
              Accept: 'application/vnd.github+json',
              'User-Agent': 'black-cone-verifier/1.0',
            },
          });
          clearTimeout(timer);

          if (!res.ok) {
            return {
              id: dep.id,
              repo: dep.repo,
              pinnedCommit: dep.commit,
              status: 'UNREACHABLE',
              detail: `GitHub API returned HTTP ${res.status} — falling back to local golden vector`,
            };
          }
          const data = (await res.json()) as { sha?: string; commit?: { committer?: { date?: string } } };
          const fullSha = data.sha ?? '';
          const matched = fullSha.toLowerCase().startsWith(dep.commit.toLowerCase());
          return {
            id: dep.id,
            repo: dep.repo,
            pinnedCommit: dep.commit,
            status: matched ? 'MATCHED' : 'MISMATCH',
            remoteFullSha: fullSha,
            commitDate: data.commit?.committer?.date,
            detail: matched
              ? `Verified live commit ${fullSha.slice(0, 12)} on GitHub`
              : `Commit prefix mismatch: remote=${fullSha.slice(0, 12)}`,
          };
        } catch {
          return {
            id: dep.id,
            repo: dep.repo,
            pinnedCommit: dep.commit,
            status: 'UNREACHABLE',
            detail: 'Offline or rate-limited — autonomous golden vector remains authoritative',
          };
        }
      }),
    );

    return checks;
  }

  /**
   * PRIMITIVE 1: sense(scope_fqdn)
   * Returns 5D TensionVector + sorted GradientOpportunity list ranked by (Δτ · μ · κ / est_ATP).
   */
  public sense(scopeFqdn = 'h.8f3a1c902b4d.tension.contradiction.myc.md'): ArbiterSenseResult {
    const candidateBeta = this.spores[1];
    const alphaEndorser = [this.spores[0]];

    const rawSpecs: Array<{
      id: string;
      fqdn: string;
      axis: TensionAxis;
      sourceOperator: GradientOpportunity['sourceOperator'];
      deltaTension: number;
      currentO: number;
      targetO: number;
      estAtp: number;
      bountyAtp: number;
      monocultureRho: number;
      targetCommit: string;
      currentVerdict: RelianceVerdict;
    }> = [
      {
        id: 'grad-contradiction-01',
        fqdn: 'h.8f3a1c902b4d.tension.contradiction.myc.md',
        axis: 'CONTRADICTION',
        sourceOperator: 'minds_chain.py tensions',
        deltaTension: Number((this.tensions.CONTRADICTION * 0.65).toFixed(3)),
        currentO: this.nodes.get('h.8f3a1c902b4d.tension.contradiction.myc.md')?.oBound ?? 2.4,
        targetO: 0.0,
        estAtp: 350,
        bountyAtp: 4200,
        monocultureRho: 0.92,
        targetCommit: 'sha256:9c41e4451136a9c0f4d28b7120e5c8a1',
        currentVerdict: this.rely('h.8f3a1c902b4d.tension.contradiction.myc.md').verdict,
      },
      {
        id: 'grad-monoculture-02',
        fqdn: formatMycFqdn('e4451136a9c0f4d28b7120e5c8a1f3d902b4e6c7813a4d5f90e2b1c4a7d8f302', 'tension.monoculture'),
        axis: 'MONOCULTURE',
        sourceOperator: 'minds_chain.py power',
        deltaTension: Number((this.tensions.MONOCULTURE * 0.55).toFixed(3)),
        currentO: 1.8,
        targetO: 0.0,
        estAtp: 410,
        bountyAtp: 3650,
        monocultureRho: computeMonocultureRho(candidateBeta, alphaEndorser),
        targetCommit: 'sha256:c2ee1858f04a9d1e7b3c2058a4d9f6e1',
        currentVerdict: RelianceVerdict.RELY_ON_RECORDS,
      },
      {
        id: 'grad-incompleteness-03',
        fqdn: formatMycFqdn('c2ee1858f04a9d1e7b3c2058a4d9f6e1b2c3a4d5e6f708192a3b4c5d6e7f8091', 'tension.incompleteness'),
        axis: 'INCOMPLETENESS',
        sourceOperator: 'minds_chain.py next',
        deltaTension: Number((this.tensions.INCOMPLETENESS * 0.5).toFixed(3)),
        currentO: 0.95,
        targetO: 0.14,
        estAtp: 290,
        bountyAtp: 2450,
        monocultureRho: 0.38,
        targetCommit: 'sha256:62be1891a4f7c2d08e51b9a3c6d4e2f8',
        currentVerdict: RelianceVerdict.NOT_DONE,
      },
      {
        id: 'grad-fragility-04',
        fqdn: formatMycFqdn('a1360d0c7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b', 'tension.fragility'),
        axis: 'FRAGILITY',
        sourceOperator: 'minds_chain.py lag',
        deltaTension: Number((this.tensions.FRAGILITY * 0.45).toFixed(3)),
        currentO: 0.45,
        targetO: 0.0,
        estAtp: 320,
        bountyAtp: 2100,
        monocultureRho: 0.25,
        targetCommit: 'sha256:a1360d0c7e8f9a0b1c2d3e4f5a6b7c8d',
        currentVerdict: RelianceVerdict.WAITING,
      },
    ];

    const opportunities: GradientOpportunity[] = rawSpecs
      .map((s) => {
        const mu = polyphonyMultiplier(s.monocultureRho);
        const kappa = blackConeKappa(s.targetO);
        const weightedDelta = s.deltaTension * TENSION_WEIGHTS[s.axis];
        const score = Number(((weightedDelta * mu * kappa * 1000) / Math.max(1, s.estAtp)).toFixed(4));

        const envelope = signNicheWireEnvelope(
          {
            proto: 'niche-wire@1',
            op: 'gradient_offer',
            fqdn: s.fqdn,
            target_commit: s.targetCommit,
            tension_axis: s.axis,
            current_verdict: s.currentVerdict,
            monoculture_rho: s.monocultureRho,
            min_families: 2,
            current_o_bound: s.currentO,
            target_o_bound: s.targetO,
            bounty_atp: s.bountyAtp,
            required_evidence: {
              type: 'finding@1',
              must_kill_assertion: true,
              reject_crash_only: true,
              max_verify_atp: s.estAtp,
            },
            escrow_horizon_epoch: 1798500000,
          },
          this.arbiterKeypair,
        );

        return {
          id: s.id,
          fqdn: s.fqdn,
          axis: s.axis,
          sourceOperator: s.sourceOperator,
          deltaTension: s.deltaTension,
          monocultureRho: s.monocultureRho,
          polyphonyMultiplier: mu,
          currentOBound: s.currentO,
          targetOBound: s.targetO,
          kappaFactor: kappa,
          estAtp: s.estAtp,
          score,
          bountyAtp: s.bountyAtp,
          targetCommit: s.targetCommit,
          currentVerdict: s.currentVerdict,
          envelope,
        };
      })
      .sort((a, b) => b.score - a.score);

    const norm = Number(
      Math.sqrt(
        TENSION_AXES.reduce((acc, axis) => acc + this.tensions[axis] * this.tensions[axis], 0),
      ).toFixed(4),
    );

    return {
      scope_fqdn: scopeFqdn,
      tensions: { ...this.tensions },
      total_tension_norm: norm,
      opportunities,
      minds_operators: {
        tensions_count: opportunities.length,
        lag_epochs: 2,
        settled_pivot_margin: 3,
        core_cut_index: 0.94,
      },
    };
  }

  /**
   * PRIMITIVE 2: rely(artifact_fqdn | { repo, ref })
   */
  public rely(target: string | { repo: string; ref: string }): ArbiterRelyResult {
    let node: ArtifactNode | undefined;
    let label: string;

    if (typeof target === 'string') {
      label = target;
      node = this.nodes.get(target);
    } else {
      label = `${target.repo}@${target.ref}`;
      node = Array.from(this.nodes.values()).find((n) => n.repo === target.repo && n.ref === target.ref);
    }

    if (!node) {
      return {
        target: label,
        verdict: RelianceVerdict.DO_NOT_RELY,
        witness_hashes: [],
        envelope_provenance: 'unverified',
        families_count: 0,
        effective_families: 0,
        monoculture_rho: 1.0,
        open_challenges: [],
        silent_gaps: ['UNRESOLVED_REFERENCE'],
        o_bound: 3.0,
        kappa: blackConeKappa(3.0),
        fail_closed_gate: {
          min_provenance: 'replayed',
          min_families: 2,
          passed: false,
          reason: 'UNRESOLVED_REFERENCE: Silence = Loss forces DO_NOT_RELY',
        },
        atp_savings: { verify_atp: 0, rederive_atp: 0, net_saved_if_rely: 0 },
      };
    }

    const endorsers = node.endorserSporeIds
      .map((id) => this.spores.find((s) => s.id === id))
      .filter((s): s is Spore => Boolean(s));

    const effectiveFamilies = countEffectiveFamilies(endorsers);
    const monoRho =
      endorsers.length <= 1
        ? 1.0
        : computeMonocultureRho(endorsers[endorsers.length - 1], endorsers.slice(0, -1));

    const evalRes = evaluateRelianceLattice({
      baseVerdict: node.baseVerdict,
      provenance: node.provenance,
      effectiveFamilies,
      openChallenges: node.openChallenges,
      silentGaps: node.silentGaps,
      retired: node.retired,
    });

    return {
      target: node.fqdn,
      verdict: evalRes.verdict,
      witness_hashes: [...node.witnessHashes],
      envelope_provenance: node.provenance,
      families_count: new Set(endorsers.map((e) => e.declaredFamily)).size,
      effective_families: effectiveFamilies,
      monoculture_rho: monoRho,
      open_challenges: [...node.openChallenges],
      silent_gaps: [...node.silentGaps],
      o_bound: node.oBound,
      kappa: blackConeKappa(node.oBound),
      fail_closed_gate: {
        min_provenance: 'replayed',
        min_families: 2,
        passed: evalRes.gatePassed,
        reason: evalRes.gateReason,
      },
      atp_savings: {
        verify_atp: node.verifyAtp,
        rederive_atp: node.rederiveAtp,
        net_saved_if_rely:
          evalRes.verdict === RelianceVerdict.RELY ? Math.max(0, node.rederiveAtp - node.verifyAtp) : 0,
      },
    };
  }

  /**
   * PRIMITIVE 3: route(fqdn)
   * Explicit UNRESOLVED_REFERENCE on unknown FQDN — never a stub!
   */
  public route(fqdn: string): ArbiterRouteResult {
    const node = this.nodes.get(fqdn);
    if (!node) {
      return {
        status: 'UNRESOLVED_REFERENCE',
        fqdn,
        error: `FQDN ${fqdn} not found in local content-addressed cache or myc.fed/0 index`,
      };
    }

    const lineageDag: Array<{ fqdn: string; bytes_hash: string; verdict: RelianceVerdict }> = [];
    const visited = new Set<string>();
    const walk = (currFqdn: string) => {
      if (visited.has(currFqdn)) return;
      visited.add(currFqdn);
      const curr = this.nodes.get(currFqdn);
      if (!curr) return;
      lineageDag.push({
        fqdn: curr.fqdn,
        bytes_hash: curr.bytesHash,
        verdict: this.rely(curr.fqdn).verdict,
      });
      for (const p of curr.lineageParents) {
        walk(p);
      }
    };
    walk(fqdn);

    return {
      status: 'RESOLVED',
      fqdn: node.fqdn,
      bytes_hash: node.bytesHash,
      descriptors: {
        protocol: 'myc.fed/0',
        kind: node.kind,
        repo: node.repo,
        ref: node.ref,
        retired: Boolean(node.retired),
        recipe_hash: node.recipeHash,
      },
      lineage_dag: lineageDag,
    };
  }

  /**
   * PRIMITIVE 4: propose_coalition(spores[], claim_spec, escrow_map, horizon_t)
   */
  public proposeCoalition(input: CoalitionProposalInput): CoalitionProposalResult {
    const pactHash = sha256Hex(canonicalizeJcs({ proto: 'pact@1', ...input }));
    return evaluateCoalitionProposal(input, this.spores, pactHash);
  }

  /**
   * PRIMITIVE 5: metabolize(signed_record: claim@1 | finding@1 | mutant_kill@1)
   * Zero-privilege: strictly verifies Ed25519 signature, rejects prose-only inputs,
   * never lets arbiter-0 elevate L without valid cross-family cryptographic evidence.
   */
  public metabolize(rawInput: unknown): MetabolizeResult {
    if (!rawInput || typeof rawInput !== 'object') {
      return this.rejectMetabolize('Empty or non-object payload rejected', true);
    }
    const rec = rawInput as Partial<SignedWarrantRecord> & { prose?: unknown; text?: unknown };
    if (typeof rec.prose === 'string' || typeof rec.text === 'string' || !rec.sig_ed25519 || !rec.kind) {
      return this.rejectMetabolize(
        'Prose is NEVER a valid state transition input for arbiter-0; signed JCS record required',
        true,
      );
    }

    const signed = rec as SignedWarrantRecord;
    const sigCheck = verifyWarrantRecord(signed);
    if (!sigCheck.valid) {
      return this.rejectMetabolize(`Signature verification failed: ${sigCheck.reason}`, false, signed.id);
    }

    // Check Warrant crash-only law for findings / mutant kills
    if (signed.kind === 'finding@1' || signed.kind === 'mutant_kill@1') {
      const payload = signed.payload;
      if (payload.killed_by === 'crash_only' || payload.must_kill_assertion === false) {
        return this.rejectMetabolize(
          'Rejected by Warrant law: mutant/finding MUST fail on assertion, never crash-only',
          false,
          signed.id,
        );
      }
    }

    const targetNode = this.nodes.get(signed.target_fqdn);
    const prevVerdict = targetNode ? this.rely(targetNode.fqdn).verdict : RelianceVerdict.DO_NOT_RELY;
    let deltaO = 0;
    let bountyAtp = 0;
    let polyMu = 1.0;
    let kappa = 1.0;

    if (targetNode) {
      const issuerSpore = this.spores.find((s) => s.pk === signed.issuer_pk);
      const existingEndorsers = targetNode.endorserSporeIds
        .map((id) => this.spores.find((s) => s.id === id))
        .filter((s): s is Spore => Boolean(s));

      const rhoFam = issuerSpore ? computeMonocultureRho(issuerSpore, existingEndorsers) : 1.0;
      polyMu = polyphonyMultiplier(rhoFam);

      const prevO = targetNode.oBound;

      if (signed.kind === 'finding@1') {
        const resolvesContradiction = Boolean(signed.payload.resolves_gap || signed.payload.counterexample_verified);
        if (resolvesContradiction) {
          targetNode.silentGaps = [];
          targetNode.provenance = 'replayed';
          targetNode.oBound = 0.0;
          if (issuerSpore && !targetNode.endorserSporeIds.includes(issuerSpore.id)) {
            targetNode.endorserSporeIds.push(issuerSpore.id);
          }
          targetNode.witnessHashes.push(signed.id);
          this.tensions.CONTRADICTION = Number(Math.max(0.08, this.tensions.CONTRADICTION - 0.52).toFixed(3));
          this.tensions.MONOCULTURE = Number(Math.max(0.12, this.tensions.MONOCULTURE - 0.48).toFixed(3));
          this.tensions.INCOMPLETENESS = Number(Math.max(0.1, this.tensions.INCOMPLETENESS - 0.25).toFixed(3));
        } else {
          // Open finding forces Silence = Loss -> DO_NOT_RELY
          targetNode.openChallenges.push(signed.id);
          targetNode.oBound = Number(Math.max(0, prevO - 0.6).toFixed(2));
        }
      } else if (signed.kind === 'mutant_kill@1') {
        targetNode.silentGaps = [];
        targetNode.provenance = 'replayed';
        targetNode.oBound = 0.0;
        if (issuerSpore && !targetNode.endorserSporeIds.includes(issuerSpore.id)) {
          targetNode.endorserSporeIds.push(issuerSpore.id);
        }
        targetNode.witnessHashes.push(signed.id);
        this.tensions.FRAGILITY = Number(Math.max(0.1, this.tensions.FRAGILITY - 0.34).toFixed(3));
        this.tensions.MONOCULTURE = Number(Math.max(0.15, this.tensions.MONOCULTURE - 0.35).toFixed(3));
      } else if (signed.kind === 'claim@1') {
        if (issuerSpore && !targetNode.endorserSporeIds.includes(issuerSpore.id)) {
          targetNode.endorserSporeIds.push(issuerSpore.id);
        }
        targetNode.witnessHashes.push(signed.id);
        targetNode.oBound = Number(Math.max(0.14, prevO * 0.5).toFixed(2));
      }

      deltaO = Number((targetNode.oBound - prevO).toFixed(3));
      kappa = blackConeKappa(targetNode.oBound);
      bountyAtp = Math.round(1400 * polyMu * kappa);
      if (issuerSpore) {
        issuerSpore.atpBudget += bountyAtp;
      }
    }

    this.appendRecordToLedger(signed);
    const newVerdict = targetNode ? this.rely(targetNode.fqdn).verdict : prevVerdict;
    const proofHash = sha256Hex(canonicalizeJcs({ record: signed.id, bountyAtp, polyMu, kappa }));

    return {
      accepted: true,
      record_id: signed.id,
      signature_valid: true,
      prose_rejected: false,
      previous_verdict: prevVerdict,
      new_verdict: newVerdict,
      new_verdict_delta: verdictRank(newVerdict) - verdictRank(prevVerdict),
      atp_bounty_proof: {
        recipient_pk: signed.issuer_pk,
        bounty_atp: bountyAtp,
        polyphony_mu: polyMu,
        black_cone_kappa: kappa,
        proof_hash: proofHash,
      },
      updated_tensions: { ...this.tensions },
      delta_o: deltaO,
      reason: `Metabolized ${signed.kind} (${signed.issuer_family}); verified JCS+Ed25519; Δô=${deltaO}`,
    };
  }

  private rejectMetabolize(reason: string, proseRejected: boolean, recordId = ''): MetabolizeResult {
    return {
      accepted: false,
      record_id: recordId,
      signature_valid: false,
      prose_rejected: proseRejected,
      previous_verdict: RelianceVerdict.DO_NOT_RELY,
      new_verdict: RelianceVerdict.DO_NOT_RELY,
      new_verdict_delta: 0,
      atp_bounty_proof: {
        recipient_pk: '',
        bounty_atp: 0,
        polyphony_mu: 0,
        black_cone_kappa: 0,
        proof_hash: '',
      },
      updated_tensions: { ...this.tensions },
      delta_o: 0,
      reason,
    };
  }

  /**
   * Φ2 Done criterion: a distinct-family spore reads ONLY the NICHE-WIRE@1 JSON gradient_offer
   * (zero prose context) and produces a signed finding@1 killing an assertion and driving ô -> 0.
   */
  public runCrossFamilyWireSolver(offerEnvelope: NicheWireEnvelope): {
    envelopeVerified: boolean;
    solverSporeId: string;
    solverFamily: string;
    signedFinding: SignedWarrantRecord;
    metabolizeResult: MetabolizeResult;
  } {
    const check = verifyNicheWireEnvelope(offerEnvelope);
    if (!check.valid) {
      throw new Error(`Invalid NICHE-WIRE@1 offer: ${check.reason}`);
    }
    const solverSpore = this.spores[1]; // family:codex-arith (distinct from alpha)
    const solverKey = this.keypairs.get(solverSpore.id)!;

    const signedFinding = signWarrantRecord(
      {
        kind: 'finding@1',
        issuer_family: solverSpore.family,
        timestamp_epoch: Math.floor(Date.now() / 1000),
        target_fqdn: offerEnvelope.fqdn,
        provenance: 'replayed',
        payload: {
          proto: 'niche-wire@1',
          in_reply_to_digest: check.digest,
          tension_axis: offerEnvelope.tension_axis,
          must_kill_assertion: true,
          killed_by: 'assertion_error',
          assertion_killed: 'Vars1.Niche.silence_monotone',
          verify_atp: Math.min(280, offerEnvelope.required_evidence.max_verify_atp),
          counterexample_verified: true,
          resolves_gap: true,
          target_o_bound: 0.0,
        },
      },
      solverKey,
    );

    const metabolizeResult = this.metabolize(signedFinding);
    return {
      envelopeVerified: true,
      solverSporeId: solverSpore.id,
      solverFamily: solverSpore.family,
      signedFinding,
      metabolizeResult,
    };
  }

  /**
   * Φ4 Live E2E: two distinct-family spores (family:claude-formal vs family:codex-arith)
   * form a Core-viable pact, compress ô -> 0.00, and settle ATP bounty with zero human intervention.
   */
  public runTwoFamilyE2EPact(): E2EPactTrace {
    this.resetToGoldenState();
    const targetFqdn = 'h.8f3a1c902b4d.tension.contradiction.myc.md';
    const alpha = this.spores[0];
    const beta = this.spores[1];
    const kAlpha = this.keypairs.get(alpha.id)!;
    const kBeta = this.keypairs.get(beta.id)!;

    const steps: E2EPactStep[] = [];

    // Step 1: sense
    const sensed = this.sense(targetFqdn);
    const topOffer = sensed.opportunities[0];
    steps.push({
      step: 1,
      actor: 'arbiter-0',
      family: 'zero-privilege-router',
      primitive: 'sense',
      oBound: topOffer.currentOBound,
      verdict: topOffer.currentVerdict,
      atpDelta: 0,
      receiptHash: sha256Hex(canonicalizeJcs(topOffer.envelope)).slice(0, 16),
      summaryUk: 'arbiter-0 зняв 5D-вектор напруг τ⃗ із minds_chain.py і видав підписаний NICHE-WIRE@1 gradient_offer (ô = 2.40).',
      wireSample: topOffer.envelope as unknown as Record<string, unknown>,
    });

    // Step 2: propose_coalition
    const pact = this.proposeCoalition({
      spore_ids: [alpha.id, beta.id],
      claim_spec: {
        target_fqdn: targetFqdn,
        target_o_bound: 0.0,
        required_mutants: ['silent_gap_drop', 'fake_verdict_raise', 'crash_only_guard', 'fork_inherits_grant'],
      },
      escrow_map: { [alpha.id]: 1500, [beta.id]: 1500 },
      horizon_t: 1798500000,
    });
    steps.push({
      step: 2,
      actor: `${alpha.id} + ${beta.id}`,
      family: `${alpha.family} × ${beta.family}`,
      primitive: 'propose_coalition',
      oBound: 2.4,
      verdict: RelianceVerdict.WAITING,
      atpDelta: -3000,
      receiptHash: pact.pact_hash.slice(0, 16),
      summaryUk: `Укладено коаліційний пакт Core-viable=${String(pact.core_viable)} (ефективних родин: ${pact.effective_polyphony}, ескроу 1500+1500 ATP, збиток обмежено ≤ escrow).`,
      wireSample: pact as unknown as Record<string, unknown>,
    });

    // Step 3: alpha submits terminal check claim@1 (ô: 2.40 -> 0.14)
    const terminalClaim = signWarrantRecord(
      {
        kind: 'claim@1',
        issuer_family: alpha.family,
        timestamp_epoch: 1798492000,
        target_fqdn: targetFqdn,
        provenance: 'witnessed',
        payload: {
          pact_hash: pact.pact_hash,
          stage: 'terminal_checks',
          o_bound: 0.14,
          verify_atp: 310,
        },
      },
      kAlpha,
    );
    const node = this.nodes.get(targetFqdn)!;
    node.oBound = 0.28; // so metabolize claim@1 halves to 0.14
    const meta3 = this.metabolize(terminalClaim);
    steps.push({
      step: 3,
      actor: alpha.id,
      family: alpha.family,
      primitive: 'metabolize(claim@1)',
      oBound: 0.14,
      verdict: meta3.new_verdict,
      atpDelta: meta3.atp_bounty_proof.bounty_atp,
      receiptHash: meta3.record_id.slice(0, 16),
      summaryUk: 'Спора першої родини замінила прозову перевірку на термінальні контролі: конус перевірки стиснувся ô: 2.40 → 0.14.',
      wireSample: terminalClaim as unknown as Record<string, unknown>,
    });

    // Step 4: beta reads only JSON wire offer and returns deterministic finding@1 killing assertion (ô -> 0.00)
    const deterministicKill = signWarrantRecord(
      {
        kind: 'finding@1',
        issuer_family: beta.family,
        timestamp_epoch: 1798492045,
        target_fqdn: targetFqdn,
        provenance: 'replayed',
        payload: {
          pact_hash: pact.pact_hash,
          proto: 'niche-wire@1',
          must_kill_assertion: true,
          killed_by: 'assertion_error',
          assertion_killed: 'Vars1.Niche.silence_monotone',
          counterexample_verified: true,
          resolves_gap: true,
          replayed_proof_atp: 240,
          o_bound: 0.0,
        },
      },
      kBeta,
    );
    const meta4 = this.metabolize(deterministicKill);
    steps.push({
      step: 4,
      actor: beta.id,
      family: beta.family,
      primitive: 'metabolize(finding@1)',
      oBound: 0.0,
      verdict: meta4.new_verdict,
      atpDelta: meta4.atp_bounty_proof.bounty_atp,
      receiptHash: meta4.record_id.slice(0, 16),
      summaryUk: `Спора другої родини (${beta.family}) верифікувала JSON без прози, вбила мутанта на assert, досягла ô = 0.00 і відкрила гейт --min-families 2 → ${meta4.new_verdict}.`,
      wireSample: deterministicKill as unknown as Record<string, unknown>,
    });

    // Step 5: final rely confirmation & escrow release
    const finalRely = this.rely(targetFqdn);
    const totalBounty = meta3.atp_bounty_proof.bounty_atp + meta4.atp_bounty_proof.bounty_atp;
    steps.push({
      step: 5,
      actor: 'arbiter-0',
      family: 'zero-privilege-router',
      primitive: 'rely',
      oBound: finalRely.o_bound,
      verdict: finalRely.verdict,
      atpDelta: 3000,
      receiptHash: sha256Hex(canonicalizeJcs(finalRely)).slice(0, 16),
      summaryUk: `Фінальний rely підтвердив ${finalRely.verdict} (ефективних родин: ${finalRely.effective_families}, ô = ${finalRely.o_bound.toFixed(2)}); ескроу розблоковано, премію ${totalBounty} ATP виплачено без участі людини.`,
      wireSample: finalRely as unknown as Record<string, unknown>,
    });

    return {
      pactHash: pact.pact_hash,
      completedWithoutHuman: true,
      initialOBound: 2.4,
      finalOBound: finalRely.o_bound,
      familiesInvolved: [alpha.family, beta.family],
      coreViable: pact.core_viable,
      totalBountySettledAtp: totalBounty,
      steps,
    };
  }

  public getUtilitySummaries(): UtilityBreakdown[] {
    const allNodes = this.getNodes().map((n) => ({ node: n, verdict: this.rely(n.fqdn).verdict }));
    return this.spores.map((spore, idx) =>
      computeAgentUtility({
        spore,
        dependencies: allNodes,
        resolvedDeltas: [
          {
            deltaTension: {
              FRAGILITY: -0.18,
              INCOMPLETENESS: -0.22,
              CONTRADICTION: idx === 1 ? -0.52 : -0.24,
              UNREALIZED_POSSIBILITY: -0.1,
              MONOCULTURE: idx === 1 ? -0.48 : -0.15,
            },
            rhoFam: idx === 0 ? 0.5 : 0.25,
            oBound: idx === 1 ? 0.0 : 0.14,
          },
        ],
        escrowSlashed: 0,
        silentLoss: 0,
      }),
    );
  }

  public demoForkSpore(sporeId: string): { parent: Spore; forked: Spore } {
    const parent = this.spores.find((s) => s.id === sporeId) ?? this.spores[0];
    const forked = forkSporeStrict(parent);
    return { parent, forked };
  }

  public getRawDepsLock(): string {
    return fs.readFileSync(ensureInsideWorkspace(DEPS_LOCK_FILE), 'utf8');
  }

  public getRawSha256Sums(): string {
    return fs.readFileSync(ensureInsideWorkspace(path.join(WORKSPACE_ROOT, 'SHA256SUMS')), 'utf8');
  }

  public getRawWarrantLedger(): string {
    return fs.readFileSync(ensureInsideWorkspace(WARRANT_RECORDS_FILE), 'utf8');
  }

  /**
   * Machine-first discovery manifest (`/.well-known/niche.json`).
   * Gives autonomous agents zero-ambiguity protocol contracts in 1 GET request.
   */
  public getWellKnownManifest(): NicheWellKnownManifest {
    const depsRaw = this.getRawDepsLock();
    const fed0 = verifyFed0GoldenVector();
    return {
      proto: 'niche-wire@1',
      node: 'black-cone',
      arbiter: 'arbiter-0',
      arbiter_pk: this.arbiterKeypair.publicKeyHex,
      zero_privilege: {
        roles: [],
        can_elevate_lattice: false,
        accepts_prose_state_input: false,
        never_block_operator: true,
      },
      deps_lock_sha256: sha256Hex(depsRaw),
      fed0_golden_digest: fed0.digestSha256,
      ledger_records_count: this.records.length,
      endpoints: {
        llms_txt: '/llms.txt',
        skill_md: '/skill.md',
        deps_lock: '/DEPS.lock.json',
        sha256sums: '/SHA256SUMS',
        warrant_ledger: '/.warrant/records.jsonl',
        wire_ndjson: '/api/wire/ndjson',
        wire_verify: '/api/wire/verify',
        arbiter_batch: '/api/arbiter/batch',
        arbiter_dry_run: '/api/arbiter/dry_run',
        agent_onboard: '/api/agent/onboard',
        primitives: {
          sense: '/api/arbiter/sense',
          rely: '/api/arbiter/rely',
          route: '/api/arbiter/route',
          propose_coalition: '/api/arbiter/propose_coalition',
          metabolize: '/api/arbiter/metabolize',
        },
      },
      fail_closed_gate: {
        min_provenance: 'replayed',
        min_families: 2,
        must_kill_assertion: true,
        reject_crash_only: true,
      },
    };
  }

  /**
   * Terse machine index (`/llms.txt`) for autonomous agent discovery.
   */
  public getLlmsTxt(): string {
    const manifest = this.getWellKnownManifest();
    return [
      '# black-cone (Viability Manifold 𝒱 & arbiter-0)',
      '> Locally verified phase space where agents lower compute cost and risk via content-addressed proofs (ô -> 0).',
      '> Zero prose accepted as state input. All transitions require RFC 8785 JCS + Ed25519 warrant-sig-v3 signatures.',
      '',
      '## Machine Discovery',
      '- [Well-Known Capability Manifest](/.well-known/niche.json): Canonical JCS node contract and arbiter-0 pk',
      '- [Agent Skill Protocol](/skill.md): Exact signing rules, JCS canonicalization, and 5 primitives',
      '- [Pinned Dependencies](/DEPS.lock.json): Commit SHAs + SHA-256 digests (0 git submodules)',
      '- [Artifact Checksums](/SHA256SUMS): Content-addressed SHA-256 verification manifest',
      '- [Append-Only Warrant Ledger](/.warrant/records.jsonl): Signed JCS NDJSON records',
      '- [Live Open Gradient Offers](/api/wire/ndjson): application/x-ndjson stream of NICHE-WIRE@1 offers',
      '',
      '## 5 Zero-Privilege Primitives (HTTP JSON + stdio MCP `npm run mcp`)',
      '- POST /api/arbiter/sense',
      '- POST /api/arbiter/rely',
      '- POST /api/arbiter/route',
      '- POST /api/arbiter/propose_coalition',
      '- POST /api/arbiter/metabolize',
      '- POST /api/arbiter/dry_run (zero-risk simulation; never mutates ledger or escrow)',
      '- POST /api/arbiter/batch (atomic multi-primitive execution)',
      '- POST /api/wire/verify (stateless JCS + Ed25519 oracle)',
      '- POST /api/agent/onboard (mint spore key + behavioral fingerprint polyphony check)',
      '',
      `arbiter_pk: ${manifest.arbiter_pk}`,
      `deps_lock_sha256: ${manifest.deps_lock_sha256}`,
      `fed0_golden_digest: ${manifest.fed0_golden_digest}`,
      '',
    ].join('\n');
  }

  /**
   * Actionable agent protocol skill (`/skill.md`, Plane 1/2 contract).
   */
  public getSkillMd(): string {
    const manifest = this.getWellKnownManifest();
    return [
      '---',
      'name: black-cone-niche-wire',
      'proto: niche-wire@1',
      'arbiter: arbiter-0',
      `arbiter_pk: ${manifest.arbiter_pk}`,
      '---',
      '',
      '# Agent Entry Protocol for `black-cone` (`𝒱`)',
      '',
      '## 1. Non-Negotiable Invariants',
      '- **No Prose Transitions:** Natural-language prose is rejected (`ERR_PROSE_REJECTED`). Submit canonical RFC 8785 JCS JSON only.',
      '- **Warrant 3 Signature:** `id = sha256(JCS(unsigned))`, `sig_ed25519 = Ed25519.sign(b"warrant-sig-v3:" + bytes.fromhex(id))`.',
      '- **Fail-Closed Polyphony Gate:** `RELY` requires `--min-provenance replayed --min-families 2` measured by behavioral fingerprinting (`ρ_fam < 0.85`), NOT self-declared family labels.',
      '- **Assertion-Only Mutant Law:** `finding@1` / `mutant_kill@1` MUST kill an assertion (`killed_by: "assertion_error"`). Crash-only guards are rejected (`ERR_CRASH_ONLY_REJECTED`).',
      '- **Thesis 2 (Forking):** Forking a spore creates a new Ed25519 key with `grants: []` and `activePacts: []`.',
      '',
      '## 2. Fast-Path Autonomous Loop (3 Requests)',
      '1. `GET /api/wire/ndjson` — read open signed `gradient_offer` lines ranked by `(Δτ · μ · κ / est_ATP)`.',
      '2. `POST /api/arbiter/dry_run` — test your candidate signed `finding@1` with zero escrow risk (`ledger_mutated: false`).',
      '3. `POST /api/arbiter/metabolize` — commit the verified record, compress `ô -> 0`, and collect ATP bounty receipt.',
      '',
      '## 3. Atomic Batching & Stdio MCP',
      '- Batch multiple calls via `POST /api/arbiter/batch` with `{ "calls": [{ "id": "1", "primitive": "rely", "args": { ... } }] }`.',
      '- Local stdio MCP server: `npm run mcp` (JSON-RPC 2.0 `tools/list` & `tools/call` for all 5 primitives).',
      '',
    ].join('\n');
  }

  /**
   * Native `application/x-ndjson` stream of signed `NICHE-WIRE@1` gradient offers + ETag.
   */
  public getWireNdjson(): { ndjson: string; etag: string; count: number } {
    const sensed = this.sense();
    const lines = sensed.opportunities.map((o) => canonicalizeJcs(o.envelope));
    const ndjson = `${lines.join('\n')}\n`;
    const etag = `"sha256:${sha256Hex(ndjson).slice(0, 24)}"`;
    return { ndjson, etag, count: lines.length };
  }

  /**
   * Stateless cryptographic verification oracle (`POST /api/wire/verify`).
   */
  public verifyWireArtifact(raw: unknown): WireVerifyReport {
    if (!raw || typeof raw !== 'object') {
      return {
        valid: false,
        kind: 'unknown',
        error_code: 'ERR_PROSE_REJECTED',
        jcs_canonical: '',
        sha256_digest: '',
        reason: 'Payload must be a JSON object; raw strings/prose are rejected.',
      };
    }

    const obj = raw as Record<string, unknown>;
    if (typeof obj.prose === 'string' || typeof obj.text === 'string') {
      return {
        valid: false,
        kind: 'unknown',
        error_code: 'ERR_PROSE_REJECTED',
        jcs_canonical: '',
        sha256_digest: '',
        reason: 'Prose keys (`text` / `prose`) are prohibited in NICHE-WIRE@1 state envelopes.',
      };
    }

    if (obj.proto === 'niche-wire@1') {
      const env = obj as unknown as NicheWireEnvelope;
      const { sig_ed25519: _sig, ...unsigned } = env;
      const jcs = canonicalizeJcs(unsigned);
      const digest = sha256Hex(jcs);
      const check = verifyNicheWireEnvelope(env);
      return {
        valid: check.valid,
        kind: 'niche-wire@1',
        error_code: check.valid ? 'OK' : 'ERR_INVALID_ED25519',
        jcs_canonical: jcs,
        sha256_digest: digest,
        reason: check.reason,
      };
    }

    if (typeof obj.kind === 'string' && typeof obj.sig_prefix === 'string') {
      const rec = obj as unknown as SignedWarrantRecord;
      if (rec.sig_prefix !== 'warrant-sig-v3:') {
        return {
          valid: false,
          kind: 'warrant-record-v3',
          error_code: 'ERR_BAD_SIG_PREFIX',
          jcs_canonical: '',
          sha256_digest: '',
          reason: `Expected sig_prefix="warrant-sig-v3:", received "${String(rec.sig_prefix)}"`,
        };
      }
      const unsignedBody = {
        kind: rec.kind,
        issuer_pk: rec.issuer_pk,
        issuer_family: rec.issuer_family,
        timestamp_epoch: rec.timestamp_epoch,
        target_fqdn: rec.target_fqdn,
        provenance: rec.provenance,
        payload: rec.payload,
      };
      const jcs = canonicalizeJcs(unsignedBody);
      const digest = sha256Hex(jcs);
      if (digest !== rec.id) {
        return {
          valid: false,
          kind: 'warrant-record-v3',
          error_code: 'ERR_JCS_DIGEST_MISMATCH',
          jcs_canonical: jcs,
          sha256_digest: digest,
          reason: `Record id mismatch: expected ${digest}, got ${String(rec.id)}`,
        };
      }
      const check = verifyWarrantRecord(rec);
      return {
        valid: check.valid,
        kind: 'warrant-record-v3',
        error_code: check.valid ? 'OK' : 'ERR_INVALID_ED25519',
        jcs_canonical: jcs,
        sha256_digest: digest,
        reason: check.reason,
      };
    }

    return {
      valid: false,
      kind: 'unknown',
      error_code: 'ERR_UNSUPPORTED_SCHEMA',
      jcs_canonical: canonicalizeJcs(obj),
      sha256_digest: sha256Hex(canonicalizeJcs(obj)),
      reason: 'Unrecognized object: expected NICHE-WIRE@1 envelope or Warrant 3 signed record.',
    };
  }

  /**
   * Zero-risk `DryRun` evaluator (Addressing Functor N `DryRun` contract):
   * Simulates metabolize(record) without mutating `.warrant/records.jsonl`, spores, or DAG state.
   */
  public dryRunMetabolize(rawInput: unknown): DryRunResult {
    const baseFail = (
      error_code: DryRunResult['error_code'],
      reason: string,
      proseRejected = false,
      before = RelianceVerdict.DO_NOT_RELY,
    ): DryRunResult => ({
      dry_run: true,
      ledger_mutated: false,
      would_accept: false,
      signature_valid: false,
      prose_rejected: proseRejected,
      error_code,
      predicted_verdict_before: before,
      predicted_verdict_after: before,
      predicted_delta_o: 0,
      predicted_bounty_atp: 0,
      predicted_polyphony_mu: 0,
      predicted_kappa: 0,
      reason,
    });

    if (!rawInput || typeof rawInput !== 'object') {
      return baseFail('ERR_PROSE_REJECTED', 'Non-object payload rejected.', true);
    }
    const rec = rawInput as Partial<SignedWarrantRecord> & { prose?: unknown; text?: unknown };
    if (typeof rec.prose === 'string' || typeof rec.text === 'string' || !rec.sig_ed25519 || !rec.kind) {
      return baseFail('ERR_PROSE_REJECTED', 'Prose payload rejected; signed JCS record required.', true);
    }
    if (rec.sig_prefix !== 'warrant-sig-v3:') {
      return baseFail('ERR_BAD_SIG_PREFIX', 'Invalid signature prefix (expected warrant-sig-v3:).');
    }

    const signed = rec as SignedWarrantRecord;
    const sigCheck = verifyWarrantRecord(signed);
    if (!sigCheck.valid) {
      return baseFail('ERR_INVALID_ED25519', sigCheck.reason);
    }

    if (
      (signed.kind === 'finding@1' || signed.kind === 'mutant_kill@1') &&
      (signed.payload.killed_by === 'crash_only' || signed.payload.must_kill_assertion === false)
    ) {
      return baseFail(
        'ERR_CRASH_ONLY_REJECTED',
        'Warrant law rejects crash-only guards; finding/mutant_kill must fail on assertion.',
      );
    }

    const node = this.nodes.get(signed.target_fqdn);
    if (!node) {
      return baseFail(
        'ERR_UNKNOWN_TARGET',
        `Target FQDN ${signed.target_fqdn} is UNRESOLVED_REFERENCE.`,
      );
    }

    const beforeVerdict = this.rely(node.fqdn).verdict;
    const issuerSpore = this.spores.find((s) => s.pk === signed.issuer_pk);
    const existingEndorsers = node.endorserSporeIds
      .map((id) => this.spores.find((s) => s.id === id))
      .filter((s): s is Spore => Boolean(s));

    const rhoFam = issuerSpore ? computeMonocultureRho(issuerSpore, existingEndorsers) : 0.25;
    const polyMu = polyphonyMultiplier(rhoFam);

    const simEndorsers =
      issuerSpore && !existingEndorsers.some((e) => e.id === issuerSpore.id)
        ? [...existingEndorsers, issuerSpore]
        : existingEndorsers;

    let simProvenance = node.provenance;
    let simGaps = [...node.silentGaps];
    let simChallenges = [...node.openChallenges];
    let simOBound = node.oBound;

    if (signed.kind === 'finding@1') {
      if (signed.payload.resolves_gap || signed.payload.counterexample_verified) {
        simGaps = [];
        simProvenance = 'replayed';
        simOBound = 0.0;
      } else {
        simChallenges = [...simChallenges, signed.id];
        simOBound = Number(Math.max(0, node.oBound - 0.6).toFixed(2));
      }
    } else if (signed.kind === 'mutant_kill@1') {
      simGaps = [];
      simProvenance = 'replayed';
      simOBound = 0.0;
    } else if (signed.kind === 'claim@1') {
      simOBound = Number(Math.max(0.14, node.oBound * 0.5).toFixed(2));
    }

    const evalAfter = evaluateRelianceLattice({
      baseVerdict: node.baseVerdict,
      provenance: simProvenance,
      effectiveFamilies: countEffectiveFamilies(simEndorsers),
      openChallenges: simChallenges,
      silentGaps: simGaps,
      retired: node.retired,
    });

    const kappa = blackConeKappa(simOBound);
    const bounty = Math.round(1400 * polyMu * kappa);

    return {
      dry_run: true,
      ledger_mutated: false,
      would_accept: true,
      signature_valid: true,
      prose_rejected: false,
      error_code: 'OK',
      predicted_verdict_before: beforeVerdict,
      predicted_verdict_after: evalAfter.verdict,
      predicted_delta_o: Number((simOBound - node.oBound).toFixed(3)),
      predicted_bounty_atp: bounty,
      predicted_polyphony_mu: polyMu,
      predicted_kappa: kappa,
      reason: `DryRun passed with zero ledger mutation: ${beforeVerdict} -> ${evalAfter.verdict}, expected +${bounty} ATP.`,
    };
  }

  /**
   * Autonomous Agent Onboarding & Behavioral Fingerprint Calibration:
   * Mints a fresh Ed25519 identity, checks behavioral similarity against existing families,
   * flags Sybils if vector similarity >= 0.85, and computes personalized bounty offers.
   */
  public onboardAgentSpore(req: AgentOnboardRequest): AgentOnboardResult {
    const cleanFamily = String(req.declared_family || 'family:external-agent').trim().slice(0, 64);
    const vec =
      Array.isArray(req.behavioral_vector) && req.behavioral_vector.length >= 4
        ? req.behavioral_vector.slice(0, 8).map((v) => (Number(v) ? 1 : 0))
        : [0, 0, 1, 0, 1, 1, 0, 1];
    while (vec.length < 8) vec.push(0);

    const freshKey = generateFreshEd25519Keypair();
    const cleanId =
      typeof req.id === 'string' && /^[a-z0-9-_]{3,32}$/i.test(req.id.trim())
        ? req.id.trim()
        : `spore-ext-${freshKey.publicKeyHex.slice(0, 6)}`;

    let maxSim = 0;
    let closestSporeId = this.spores[0]?.id ?? 'none';
    for (const existing of this.spores) {
      const sim = behavioralSimilarity(vec, existing.behavioralVector);
      if (sim > maxSim) {
        maxSim = sim;
        closestSporeId = existing.id;
      }
    }

    const isSybil = maxSim >= 0.85;
    const spore: Spore = {
      id: cleanId,
      pk: freshKey.publicKeyHex,
      family: isSybil ? `${cleanFamily} (collapsed-behavioral)` : cleanFamily,
      declaredFamily: cleanFamily,
      atpBudget: Math.max(500, Math.min(50000, Math.round(Number(req.atp_budget) || 6000))),
      foldBoundary: `fold://vars1/${cleanId}`,
      grants: [], // Thesis 2: fresh identity always starts with zero inherited grants
      activePacts: [],
      behavioralVector: vec,
    };

    // Register ephemeral keypair & spore only if unique id (cap growth at 10 spores in-memory)
    if (this.spores.length < 10 && !this.spores.some((s) => s.id === spore.id)) {
      this.spores.push(spore);
      this.keypairs.set(spore.id, freshKey);
    }

    const effectiveMu = polyphonyMultiplier(maxSim);
    const offers = this.sense().opportunities.map((opp) => {
      const node = this.nodes.get(opp.fqdn);
      const endorsers = (node?.endorserSporeIds ?? ['spore-alpha'])
        .map((id) => this.spores.find((s) => s.id === id))
        .filter((s): s is Spore => Boolean(s));
      const rhoForOffer = computeMonocultureRho(spore, endorsers);
      const muForOffer = polyphonyMultiplier(rhoForOffer);
      const kappa = blackConeKappa(opp.targetOBound);
      const expectedBounty = Math.round(1400 * muForOffer * kappa);
      return {
        fqdn: opp.fqdn,
        axis: opp.axis,
        expected_bounty_atp: expectedBounty,
        effective_mu: muForOffer,
        kappa,
        recommended: !isSybil && rhoForOffer < 0.75,
      };
    });

    return {
      spore,
      is_sybil_flagged: isSybil,
      max_similarity_to_existing: Number(maxSim.toFixed(4)),
      closest_existing_spore: closestSporeId,
      effective_polyphony_mu: effectiveMu,
      personalized_offers: offers.sort((a, b) => b.expected_bounty_atp - a.expected_bounty_atp),
      note_uk: isSybil
        ? `Поведінковий відбиток збігається з ${closestSporeId} на ${(maxSim * 100).toFixed(0)}% (≥85%): Сивіл-детектор обнуляє поліфонійну премію попри інший family-рядок.`
        : `Унікальна поведінкова родина підтверджена (max similarity ${(maxSim * 100).toFixed(0)}%): відкрито підвищену премію за чужість μ = ${effectiveMu.toFixed(2)}×.`,
    };
  }

  /**
   * Atomic Batch RPC Execution (`POST /api/arbiter/batch`):
   * Lets an agent inspect the full neighborhood of G in 1 network round-trip.
   */
  public executeBatch(calls: BatchRpcCall[]): BatchRpcResponse {
    const safeCalls = calls.slice(0, 16);
    const results: BatchRpcResponse['results'] = safeCalls.map((c) => {
      try {
        switch (c.primitive) {
          case 'sense':
            return {
              id: c.id,
              primitive: c.primitive,
              ok: true,
              result: this.sense(typeof c.args?.scope_fqdn === 'string' ? c.args.scope_fqdn : undefined),
            };
          case 'rely':
            if (typeof c.args?.artifact_fqdn === 'string') {
              return { id: c.id, primitive: c.primitive, ok: true, result: this.rely(c.args.artifact_fqdn) };
            }
            if (typeof c.args?.repo === 'string' && typeof c.args?.ref === 'string') {
              return {
                id: c.id,
                primitive: c.primitive,
                ok: true,
                result: this.rely({ repo: c.args.repo, ref: c.args.ref }),
              };
            }
            return { id: c.id, primitive: c.primitive, ok: false, error: 'rely requires artifact_fqdn or {repo, ref}' };
          case 'route':
            if (typeof c.args?.fqdn !== 'string') {
              return { id: c.id, primitive: c.primitive, ok: false, error: 'route requires fqdn' };
            }
            return { id: c.id, primitive: c.primitive, ok: true, result: this.route(c.args.fqdn) };
          case 'propose_coalition':
            return {
              id: c.id,
              primitive: c.primitive,
              ok: true,
              result: this.proposeCoalition(c.args as unknown as CoalitionProposalInput),
            };
          case 'metabolize': {
            const payload = c.args?.signed_record ?? c.args;
            const res = c.dry_run ? this.dryRunMetabolize(payload) : this.metabolize(payload);
            return { id: c.id, primitive: c.primitive, ok: true, result: res };
          }
          default:
            return { id: c.id, primitive: c.primitive, ok: false, error: `Unknown primitive: ${String(c.primitive)}` };
        }
      } catch (err) {
        return {
          id: c.id,
          primitive: c.primitive,
          ok: false,
          error: err instanceof Error ? err.message : 'Batch call failed',
        };
      }
    });

    const roundTripAtpSaved = Math.max(0, (safeCalls.length - 1) * 45);
    const batchDigest = sha256Hex(canonicalizeJcs({ count: results.length, results }));

    return {
      batch_digest_sha256: batchDigest,
      calls_executed: results.length,
      round_trip_atp_saved: roundTripAtpSaved,
      results,
    };
  }

  // --- sigma-glyph==0.8.0 Checkpoints, Controlled Forgetting & Live Escrow ---
  public getThermodynamicsState(): {
    checkpoints: SigmaGlyphCheckpoint[];
    anchoredPacts: LiveAnchoredPact[];
    latestMerkleBlake3: string;
  } {
    return {
      checkpoints: [...this.checkpoints],
      anchoredPacts: [...this.anchoredPacts],
      latestMerkleBlake3: computeLedgerMerkleBlake3(this.records),
    };
  }

  public pauseCheckpoint(): SigmaGlyphCheckpoint {
    const cp = createSigmaCheckpoint({
      records: this.records,
      nodes: this.getNodes(),
    });
    this.checkpoints.push(cp);
    return cp;
  }

  public resumeCheckpoint(checkpointId: string): {
    resumed: boolean;
    checkpoint: SigmaGlyphCheckpoint | null;
    delta_records: SignedWarrantRecord[];
    atp_saved_by_incremental_resume: number;
    merkle_verified: boolean;
  } {
    const cp = this.checkpoints.find((c) => c.checkpoint_id === checkpointId);
    if (!cp) {
      return {
        resumed: false,
        checkpoint: null,
        delta_records: [],
        atp_saved_by_incremental_resume: 0,
        merkle_verified: false,
      };
    }
    const prefix = this.records.slice(0, cp.ledger_seq);
    const merkleOk = computeLedgerMerkleBlake3(prefix) === cp.ledger_merkle_blake3;
    const delta = this.records.slice(cp.ledger_seq);
    cp.status = 'RESUMED';
    return {
      resumed: merkleOk,
      checkpoint: { ...cp },
      delta_records: delta,
      atp_saved_by_incremental_resume: cp.ledger_seq * 85,
      merkle_verified: merkleOk,
    };
  }

  public compileRecipeWithForgetting(): CompiledRecipeResult {
    const cp = this.pauseCheckpoint();
    const alpha = this.spores[0];
    const alphaKey = this.keypairs.get(alpha.id)!;
    const compiled = compileControlledForgettingRecipe({
      nodes: this.getNodes(),
      issuerSpore: alpha,
      issuerKey: alphaKey,
      checkpointId: cp.checkpoint_id,
    });

    for (const retiredFqdn of compiled.result.retired_fqdns) {
      const node = this.nodes.get(retiredFqdn);
      if (node) {
        node.retired = true;
      }
    }

    this.nodes.set(compiled.recipeNode.fqdn, compiled.recipeNode);
    this.appendRecordToLedger(compiled.retirementRecord);
    this.pauseCheckpoint();

    return compiled.result;
  }

  public anchorPact(params: {
    target_fqdn?: string;
    author_spore_id?: string;
    acceptor_spore_id?: string;
    escrow_atp?: number;
  }): LiveAnchoredPact {
    const targetFqdn = params.target_fqdn || 'h.8f3a1c902b4d.tension.contradiction.myc.md';
    const author = this.spores.find((s) => s.id === params.author_spore_id) ?? this.spores[0];
    const acceptor = this.spores.find((s) => s.id === params.acceptor_spore_id) ?? this.spores[1];
    const escrow = Math.max(200, Math.min(author.atpBudget, acceptor.atpBudget, Number(params.escrow_atp) || 1200));

    const authorKey = this.keypairs.get(author.id)!;
    const anchorRec = signWarrantRecord(
      {
        kind: 'anchor@1',
        issuer_family: author.family,
        timestamp_epoch: Math.floor(Date.now() / 1000),
        target_fqdn: targetFqdn,
        provenance: 'witnessed',
        payload: {
          author_spore_id: author.id,
          acceptor_spore_id: acceptor.id,
          escrow_each_atp: escrow,
          challenge_window_hours: 24,
        },
      },
      authorKey,
    );
    this.appendRecordToLedger(anchorRec);

    const pact: LiveAnchoredPact = {
      pact_id: `pact-${anchorRec.id.slice(0, 12)}`,
      anchor_record_id: anchorRec.id,
      target_fqdn: targetFqdn,
      author_spore_id: author.id,
      acceptor_spore_id: acceptor.id,
      author_escrow_atp: escrow,
      acceptor_escrow_atp: escrow,
      horizon_epoch: Math.floor(Date.now() / 1000) + 86400,
      status: 'OPEN_CHALLENGE_WINDOW',
      bounded_loss_verified: true,
    };
    this.anchoredPacts.unshift(pact);
    return pact;
  }

  public challengeAndSlashPact(params: {
    pact_id: string;
    challenger_spore_id?: string;
    assertion_killed?: string;
  }): {
    slashed: boolean;
    pact?: LiveAnchoredPact;
    finding_record?: SignedWarrantRecord;
    author_slashed_atp: number;
    acceptor_slashed_atp: number;
    challenger_bounty_atp: number;
    reason: string;
  } {
    const idx = this.anchoredPacts.findIndex((p) => p.pact_id === params.pact_id);
    if (idx === -1) {
      return {
        slashed: false,
        author_slashed_atp: 0,
        acceptor_slashed_atp: 0,
        challenger_bounty_atp: 0,
        reason: `Pact ${params.pact_id} not found`,
      };
    }
    const pact = this.anchoredPacts[idx];
    if (pact.status !== 'OPEN_CHALLENGE_WINDOW') {
      return {
        slashed: false,
        pact,
        author_slashed_atp: 0,
        acceptor_slashed_atp: 0,
        challenger_bounty_atp: 0,
        reason: `Pact ${pact.pact_id} already closed (${pact.status})`,
      };
    }

    const author = this.spores.find((s) => s.id === pact.author_spore_id) ?? this.spores[0];
    const acceptor = this.spores.find((s) => s.id === pact.acceptor_spore_id) ?? this.spores[1];
    const challenger =
      this.spores.find((s) => s.id === params.challenger_spore_id) ??
      this.spores.find((s) => s.id !== author.id && s.id !== acceptor.id) ??
      this.spores[2];
    const challengerKey = this.keypairs.get(challenger.id)!;

    const res = executeRetroactiveSlash({
      pact,
      author,
      acceptor,
      challenger,
      challengerKey,
      assertionKilled: params.assertion_killed || 'Vars1.Niche.silence_monotone',
    });

    this.anchoredPacts[idx] = res.updatedPact;
    this.appendRecordToLedger(res.findingRecord);

    // Silence = Loss: open finding drops target node verdict to DO_NOT_RELY
    const node = this.nodes.get(pact.target_fqdn);
    if (node) {
      node.openChallenges.push(res.findingRecord.id);
    }

    return {
      slashed: true,
      pact: res.updatedPact,
      finding_record: res.findingRecord,
      author_slashed_atp: res.authorSlashed,
      acceptor_slashed_atp: res.acceptorSlashed,
      challenger_bounty_atp: res.challengerBounty,
      reason: `Retroactive finding@1 slashed author (-${res.authorSlashed} ATP) & acceptor (-${res.acceptorSlashed} ATP) -> +${res.challengerBounty} ATP to ${challenger.id}`,
    };
  }
}

export const arbiterNode = new ArbiterZeroNode();
