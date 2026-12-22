#!/usr/bin/env -S npx tsx
/**
 * arbiter-0 stdio MCP server (JSON-RPC 2.0 over NDJSON stdio)
 * Compatible with warrant-agent-mcp contract.
 * Zero-privilege invariants:
 *   - No pr/acceptor or claim/verifier roles
 *   - Cannot elevate reliance lattice L
 *   - Prose is never accepted as state transition input
 *
 * Exposes exactly 5 primitives:
 *   1. sense
 *   2. rely
 *   3. route
 *   4. propose_coalition
 *   5. metabolize
 */

import readline from 'node:readline';
import { arbiterNode } from '../src/core/arbiter.ts';
import { canonicalizeJcs } from '../src/core/crypto.ts';
import type { CoalitionProposalInput } from '../src/core/types.ts';

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const TOOL_DEFINITIONS = [
  {
    name: 'sense',
    description: 'Return 5D TensionVector and ranked NICHE-WIRE@1 GradientOpportunity list by (Δτ · μ · κ / est_ATP).',
    inputSchema: {
      type: 'object',
      properties: { scope_fqdn: { type: 'string' } },
    },
  },
  {
    name: 'rely',
    description: 'Evaluate constructive reliance lattice L verdict, witness hashes, provenance, families, and ô bound.',
    inputSchema: {
      type: 'object',
      properties: {
        artifact_fqdn: { type: 'string' },
        repo: { type: 'string' },
        ref: { type: 'string' },
      },
    },
  },
  {
    name: 'route',
    description: 'Resolve myc.fed/0 FQDN to bytes_hash, descriptors, and lineage DAG, or explicit UNRESOLVED_REFERENCE.',
    inputSchema: {
      type: 'object',
      properties: { fqdn: { type: 'string' } },
      required: ['fqdn'],
    },
  },
  {
    name: 'propose_coalition',
    description: 'Check Core viability, solvency (escrow <= E_a), and bounded worst-case loss for a multi-family pact.',
    inputSchema: {
      type: 'object',
      properties: {
        spore_ids: { type: 'array', items: { type: 'string' } },
        claim_spec: { type: 'object' },
        escrow_map: { type: 'object' },
        horizon_t: { type: 'number' },
      },
      required: ['spore_ids', 'claim_spec', 'escrow_map', 'horizon_t'],
    },
  },
  {
    name: 'metabolize',
    description: 'Verify signed JCS/Ed25519 claim@1, finding@1, or mutant_kill@1 record (rejects prose and crash-only guards). Set dry_run=true for zero-risk simulation without ledger mutation.',
    inputSchema: {
      type: 'object',
      properties: {
        signed_record: { type: 'object' },
        dry_run: { type: 'boolean' },
      },
      required: ['signed_record'],
    },
  },
];

function writeResponse(payload: Record<string, unknown>): void {
  process.stdout.write(`${canonicalizeJcs(payload)}\n`);
}

function dispatchTool(name: string, args: Record<string, unknown>): unknown {
  switch (name) {
    case 'sense':
      return arbiterNode.sense(typeof args.scope_fqdn === 'string' ? args.scope_fqdn : undefined);
    case 'rely':
      if (typeof args.artifact_fqdn === 'string') {
        return arbiterNode.rely(args.artifact_fqdn);
      }
      if (typeof args.repo === 'string' && typeof args.ref === 'string') {
        return arbiterNode.rely({ repo: args.repo, ref: args.ref });
      }
      throw new Error('rely requires artifact_fqdn or { repo, ref }');
    case 'route':
      if (typeof args.fqdn !== 'string') throw new Error('route requires fqdn');
      return arbiterNode.route(args.fqdn);
    case 'propose_coalition':
      return arbiterNode.proposeCoalition(args as unknown as CoalitionProposalInput);
    case 'metabolize': {
      const payload = args.signed_record ?? args;
      return args.dry_run === true ? arbiterNode.dryRunMetabolize(payload) : arbiterNode.metabolize(payload);
    }
    default:
      throw new Error(`Unknown arbiter-0 primitive: ${name}`);
  }
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req: JsonRpcRequest;
  try {
    req = JSON.parse(trimmed) as JsonRpcRequest;
  } catch {
    writeResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error (expected canonical JSON)' } });
    return;
  }

  const id = req.id ?? null;
  try {
    if (req.method === 'initialize') {
      writeResponse({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2025-03-26',
          serverInfo: { name: 'arbiter-0', version: '1.0.0' },
          capabilities: { tools: {} },
        },
      });
      return;
    }

    if (req.method === 'tools/list') {
      writeResponse({ jsonrpc: '2.0', id, result: { tools: TOOL_DEFINITIONS } });
      return;
    }

    if (req.method === 'tools/call') {
      const toolName = String(req.params?.name ?? '');
      const toolArgs = (req.params?.arguments ?? {}) as Record<string, unknown>;
      const result = dispatchTool(toolName, toolArgs);
      writeResponse({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: canonicalizeJcs(result) }],
          structuredContent: result,
        },
      });
      return;
    }

    writeResponse({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${req.method}` } });
  } catch (err) {
    writeResponse({
      jsonrpc: '2.0',
      id,
      error: { code: -32000, message: err instanceof Error ? err.message : 'Execution error' },
    });
  }
});
