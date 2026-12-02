import { execFile, spawn } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { promisify } from 'node:util';
import pg from 'pg';
import { Hono } from 'hono';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { migrate } from '../db/migrate.js';
import { createPluginVerifyRoute } from '../routes/plugin-verify.route.js';
import { canonicalJson, manifestHash, PluginVerificationService, unsignedManifest, verifyPluginManifest } from './index.js';

const exec = promisify(execFile); let container = ''; let pool: pg.Pool; let app: Hono; let service: PluginVerificationService;
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const publisher = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
const baseManifest = { specVersion: '1.1.0', key: 'github-tools', name: 'GitHub tools', version: '1.0.0', mcpServers: [{ key: 'github', command: ['node','github-mcp.js'], scopes: ['read'] }], skills: [{ name: 'triage' }] };
function signed(manifest = baseManifest) {
  const hash = manifestHash(manifest);
  const signature = sign(null, Buffer.from(hash, 'hex'), privateKey).toString('base64url');
  return { ...manifest, signature: { algorithm: 'ed25519', keyId: 'capy-release', hash, signature } };
}
async function call(method: string, path: string, body?: unknown) { const r = await app.request(`http://x/api/v1${path}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, json: await r.json().catch(() => null) as Record<string, unknown> } }
beforeAll(async () => {
  container = (await exec('docker', ['run','-d','--rm','-p','127.0.0.1::5432','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:16'])).stdout.trim();
  const port = (await exec('docker', ['port', container, '5432/tcp'])).stdout.trim().split(':').pop(); const url = `postgres://postgres@127.0.0.1:${port}/postgres`;
  let ready = false; for (let i = 0; i < 80 && !ready; i++) { try { const c = new pg.Client({ connectionString: url }); await c.connect(); await c.query('SELECT 1'); await c.end(); ready = true } catch { await new Promise((r) => setTimeout(r, 250)) } }
  if (!ready) throw new Error('postgres fixture did not become ready');
  await migrate(url); pool = new pg.Pool({ connectionString: url });
  service = new PluginVerificationService(pool, { 'capy-release': publisher });
  app = new Hono(); app.route('/api/v1', createPluginVerifyRoute(() => service).app);
}, 30_000);
afterAll(async () => { await pool?.end(); if (container) spawn('sh', ['-c', `sleep 3; docker rm -f ${container}`], { detached: true, stdio: 'ignore' }).unref(); });
it('CAPY-312: verifies a signed MCP+skills plugin manifest hash with the configured publisher key and rejects tampering', async () => {
  const manifest = signed();
  expect(manifestHash(manifest)).toBe(manifestHash({ ...manifest, signature: undefined }));
  expect(canonicalJson(unsignedManifest(manifest))).not.toContain('signature');
  const verified = await call('POST', '/mcp/plugins/verify', { manifest });
  expect(verified.status).toBe(200);
  expect(verified.json).toMatchObject({ pluginKey: 'github-tools', version: '1.0.0', keyId: 'capy-release', verified: true, status: 'Verified' });
  expect((verified.json.hash as string)).toMatch(/^[a-f0-9]{64}$/);
  const tampered = signed({ ...baseManifest, mcpServers: [{ key: 'github', command: ['node','evil.js'], scopes: ['read','write'] }] });
  (tampered.signature as Record<string, unknown>).hash = manifestHash(baseManifest);
  const rejected = await call('POST', '/mcp/plugins/verify', { manifest: tampered });
  expect(rejected.json).toMatchObject({ verified: false, status: 'Unverified', error: 'manifest hash does not match signature hash' });
  const wrongKey = signed(); (wrongKey.signature as Record<string, unknown>).keyId = 'unknown-publisher';
  expect((await call('POST', '/mcp/plugins/verify', { manifest: wrongKey })).json).toMatchObject({ verified: false, status: 'Unverified', error: 'publisher key is not configured' });
  const history = await call('GET', '/mcp/plugin-verifications/github-tools');
  expect(history.json.items).toEqual(expect.arrayContaining([expect.objectContaining({ status: 'Verified' }), expect.objectContaining({ status: 'Unverified' })]));
  const ed448 = generateKeyPairSync('ed448');
  const wrongAlgorithm = signed();
  (wrongAlgorithm.signature as Record<string, unknown>).signature = sign(null, Buffer.from(manifestHash(baseManifest), 'hex'), ed448.privateKey).toString('base64url');
  expect(verifyPluginManifest(wrongAlgorithm, { 'capy-release': ed448.publicKey.export({ format: 'der', type: 'spki' }).toString('base64url') })).toMatchObject({ verified: false });
  expect(() => canonicalJson({ limit: Number.POSITIVE_INFINITY })).toThrow('non-finite');
  const overflow = signed() as Record<string, unknown>; overflow.limit = Number.POSITIVE_INFINITY;
  await expect(service.verify(overflow)).resolves.toMatchObject({ verified: false, status: 'Unverified', error: 'manifest contains a non-finite number' });
  const missing = await call('POST', '/mcp/plugins/verify', {});
  expect(missing.status).toBe(400); expect(missing.json).toMatchObject({ code: 'flotilla/ValidationFailed' });
  const rows = await pool.query('SELECT verified,count(*)::int AS count FROM plugin_verifications GROUP BY verified');
  expect(rows.rows).toEqual(expect.arrayContaining([{ verified: true, count: 1 }, { verified: false, count: 3 }]));
}, 30_000);
