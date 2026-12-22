import crypto from 'node:crypto';
import { blake3 } from '@noble/hashes/blake3.js';
import type { NicheWireEnvelope, SignedWarrantRecord, WarrantRecordKind, ProvenanceLevel } from './types.ts';

// ASN.1 DER prefixes for 32-byte raw Ed25519 keys (RFC 8410)
const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export interface Ed25519Keypair {
  publicKeyHex: string;
  privateKeyObj: crypto.KeyObject;
  publicKeyObj: crypto.KeyObject;
}

/**
 * RFC 8785 JSON Canonicalization Scheme (JCS):
 * - Object keys sorted lexicographically by UTF-16 code units
 * - No whitespace
 * - ES6/V8 IEEE-754 Number serialization (rejecting NaN / Infinity)
 */
export function canonicalizeJcs(value: unknown): string {
  if (value === null) return 'null';
  const t = typeof value;
  if (t === 'boolean') return value ? 'true' : 'false';
  if (t === 'number') {
    if (!Number.isFinite(value as number)) {
      throw new Error('JCS error: non-finite number cannot be serialized');
    }
    return Object.is(value, -0) ? '0' : JSON.stringify(value);
  }
  if (t === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalizeJcs(item)).join(',')}]`;
  }
  if (t === 'object') {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalizeJcs(obj[k])}`);
    return `{${entries.join(',')}}`;
  }
  throw new Error(`JCS error: unsupported type ${t}`);
}

export function sha256Hex(input: string | Buffer | Uint8Array): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function blake3Hex(input: string | Buffer | Uint8Array): string {
  const bytes = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return Buffer.from(blake3(bytes)).toString('hex');
}

/**
 * Derive a deterministic Ed25519 keypair from a seed label (for reproducible golden vectors & local spores).
 */
export function deriveEd25519Keypair(seedLabel: string): Ed25519Keypair {
  const seed32 = crypto.createHash('sha256').update(`black-cone:ed25519:${seedLabel}`).digest();
  const pkcs8Der = Buffer.concat([ED25519_PKCS8_PREFIX, seed32]);
  const privateKeyObj = crypto.createPrivateKey({ key: pkcs8Der, format: 'der', type: 'pkcs8' });
  const publicKeyObj = crypto.createPublicKey(privateKeyObj);
  const spkiDer = publicKeyObj.export({ format: 'der', type: 'spki' }) as Buffer;
  const rawPub = spkiDer.subarray(spkiDer.length - 32);
  return {
    publicKeyHex: rawPub.toString('hex'),
    privateKeyObj,
    publicKeyObj,
  };
}

/**
 * Generate a fresh random Ed25519 keypair (used for Thesis 2 Spore Forking).
 */
export function generateFreshEd25519Keypair(): Ed25519Keypair {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spkiDer = publicKey.export({ format: 'der', type: 'spki' }) as Buffer;
  const rawPub = spkiDer.subarray(spkiDer.length - 32);
  return {
    publicKeyHex: rawPub.toString('hex'),
    privateKeyObj: privateKey,
    publicKeyObj: publicKey,
  };
}

export function publicKeyFromHex(publicKeyHex: string): crypto.KeyObject {
  if (!/^[0-9a-fA-F]{64}$/.test(publicKeyHex)) {
    throw new Error('Invalid Ed25519 public key hex (expected 64 hex chars)');
  }
  const raw = Buffer.from(publicKeyHex, 'hex');
  const spkiDer = Buffer.concat([ED25519_SPKI_PREFIX, raw]);
  return crypto.createPublicKey({ key: spkiDer, format: 'der', type: 'spki' });
}

/**
 * Sign a Warrant 3 record using exact spec:
 * id = sha256(JCS(unsignedRecord))
 * sig = Ed25519.sign(b"warrant-sig-v3:" + bytes.fromhex(id))
 */
export function signWarrantRecord(
  params: {
    kind: WarrantRecordKind;
    issuer_family: string;
    timestamp_epoch: number;
    target_fqdn: string;
    provenance: ProvenanceLevel;
    payload: Record<string, unknown>;
  },
  keypair: Ed25519Keypair,
): SignedWarrantRecord {
  const unsignedBody = {
    kind: params.kind,
    issuer_pk: keypair.publicKeyHex,
    issuer_family: params.issuer_family,
    timestamp_epoch: params.timestamp_epoch,
    target_fqdn: params.target_fqdn,
    provenance: params.provenance,
    payload: params.payload,
  };
  const jcs = canonicalizeJcs(unsignedBody);
  const id = sha256Hex(jcs);
  const message = Buffer.concat([Buffer.from('warrant-sig-v3:', 'utf8'), Buffer.from(id, 'hex')]);
  const sig = crypto.sign(null, message, keypair.privateKeyObj).toString('hex');

  return {
    id,
    ...unsignedBody,
    sig_prefix: 'warrant-sig-v3:',
    sig_ed25519: sig,
  };
}

