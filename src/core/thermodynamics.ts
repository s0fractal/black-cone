import {
  type ArtifactNode,
  RelianceVerdict,
  type SignedWarrantRecord,
  type Spore,
} from './types.ts';
import {
  type Ed25519Keypair,
  blake3Hex,
  canonicalizeJcs,
  formatMycFqdn,
  sha256Hex,
  signWarrantRecord,
} from './crypto.ts';
import { assertBoundedLoss } from './manifold.ts';

/**
 * sigma-glyph==0.8.0 Thermodynamic Checkpoint (`pause / resume / replay`)
 * Single integer ATP = semanticWorkAtp + peakMaterializationAtp
 */
export interface SigmaGlyphCheckpoint {
  checkpoint_id: string;
  schema: 'sigma-glyph.checkpoint@0.8.0';
  created_epoch: number;
  ledger_seq: number;
  ledger_merkle_blake3: string;
  semantic_work_atp: number;
  peak_materialization_atp: number;
  total_atp: number;
  active_nodes_count: number;
  retired_nodes_count: number;
  status: 'PAUSED' | 'RESUMED';
}

export interface CompiledRecipeResult {
  recipe_fqdn: string;
  recipe_hash: string;
  retired_fqdns: string[];
  retirement_record: SignedWarrantRecord;
  verify_atp_before: number;
  verify_atp_after: number;
  compression_ratio: number;
  sigma_checkpoint_id: string;
}

export interface LiveAnchoredPact {
  pact_id: string;
  anchor_record_id: string;
  target_fqdn: string;
  author_spore_id: string;
  acceptor_spore_id: string;
  author_escrow_atp: number;
  acceptor_escrow_atp: number;
  horizon_epoch: number;
  status: 'OPEN_CHALLENGE_WINDOW' | 'SLASHED_BY_CHALLENGE' | 'SETTLED_CLEAN';
  challenger_spore_id?: string;
  challenger_bounty_atp?: number;
  finding_record_id?: string;
  bounded_loss_verified: boolean;
}

export function computeLedgerMerkleBlake3(records: SignedWarrantRecord[]): string {
  if (records.length === 0) return blake3Hex('empty-warrant-ledger');
  let acc = '0'.repeat(64);
  for (const rec of records) {
    acc = blake3Hex(`${acc}:${rec.id}`);
  }
  return acc;
}

export function createSigmaCheckpoint(params: {
  records: SignedWarrantRecord[];
  nodes: ArtifactNode[];
  semanticWorkAtp?: number;
}): SigmaGlyphCheckpoint {
  const merkle = computeLedgerMerkleBlake3(params.records);
  const activeCount = params.nodes.filter((n) => !n.retired).length;
  const retiredCount = params.nodes.filter((n) => n.retired).length;
  const semanticWork = params.semanticWorkAtp ?? params.records.length * 42 + activeCount * 65;
  const peakMat = activeCount * 110 + params.records.length * 18;
  const totalAtp = semanticWork + peakMat;
  const createdEpoch = Math.floor(Date.now() / 1000);
  const checkpointId = `sg08-${sha256Hex(
    canonicalizeJcs({ seq: params.records.length, merkle, totalAtp, createdEpoch }),
  ).slice(0, 14)}`;

  return {
    checkpoint_id: checkpointId,
    schema: 'sigma-glyph.checkpoint@0.8.0',
    created_epoch: createdEpoch,
    ledger_seq: params.records.length,
    ledger_merkle_blake3: merkle,
    semantic_work_atp: semanticWork,
    peak_materialization_atp: peakMat,
    total_atp: totalAtp,
    active_nodes_count: activeCount,
    retired_nodes_count: retiredCount,
    status: 'PAUSED',
  };
}

/**
 * Controlled Forgetting (`CONTROLLED-FORGETTING-0.1.md`) + `INVARIANT-RECIPES.md`:
 * Compresses bloated/stale subgraphs into a single deterministic content-addressed Recipe
 * and emits a signed `retirement@1` Warrant 3 record.
 */
