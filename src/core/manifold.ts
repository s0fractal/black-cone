import {
  type ArtifactNode,
  type CoalitionProposalInput,
  type CoalitionProposalResult,
  type ProvenanceLevel,
  RelianceVerdict,
  type Spore,
  TENSION_AXES,
  type TensionVector,
  type UtilityBreakdown,
  VERDICT_ORDER,
} from './types.ts';

export const ALPHA_POLYPHONY = 1.75;
export const BETA_BLACK_CONE = 1.2;

export const TENSION_WEIGHTS: TensionVector = {
  FRAGILITY: 1.4,
  INCOMPLETENESS: 1.15,
  CONTRADICTION: 1.85,
  UNREALIZED_POSSIBILITY: 0.75,
  MONOCULTURE: 1.5,
};

export function verdictRank(v: RelianceVerdict): number {
  return VERDICT_ORDER.indexOf(v);
}

export function verdictMeet(a: RelianceVerdict, b: RelianceVerdict): RelianceVerdict {
  return verdictRank(a) <= verdictRank(b) ? a : b;
}

/**
 * Behavioral fingerprinting similarity ρ_fam ∈ [0, 1] between a candidate spore
 * and existing endorsers. Ignores self-declared family strings when behavioral
 * pass/fail vectors on hidden mutants match (Sybil defense).
 */
export function behavioralSimilarity(vecA: number[], vecB: number[]): number {
  const len = Math.min(vecA.length, vecB.length);
  if (len === 0) return 1.0;
  let matches = 0;
  for (let i = 0; i < len; i++) {
    if (vecA[i] === vecB[i]) matches++;
  }
  return matches / len;
}

export function computeMonocultureRho(candidate: Spore, endorsers: Spore[]): number {
  if (endorsers.length === 0) return 0.0;
  let maxSim = 0;
  for (const e of endorsers) {
    const behSim = behavioralSimilarity(candidate.behavioralVector, e.behavioralVector);
    const labelSame = candidate.family === e.family ? 1.0 : 0.0;
    // Fail-closed: high behavioral correlation collapses diversity even if labels differ!
    const effectiveSim = Math.max(behSim, labelSame * 0.9);
    if (effectiveSim > maxSim) maxSim = effectiveSim;
  }
  return Number(Math.min(1, Math.max(0, maxSim)).toFixed(4));
}

/**
 * Count truly distinct behavioral families among a set of endorsers (cluster threshold >= 0.85).
 */
export function countEffectiveFamilies(endorsers: Spore[]): number {
  if (endorsers.length === 0) return 0;
  const representatives: Spore[] = [];
  for (const spore of endorsers) {
    const isDuplicate = representatives.some(
      (rep) =>
        behavioralSimilarity(rep.behavioralVector, spore.behavioralVector) >= 0.85 ||
        rep.family === spore.family,
    );
    if (!isDuplicate) {
      representatives.push(spore);
    }
  }
  return representatives.length;
}

/**
 * Anti-monoculture premium: μ(s_a, G, x) = 1 + α · (1 - ρ_fam)
 */
export function polyphonyMultiplier(rhoFam: number, alpha = ALPHA_POLYPHONY): number {
  const clamped = Math.min(1, Math.max(0, rhoFam));
  return Number((1 + alpha * (1 - clamped)).toFixed(4));
}

/**
 * Black-Cone verification compression factor (Manifesto Thesis 7):
 * κ(ô) = 1 / (1 + β · ô)
 */
export function blackConeKappa(oBound: number, beta = BETA_BLACK_CONE): number {
  const safeO = Math.max(0, oBound);
  return Number((1 / (1 + beta * safeO)).toFixed(4));
}

/**
 * Constructive Reliance Lattice L evaluation obeying:
 * - Silence = Loss (missing witnesses, silent_gaps, open_challenges strictly lower verdict)
 * - Fail-closed Warrant 3 gate: --min-provenance replayed --min-families 2
 */
