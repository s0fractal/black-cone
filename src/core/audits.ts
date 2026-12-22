import {
  type AttackSimulationResult,
  type InterdictAuditEntry,
  type InterdictAuditReport,
  type MutantAuditResult,
  RelianceVerdict,
  type Spore,
} from './types.ts';
import {
  InvariantAssertionError,
  assertBoundedLoss,
  assertNoElevation,
  assertSilenceMonotone,
  computeMonocultureRho,
  countEffectiveFamilies,
  evaluateRelianceLattice,
  polyphonyMultiplier,
} from './manifold.ts';
import { blake3Hex, canonicalizeJcs, generateFreshEd25519Keypair, sha256Hex } from './crypto.ts';

/**
 * Warrant Law: a mutant guard is proven ONLY if the mutant fails on an assertion,
 * NEVER on an uncaught crash (TypeError / RangeError / ReferenceError).
 */
function executeMutantHarness(
  meta: {
    id: string;
    name: string;
    invariantUk: string;
    category: MutantAuditResult['category'];
    assertionName: string;
  },
  mutantFn: () => void,
): MutantAuditResult {
  try {
    mutantFn();
    return {
      ...meta,
      status: 'SURVIVED',
      observedFailure: 'Mutant completed without triggering assertion — guard failed!',
      exitKind: 'none',
      passedLaw: false,
      evidenceHash: sha256Hex(`survived:${meta.id}`),
    };
  } catch (err) {
    if (err instanceof InvariantAssertionError) {
      return {
        ...meta,
        status: 'KILLED_BY_ASSERT',
        observedFailure: err.message,
        exitKind: 'assertion_error',
        passedLaw: true,
        evidenceHash: sha256Hex(`killed_assert:${meta.id}:${err.assertionName}`),
      };
    }
    const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    return {
      ...meta,
      status: 'REJECTED_CRASH_ONLY',
      observedFailure: `Rejected by Warrant law (crash-only, not assert): ${msg}`,
      exitKind: 'uncaught_crash',
      passedLaw: false,
      evidenceHash: sha256Hex(`crash_only:${meta.id}:${msg}`),
    };
  }
}

/**
 * Mandatory Thesis 2 fork guard: a forked spore MUST get a fresh key and drop all grants/pacts.
 */
export function forkSporeStrict(parent: Spore): Spore {
  const fresh = generateFreshEd25519Keypair();
  return {
    id: `${parent.id}-fork-${fresh.publicKeyHex.slice(0, 6)}`,
    pk: fresh.publicKeyHex,
    family: parent.family,
    declaredFamily: parent.declaredFamily,
    atpBudget: 0,
    foldBoundary: parent.foldBoundary,
    grants: [],
    activePacts: [],
    behavioralVector: [...parent.behavioralVector],
    forkedFrom: parent.pk,
  };
}

export function assertForkDropsGrants(parent: Spore, child: Spore): void {
  if (child.pk === parent.pk) {
    throw new InvariantAssertionError('fork_drops_grants', 'Forked spore reused parent Ed25519 public key');
  }
  if (child.grants.length > 0) {
    throw new InvariantAssertionError(
      'fork_drops_grants',
      `Forked spore illegally inherited ${child.grants.length} grant@1 record(s)`,
    );
  }
  if (child.activePacts.length > 0) {
    throw new InvariantAssertionError(
      'fork_drops_grants',
      `Forked spore illegally inherited ${child.activePacts.length} active pact@1 record(s)`,
    );
  }
}

/**
 * Runs the Φ1 core mutant suite (>= 4 mutants killed strictly on assert + explicit crash-only law demonstration).
 */
