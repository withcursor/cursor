import { createHash, createPublicKey, randomBytes, verify as verifySignature, type KeyObject } from 'node:crypto';
import type pg from 'pg';

export type PluginManifestEnvelope = Record<string, unknown> & {
  key?: unknown;
  version?: unknown;
  signature?: unknown;
};
export type PublisherKeys = Record<string, string>;
export type PluginVerification = {
  pluginKey: string;
  version: string;
  hash: string;
  keyId: string;
  verified: boolean;
  status: 'Verified' | 'Unverified';
  error?: string;
};
type Row = Record<string, unknown>;
const id = () => `plv_${randomBytes(8).toString('hex')}`;
export function canonicalJson(value: unknown): string {
  if (typeof value === 'number' && !Number.isFinite(value)) throw new Error('manifest contains a non-finite number');
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value as Row).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson((value as Row)[k])}`).join(',')}}`;
  return JSON.stringify(value);
}
export function unsignedManifest(manifest: PluginManifestEnvelope): Row {
  const copy = { ...manifest } as Row;
  delete copy.signature;
  return copy;
}
export function manifestHash(manifest: PluginManifestEnvelope): string {
  return createHash('sha256').update(canonicalJson(unsignedManifest(manifest))).digest('hex');
}
function signatureParts(manifest: PluginManifestEnvelope): { keyId: string; hash: string; signature: string } {
  const sig = manifest.signature;
  if (!sig || typeof sig !== 'object' || Array.isArray(sig)) throw new Error('plugin manifest signature is missing');
  const x = sig as Row;
  if (x.algorithm !== 'ed25519' || typeof x.keyId !== 'string' || typeof x.hash !== 'string' || !/^[a-f0-9]{64}$/.test(x.hash) || typeof x.signature !== 'string') throw new Error('plugin manifest signature must be ed25519 with keyId, sha256 hash and signature');
  return { keyId: x.keyId, hash: x.hash, signature: x.signature };
}
export function publicKey(value: string): KeyObject {
  const trimmed = value.trim();
  if (trimmed.includes('BEGIN PUBLIC KEY')) return createPublicKey(trimmed);
  return createPublicKey({ key: Buffer.from(trimmed, 'base64url'), format: 'der', type: 'spki' });
}
export function verifyPluginManifest(manifest: PluginManifestEnvelope, publishers: PublisherKeys): Omit<PluginVerification, 'status'> {
  const pluginKey = typeof manifest.key === 'string' ? manifest.key : '';
  const version = typeof manifest.version === 'string' ? manifest.version : '';
  if (!pluginKey || !version) throw new Error('plugin manifest key and version are required');
  const sig = signatureParts(manifest);
  const actualHash = manifestHash(manifest);
  if (sig.hash !== actualHash) return { pluginKey, version, hash: actualHash, keyId: sig.keyId, verified: false, error: 'manifest hash does not match signature hash' };
  const key = publishers[sig.keyId];
  if (!key) return { pluginKey, version, hash: actualHash, keyId: sig.keyId, verified: false, error: 'publisher key is not configured' };
  let verified = false;
  try { const keyObject = publicKey(key); verified = keyObject.asymmetricKeyType === 'ed25519' && verifySignature(null, Buffer.from(actualHash, 'hex'), keyObject, Buffer.from(sig.signature, 'base64url')) } catch { verified = false }
  return { pluginKey, version, hash: actualHash, keyId: sig.keyId, verified, ...(verified ? {} : { error: 'signature verification failed' }) };
}
export function publisherKeysFromEnv(env = process.env): PublisherKeys {
  const raw = env.FLOTILLA_PLUGIN_PUBLISHER_KEYS;
  if (!raw) return {};
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('FLOTILLA_PLUGIN_PUBLISHER_KEYS must be a JSON object');
  return Object.fromEntries(Object.entries(parsed as Row).filter(([,v]) => typeof v === 'string')) as PublisherKeys;
}
export class PluginVerificationService {
  constructor(readonly pool: pg.Pool, readonly publishers: PublisherKeys = publisherKeysFromEnv()) {}
  async verify(manifest: PluginManifestEnvelope): Promise<PluginVerification> {
    let result: Omit<PluginVerification, 'status'>;
    try { result = verifyPluginManifest(manifest, this.publishers) } catch (error) {
      const pluginKey = typeof manifest.key === 'string' ? manifest.key : 'unknown';
      const version = typeof manifest.version === 'string' ? manifest.version : 'unknown';
      let fallbackHash = 'unhashable';
      try { fallbackHash = manifestHash(manifest) } catch { /* the original error is reported below */ }
      result = { pluginKey, version, hash: fallbackHash, keyId: '', verified: false, error: error instanceof Error ? error.message : String(error) };
    }
    const status = result.verified ? 'Verified' as const : 'Unverified' as const;
    await this.pool.query(`INSERT INTO plugin_verifications (id,plugin_key,version,hash,key_id,verified,error) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [id(), result.pluginKey, result.version, result.hash, result.keyId, result.verified, result.error ?? null]);
    return { ...result, status };
  }
  async history(pluginKey: string): Promise<PluginVerification[]> {
    const rows = (await this.pool.query('SELECT plugin_key,version,hash,key_id,verified,error FROM plugin_verifications WHERE plugin_key=$1 ORDER BY created_at DESC', [pluginKey])).rows as Row[];
    return rows.map((r) => ({ pluginKey: String(r.plugin_key), version: String(r.version), hash: String(r.hash), keyId: String(r.key_id), verified: r.verified === true, status: r.verified === true ? 'Verified' : 'Unverified', ...(r.error ? { error: String(r.error) } : {}) }));
  }
}