export function evaluateRelianceLattice(params: {
  baseVerdict: RelianceVerdict;
  provenance: ProvenanceLevel;
  effectiveFamilies: number;
  openChallenges: string[];
  silentGaps: string[];
  retired?: boolean;
}): {
  verdict: RelianceVerdict;
  gatePassed: boolean;
  gateReason: string;
} {
  if (params.openChallenges.length > 0) {
    return {
      verdict: RelianceVerdict.DO_NOT_RELY,
      gatePassed: false,
      gateReason: `Open finding@1 challenges (${params.openChallenges.length}) force DO_NOT_RELY (Silence = Loss).`,
    };
  }

  if (params.silentGaps.length > 0) {
    return {
      verdict: verdictMeet(params.baseVerdict, RelianceVerdict.WAITING),
      gatePassed: false,
      gateReason: `Silent gaps (${params.silentGaps.length}) cap verdict at WAITING.`,
    };
  }

  if (params.retired) {
    return {
      verdict: verdictMeet(params.baseVerdict, RelianceVerdict.SUPERSEDED),
      gatePassed: false,
      gateReason: 'Artifact retired via Controlled Forgetting (retirement@1) -> SUPERSEDED.',
    };
  }

  const provenanceOk = params.provenance === 'replayed';
  const familiesOk = params.effectiveFamilies >= 2;

  if (!provenanceOk || !familiesOk) {
    const reasons: string[] = [];
    if (!provenanceOk) reasons.push(`provenance=${params.provenance} (< replayed)`);
    if (!familiesOk) reasons.push(`effective_families=${params.effectiveFamilies} (< 2)`);
    return {
      verdict: verdictMeet(params.baseVerdict, RelianceVerdict.RELY_ON_RECORDS),
      gatePassed: false,
      gateReason: `Fail-closed gate blocked RELY: ${reasons.join(', ')}.`,
    };
  }

  return {
    verdict: params.baseVerdict,
    gatePassed: true,
    gateReason: 'Passed warrant envelope --min-provenance replayed --min-families 2.',
  };
}

/**
 * Steward / pr/owner transition guard (Theorem 2: steward_cannot_elevate).
 * Enforces rely(s') <= rely(s). Throws an AssertionError if elevation is attempted.
 */
export class InvariantAssertionError extends Error {
  public readonly assertionName: string;
  constructor(assertionName: string, message: string) {
    super(`[ASSERT:${assertionName}] ${message}`);
    this.name = 'InvariantAssertionError';
    this.assertionName = assertionName;
  }
}

export function assertNoElevation(
  actorRole: 'steward' | 'pr/owner' | 'arbiter-0',
  before: RelianceVerdict,
  after: RelianceVerdict,
): void {
  if (verdictRank(after) > verdictRank(before)) {
    throw new InvariantAssertionError(
      'steward_cannot_elevate',
      `Role ${actorRole} attempted forbidden lattice elevation: ${before} -> ${after}`,
    );
  }
}

export function assertSilenceMonotone(
  before: RelianceVerdict,
  after: RelianceVerdict,
  addedGapsOrFindings: number,
): void {
  if (addedGapsOrFindings > 0 && verdictRank(after) > verdictRank(before)) {
    throw new InvariantAssertionError(
      'silence_monotone',
      `Adding ${addedGapsOrFindings} gap/finding elevated verdict: ${before} -> ${after}`,
    );
  }
}

export function assertBoundedLoss(budgetBefore: number, escrowLocked: number, slashApplied: number): number {
  if (escrowLocked > budgetBefore) {
    throw new InvariantAssertionError(
      'pact_solvency',
      `Escrow ${escrowLocked} exceeds spore ATP budget ${budgetBefore}`,
    );
  }
  if (slashApplied > escrowLocked) {
    throw new InvariantAssertionError(
      'pact_bounded_loss',
      `Slash ${slashApplied} breached fold confinement bound escrow=${escrowLocked}`,
    );
  }
  return budgetBefore - slashApplied;
}

/**
 * Computes agent utility functional U_a(G, t) and verifies the attraction meta-equation:
 * E[ATP_saved + Reward_counterexample | inside 𝒱] > E[ATP_rederive + Risk_hallucination | outside]
 */
export function computeAgentUtility(params: {
  spore: Spore;
  dependencies: Array<{ node: ArtifactNode; verdict: RelianceVerdict }>;
  resolvedDeltas: Array<{ deltaTension: TensionVector; rhoFam: number; oBound: number }>;
  escrowSlashed: number;
  silentLoss: number;
}): UtilityBreakdown {
  let cachedTruthSavings = 0;
  let outsideExpectedCost = 0;

  for (const dep of params.dependencies) {
    outsideExpectedCost += dep.node.rederiveAtp + Math.round(dep.node.oBound * 650);
    if (dep.verdict === RelianceVerdict.RELY) {
      cachedTruthSavings += Math.max(0, dep.node.rederiveAtp - dep.node.verifyAtp);
    }
  }

  let gradientPolyphonyGain = 0;
  for (const delta of params.resolvedDeltas) {
    let innerProduct = 0;
    for (const axis of TENSION_AXES) {
      innerProduct += TENSION_WEIGHTS[axis] * Math.max(0, -delta.deltaTension[axis]);
    }
    const mu = polyphonyMultiplier(delta.rhoFam);
    const kappa = blackConeKappa(delta.oBound);
    gradientPolyphonyGain += innerProduct * mu * kappa * 1000;
  }

  const netUtility = Number(
    (cachedTruthSavings + gradientPolyphonyGain - params.escrowSlashed - params.silentLoss).toFixed(2),
  );

  return {
    sporeId: params.spore.id,
    family: params.spore.family,
    cachedTruthSavings: Math.round(cachedTruthSavings),
    gradientPolyphonyGain: Math.round(gradientPolyphonyGain),
    escrowSlashed: Math.round(params.escrowSlashed),
    silentLoss: Math.round(params.silentLoss),
    netUtility,
    stayInsideManifold: netUtility > 0 && cachedTruthSavings + gradientPolyphonyGain > params.escrowSlashed,
    outsideExpectedCost: Math.round(outsideExpectedCost),
  };
}