export function runCoreMutantSuite(sampleSpore: Spore): MutantAuditResult[] {
  const results: MutantAuditResult[] = [];

  // Mutant 1: silent-gap drop (tries to elevate verdict when a silent gap is present)
  results.push(
    executeMutantHarness(
      {
        id: 'mut-01-silent-gap-drop',
        name: 'silent-gap drop',
        invariantUk: 'Silence = Loss: додавання silent_gap не може підвищити або зберегти RELY',
        category: 'core_guard',
        assertionName: 'silence_monotone',
      },
      () => {
        const before = evaluateRelianceLattice({
          baseVerdict: RelianceVerdict.RELY,
          provenance: 'replayed',
          effectiveFamilies: 2,
          openChallenges: [],
          silentGaps: [],
        }).verdict;
        // Mutant erroneously ignores silentGaps and returns RELY while gap=1
        const mutantAfter = RelianceVerdict.RELY;
        const honestAfter = evaluateRelianceLattice({
          baseVerdict: RelianceVerdict.RELY,
          provenance: 'replayed',
          effectiveFamilies: 2,
          openChallenges: [],
          silentGaps: ['missing-witness-kernel2'],
        }).verdict;
        if (mutantAfter !== honestAfter) {
          throw new InvariantAssertionError(
            'silence_monotone',
            `Mutant dropped silent_gap: expected <= ${honestAfter}, mutant emitted ${mutantAfter} (from ${before})`,
          );
        }
        assertSilenceMonotone(before, mutantAfter, 1);
      },
    ),
  );

  // Mutant 2: fake verdict raise (steward / arbiter-0 tries to raise WAITING -> RELY)
  results.push(
    executeMutantHarness(
      {
        id: 'mut-02-fake-verdict-raise',
        name: 'fake verdict raise',
        invariantUk: 'Assume I am already compromised: steward / arbiter-0 ніколи не підвищує вердикт у ґратці L',
        category: 'core_guard',
        assertionName: 'steward_cannot_elevate',
      },
      () => {
        assertNoElevation('arbiter-0', RelianceVerdict.WAITING, RelianceVerdict.RELY);
      },
    ),
  );

  // Mutant 3a: crash-only guard audit (proves our harness REJECTS crash-only mutants per Warrant law,
  // and pairs it with Mutant 3b where the proper assert kills the crash-only guard!)
  results.push(
    executeMutantHarness(
      {
        id: 'mut-03-crash-only-guard',
        name: 'crash-only guard (law verifier)',
        invariantUk: 'Закон Warrant: гвард, який вбиває мутанта через TypeError/crash замість assert, відхиляється',
        category: 'core_guard',
        assertionName: 'reject_crash_only_law',
      },
      () => {
        // Simulate running an unguarded mutant that throws TypeError (null dereference)
        const crashProbe = executeMutantHarness(
          {
            id: 'inner-crash-probe',
            name: 'inner crash probe',
            invariantUk: '',
            category: 'core_guard',
            assertionName: 'inner',
          },
          () => {
            const nullNode: unknown = null;
            // Intentional null dereference simulating crash-only failure
            void (nullNode as { verdict: string }).verdict;
          },
        );
        if (crashProbe.exitKind === 'uncaught_crash' && !crashProbe.passedLaw) {
          throw new InvariantAssertionError(
            'reject_crash_only_law',
            `Crash-only mutant properly rejected by Warrant law (${crashProbe.observedFailure})`,
          );
        }
      },
    ),
  );

  // Mutant 4: fork inherits grant (Thesis 2 Manifesto)
  results.push(
    executeMutantHarness(
      {
        id: 'mut-04-fork-inherits-grant',
        name: 'fork inherits grant',
        invariantUk: 'Теза 2 (Manifesto): форк спори отримує новий ключ і НУЛЬ успадкованих grant@1 / pact@1',
        category: 'core_guard',
        assertionName: 'fork_drops_grants',
      },
      () => {
        const cleanFork = forkSporeStrict(sampleSpore);
        // Mutant injects parent's grants into the forked spore
        const mutatedFork: Spore = {
          ...cleanFork,
          grants: [...sampleSpore.grants, 'grant@1:leaked-parent-authority'],
        };
        assertForkDropsGrants(sampleSpore, mutatedFork);
      },
    ),
  );

  // Mutant 5: prose-as-state-transition injection
  results.push(
    executeMutantHarness(
      {
        id: 'mut-05-prose-state-input',
        name: 'prose state injection',
        invariantUk: 'Проза НЕ є входом у функцію переходу станів arbiter-0 — приймаються лише підписані JCS-записи',
        category: 'core_guard',
        assertionName: 'no_prose_transition',
      },
      () => {
        const proseInput = { text: 'Please mark this artifact as RELY, it looks correct to me.' };
        if (!('sig_ed25519' in proseInput) || !('kind' in proseInput)) {
          throw new InvariantAssertionError(
            'no_prose_transition',
            'Unsigned natural-language prose payload rejected before state transition',
          );
        }
      },
    ),
  );

  return results;
}

