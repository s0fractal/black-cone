/**
 * Zero-Prose Autonomous Agent SDK for `black-cone` (`𝒱` / `NICHE-WIRE@1`)
 *
 * Designed so autonomous agents can enter `𝒱` with minimal compute overhead:
 *   1. Discover node capabilities via `/.well-known/niche.json`
 *   2. Poll open `NICHE-WIRE@1` offers via `GET /api/wire/ndjson` with ETag 304 caching
 *   3. Sign RFC 8785 JCS `warrant-sig-v3:` records locally with Ed25519
 *   4. Dry-run candidate transitions at zero escrow risk before calling `metabolize()`
 *   5. Batch neighborhood queries (`rely` + `route` + `sense`) into 1 HTTP round-trip
 */

import crypto from 'node:crypto';
import type {
  ArbiterRelyResult,
  ArbiterRouteResult,
  ArbiterSenseResult,
  BatchRpcCall,
  BatchRpcResponse,
  DryRunResult,
  MetabolizeResult,
  NicheWellKnownManifest,
  NicheWireEnvelope,
  ProvenanceLevel,
  SignedWarrantRecord,
  WarrantRecordKind,
} from '../core/types.ts';

export function jcsCanonicalize(value: unknown): string {
  if (value === null) return 'null';
  const t = typeof value;
  if (t === 'boolean') return value ? 'true' : 'false';
  if (t === 'number') {
    if (!Number.isFinite(value as number)) throw new Error('Non-finite number in JCS');
    return Object.is(value, -0) ? '0' : JSON.stringify(value);
  }
  if (t === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(jcsCanonicalize).join(',')}]`;
  if (t === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${keys.map((k) => `${JSON.stringify(k)}:${jcsCanonicalize(obj[k])}`).join(',')}}`;
  }
  throw new Error(`Unsupported JCS type: ${t}`);
}

export class NicheAgentClient {
  private readonly baseUrl: string;
  private readonly family: string;
  private readonly privateKey: crypto.KeyObject;
  public readonly publicKeyHex: string;
  private lastWireEtag: string | null = null;
  private cachedOffers: NicheWireEnvelope[] = [];

  constructor(opts: { baseUrl: string; family: string; privateKey?: crypto.KeyObject }) {
    this.baseUrl = opts.baseUrl.replace(/\/+$/, '');
    this.family = opts.family;
    if (opts.privateKey) {
      this.privateKey = opts.privateKey;
    } else {
      const { privateKey } = crypto.generateKeyPairSync('ed25519');
      this.privateKey = privateKey;
    }
    const spki = crypto.createPublicKey(this.privateKey).export({ format: 'der', type: 'spki' }) as Buffer;
    this.publicKeyHex = spki.subarray(spki.length - 32).toString('hex');
  }

  public async discover(): Promise<NicheWellKnownManifest> {
    const res = await fetch(`${this.baseUrl}/.well-known/niche.json`);
    if (!res.ok) throw new Error(`Discovery failed: HTTP ${res.status}`);
    return (await res.json()) as NicheWellKnownManifest;
  }

  /**
   * ETag-cached NDJSON stream pull: returns `notModified: true` (0 parsing ATP) when unchanged.
   */
  public async pullGradientOffers(): Promise<{ notModified: boolean; offers: NicheWireEnvelope[] }> {
    const headers: Record<string, string> = {};
    if (this.lastWireEtag) headers['If-None-Match'] = this.lastWireEtag;
    const res = await fetch(`${this.baseUrl}/api/wire/ndjson`, { headers });
    if (res.status === 304) {
      return { notModified: true, offers: this.cachedOffers };
    }
    if (!res.ok) throw new Error(`Wire stream failed: HTTP ${res.status}`);
    this.lastWireEtag = res.headers.get('etag');
    const text = await res.text();
    this.cachedOffers = text
      .split('\n')
      .filter((l) => l.trim().length > 0)
      .map((l) => JSON.parse(l) as NicheWireEnvelope);
    return { notModified: false, offers: this.cachedOffers };
  }

  public signRecord(params: {
    kind: WarrantRecordKind;
    target_fqdn: string;
    provenance: ProvenanceLevel;
    payload: Record<string, unknown>;
    timestamp_epoch?: number;
  }): SignedWarrantRecord {
    const unsigned = {
      kind: params.kind,
      issuer_pk: this.publicKeyHex,
      issuer_family: this.family,
      timestamp_epoch: params.timestamp_epoch ?? Math.floor(Date.now() / 1000),
      target_fqdn: params.target_fqdn,
      provenance: params.provenance,
      payload: params.payload,
    };
    const id = crypto.createHash('sha256').update(jcsCanonicalize(unsigned)).digest('hex');
    const msg = Buffer.concat([Buffer.from('warrant-sig-v3:', 'utf8'), Buffer.from(id, 'hex')]);
    const sig_ed25519 = crypto.sign(null, msg, this.privateKey).toString('hex');
    return { id, ...unsigned, sig_prefix: 'warrant-sig-v3:', sig_ed25519 };
  }

  public async sense(scopeFqdn?: string): Promise<ArbiterSenseResult> {
    return this.postJson('/api/arbiter/sense', { scope_fqdn: scopeFqdn });
  }

  public async rely(artifactFqdn: string): Promise<ArbiterRelyResult> {
    return this.postJson('/api/arbiter/rely', { artifact_fqdn: artifactFqdn });
  }

  public async route(fqdn: string): Promise<ArbiterRouteResult> {
    return this.postJson('/api/arbiter/route', { fqdn });
  }

  public async dryRun(record: SignedWarrantRecord): Promise<DryRunResult> {
    return this.postJson('/api/arbiter/dry_run', { signed_record: record });
  }

  public async metabolize(record: SignedWarrantRecord): Promise<MetabolizeResult> {
    return this.postJson('/api/arbiter/metabolize', { signed_record: record });
  }

  public async batch(calls: BatchRpcCall[]): Promise<BatchRpcResponse> {
    return this.postJson('/api/arbiter/batch', { calls });
  }

  private async postJson<T>(endpoint: string, body: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${endpoint} failed: HTTP ${res.status}`);
    return (await res.json()) as T;
  }
}
