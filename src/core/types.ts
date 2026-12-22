export const RelianceVerdict = {
  DO_NOT_RELY: 'DO_NOT_RELY',
  WAITING: 'WAITING',
  NOT_DONE: 'NOT_DONE',
  SUPERSEDED: 'SUPERSEDED',
  RELY_ON_RECORDS: 'RELY_ON_RECORDS',
  RELY: 'RELY',
} as const;

export type RelianceVerdict = (typeof RelianceVerdict)[keyof typeof RelianceVerdict];

export const VERDICT_ORDER: readonly RelianceVerdict[] = [
  RelianceVerdict.DO_NOT_RELY,
  RelianceVerdict.WAITING,
  RelianceVerdict.NOT_DONE,
  RelianceVerdict.SUPERSEDED,
  RelianceVerdict.RELY_ON_RECORDS,
  RelianceVerdict.RELY,
];

export type TensionAxis =
  | 'FRAGILITY'
  | 'INCOMPLETENESS'
  | 'CONTRADICTION'
  | 'UNREALIZED_POSSIBILITY'
  | 'MONOCULTURE';

export const TENSION_AXES: readonly TensionAxis[] = [
  'FRAGILITY',
  'INCOMPLETENESS',
  'CONTRADICTION',
  'UNREALIZED_POSSIBILITY',
  'MONOCULTURE',
];

export type TensionVector = Record<TensionAxis, number>;

export type ProvenanceLevel = 'unverified' | 'claimed' | 'witnessed' | 'replayed';

export type WarrantRecordKind =
  | 'claim@1'
  | 'finding@1'
  | 'anchor@1'
  | 'grant@1'
  | 'pact@1'
  | 'mutant_kill@1'
  | 'retirement@1';

export interface Spore {
  id: string;
  pk: string; // hex-encoded Ed25519 public key (32 bytes raw)
  family: string;
  declaredFamily: string;
  atpBudget: number;
  foldBoundary: string;
  grants: string[];
  activePacts: string[];
  behavioralVector: number[]; // hidden mutant pass(1)/fail(0) signature
  forkedFrom?: string;
}

export interface SignedWarrantRecord {
  id: string; // sha256 hex of JCS payload
  kind: WarrantRecordKind;
  issuer_pk: string;
  issuer_family: string;
  timestamp_epoch: number;
  target_fqdn: string;
  provenance: ProvenanceLevel;
  payload: Record<string, unknown>;
  sig_prefix: 'warrant-sig-v3:';
  sig_ed25519: string;
}

export interface RequiredEvidenceSpec {
  type: 'finding@1' | 'mutant_kill@1' | 'arith_proof@1';
  must_kill_assertion: boolean;
  reject_crash_only: boolean;
  max_verify_atp: number;
}

export interface NicheWireEnvelope {
  proto: 'niche-wire@1';
  op: 'gradient_offer' | 'challenge_response' | 'pact_proposal' | 'metabolize_receipt';
  fqdn: string;
  target_commit: string;
  tension_axis: TensionAxis;
  current_verdict: RelianceVerdict;
  monoculture_rho: number;
  min_families: number;
  current_o_bound: number;
  target_o_bound: number;
  bounty_atp: number;
  required_evidence: RequiredEvidenceSpec;
  escrow_horizon_epoch: number;
  issuer_pk: string;
  sig_ed25519: string;
}

export interface GradientOpportunity {
  id: string;
  fqdn: string;
  axis: TensionAxis;
  sourceOperator: 'minds_chain.py tensions' | 'minds_chain.py next' | 'minds_chain.py power' | 'minds_chain.py lag';
  deltaTension: number;
  monocultureRho: number;
  polyphonyMultiplier: number;
  currentOBound: number;
  targetOBound: number;
  kappaFactor: number;
  estAtp: number;
  score: number; // (Δτ · μ · κ / est_ATP)
  bountyAtp: number;
  targetCommit: string;
  currentVerdict: RelianceVerdict;
  envelope: NicheWireEnvelope;
}

export interface ArtifactNode {
  fqdn: string;
  bytesHash: string;
  kind: 'Artifact' | 'NamingProof' | 'ProposalResolution' | 'tension';
  repo: string;
  ref: string;
  baseVerdict: RelianceVerdict;
  provenance: ProvenanceLevel;
  witnessHashes: string[];
  endorserSporeIds: string[];
  openChallenges: string[];
  silentGaps: string[];
  oBound: number;
  verifyAtp: number;
  rederiveAtp: number;
  lineageParents: string[];
  retired?: boolean;
  recipeHash?: string;
}

export interface ArbiterSenseResult {
  scope_fqdn: string;
  tensions: TensionVector;
  total_tension_norm: number;
  opportunities: GradientOpportunity[];
  minds_operators: {
    tensions_count: number;
    lag_epochs: number;
    settled_pivot_margin: number;
    core_cut_index: number;
  };
}