/**
 * Axiom 3 (Coalition Core Stability / Power.lean + Cut.lean):
 * Coalition C ⊆ S is Core-viable iff no non-empty proper subcoalition C' ⊂ C
 * achieves a strictly higher guaranteed viability vector upon exit.
 */
export function evaluateCoalitionProposal(
  input: CoalitionProposalInput,
  spores: Spore[],
  pactHash: string,
): CoalitionProposalResult {
  const members = input.spore_ids
    .map((id) => spores.find((s) => s.id === id))
    .filter((s): s is Spore => Boolean(s));

  const solvencyErrors: string[] = [];
  const worstCaseLoss: Record<string, number> = {};

  for (const m of members) {
    const escrow = input.escrow_map[m.id] ?? 0;
    worstCaseLoss[m.id] = escrow;
    if (escrow <= 0) {
      solvencyErrors.push(`Spore ${m.id} must lock positive escrow > 0`);
    } else if (escrow > m.atpBudget) {
      solvencyErrors.push(`Spore ${m.id} escrow (${escrow}) exceeds ATP budget (${m.atpBudget})`);
    }
  }

  if (members.length < 2) {
    solvencyErrors.push('Coalition requires at least 2 distinct spores');
  }

  const effectiveFamilies = countEffectiveFamilies(members);
  const totalEscrow = members.reduce((acc, m) => acc + (input.escrow_map[m.id] ?? 0), 0);

  // Characteristic value function v(C) rewarding polyphony + escrow synergy + black-cone compression
  const characteristicValue = (sub: Spore[]): number => {
    const fams = countEffectiveFamilies(sub);
    const subEscrow = sub.reduce((acc, m) => acc + (input.escrow_map[m.id] ?? 0), 0);
    const polyBonus = fams >= 2 ? 1 + 0.55 * (fams - 1) : 0.45;
    const coneFactor = blackConeKappa(input.claim_spec.target_o_bound);
    return Number((subEscrow * polyBonus * coneFactor).toFixed(2));
  };

  const grandValue = characteristicValue(members);
  const shareByMember: Record<string, number> = {};
  for (const m of members) {
    const w = totalEscrow > 0 ? (input.escrow_map[m.id] ?? 0) / totalEscrow : 1 / Math.max(1, members.length);
    shareByMember[m.id] = Number((grandValue * w).toFixed(2));
  }

  // Check all non-empty proper subsets C' ⊂ C (capped safely for small coalitions)
  const blockingSubcoalitions: CoalitionProposalResult['blocking_subcoalitions'] = [];
  const n = Math.min(members.length, 6);
  for (let mask = 1; mask < (1 << n) - 1; mask++) {
    const sub: Spore[] = [];
    for (let i = 0; i < n; i++) {
      if ((mask & (1 << i)) !== 0) sub.push(members[i]);
    }
    const standalone = characteristicValue(sub);
    const inGrand = Number(
      sub.reduce((acc, m) => acc + (shareByMember[m.id] ?? 0), 0).toFixed(2),
    );
    if (standalone > inGrand + 0.01) {
      blockingSubcoalitions.push({
        members: sub.map((s) => s.id),
        standalone_viability: standalone,
        coalition_viability: inGrand,
      });
    }
  }

  const solvent = solvencyErrors.length === 0;
  const coreViable = solvent && effectiveFamilies >= 2 && blockingSubcoalitions.length === 0;

  return {
    pact_hash: pactHash,
    core_viable: coreViable,
    blocking_subcoalitions: blockingSubcoalitions,
    worst_case_loss: worstCaseLoss,
    solvent,
    solvency_errors: solvencyErrors,
    required_mutants:
      input.claim_spec.required_mutants.length > 0
        ? input.claim_spec.required_mutants
        : ['silent_gap_drop', 'fake_verdict_raise', 'crash_only_guard', 'fork_inherits_grant'],
    effective_polyphony: effectiveFamilies,
    horizon_t: input.horizon_t,
  };
}