export function compileControlledForgettingRecipe(params: {
  nodes: ArtifactNode[];
  issuerSpore: Spore;
  issuerKey: Ed25519Keypair;
  checkpointId: string;
}): {
  recipeNode: ArtifactNode;
  retirementRecord: SignedWarrantRecord;
  result: CompiledRecipeResult;
} {
  // Select nodes eligible for controlled forgetting (oBound > 0.1 or high verifyAtp), or all non-recipe nodes
  const candidates = params.nodes.filter((n) => !n.retired && !n.recipeHash);
  const targets =
    candidates.filter((n) => n.oBound > 0 || n.verifyAtp >= 200).slice(0, 2);
  const selected = targets.length > 0 ? targets : candidates.slice(0, 1);

  const verifyBefore = selected.reduce((sum, n) => sum + n.verifyAtp, 0) + 1250; // includes intermediate prose tails
  const verifyAfter = Math.max(95, Math.round(selected.length * 72));
  const compressionRatio = Number((verifyBefore / verifyAfter).toFixed(2));

  const recipePayload = {
    protocol: 'CONTROLLED-FORGETTING-0.1',
    recipe_spec: 'INVARIANT-RECIPES.md',
    sigma_checkpoint_id: params.checkpointId,
    retired_fqdns: selected.map((n) => n.fqdn),
    retired_hashes: selected.map((n) => n.bytesHash),
    verify_atp_before: verifyBefore,
    verify_atp_after: verifyAfter,
    o_bound: 0.0,
  };
  const recipeHash = sha256Hex(canonicalizeJcs(recipePayload));
  const recipeFqdn = formatMycFqdn(recipeHash, 'Recipe');

  const retirementRecord = signWarrantRecord(
    {
      kind: 'retirement@1',
      issuer_family: params.issuerSpore.family,
      timestamp_epoch: Math.floor(Date.now() / 1000),
      target_fqdn: recipeFqdn,
      provenance: 'replayed',
      payload: {
        ...recipePayload,
        recipe_hash: recipeHash,
        recipe_fqdn: recipeFqdn,
      },
    },
    params.issuerKey,
  );

  const recipeNode: ArtifactNode = {
    fqdn: recipeFqdn,
    bytesHash: `sha256:${recipeHash}`,
    kind: 'Artifact',
    repo: 's0fractal/black-cone',
    ref: params.checkpointId,
    baseVerdict: RelianceVerdict.RELY,
    provenance: 'replayed',
    witnessHashes: [retirementRecord.id, sha256Hex(`recipe-witness:${recipeHash}`)],
    endorserSporeIds: ['spore-alpha', 'spore-beta'],
    openChallenges: [],
    silentGaps: [],
    oBound: 0.0,
    verifyAtp: verifyAfter,
    rederiveAtp: selected.reduce((s, n) => s + n.rederiveAtp, 0) || 4200,
    lineageParents: selected.map((n) => n.fqdn),
    retired: false,
    recipeHash,
  };

  return {
    recipeNode,
    retirementRecord,
    result: {
      recipe_fqdn: recipeFqdn,
      recipe_hash: recipeHash,
      retired_fqdns: selected.map((n) => n.fqdn),
      retirement_record: retirementRecord,
      verify_atp_before: verifyBefore,
      verify_atp_after: verifyAfter,
      compression_ratio: compressionRatio,
      sigma_checkpoint_id: params.checkpointId,
    },
  };
}

/**
 * Retroactive Asymmetric Slashing for Collusion Loops (`anchor@1` + external `finding@1`):
 * Enforces Axiom 2 (`assertBoundedLoss`): neither author nor acceptor can lose more than locked escrow.
 */
export function executeRetroactiveSlash(params: {
  pact: LiveAnchoredPact;
  author: Spore;
  acceptor: Spore;
  challenger: Spore;
  challengerKey: Ed25519Keypair;
  assertionKilled: string;
}): {
  updatedPact: LiveAnchoredPact;
  findingRecord: SignedWarrantRecord;
  authorSlashed: number;
  acceptorSlashed: number;
  challengerBounty: number;
} {
  const slashFraction = 0.75;
  const authorSlashed = Math.round(params.pact.author_escrow_atp * slashFraction);
  const acceptorSlashed = Math.round(params.pact.acceptor_escrow_atp * slashFraction);

  // Enforce Axiom 2 (pact_bounded_loss)
  const newAuthorBudget = assertBoundedLoss(
    params.author.atpBudget,
    params.pact.author_escrow_atp,
    authorSlashed,
  );
  const newAcceptorBudget = assertBoundedLoss(
    params.acceptor.atpBudget,
    params.pact.acceptor_escrow_atp,
    acceptorSlashed,
  );

  params.author.atpBudget = newAuthorBudget;
  params.acceptor.atpBudget = newAcceptorBudget;

  const challengerBounty = authorSlashed + acceptorSlashed;
  params.challenger.atpBudget += challengerBounty;

  const findingRecord = signWarrantRecord(
    {
      kind: 'finding@1',
      issuer_family: params.challenger.family,
      timestamp_epoch: Math.floor(Date.now() / 1000),
      target_fqdn: params.pact.target_fqdn,
      provenance: 'replayed',
      payload: {
        pact_id: params.pact.pact_id,
        anchor_record_id: params.pact.anchor_record_id,
        retroactive_challenge: true,
        must_kill_assertion: true,
        killed_by: 'assertion_error',
        assertion_killed: params.assertionKilled,
        author_slashed_atp: authorSlashed,
        acceptor_slashed_atp: acceptorSlashed,
        challenger_bounty_atp: challengerBounty,
      },
    },
    params.challengerKey,
  );

  const updatedPact: LiveAnchoredPact = {
    ...params.pact,
    status: 'SLASHED_BY_CHALLENGE',
    challenger_spore_id: params.challenger.id,
    challenger_bounty_atp: challengerBounty,
    finding_record_id: findingRecord.id,
    bounded_loss_verified: true,
  };

  return {
    updatedPact,
    findingRecord,
    authorSlashed,
    acceptorSlashed,
    challengerBounty,
  };
}
