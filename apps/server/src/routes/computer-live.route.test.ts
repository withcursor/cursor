import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { createComputerLiveRoute } from './computer-live.route.js';
import type { ComputerLiveService } from '../computer-live/index.js';

describe('computer live route', () => {
  it('routes start frame input and end through the owner-aware service', async () => {
    const calls: string[] = [];
    const inner = createComputerLiveRoute({
      async start(u: string, t: string) { calls.push(`start:${u}:${t}`); return { state: 'open' }; },
      async end(u: string, t: string) { calls.push(`end:${u}:${t}`); return { closed: true }; },
      async frame(u: string, t: string) { calls.push(`frame:${u}:${t}`); return { base64: 'png' }; },
      async input(u: string, t: string, input: { type: string }) { calls.push(`input:${u}:${t}:${(input as { type: string }).type}`); return { ok: true }; }
    } as unknown as ComputerLiveService);
    const app = new Hono(); app.use('*', async (c, n) => { (c as unknown as { set(key: string, value: string): void }).set('userId', 'u'); await n(); }); app.route(inner.basePath, inner.app);
    expect((await app.request('/api/v1/threads/cap/computer/takeover', { method: 'POST' })).status).toBe(200);
    expect((await app.request('/api/v1/threads/cap/computer/frame')).status).toBe(200);
    expect((await app.request('/api/v1/threads/cap/computer/input', { method: 'POST', body: JSON.stringify({ type: 'click', x: 1, y: 2 }) })).status).toBe(200);
    expect((await app.request('/api/v1/threads/cap/computer/takeover', { method: 'DELETE' })).status).toBe(200);
    expect(calls).toEqual(['start:u:cap', 'frame:u:cap', 'input:u:cap:click', 'end:u:cap']);
  });
});