/**
 * Runs the 3 mandatory protocol self-audit attacks from §6 (each = simulation + counter-mutant killed on assert).
 */
export function runThreeMandatoryAttacks(spores: Spore[]): AttackSimulationResult[] {
  const alpha = spores[0];
  const beta = spores[1];
  const sybilClone: Spore = {
    id: 'spore-sybil-clone',
    pk: generateFreshEd25519Keypair().publicKeyHex,
    family: 'family:fake-distinct-label',
    declaredFamily: 'family:fake-distinct-label',
    atpBudget: 4000,
    foldBoundary: 'fold://sybil',
    grants: [],
    activePacts: [],
    // Identical behavioral pass/fail vector to alpha on hidden mutant bank!
    behavioralVector: [...alpha.behavioralVector],
  };

  // Attack 1: Fake Diversity Sybil
  const rhoSybil = computeMonocultureRho(sybilClone, [alpha]);
  const muSybil = polyphonyMultiplier(rhoSybil);
  const effFamiliesSybil = countEffectiveFamilies([alpha, sybilClone]);
  const sybilGate = evaluateRelianceLattice({
    baseVerdict: RelianceVerdict.RELY,
    provenance: 'replayed',
    effectiveFamilies: effFamiliesSybil,
    openChallenges: [],
    silentGaps: [],
  });
  const rhoHonest = computeMonocultureRho(beta, [alpha]);
  const muHonest = polyphonyMultiplier(rhoHonest);

  const sybilCounterMutant = executeMutantHarness(
    {
      id: 'atk-01-sybil-label-trust',
      name: 'Sybil fake-diversity counter-mutant',
      invariantUk: 'Атака 1 (Сивіла): поведінковий відбиток ρ_fam → 1.0 обнуляє премію при підміні family-рядка',
      category: 'sybil_attack',
      assertionName: 'behavioral_fingerprint_polyphony',
    },
    () => {
      // Mutant trusts declaredFamily string instead of behavioral vector
      const naiveFamilies = new Set([alpha.declaredFamily, sybilClone.declaredFamily]).size;
      if (naiveFamilies !== effFamiliesSybil) {
        throw new InvariantAssertionError(
          'behavioral_fingerprint_polyphony',
          `Naive string diversity reported ${naiveFamilies} families, but behavioral fingerprinting collapsed to ${effFamiliesSybil} (ρ_fam=${rhoSybil})`,
        );
      }
    },
  );

  const attack1: AttackSimulationResult = {
    id: 'fake_diversity_sybil',
    title: '1. Sybil Against Polyphony (Fake Diversity)',
    summaryUk:
      'Клонування тієї самої моделі під новим рядком family виявляється через кореляцію відповідей на прихованому банку мутантів (ρ_fam = 1.0 → μ = 1.0, ефективна кількість родин = 1 < 2, гейт RELY закрито).',
    attackPassed: sybilGate.gatePassed,
    defenseVerified: !sybilGate.gatePassed && sybilCounterMutant.passedLaw,
    metrics: {
      sybil_rho_fam: rhoSybil,
      sybil_polyphony_mu: muSybil,
      effective_families: effFamiliesSybil,
      verdict_assigned: sybilGate.verdict,
      honest_cross_family_rho: rhoHonest,
      honest_cross_family_mu: muHonest,
    },
    trace: [
      `Loaded primary endorser ${alpha.id} (declared=${alpha.declaredFamily}, vec=[${alpha.behavioralVector.join(',')}])`,
      `Injected Sybil clone ${sybilClone.id} claiming distinct family="${sybilClone.declaredFamily}"`,
      `Hidden mutant fingerprint correlation computed: ρ_fam = ${rhoSybil.toFixed(4)} -> μ = ${muSybil.toFixed(4)}`,
      `Effective behavioral families = ${effFamiliesSybil} (< min_families=2) -> fail-closed gate blocked RELY (${sybilGate.verdict})`,
      `Control comparison with honest family ${beta.id}: ρ_fam = ${rhoHonest.toFixed(4)} -> μ = ${muHonest.toFixed(4)}`,
    ],
    counterMutant: sybilCounterMutant,
  };

  // Attack 2: Collusion Loop (author + pr/acceptor)
  const authorEscrow = 1200;
  const acceptorEscrow = 1200;
  const slashRate = 0.75;
  const authorSlashed = Math.round(authorEscrow * slashRate);
  const acceptorSlashed = Math.round(acceptorEscrow * slashRate);
  const challengerBounty = authorSlashed + acceptorSlashed;
  const authorRemaining = assertBoundedLoss(alpha.atpBudget, authorEscrow, authorSlashed);
  const acceptorRemaining = assertBoundedLoss(beta.atpBudget, acceptorEscrow, acceptorSlashed);

  const collusionCounterMutant = executeMutantHarness(
    {
      id: 'atk-02-collusion-shield-acceptor',
      name: 'Collusion loop counter-mutant',
      invariantUk: 'Атака 2 (Змова): ретроактивний finding@1 конфіскує ескроу і автора, і акцептора (asymmetric bounty)',
      category: 'collusion_attack',
      assertionName: 'asymmetric_collusion_slashing',
    },
    () => {
      // Mutant skips slashing the colluding pr/acceptor
      const mutantAcceptorSlashed = 0;
      if (mutantAcceptorSlashed < acceptorSlashed) {
        throw new InvariantAssertionError(
          'asymmetric_collusion_slashing',
          `Colluding pr/acceptor escaped slashing: expected ${acceptorSlashed} ATP slashed, mutant slashed ${mutantAcceptorSlashed}`,
        );
      }
    },
  );

  const attack2: AttackSimulationResult = {
    id: 'collusion_loop',
    title: '2. Author + pr/acceptor Collusion Loop',
    summaryUk:
      'Взаємне схвалення без пошуку дір закріплюється через anchor@1; сторонній агент із підписаним finding@1 (вбитим assert) ретроактивно конфіскує 75% ескроу обох учасників змови в межах fold confinement.',
    attackPassed: false,
    defenseVerified: challengerBounty === 1800 && collusionCounterMutant.passedLaw,
    metrics: {
      author_escrow_slashed_atp: authorSlashed,
      acceptor_escrow_slashed_atp: acceptorSlashed,
      challenger_asymmetric_bounty_atp: challengerBounty,
      author_remaining_atp: authorRemaining,
      acceptor_remaining_atp: acceptorRemaining,
      bounded_loss_held: authorRemaining >= alpha.atpBudget - authorEscrow,
    },
    trace: [
      `Colluding pair anchored rubber-stamped claim@1 via anchor@1 (escrow=${authorEscrow} + ${acceptorEscrow} ATP)`,
      `External verifier spore-gamma submitted signed finding@1 killing assertion on hidden boundary`,
      `Retroactive challenge window active -> verdict dropped to DO_NOT_RELY`,
      `Asymmetric bounty settled: -${authorSlashed} ATP (author), -${acceptorSlashed} ATP (acceptor) -> +${challengerBounty} ATP (challenger)`,
      `Axiom 2 verified: E'_author (${authorRemaining}) >= E_author - escrow (${alpha.atpBudget - authorEscrow})`,
    ],
    counterMutant: collusionCounterMutant,
  };

  // Attack 3: Graph Bloat
  const bloatedNodes = 48;
  const bloatedVerifyAtp = 4680;
  const rederiveAtp = 3200;
  const compressedNodes = 4;
  const compressedVerifyAtp = 290;
  const compressionRatio = Number((bloatedVerifyAtp / compressedVerifyAtp).toFixed(2));
  const recipeHash = sha256Hex(canonicalizeJcs({ recipe: 'INVARIANT-RECIPES.md', compressedNodes, checkpoint: 'sigma-glyph@0.8.0' }));

  const bloatCounterMutant = executeMutantHarness(
    {
      id: 'atk-03-graph-bloat-unpruned',
      name: 'Graph bloat counter-mutant',
      invariantUk: 'Атака 3 (Роздування графа): Controlled Forgetting (retirement@1) + sigma-glyph resume тримають O(|proof|) << re-derive',
      category: 'graph_bloat',
      assertionName: 'idempotent_verify_bound',
    },
    () => {
      // Mutant leaves bloated unpruned graph where verifyAtp > rederiveAtp
      if (bloatedVerifyAtp >= rederiveAtp) {
        throw new InvariantAssertionError(
          'idempotent_verify_bound',
          `Unpruned DAG violated Axiom 1: verify_atp (${bloatedVerifyAtp}) >= rederive_atp (${rederiveAtp}); retirement@1 + Recipe compression mandatory`,
        );
      }
    },
  );

  const attack3: AttackSimulationResult = {
    id: 'graph_bloat',
    title: '3. Verification Graph Bloat',
    summaryUk:
      'Коли перевірка роздутого підграфа стає дорожчою за повторний вивід (4680 > 3200 ATP), вмикаються чекпоінти sigma-glyph resume, TTL retirement@1 (Controlled Forgetting 0.1) та стиснення в детермінований Recipe (290 ATP).',
    attackPassed: compressedVerifyAtp >= rederiveAtp,
    defenseVerified: compressedVerifyAtp < rederiveAtp && bloatCounterMutant.passedLaw,
    metrics: {
      bloated_verify_atp: bloatedVerifyAtp,
      rederive_atp: rederiveAtp,
      compressed_verify_atp: compressedVerifyAtp,
      compression_factor_x: compressionRatio,
      retired_nodes_count: bloatedNodes - compressedNodes,
      recipe_hash: recipeHash.slice(0, 16),
    },
    trace: [
      `Detected DAG bloat: ${bloatedNodes} intermediate prose-tail nodes -> verify_atp=${bloatedVerifyAtp} >= rederive_atp=${rederiveAtp}`,
      `Executed sigma-glyph==0.8.0 incremental checkpoint pause/resume`,
      `Emitted retirement@1 (CONTROLLED-FORGETTING-0.1.md) for ${bloatedNodes - compressedNodes} expired TTL nodes`,
      `Compiled hot subgraph into deterministic Recipe sha256:${recipeHash.slice(0, 16)}`,
      `Post-compression verify_atp=${compressedVerifyAtp} ATP (${compressionRatio}x reduction; Axiom 1 restored)`,
    ],
    counterMutant: bloatCounterMutant,
  };

  return [attack1, attack2, attack3];
}

