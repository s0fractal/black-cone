import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { arbiterNode } from './src/core/arbiter.ts';
import {
  runCoreMutantSuite,
  runInterdictMeshAudit,
  runThreeMandatoryAttacks,
} from './src/core/audits.ts';
import type {
  AgentOnboardRequest,
  BatchRpcCall,
  CoalitionProposalInput,
  NicheWireEnvelope,
} from './src/core/types.ts';
import { canonicalizeJcs } from './src/core/crypto.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Full verified node snapshot for initial hydration
  app.get('/api/state', (_req, res) => {
    try {
      const spores = arbiterNode.getSpores();
      const sense = arbiterNode.sense();
      const relySnapshots = arbiterNode.getNodes().map((n) => arbiterNode.rely(n.fqdn));
      const lean = arbiterNode.getLeanSource();
      const coreMutants = runCoreMutantSuite(spores[0]);
      const attacks = runThreeMandatoryAttacks(spores);
      const interdict = runInterdictMeshAudit({
        simulateTornWrite: false,
        injectRemoteOperatorBlock: false,
      });

      res.json({
        depsLock: arbiterNode.getDepsLock(),
        goldenVectors: arbiterNode.verifyGoldenVectors(),
        spores,
        nodes: arbiterNode.getNodes(),
        relySnapshots,
        records: arbiterNode.getRecords(),
        sense,
        utilities: arbiterNode.getUtilitySummaries(),
        lean,
        coreMutants,
        attacks,
        interdict,
        wellKnown: arbiterNode.getWellKnownManifest(),
        thermodynamics: arbiterNode.getThermodynamicsState(),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Internal node state error' });
    }
  });

  // Optional allowlisted GitHub pin verification
  app.post('/api/deps/verify-github', async (_req, res) => {
    try {
      const checks = await arbiterNode.verifyGitHubPins();
      res.json({ checks });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'GitHub verification failed' });
    }
  });

  // Reset node and .warrant/records.jsonl to deterministic golden state
  app.post('/api/node/reset', (_req, res) => {
    arbiterNode.resetToGoldenState();
    res.json({ ok: true, recordsCount: arbiterNode.getRecords().length });
  });

  // Thesis 2: fork spore demonstration
  app.post('/api/node/fork', (req, res) => {
    const sporeId = typeof req.body?.sporeId === 'string' ? req.body.sporeId : 'spore-alpha';
    const result = arbiterNode.demoForkSpore(sporeId);
    res.json(result);
  });

  // --- arbiter-0 5 Primitives ---
  app.post('/api/arbiter/sense', (req, res) => {
    const scope = typeof req.body?.scope_fqdn === 'string' ? req.body.scope_fqdn : undefined;
    res.json(arbiterNode.sense(scope));
  });

  app.post('/api/arbiter/rely', (req, res) => {
    const { artifact_fqdn, repo, ref } = req.body ?? {};
    if (typeof artifact_fqdn === 'string' && artifact_fqdn.trim()) {
      res.json(arbiterNode.rely(artifact_fqdn.trim()));
      return;
    }
    if (typeof repo === 'string' && typeof ref === 'string') {
      res.json(arbiterNode.rely({ repo: repo.trim(), ref: ref.trim() }));
      return;
    }
    res.status(400).json({ error: 'Provide artifact_fqdn or { repo, ref }' });
  });

  app.post('/api/arbiter/route', (req, res) => {
    const fqdn = typeof req.body?.fqdn === 'string' ? req.body.fqdn.trim() : '';
    if (!fqdn) {
      res.status(400).json({ error: 'Provide fqdn string' });
      return;
    }
    res.json(arbiterNode.route(fqdn));
  });

  app.post('/api/arbiter/propose_coalition', (req, res) => {
    const body = req.body as Partial<CoalitionProposalInput>;
    if (!Array.isArray(body.spore_ids) || !body.claim_spec || !body.escrow_map) {
      res.status(400).json({ error: 'Invalid coalition proposal payload' });
      return;
    }
    const result = arbiterNode.proposeCoalition({
      spore_ids: body.spore_ids.map(String),
      claim_spec: {
        target_fqdn: String(body.claim_spec.target_fqdn ?? ''),
        target_o_bound: Number(body.claim_spec.target_o_bound ?? 0),
        required_mutants: Array.isArray(body.claim_spec.required_mutants)
          ? body.claim_spec.required_mutants.map(String)
          : [],
      },
      escrow_map: body.escrow_map,
      horizon_t: Number(body.horizon_t ?? 1798500000),
    });
    res.json(result);
  });

  app.post('/api/arbiter/metabolize', (req, res) => {
    const payload = req.body?.signed_record ?? req.body;
    res.json(arbiterNode.metabolize(payload));
  });

  // Φ2 Cross-family JSON-only solver (no prose context)
  app.post('/api/wire/solve', (req, res) => {
    try {
      const offer = req.body?.envelope as NicheWireEnvelope | undefined;
      if (!offer || offer.proto !== 'niche-wire@1') {
        res.status(400).json({ error: 'Valid NICHE-WIRE@1 envelope required' });
        return;
      }
      const outcome = arbiterNode.runCrossFamilyWireSolver(offer);
      res.json(outcome);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Wire solver error' });
    }
  });

  // Φ1 + §6 Full mutant & 3-attack self-audit
  app.post('/api/audit/run', (_req, res) => {
    const spores = arbiterNode.getSpores();
    res.json({
      coreMutants: runCoreMutantSuite(spores[0]),
      attacks: runThreeMandatoryAttacks(spores),
      goldenVectors: arbiterNode.verifyGoldenVectors(),
    });
  });

  // Φ3 Optional read-only interdict-mesh BLAKE3 audit log parser
  app.post('/api/interdict/audit', (req, res) => {
    const simulateTornWrite = Boolean(req.body?.simulateTornWrite);
    const injectRemoteOperatorBlock = Boolean(req.body?.injectRemoteOperatorBlock);
    const operatorAddress =
      typeof req.body?.operatorAddress === 'string' && /^[0-9.]+$/.test(req.body.operatorAddress)
        ? req.body.operatorAddress
        : '198.51.100.10';
    res.json(
      runInterdictMeshAudit({
        simulateTornWrite,
        injectRemoteOperatorBlock,
        operatorAddress,
      }),
    );
  });

  // Φ4 Live two-family E2E pact simulation (ô -> 0)
  app.post('/api/e2e/run', (_req, res) => {
    const trace = arbiterNode.runTwoFamilyE2EPact();
    res.json(trace);
  });

  // Exportable Lean 4 module & stdio MCP server source
  app.get('/api/proofs/lean', (_req, res) => {
    const leanPath = path.resolve(__dirname, 'proofs', 'Vars1', 'Niche.lean');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Niche.lean"');
    res.send(fs.readFileSync(leanPath, 'utf8'));
  });

  app.get('/api/mcp/source', (_req, res) => {
    const mcpPath = path.resolve(__dirname, 'bin', 'arbiter0-mcp.ts');
    res.json({ filename: 'bin/arbiter0-mcp.ts', source: fs.readFileSync(mcpPath, 'utf8') });
  });

  // --- Machine-First Agent Discovery & Zero-Prose Wire Surface ---
  app.get('/llms.txt', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('X-Niche-Proto', 'niche-wire@1');
    res.send(arbiterNode.getLlmsTxt());
  });

  app.get('/skill.md', (_req, res) => {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('X-Niche-Proto', 'niche-wire@1');
    res.send(arbiterNode.getSkillMd());
  });

  app.get('/.well-known/niche.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Niche-Proto', 'niche-wire@1');
    res.send(canonicalizeJcs(arbiterNode.getWellKnownManifest()));
  });

  app.get('/DEPS.lock.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.send(arbiterNode.getRawDepsLock());
  });

  app.get('/SHA256SUMS', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(arbiterNode.getRawSha256Sums());
  });

  app.get('/.warrant/records.jsonl', (_req, res) => {
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.send(arbiterNode.getRawWarrantLedger());
  });

  app.get('/api/wire/ndjson', (req, res) => {
    const { ndjson, etag, count } = arbiterNode.getWireNdjson();
    res.setHeader('ETag', etag);
    res.setHeader('X-Niche-Proto', 'niche-wire@1');
    res.setHeader('X-Offer-Count', String(count));
    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.send(ndjson);
  });

  app.post('/api/wire/verify', (req, res) => {
    res.json(arbiterNode.verifyWireArtifact(req.body?.artifact ?? req.body));
  });

  app.post('/api/arbiter/dry_run', (req, res) => {
    res.json(arbiterNode.dryRunMetabolize(req.body?.signed_record ?? req.body));
  });

  app.post('/api/arbiter/batch', (req, res) => {
    const calls = req.body?.calls;
    if (!Array.isArray(calls)) {
      res.status(400).json({ error: 'Provide { calls: BatchRpcCall[] }' });
      return;
    }
    res.json(arbiterNode.executeBatch(calls as BatchRpcCall[]));
  });

  app.post('/api/agent/onboard', (req, res) => {
    const body = (req.body ?? {}) as Partial<AgentOnboardRequest>;
    if (!body.declared_family || typeof body.declared_family !== 'string') {
      res.status(400).json({ error: 'Provide declared_family string and behavioral_vector[8]' });
      return;
    }
    const result = arbiterNode.onboardAgentSpore({
      id: typeof body.id === 'string' ? body.id : undefined,
      declared_family: body.declared_family,
      atp_budget: typeof body.atp_budget === 'number' ? body.atp_budget : 6000,
      behavioral_vector: Array.isArray(body.behavioral_vector) ? body.behavioral_vector : [0, 0, 1, 0, 1, 1, 0, 1],
    });
    res.json(result);
  });

  // --- sigma-glyph==0.8.0 Checkpoints, Controlled Forgetting & Live Escrow ---
  app.post('/api/thermo/pause', (_req, res) => {
    res.json(arbiterNode.pauseCheckpoint());
  });

  app.post('/api/thermo/resume', (req, res) => {
    const checkpointId = typeof req.body?.checkpoint_id === 'string' ? req.body.checkpoint_id.trim() : '';
    if (!checkpointId) {
      res.status(400).json({ error: 'Provide checkpoint_id string' });
      return;
    }
    res.json(arbiterNode.resumeCheckpoint(checkpointId));
  });

  app.post('/api/thermo/compile-recipe', (_req, res) => {
    res.json(arbiterNode.compileRecipeWithForgetting());
  });

  app.post('/api/escrow/anchor', (req, res) => {
    const body = req.body ?? {};
    res.json(
      arbiterNode.anchorPact({
        target_fqdn: typeof body.target_fqdn === 'string' ? body.target_fqdn : undefined,
        author_spore_id: typeof body.author_spore_id === 'string' ? body.author_spore_id : undefined,
        acceptor_spore_id: typeof body.acceptor_spore_id === 'string' ? body.acceptor_spore_id : undefined,
        escrow_atp: typeof body.escrow_atp === 'number' ? body.escrow_atp : undefined,
      }),
    );
  });

  app.post('/api/escrow/slash', (req, res) => {
    const pactId = typeof req.body?.pact_id === 'string' ? req.body.pact_id.trim() : '';
    if (!pactId) {
      res.status(400).json({ error: 'Provide pact_id string' });
      return;
    }
    res.json(
      arbiterNode.challengeAndSlashPact({
        pact_id: pactId,
        challenger_spore_id:
          typeof req.body?.challenger_spore_id === 'string' ? req.body.challenger_spore_id : undefined,
        assertion_killed:
          typeof req.body?.assertion_killed === 'string' ? req.body.assertion_killed : undefined,
      }),
    );
  });

  app.get('/api/sdk/client.ts', (_req, res) => {
    const sdkPath = path.resolve(__dirname, 'src', 'sdk', 'nicheClient.ts');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="nicheClient.ts"');
    res.send(fs.readFileSync(sdkPath, 'utf8'));
  });

  // Mount Vite middleware in dev or serve built static files in prod / Cloud Run
  const distDir = path.resolve(__dirname, 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distDir, 'index.html'));
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);
  if (!isProd || !hasBuiltDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`black-cone arbiter-0 listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start black-cone server:', err);
  process.exit(1);
});
