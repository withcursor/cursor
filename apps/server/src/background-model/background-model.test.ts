import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { ApiFailure, apiError } from '../api-platform/types.js';
import { createBackgroundModelRoute } from '../routes/background-model.route.js';
import { adapterTextClient, backgroundPrSummary, backgroundTitleGenerator, runWhenGate } from './index.js';

const sel = { adapter: 'fake', model: 'fake-small', connectionId: 'free', badge: 'free' } as never;

describe('background model', () => {
  it('CAPY-163: run_when is gated yes/no by a free fast model and records skip semantics for no', async () => {
    const answers = ['no', 'yes']; const seen: string[] = [];
    const client = async ({ prompt }: { prompt: string }) => { seen.push(prompt); return answers.shift() ?? 'yes'; };
    const gate = runWhenGate(client, async () => sel);
    const input = { runWhen: 'production urgency', prompt: 'triage', payload: { text: 'urgent production outage', secretToken: 'do-not-copy', raw: { secret: 'do-not-copy' } }, model: { adapter: 'fake', model: 'fake-small' } };
    expect(await gate(input)).toBe(false);
    expect(await gate(input)).toBe(true);
    expect(seen[0]).toContain('Answer only yes or no'); expect(seen[0]).toContain('<untrusted source="issue.body"'); expect(seen[0]).not.toContain('do-not-copy');
    const paid = runWhenGate(client, async () => ({ adapter: 'fake', model: 'fake-small', connectionId: 'key', badge: 'key' }) as never);
    const calls = seen.length;
    expect(await paid(input)).toBe(false); expect(seen).toHaveLength(calls);
  });

  it('CAPY-338: titles and PR summaries use the resolved background model; absent configuration falls offline', async () => {
    const prompts: string[] = [];
    const recording = async (input: Parameters<typeof adapterTextClient>[0]) => { prompts.push(input.prompt); return adapterTextClient(input); };
    const title = backgroundTitleGenerator(recording, async () => sel, async (m) => `offline:${m.at(-1)}`);
    expect(await title({ messages: ['please fix login redirect'], instructions: [], userId: 'u' })).toBe('Hello');
    const pr = await backgroundPrSummary({ userId: 'u', title: 'Fix', diff: 'diff --git a a' }, recording, async () => sel);
    expect(pr?.text).toBe('Hello'); expect(pr?.selection).toMatchObject({ connectionId: 'free' });
    expect(prompts[0]).toContain('<untrusted source="issue.body"'); expect(prompts[1]).toContain('<untrusted source="pr.body"');
    const offline = backgroundTitleGenerator(recording, async () => { throw new Error('none'); }, async (m) => `offline:${m.at(-1)}`);
    expect(await offline({ messages: ['fallback title'], instructions: [] })).toBe('offline:fallback title');
    expect(await backgroundPrSummary({ userId: 'u', title: 'x', diff: 'y' }, recording, async () => { throw new Error('none'); })).toBeNull();
  });
  it('CAPY-338 integration surface: the PR-summary route uses the real fake adapter and falls offline without a resolver', async () => {
    expect(await adapterTextClient({ prompt: 'probe', selection: sel })).toBe('Hello');
    const onError = (err: Error, c: any) => err instanceof ApiFailure ? apiError(c, err.kind, err.message) : c.json({ error: String(err) }, 500);
    const app = new Hono(); app.onError(onError);
    app.use(async (c, next) => { c.set('userId' as never, 'usr_bg' as never); await next(); });
    app.route('/api/v1', createBackgroundModelRoute({ client: adapterTextClient, resolve: async () => sel }).app);
    const res = await app.request('http://local/api/v1/background-model/pr-summary', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Fix login', diff: 'diff --git a/a b/a' }) });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ summary: 'Hello', offline: false, model: { adapter: 'fake', connectionId: 'free' } });
    const offlineApp = new Hono();
    offlineApp.use(async (c, next) => { c.set('userId' as never, 'usr_bg' as never); await next(); });
    offlineApp.route('/api/v1', createBackgroundModelRoute({ client: adapterTextClient, resolve: async () => { throw new Error('none'); } }).app);
    const offline = await offlineApp.request('http://local/api/v1/background-model/pr-summary', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Fix login', diff: 'diff --git a/a b/a' }) });
    expect(await offline.json()).toEqual({ summary: null, offline: true });
    const large = await app.request('http://local/api/v1/background-model/pr-summary', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'x', diff: 'x'.repeat(200_000) }) });
    expect(large.status).toBe(413);
  });
});
