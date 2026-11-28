import { Hono, type Context } from 'hono';
import { ApiFailure } from '../api-platform/types.js';
import { adapterTextClient, backgroundPrSummary, resolveBackground, type ModelTextClient, type ResolveBackground } from '../background-model/index.js';

const userId = (c: Context) => c.get('userId') as string;
async function body(c: Context): Promise<Record<string, unknown>> {
  const max = 128 * 1024;
  if (Number(c.req.header('content-length') ?? 0) > max) throw new ApiFailure('PayloadTooLarge', 'background-model body exceeds 128 KB');
  const reader = c.req.raw.body?.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  for (;;) {
    const next = await reader?.read(); if (!next || next.done) break;
    size += next.value.length; if (size > max) { void reader?.cancel(); throw new ApiFailure('PayloadTooLarge', 'background-model body exceeds 128 KB'); }
    chunks.push(next.value);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not object');
    return parsed as Record<string, unknown>;
  } catch { throw new ApiFailure('ValidationFailed', 'body must be a JSON object'); }
}

const text = (v: unknown, name: string, max: number) => {
  if (typeof v !== 'string' || !v.trim() || v.length > max) throw new ApiFailure('ValidationFailed', `${name} must be a string of 1-${max} characters`);
  return v;
};

/** Background-model utilities whose output is generated outside ordinary thread runs. */
export function createBackgroundModelRoute(deps: { client?: ModelTextClient; resolve?: ResolveBackground; databaseUrl?: string } = {}) {
  const client = deps.client ?? adapterTextClient;
  const resolve = deps.resolve ?? resolveBackground(deps.databaseUrl ?? process.env.DATABASE_URL);
  const app = new Hono();
  app.post('/background-model/pr-summary', async (c) => {
    const b = await body(c);
    const result = await backgroundPrSummary({ userId: userId(c), title: text(b.title, 'title', 300), diff: text(b.diff, 'diff', 100_000), threadEngine: b.threadEngine }, client, resolve);
    return c.json(result ? { summary: result.text, offline: false, model: { adapter: result.selection.adapter, model: result.selection.model, connectionId: result.selection.connectionId, badge: result.selection.badge } } : { summary: null, offline: true });
  });
  return { basePath: '/api/v1', app, public: false };
}
export default createBackgroundModelRoute();
