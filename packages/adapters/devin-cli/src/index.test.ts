import { mkdtempSync, readFileSync, existsSync, copyFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LocalTransport } from '@flotilla/adapter-host';
import { argvFor, devinCliAdapter } from './index.js';

function fakePath(): string { const dir = mkdtempSync(join(tmpdir(), 'fd-bin-')); const to = join(dir, 'devin'); copyFileSync(join(process.cwd(), 'bin/fake-devin'), to); chmodSync(to, 0o755); return dir; }
const baseEnv = () => ({ PATH: `${fakePath()}:${process.env.PATH}`, DEVIN_REFUSAL_FALLBACK: 'x', DEVIN_MODEL: 'paid' });
const input = (over: Record<string, unknown> = {}) => ({ threadId: 't1', runId: 'r1', prompt: 'hello', cwd: tmpdir(), attachments: [], env: baseEnv(), auth: 'vendor-login', vendorBudget: { maxMicroUsd: null }, mcpConfigPath: null, rulesPaths: [], effort: null, transport: new LocalTransport(), model: null, ...over }) as never;
async function collect(x: AsyncIterable<unknown>) { const out: unknown[] = []; for await (const e of x) out.push(e); return out; }
describe('devin cli adapter', () => {
  it('builds a safe exact argv', () => {
    expect(argvFor(input({ model: 'swe-2.1' }))).toEqual(['devin','--print','--respect-workspace-trust','false','--permission-mode','dangerous','--model','swe-2.1','--','hello']);
    expect(argvFor(input())).toContain('swe');
    expect(argvFor(input()).join(' ')).not.toMatch(/--cloud|\bacp\b|\bcloud\b/);
  });
  it('runs fake devin and strips model override env', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'fd-')); const file = join(dir, 'argv.json');
    const events = await collect(devinCliAdapter.start(input({ env: { ...baseEnv(), FAKE_DEVIN_ARGV: file } })));
    expect(events.at(-1)).toEqual({ t: 'done', stopReason: 'end_turn' });
    const got = JSON.parse(readFileSync(file, 'utf8'));
    expect(got.argv).toEqual(argvFor(input()).slice(1));
    expect(got.env.DEVIN_REFUSAL_FALLBACK).toBeNull(); expect(got.env.DEVIN_MODEL).toBeNull(); expect(got.env.XDG_DATA_HOME).toBe('/home/node/.claude/.devin-xdg');
  });
  it('refuses ultrafast before spawn', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'fd-')), 'argv.json');
    const events = await collect(devinCliAdapter.start(input({ model: 'swe-2.1-ultrafast', env: { ...baseEnv(), FAKE_DEVIN_ARGV: file } })));
    expect(events[0]).toMatchObject({ t: 'done', stopReason: 'error' }); expect(existsSync(file)).toBe(false);
  });
  it('maps exit and quota failures', async () => {
    expect((await collect(devinCliAdapter.start(input({ env: { ...baseEnv(), FAKE_DEVIN_EXIT: '2' } })))).at(-1)).toMatchObject({ stopReason: 'error' });
    expect((await collect(devinCliAdapter.start(input({ env: { ...baseEnv(), FAKE_DEVIN_QUOTA: '1' } })))).at(-1)).toMatchObject({ error: 'devin: usage limit reached' });
  });
  it('cancel ends a hanging process group', async () => {
    const events = devinCliAdapter.start(input({ runId: 'run_cancel', env: { ...baseEnv(), FAKE_DEVIN_HANG: '1' } }));
    const seen = (async () => { const out: unknown[] = []; for await (const e of events) out.push(e); return out; })();
    await new Promise((r) => setTimeout(r, 50)); await devinCliAdapter.cancel('run_cancel');
    expect((await seen).at(-1)).toMatchObject({ t: 'done', stopReason: 'cancelled' });
  }, 10000);
  it('probe parses version', async () => { expect((await devinCliAdapter.probe({ exec: async () => ({ code: 0, stdout: 'devin 3000.15.14', stderr: '' }) } as never)).version).toBe('3000.15.14'); });
  it('source never references credential env or direct process spawning', () => { const src = readFileSync(join(process.cwd(), 'src/index.ts'), 'utf8'); expect(src).not.toMatch(/credentials\.toml|DEVIN_API_KEY|WINDSURF_API_KEY|child_process/); });
});
