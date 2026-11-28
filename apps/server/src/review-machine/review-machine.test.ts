import { execFile, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { fakeAdapter } from '@flotilla/adapter-fake';
import { LocalTransport } from '@flotilla/adapter-host';
import type { AgentAdapter, StartInput } from '@flotilla/core/types';
import { migrate } from '../db/migrate.js';
import { machineCapFromEnv, MachineCore } from '../machines/machine-core.js';
import { ReviewCoreStore } from '../review-core/index.js';
import { localKms } from '../secrets/vault.js';
import { ReviewMachineRunner } from './index.js';

const exec = promisify(execFile);
let container = ''; let pool: pg.Pool; let core: MachineCore;
const starts: Record<string, any>[] = [];
const agentInputs: StartInput[] = [];
const transport = new LocalTransport();
const driver = {
  async startThreadContainer(input: Record<string, unknown>) { starts.push(input); return { containerId: `c${starts.length}` }; },
  transport: () => transport,
  async stop() {}, async remove() {}
};
const captureFake: AgentAdapter = Object.assign(Object.create(fakeAdapter), {
  start(input: StartInput) { agentInputs.push(input); return fakeAdapter.start(input); }
}) as AgentAdapter;
async function waitFor(sql: string, args: unknown[]) {
  for (let i = 0; i < 100; i++) { const r = await pool.query(sql, args); if (r.rows.length) return r.rows; await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('timed out');
}

beforeAll(async () => {
  process.env.FLOTILLA_MASTER_KEY ||= `test-master-key-${process.pid}`;
  container = (await exec('docker', ['run', '-d', '--rm', '-p', '127.0.0.1::5432', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', 'postgres:16'])).stdout.trim();
  const port = (await exec('docker', ['port', container, '5432/tcp'])).stdout.trim().split(':').pop();
  const url = `postgres://postgres@127.0.0.1:${port}/postgres`;
  for (let i = 0; i < 40; i++) { try { const c = new pg.Client({ connectionString: url }); await c.connect(); await c.end(); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  await migrate(url); pool = new pg.Pool({ connectionString: url });
  core = new MachineCore(url, { cap: { ...machineCapFromEnv({}), ramMb: 16384 }, secondMs: 1 });
  core.attach({ driver: driver as never, emit: async () => undefined });
  await pool.query(`INSERT INTO users (id,email,role) VALUES ('usr_r','r@x','member')`);
  await pool.query(`INSERT INTO github_accounts (id,user_id,login,kind,token_ref) VALUES ('gha_r','usr_r','alice','personal','vault:github/token')`);
  await pool.query(`INSERT INTO github_installations (id,account_id,installation_id,subject,repositories,permissions,verified_at) VALUES ('ghi_r','gha_r','1','acme','["acme/app"]','{"contents":"write"}',now())`);
  await pool.query(`INSERT INTO model_connections (id,scope,owner_id,provider,kind,adapter,label,position,status) VALUES
    ('con_owner','user','usr_r','anthropic','subscription','fake','owner subscription',0,'connected'),
    ('con_org','org',NULL,'anthropic','api-key','fake','org review key',0,'connected')`);
  const kms = localKms();
  await pool.query('UPDATE model_connections SET env_var=$2,sealed_key=$3,key_id=$4 WHERE id=$1', ['con_org', 'FAKE_REVIEW_KEY', kms.seal(Buffer.from('org-test-key'), 'model-connection:con_org'), kms.keyId]);
}, 30_000);
afterAll(async () => { await core?.pool.end(); await pool?.end(); if (container) spawn('sh', ['-c', `docker rm -f ${container}`], { detached: true, stdio: 'ignore' }).unref(); });

it('CAPY-130/137/151: review agent runs read-only at the exact fixture head on a 4 GB org-connection machine', async () => {
  const fixture = mkdtempSync(join(tmpdir(), 'flt-review-repo-'));
  await exec('git', ['init', '-q'], { cwd: fixture });
  await exec('git', ['config', 'user.email', 'test@x'], { cwd: fixture });
  await exec('git', ['config', 'user.name', 'Test'], { cwd: fixture });
  writeFileSync(join(fixture, 'file.txt'), 'review me\n');
  await exec('git', ['add', '.'], { cwd: fixture });
  await exec('git', ['commit', '-qm', 'base'], { cwd: fixture });
  const fork = mkdtempSync(join(tmpdir(), 'flt-review-fork-'));
  await exec('git', ['clone', '-q', fixture, fork]);
  await exec('git', ['config', 'user.email', 'test@x'], { cwd: fork });
  await exec('git', ['config', 'user.name', 'Test'], { cwd: fork });
  writeFileSync(join(fork, 'fork.txt'), 'fork head\n');
  await exec('git', ['add', '.'], { cwd: fork });
  await exec('git', ['commit', '-qm', 'pr head'], { cwd: fork });
  const head = (await exec('git', ['rev-parse', 'HEAD'], { cwd: fork })).stdout.trim();
  await exec('git', ['push', '-q', 'origin', 'HEAD:refs/pull/1/head'], { cwd: fork });
  const workDir = join(mkdtempSync(join(tmpdir(), 'flt-review-work-')), 'review');
  const runner = new ReviewMachineRunner(pool, { machines: core, driver: driver as never, adapters: new Map([['fake', captureFake]]), repoUrl: () => 'https://github.com/acme/app.git', rewriteUrl: () => `file://${fixture}`, workDir });
  const store = new ReviewCoreStore(pool, runner);

  await expect(store.start('usr_r', { repo: 'acme/app', prNumber: 1, headSha: head, adapter: 'fake', connectionId: 'con_owner' })).rejects.toThrow('org review connection');
  expect(starts).toHaveLength(0);
  expect((await pool.query('SELECT count(*)::int n FROM review_runs')).rows[0].n).toBe(0);

  const queued = await store.start('usr_r', { repo: 'acme/app', prNumber: 1, headSha: head, adapter: 'fake', connectionId: 'con_org', instructions: 'look for bugs' });
  expect(queued).toMatchObject({ status: 'queued', connectionId: 'con_org', readOnly: true, checkoutExactHead: true });
  const [done] = await waitFor(`SELECT * FROM review_runs WHERE id=$1 AND status='completed'`, [queued.id]) as any[];

  expect(done.machine_mem_mb).toBe(4096);
  expect(done.checkout_head).toBe(head);
  expect(done.thread_id).toMatch(/^thr_/);
  expect(done.agent_output.length).toBeGreaterThan(0);
  expect(starts[0]).toMatchObject({ memMb: 4096, cpus: 2, egressAllow: ['github.com'] });
  expect(Object.keys(starts[0].env ?? {}).filter((k) => /token|key|secret/i.test(k))).toEqual([]);
  expect(agentInputs[0].env.FAKE_REVIEW_KEY).toBe('org-test-key');
  expect(agentInputs[0].auth).toBe('api-key');
  expect(agentInputs[0].cwd).toBe(workDir);
  expect(agentInputs[0].prompt).toContain(`exact head ${head}`);
  expect(spawnSync('git', ['-C', workDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim()).toBe(head);
  expect(spawnSync('git', ['-C', workDir, 'remote', 'get-url', '--push', 'origin'], { encoding: 'utf8' }).stdout.trim()).toBe('readonly:');
  const pushed = spawnSync('git', ['-C', workDir, 'push', 'origin', 'HEAD:refs/heads/review-write-test'], { encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  expect(pushed.status).not.toBe(0);
}, 30_000);