export function verifyWarrantRecord(record: SignedWarrantRecord): { valid: boolean; reason: string } {
  try {
    if (record.sig_prefix !== 'warrant-sig-v3:') {
      return { valid: false, reason: 'Invalid signature prefix (expected warrant-sig-v3:)' };
    }
    const unsignedBody = {
      kind: record.kind,
      issuer_pk: record.issuer_pk,
      issuer_family: record.issuer_family,
      timestamp_epoch: record.timestamp_epoch,
      target_fqdn: record.target_fqdn,
      provenance: record.provenance,
      payload: record.payload,
    };
    const expectedId = sha256Hex(canonicalizeJcs(unsignedBody));
    if (expectedId !== record.id) {
      return { valid: false, reason: `JCS digest mismatch: expected ${expectedId.slice(0, 12)}, got ${record.id.slice(0, 12)}` };
    }
    const message = Buffer.concat([Buffer.from('warrant-sig-v3:', 'utf8'), Buffer.from(record.id, 'hex')]);
    const pubObj = publicKeyFromHex(record.issuer_pk);
    const ok = crypto.verify(null, message, pubObj, Buffer.from(record.sig_ed25519, 'hex'));
    return ok
      ? { valid: true, reason: 'Valid warrant-sig-v3 Ed25519 signature over RFC 8785 JCS digest' }
      : { valid: false, reason: 'Ed25519 signature verification failed' };
  } catch (err) {
    return { valid: false, reason: err instanceof Error ? err.message : 'Verification error' };
  }
}

/**
 * Sign a NICHE-WIRE@1 envelope (compatible with myc.fed/0 + warrant-sig-v3 JCS canonicalization).
 */
export function signNicheWireEnvelope(
  unsigned: Omit<NicheWireEnvelope, 'sig_ed25519' | 'issuer_pk'>,
  keypair: Ed25519Keypair,
): NicheWireEnvelope {
  const body = { ...unsigned, issuer_pk: keypair.publicKeyHex };
  const jcs = canonicalizeJcs(body);
  const digest = sha256Hex(jcs);
  const message = Buffer.concat([Buffer.from('warrant-sig-v3:', 'utf8'), Buffer.from(digest, 'hex')]);
  const sig = crypto.sign(null, message, keypair.privateKeyObj).toString('hex');
  return {
    ...body,
    sig_ed25519: sig,
  };
}

export function verifyNicheWireEnvelope(env: NicheWireEnvelope): { valid: boolean; digest: string; reason: string } {
  try {
    if (env.proto !== 'niche-wire@1') {
      return { valid: false, digest: '', reason: `Unsupported proto: ${String(env.proto)}` };
    }
    const { sig_ed25519, ...unsigned } = env;
    const jcs = canonicalizeJcs(unsigned);
    const digest = sha256Hex(jcs);
    const message = Buffer.concat([Buffer.from('warrant-sig-v3:', 'utf8'), Buffer.from(digest, 'hex')]);
    const pubObj = publicKeyFromHex(env.issuer_pk);
    const ok = crypto.verify(null, message, pubObj, Buffer.from(sig_ed25519, 'hex'));
    return ok
      ? { valid: true, digest, reason: 'NICHE-WIRE@1 envelope verified (RFC 8785 JCS + Ed25519)' }
      : { valid: false, digest, reason: 'NICHE-WIRE@1 Ed25519 signature mismatch' };
  } catch (err) {
    return { valid: false, digest: '', reason: err instanceof Error ? err.message : 'Envelope verification error' };
  }
}

/**
 * Addressing Functor N: h -> h.<h[:12]>.<kind>.myc.md
 */
export function formatMycFqdn(bytesHashHex: string, kind: string): string {
  const clean = bytesHashHex.replace(/^sha256:/, '').toLowerCase();
  return `h.${clean.slice(0, 12)}.${kind}.myc.md`;
}

/**
 * Golden myc.fed/0 verification vector (mirrors s0fractal/myc tests/vectors/fed0.json contract).
 */
export function verifyFed0GoldenVector(): {
  valid: boolean;
  protocol: 'myc.fed/0';
  vectorId: string;
  digestSha256: string;
  jcsCanonicalLength: number;
  signatureVerified: boolean;
} {
  const hubKey = deriveEd25519Keypair('myc.fed0.golden.hub.62be1891');
  const payload = {
    protocol: 'myc.fed/0',
    kind: 'NamingProof',
    hub: 'https://myc.md/fed/v0',
    commit: '62be1891',
    fqdn: 'h.8f3a1c902b4d.tension.contradiction.myc.md',
    authority: 'none',
    issuer_pk: hubKey.publicKeyHex,
  };
  const canonical = canonicalizeJcs(payload);
  const digest = sha256Hex(canonical);
  const msg = Buffer.concat([Buffer.from('myc.fed/0:', 'utf8'), Buffer.from(digest, 'hex')]);
  const sig = crypto.sign(null, msg, hubKey.privateKeyObj);
  const verified = crypto.verify(null, msg, hubKey.publicKeyObj, sig);

  return {
    valid: verified,
    protocol: 'myc.fed/0',
    vectorId: 'fed0-golden-62be1891',
    digestSha256: digest,
    jcsCanonicalLength: canonical.length,
    signatureVerified: verified,
  };
}