export interface ArbiterRelyResult {
  target: string;
  verdict: RelianceVerdict;
  witness_hashes: string[];
  envelope_provenance: ProvenanceLevel;
  families_count: number;
  effective_families: number;
  monoculture_rho: number;
  open_challenges: string[];
  silent_gaps: string[];
  o_bound: number;
  kappa: number;
  fail_closed_gate: {
    min_provenance: 'replayed';
    min_families: 2;
    passed: boolean;
    reason: string;
  };
  atp_savings: {
    verify_atp: number;
    rederive_atp: number;
    net_saved_if_rely: number;
  };
}

export interface ArbiterRouteResult {
  status: 'RESOLVED' | 'UNRESOLVED_REFERENCE';
  fqdn: string;
  bytes_hash?: string;
  descriptors?: {
    protocol: 'myc.fed/0';
    kind: string;
    repo: string;
    ref: string;
    retired: boolean;
    recipe_hash?: string;
  };
  lineage_dag?: Array<{ fqdn: string; bytes_hash: string; verdict: RelianceVerdict }>;
  error?: string;
}

export interface CoalitionProposalInput {
  spore_ids: string[];
  claim_spec: {
    target_fqdn: string;
    target_o_bound: number;
    required_mutants: string[];
  };
  escrow_map: Record<string, number>;
  horizon_t: number;
}

export interface CoalitionProposalResult {
  pact_hash: string;
  core_viable: boolean;
  blocking_subcoalitions: Array<{
    members: string[];
    standalone_viability: number;
    coalition_viability: number;
  }>;
  worst_case_loss: Record<string, number>;
  solvent: boolean;
  solvency_errors: string[];
  required_mutants: string[];
  effective_polyphony: number;
  horizon_t: number;
}

export interface MetabolizeResult {
  accepted: boolean;
  record_id: string;
  signature_valid: boolean;
  prose_rejected: boolean;
  previous_verdict: RelianceVerdict;
  new_verdict: RelianceVerdict;
  new_verdict_delta: number;
  atp_bounty_proof: {
    recipient_pk: string;
    bounty_atp: number;
    polyphony_mu: number;
    black_cone_kappa: number;
    proof_hash: string;
  };
  updated_tensions: TensionVector;
  delta_o: number;
  reason: string;
}

export interface UtilityBreakdown {
  sporeId: string;
  family: string;
  cachedTruthSavings: number;
  gradientPolyphonyGain: number;
  escrowSlashed: number;
  silentLoss: number;
  netUtility: number;
  stayInsideManifold: boolean;
  outsideExpectedCost: number;
}

export type MutantKillStatus = 'KILLED_BY_ASSERT' | 'REJECTED_CRASH_ONLY' | 'SURVIVED';

export interface MutantAuditResult {
  id: string;
  name: string;
  invariantUk: string;
  category: 'core_guard' | 'sybil_attack' | 'collusion_attack' | 'graph_bloat';
  status: MutantKillStatus;
  assertionName: string;
  observedFailure: string;
  exitKind: 'assertion_error' | 'uncaught_crash' | 'none';
  passedLaw: boolean;
  evidenceHash: string;
}

export interface AttackSimulationResult {
  id: 'fake_diversity_sybil' | 'collusion_loop' | 'graph_bloat';
  title: string;
  summaryUk: string;
  attackPassed: boolean; // false means defense held!
  defenseVerified: boolean;
  metrics: Record<string, string | number | boolean>;
  trace: string[];
  counterMutant: MutantAuditResult;
}

export interface GoldenVectorReport {
  fed0: {
    valid: boolean;
    protocol: 'myc.fed/0';
    vectorId: string;
    digestSha256: string;
    jcsCanonicalLength: number;
    signatureVerified: boolean;
  };
  warrantVerify: {
    valid: boolean;
    sigPrefix: 'warrant-sig-v3:';
    recordsChecked: number;
    allSignaturesValid: boolean;
    failClosedGateEnforced: boolean;
  };
}

export interface InterdictAuditEntry {
  seq: number;
  timestamp_epoch: number;
  event_type: 'XDP_PASS' | 'XDP_DROP_TTL' | 'TRIDENT_TRAP' | 'OPERATOR_SIGNAL_REJECTED';
  src_ip: string;
  dst_ip: string;
  ttl_remaining: number;
  prev_blake3: string;
  entry_blake3: string;
  policy_note: string;
}

export interface InterdictAuditReport {
  chainValid: boolean;
  entriesVerified: number;
  tornWriteDetected: boolean;
  tornWriteRecoveredBytes: number;
  tridentTrapsCount: number;
  neverBlockPolicy: {
    operatorAddress: string;
    remoteBlockAttempts: number;
    rejectedAttempts: number;
    enforced: boolean;
    lastVerdict: string;
  };
  entries: InterdictAuditEntry[];
}

export interface E2EPactStep {
  step: number;
  actor: string;
  family: string;
  primitive: string;
  oBound: number;
  verdict: RelianceVerdict;
  atpDelta: number;
  receiptHash: string;
  summaryUk: string;
  wireSample: Record<string, unknown>;
}

