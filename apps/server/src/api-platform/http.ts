import { createHash, createHmac, randomBytes } from 'node:crypto';
import type { Context, Next } from 'hono';
import { masterKey } from '../secrets/vault.js';
import { apiPlatformStore } from './store.js';
import { ApiFailure, apiError, type ApiPrincipal } from './types.js';

const canonical = (v: unknown): string => Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}` : JSON.stringify(v ?? null);
let processKey: Buffer | undefined;
function idempotencyKey(): Buffer {
  if (processKey) return processKey;
  try { return (processKey = masterKey()); } catch { return (processKey = randomBytes(32)); }
}
/** Keyed so a database reader cannot brute-force low-entropy request fields (notably env values) from the fingerprint. */
export function idempotencyFingerprint(principalId: string, body: unknown): string {
  return createHmac('sha256', idempotencyKey()).update(`${principalId}\n${canonical(body)}`).digest('hex');
}
export function legacyIdempotencyFingerprint(body: unknown): string {
  return createHash('sha256').update(canonical(body)).digest('hex');
}
function redactKeys(value: unknown, keys: Set<string>): unknown {
  // Idempotent-create responses are flat resource objects. Only redact top-level string secrets:
  // nested user conditions may legitimately use the same names, and null must remain null.
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, keys.has(k) && typeof v === 'string' ? '<redacted>' : v]));
}
function redactedBody(body: string, contentType: string, header: string | null): string {
  if (!header || !contentType.includes('application/json')) return body;
  const keys = new Set(header.split(',').map((x) => x.trim()).filter(Boolean));
  try { return JSON.stringify(redactKeys(JSON.parse(body), keys)); } catch { return body; }
}

async function boundedJson(c: Context): Promise<Record<string, unknown> | null> {
  const max = 4 * 1024 * 1024;
  if (Number(c.req.header('content-length') ?? 0) > max) throw new ApiFailure('PayloadTooLarge', 'request body exceeds 4 MiB');
  const reader = c.req.raw.body?.getReader(); if (!reader) return null;
  const chunks: Uint8Array[] = []; let size = 0;
  for (;;) {
    const next = await reader.read(); if (next.done) break;
    size += next.value.length;
    if (size > max) { void reader.cancel(); throw new ApiFailure('PayloadTooLarge', 'request body exceeds 4 MiB'); }
    chunks.push(next.value);
  }
  const bytes = Buffer.concat(chunks);
  c.req.raw = new Request(c.req.raw.url, { method: c.req.raw.method, headers: c.req.raw.headers, body: bytes.length ? bytes : null });
  if (!bytes.length) return null;
  try {
    const parsed = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, '')) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch { return null; }
}

/** Replays a create with the same requestId (body) or Idempotency-Key (header) for the same principal. */
export async function withIdempotency(c: Context, next: Next): Promise<Response | void> {
  // Mint responses carry a raw token; never store or replay them.
  if (c.req.method !== 'POST' || c.req.path === '/api/v1/api-keys') return next();
  const body = (await boundedJson(c)) as { requestId?: unknown } | null;
  const requestId = typeof body?.requestId === 'string' && body.requestId ? body.requestId : c.req.header('idempotency-key');
  if (!requestId) return next();
  if (requestId.length > 200) return apiError(c, 'ValidationFailed', 'requestId too long');
  const principal = c.get('principal') as ApiPrincipal;
  const store = apiPlatformStore();
  const fingerprint = idempotencyFingerprint(principal.userId, body);
  const begun = await store.beginRequest(principal.userId, requestId, c.req.method, c.req.path, fingerprint, legacyIdempotencyFingerprint(body));
  if (begun.state === 'conflict') return apiError(c, 'Conflict', 'requestId was already used for a different request');
  if (begun.state === 'pending') return apiError(c, 'RequestInProgress', 'a request with this requestId is still in progress');
  if (begun.state === 'replay') return new Response(begun.status === 204 ? null : begun.body, { status: begun.status, headers: { 'content-type': begun.contentType, 'idempotent-replayed': 'true' } });
  try {
    await next();
  } catch (err) {
    await store.finishRequest(principal.userId, requestId, null);
    throw err;
  }
  const type = c.res.headers.get('content-type') ?? 'application/json';
  const ok = c.res.status >= 200 && c.res.status < 300 && !type.includes('event-stream');
  const responseBody = redactedBody(await c.res.clone().text(), type, c.res.headers.get('x-flotilla-redact-keys'));
  await store.finishRequest(principal.userId, requestId, ok ? { status: c.res.status, body: responseBody, contentType: type } : null);

}