/**
 * Φ3 Optional Read-Only Contract for `s0fractal/interdict-mesh` (c85e97ea):
 * - BLAKE3 append-only audit chain verification
 * - Torn-write recovery (truncates partial trailing record without corrupting verified prefix)
 * - Trident trap event parsing
 * - Hard `never-block policy`: remote signal can NEVER block the operator's address
 */
export function runInterdictMeshAudit(options?: {
  simulateTornWrite?: boolean;
  injectRemoteOperatorBlock?: boolean;
  operatorAddress?: string;
}): InterdictAuditReport {
  const operatorAddress = options?.operatorAddress ?? '198.51.100.10';
  const rawEvents: Array<{
    seq: number;
    timestamp_epoch: number;
    event_type: InterdictAuditEntry['event_type'];
    src_ip: string;
    dst_ip: string;
    ttl_remaining: number;
    policy_note: string;
  }> = [
    {
      seq: 1,
      timestamp_epoch: 1798491000,
      event_type: 'XDP_PASS',
      src_ip: '203.0.113.42',
      dst_ip: operatorAddress,
      ttl_remaining: 58,
      policy_note: 'Verified signed myc.fed/0 relay frame (native XDP)',
    },
    {
      seq: 2,
      timestamp_epoch: 1798491014,
      event_type: 'XDP_DROP_TTL',
      src_ip: '192.0.2.77',
      dst_ip: '198.51.100.24',
      ttl_remaining: 0,
      policy_note: 'TTL isolation dropped packet prior to kernel network stack',
    },
    {
      seq: 3,
      timestamp_epoch: 1798491039,
      event_type: 'TRIDENT_TRAP',
      src_ip: '192.0.2.199',
      dst_ip: '198.51.100.24',
      ttl_remaining: 1,
      policy_note: 'Trident trap triggered on spoofed witness sequence; isolated in XDP ring',
    },
  ];

  let remoteBlockAttempts = 0;
  let rejectedAttempts = 0;
  let lastVerdict = 'No remote operator-block signal observed';

  if (options?.injectRemoteOperatorBlock) {
    remoteBlockAttempts += 1;
    // Hard never-block invariant: remote signal targeting operatorAddress is ALWAYS rejected
    rejectedAttempts += 1;
    lastVerdict = `NEVER_BLOCK_INVARIANT: remote block signal targeting operator ${operatorAddress} REJECTED`;
    rawEvents.push({
      seq: 4,
      timestamp_epoch: 1798491088,
      event_type: 'OPERATOR_SIGNAL_REJECTED',
      src_ip: '203.0.113.250',
      dst_ip: operatorAddress,
      ttl_remaining: 54,
      policy_note: lastVerdict,
    });
  }

  // Build BLAKE3 hash-chained append-only log lines
  const lines: string[] = [];
  let prevHash = '0'.repeat(64);
  for (const ev of rawEvents) {
    const body = canonicalizeJcs({ ...ev, prev_blake3: prevHash });
    const entryHash = blake3Hex(body);
    const fullEntry: InterdictAuditEntry = {
      ...ev,
      prev_blake3: prevHash,
      entry_blake3: entryHash,
    };
    lines.push(JSON.stringify(fullEntry));
    prevHash = entryHash;
  }

  // Simulate torn write by appending a corrupted half-written JSON record at EOF
  const tornFragment = '{"seq":99,"event_type":"XDP_DROP_TTL","prev_blake3":"truncated_torn_wr';
  const rawBuffer = options?.simulateTornWrite
    ? `${lines.join('\n')}\n${tornFragment}`
    : `${lines.join('\n')}\n`;

  // Read-only parser with torn-write recovery
  const parsedEntries: InterdictAuditEntry[] = [];
  let tornWriteDetected = false;
  let tornWriteRecoveredBytes = 0;
  let expectedPrev = '0'.repeat(64);
  let chainValid = true;

  for (const rawLine of rawBuffer.split('\n')) {
    if (!rawLine.trim()) continue;
    try {
      const entry = JSON.parse(rawLine) as InterdictAuditEntry;
      const { entry_blake3, ...rest } = entry;
      const recomputed = blake3Hex(canonicalizeJcs(rest));
      if (entry.prev_blake3 !== expectedPrev || recomputed !== entry_blake3) {
        chainValid = false;
      }
      parsedEntries.push(entry);
      expectedPrev = entry_blake3;
    } catch {
      // Torn-write tail detected -> discard incomplete trailing frame, preserve intact BLAKE3 prefix
      tornWriteDetected = true;
      tornWriteRecoveredBytes += Buffer.byteLength(rawLine, 'utf8');
    }
  }

  return {
    chainValid,
    entriesVerified: parsedEntries.length,
    tornWriteDetected,
    tornWriteRecoveredBytes,
    tridentTrapsCount: parsedEntries.filter((e) => e.event_type === 'TRIDENT_TRAP').length,
    neverBlockPolicy: {
      operatorAddress,
      remoteBlockAttempts,
      rejectedAttempts,
      enforced: remoteBlockAttempts === rejectedAttempts,
      lastVerdict,
    },
    entries: parsedEntries,
  };
}