export interface E2EPactTrace {
  pactHash: string;
  completedWithoutHuman: boolean;
  initialOBound: number;
  finalOBound: number;
  familiesInvolved: string[];
  coreViable: boolean;
  totalBountySettledAtp: number;
  steps: E2EPactStep[];
}

export interface DepsLockDependency {
  id: string;
  repo: string;
  commit: string;
  version?: string;
  protocol?: string;
  frozen?: boolean;
  optional_adapter?: boolean;
  toolchain: string;
  role: string;
  artifacts: Array<{ path: string; sha256: string }>;
}

export interface DepsLockManifest {
  schema: string;
  repo: string;
  submodules: boolean;
  policy: string;
  deployment_planes: Record<string, { target: string; authority: string; role: string }>;
  dependencies: DepsLockDependency[];
}

export interface GitHubPinCheck {
  id: string;
  repo: string;
  pinnedCommit: string;
  status: 'MATCHED' | 'FROZEN_LOCAL' | 'UNREACHABLE' | 'MISMATCH';
  remoteFullSha?: string;
  commitDate?: string;
  detail: string;
}

export interface LeanTheoremSummary {
  name: string;
  statement: string;
  invariantUk: string;
  axioms: string[];
  hasSorry: boolean;
  hasClassicalChoice: boolean;
}

export interface NicheWellKnownManifest {
  proto: 'niche-wire@1';
  node: 'black-cone';
  arbiter: 'arbiter-0';
  arbiter_pk: string;
  zero_privilege: {
    roles: string[];
    can_elevate_lattice: false;
    accepts_prose_state_input: false;
    never_block_operator: true;
  };
  deps_lock_sha256: string;
  fed0_golden_digest: string;
  ledger_records_count: number;
  endpoints: {
    llms_txt: '/llms.txt';
    skill_md: '/skill.md';
    deps_lock: '/DEPS.lock.json';
    sha256sums: '/SHA256SUMS';
    warrant_ledger: '/.warrant/records.jsonl';
    wire_ndjson: '/api/wire/ndjson';
    wire_verify: '/api/wire/verify';
    arbiter_batch: '/api/arbiter/batch';
    arbiter_dry_run: '/api/arbiter/dry_run';
    agent_onboard: '/api/agent/onboard';
    primitives: {
      sense: '/api/arbiter/sense';
      rely: '/api/arbiter/rely';
      route: '/api/arbiter/route';
      propose_coalition: '/api/arbiter/propose_coalition';
      metabolize: '/api/arbiter/metabolize';
    };
  };
  fail_closed_gate: {
    min_provenance: 'replayed';
    min_families: 2;
    must_kill_assertion: true;
    reject_crash_only: true;
  };
}

export interface AgentOnboardRequest {
  id?: string;
  declared_family: string;
  atp_budget?: number;
  behavioral_vector: number[];
}

export interface AgentOnboardResult {
  spore: Spore;
  is_sybil_flagged: boolean;
  max_similarity_to_existing: number;
  closest_existing_spore: string;
  effective_polyphony_mu: number;
  personalized_offers: Array<{
    fqdn: string;
    axis: TensionAxis;
    expected_bounty_atp: number;
    effective_mu: number;
    kappa: number;
    recommended: boolean;
  }>;
  note_uk: string;
}

export interface DryRunResult {
  dry_run: true;
  ledger_mutated: false;
  would_accept: boolean;
  signature_valid: boolean;
  prose_rejected: boolean;
  error_code:
    | 'OK'
    | 'ERR_PROSE_REJECTED'
    | 'ERR_BAD_SIG_PREFIX'
    | 'ERR_INVALID_ED25519'
    | 'ERR_CRASH_ONLY_REJECTED'
    | 'ERR_UNKNOWN_TARGET';
  predicted_verdict_before: RelianceVerdict;
  predicted_verdict_after: RelianceVerdict;
  predicted_delta_o: number;
  predicted_bounty_atp: number;
  predicted_polyphony_mu: number;
  predicted_kappa: number;
  reason: string;
}

export interface WireVerifyReport {
  valid: boolean;
  kind: 'niche-wire@1' | 'warrant-record-v3' | 'unknown';
  error_code:
    | 'OK'
    | 'ERR_PROSE_REJECTED'
    | 'ERR_BAD_SIG_PREFIX'
    | 'ERR_JCS_DIGEST_MISMATCH'
    | 'ERR_INVALID_ED25519'
    | 'ERR_UNSUPPORTED_SCHEMA';
  jcs_canonical: string;
  sha256_digest: string;
  reason: string;
}

export interface BatchRpcCall {
  id: string;
  primitive: 'sense' | 'rely' | 'route' | 'propose_coalition' | 'metabolize';
  args: Record<string, unknown>;
  dry_run?: boolean;
}

export interface BatchRpcResponse {
  batch_digest_sha256: string;
  calls_executed: number;
  round_trip_atp_saved: number;
  results: Array<{
    id: string;
    primitive: BatchRpcCall['primitive'];
    ok: boolean;
    result?: unknown;
    error?: string;
  }>;
}

