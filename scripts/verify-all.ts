import assert from 'node:assert/strict';
import { arbiterNode } from '../src/core/arbiter.ts';
import {
  canonicalizeJcs,
  deriveEd25519Keypair,
  signWarrantRecord,
  verifyFed0GoldenVector,
  verifyNicheWireEnvelope,
  verifyWarrantRecord,
} from '../src/core/crypto.ts';
import {
  runCoreMutantSuite,
  runInterdictMeshAudit,
  runThreeMandatoryAttacks,
} from '../src/core/audits.ts';
import { RelianceVerdict } from '../src/core/types.ts';
import { NicheAgentClient } from '../src/sdk/nicheClient.ts';

function runAllAssertions(): void {
  let checksPassed = 0;
  const check = (name: string, fn: () => void) => {
    fn();
    checksPassed += 1;
    console.log(`PASS [${String(checksPassed).padStart(2, '0')}] ${name}`);
  };

  arbiterNode.resetToGoldenState();

  check('RFC 8785 JCS deterministic key ordering & -0 normalization', () => {
    const a = canonicalizeJcs({ z: 1, a: -0, m: { b: true, a: null } });
    const b = canonicalizeJcs({ m: { a: null, b: true }, a: 0, z: 1 });
    assert.equal(a, '{"a":0,"m":{"a":null,"b":true},"z":1}');
    assert.equal(a, b);
  });

  check('myc.fed/0 golden vector Ed25519 verification', () => {
    const fed0 = verifyFed0GoldenVector();
    assert.equal(fed0.valid, true);
    assert.equal(fed0.signatureVerified, true);
  });

  check('warrant-sig-v3 signing & tamper rejection', () => {
    const kp = deriveEd25519Keypair('verify-all-tamper-test');
    const signed = signWarrantRecord(
      {
        kind: 'claim@1',
        issuer_family: 'family:test',
        timestamp_epoch: 1798499000,
        target_fqdn: 'h.8f3a1c902b4d.tension.contradiction.myc.md',
        provenance: 'replayed',
        payload: { ok: true },
      },
      kp,
    );
    assert.equal(verifyWarrantRecord(signed).valid, true);
    const tampered = { ...signed, payload: { ok: false } };
    assert.equal(verifyWarrantRecord(tampered).valid, false);
  });

  check('Φ1 core mutant suite (>= 4 mutants killed strictly on assert)', () => {
    const mutants = runCoreMutantSuite(arbiterNode.getSpores()[0]);
    assert.ok(mutants.length >= 4);
    for (const m of mutants) {
      assert.equal(m.status, 'KILLED_BY_ASSERT', `Mutant ${m.id} failed law: ${m.status}`);
      assert.equal(m.passedLaw, true);
    }
  });

  check('§6 three mandatory attacks neutralized + counter-mutants killed', () => {
    const attacks = runThreeMandatoryAttacks(arbiterNode.getSpores());
    assert.equal(attacks.length, 3);
    for (const a of attacks) {
      assert.equal(a.defenseVerified, true, `Attack defense failed: ${a.id}`);
      assert.equal(a.counterMutant.passedLaw, true);
    }
  });

  check('Φ2 NICHE-WIRE@1 NDJSON stream, signatures, and 100% route() resolvability', () => {
    const { ndjson, count } = arbiterNode.getWireNdjson();
    assert.ok(count >= 3);
    const lines = ndjson.trim().split('\n');
    for (const line of lines) {
      const env = JSON.parse(line);
      const v = verifyNicheWireEnvelope(env);
      assert.equal(v.valid, true, `Invalid NDJSON envelope: ${v.reason}`);
      const routed = arbiterNode.route(env.fqdn);
      assert.equal(routed.status, 'RESOLVED', `Advertised offer FQDN must resolve: ${env.fqdn}`);
    }
  });

  check('Φ3 interdict-mesh BLAKE3 chain, torn-write recovery, and never-block policy', () => {
    const report = runInterdictMeshAudit({
      simulateTornWrite: true,
      injectRemoteOperatorBlock: true,
      operatorAddress: '198.51.100.10',
    });
    assert.equal(report.chainValid, true);
    assert.equal(report.tornWriteDetected, true);
    assert.ok(report.tornWriteRecoveredBytes > 0);
    assert.equal(report.neverBlockPolicy.enforced, true);
    assert.equal(report.neverBlockPolicy.rejectedAttempts, 1);
  });

  check('Addressing Functor N explicit UNRESOLVED_REFERENCE (never stub)', () => {
    const res = arbiterNode.route('h.000000000000.Artifact.myc.md');
    assert.equal(res.status, 'UNRESOLVED_REFERENCE');
  });

  check('Zero-risk DryRun does NOT mutate .warrant/records.jsonl & rejects prose', () => {
    const beforeCount = arbiterNode.getRecords().length;
    const proseRes = arbiterNode.dryRunMetabolize({ text: 'approve this please' });
    assert.equal(proseRes.would_accept, false);
    assert.equal(proseRes.error_code, 'ERR_PROSE_REJECTED');
    assert.equal(proseRes.ledger_mutated, false);

    const betaKey = deriveEd25519Keypair('spore-beta.codex-arith');
    const finding = signWarrantRecord(
      {
        kind: 'finding@1',
        issuer_family: 'family:codex-arith',
        timestamp_epoch: 1798499500,
        target_fqdn: 'h.8f3a1c902b4d.tension.contradiction.myc.md',
        provenance: 'replayed',
        payload: {
          must_kill_assertion: true,
          killed_by: 'assertion_error',
          counterexample_verified: true,
          resolves_gap: true,
        },
      },
      betaKey,
    );
    const okRes = arbiterNode.dryRunMetabolize(finding);
    assert.equal(okRes.would_accept, true);
    assert.equal(okRes.predicted_verdict_after, RelianceVerdict.RELY);
    assert.equal(okRes.ledger_mutated, false);
    assert.equal(arbiterNode.getRecords().length, beforeCount);
  });

  check('Autonomous onboarding flags Sybil clone & rewards novel behavioral family', () => {
    const alphaVec = arbiterNode.getSpores()[0].behavioralVector;
    const sybil = arbiterNode.onboardAgentSpore({
      id: 'spore-sybil-probe',
      declared_family: 'family:disguised-clone',
      behavioral_vector: [...alphaVec],
    });
    assert.equal(sybil.is_sybil_flagged, true);

    const novel = arbiterNode.onboardAgentSpore({
      id: 'spore-novel-probe',
      declared_family: 'family:orthogonal-smt',
      behavioral_vector: alphaVec.map((b) => (b === 1 ? 0 : 1)),
    });
    assert.equal(novel.is_sybil_flagged, false);
    assert.ok(novel.effective_polyphony_mu > sybil.effective_polyphony_mu);
  });

  check('Atomic Batch RPC executes multi-primitive neighborhood query', () => {
    const batch = arbiterNode.executeBatch([
      { id: 'c1', primitive: 'rely', args: { artifact_fqdn: 'h.e4451136a9c0.Artifact.myc.md' } },
      { id: 'c2', primitive: 'route', args: { fqdn: 'h.e4451136a9c0.Artifact.myc.md' } },
      { id: 'c3', primitive: 'metabolize', args: { text: 'prose' }, dry_run: true },
    ]);
    assert.equal(batch.calls_executed, 3);
    assert.ok(batch.round_trip_atp_saved > 0);
    assert.equal(batch.results[0].ok, true);
    assert.equal(batch.results[1].ok, true);
    assert.equal(batch.results[2].ok, true);
  });

  check('Φ4 Two-Family E2E Pact drives ô -> 0.00 autonomously without human intervention', () => {
    const trace = arbiterNode.runTwoFamilyE2EPact();
    assert.equal(trace.completedWithoutHuman, true);
    assert.equal(trace.coreViable, true);
    assert.equal(trace.initialOBound, 2.4);
    assert.equal(trace.finalOBound, 0.0);
    assert.equal(trace.steps[trace.steps.length - 1].verdict, RelianceVerdict.RELY);
  });

  check('sigma-glyph==0.8.0 incremental pause/resume verifies BLAKE3 Merkle & returns only delta', () => {
    arbiterNode.resetToGoldenState();
    const cp = arbiterNode.pauseCheckpoint();
    assert.equal(cp.schema, 'sigma-glyph.checkpoint@0.8.0');
    assert.equal(cp.total_atp, cp.semantic_work_atp + cp.peak_materialization_atp);
    // Append a new anchored record after pause
    arbiterNode.anchorPact({ escrow_atp: 900 });
    const resumed = arbiterNode.resumeCheckpoint(cp.checkpoint_id);
    assert.equal(resumed.resumed, true);
    assert.equal(resumed.merkle_verified, true);
    assert.equal(resumed.delta_records.length, 1);
    assert.ok(resumed.atp_saved_by_incremental_resume > 0);
  });

  check('Controlled Forgetting emits signed retirement@1 & compiles deterministic Recipe (Axiom 1)', () => {
    const compiled = arbiterNode.compileRecipeWithForgetting();
    assert.equal(verifyWarrantRecord(compiled.retirement_record).valid, true);
    assert.equal(compiled.retirement_record.kind, 'retirement@1');
    assert.ok(compiled.verify_atp_after < compiled.verify_atp_before);
    assert.ok(compiled.compression_ratio > 1);
    const routed = arbiterNode.route(compiled.recipe_fqdn);
    assert.equal(routed.status, 'RESOLVED');
  });

  check('Live bilateral anchor@1 + retroactive finding@1 slashes author & acceptor within escrow bound', () => {
    arbiterNode.resetToGoldenState();
    const authorBefore = arbiterNode.getSpores()[0].atpBudget;
    const pact = arbiterNode.anchorPact({
      author_spore_id: 'spore-alpha',
      acceptor_spore_id: 'spore-beta',
      escrow_atp: 1000,
    });
    const slash = arbiterNode.challengeAndSlashPact({
      pact_id: pact.pact_id,
      challenger_spore_id: 'spore-gamma',
      assertion_killed: 'Vars1.Niche.silence_monotone',
    });
    assert.equal(slash.slashed, true);
    assert.equal(slash.author_slashed_atp, 750);
    assert.equal(slash.acceptor_slashed_atp, 750);
    assert.equal(slash.challenger_bounty_atp, 1500);
    const authorAfter = arbiterNode.getSpores()[0].atpBudget;
    assert.ok(authorAfter >= authorBefore - 1000, 'Axiom 2 bounded loss breached');
    assert.equal(arbiterNode.rely(pact.target_fqdn).verdict, RelianceVerdict.DO_NOT_RELY);
  });

  check('NicheAgentClient SDK signs RFC 8785 JCS warrant-sig-v3 records verified by arbiter-0', () => {
    arbiterNode.resetToGoldenState();
    const client = new NicheAgentClient({ baseUrl: 'http://127.0.0.1:3000', family: 'family:sdk-autonomous' });
    const rec = client.signRecord({
      kind: 'finding@1',
      target_fqdn: 'h.8f3a1c902b4d.tension.contradiction.myc.md',
      provenance: 'replayed',
      payload: { must_kill_assertion: true, killed_by: 'assertion_error', counterexample_verified: true, resolves_gap: true },
    });
    const report = arbiterNode.verifyWireArtifact(rec);
    assert.equal(report.valid, true);
    assert.equal(report.error_code, 'OK');
  });

  arbiterNode.resetToGoldenState();
  console.log(`\nALL ${checksPassed}/${checksPassed} BLACK-CONE INVARIANTS VERIFIED.`);
}

runAllAssertions();
