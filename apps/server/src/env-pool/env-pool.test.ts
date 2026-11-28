import { execFile, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';
import Docker from 'dockerode';
import { Hono } from 'hono';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { ProcessHandle } from '@flotilla/core/types';
import { migrate } from '../db/migrate.js';
import { ApiFailure, apiError } from '../api-platform/types.js';
import { EnvironmentExecutor, environmentMachine, registerEnvironmentMachine } from '../environments/executor.js';
import { environmentStore } from '../environments/store.js';
import { parseEnvironmentSpec } from '../environments/types.js';
import { MachineCore, machineCapFromEnv } from '../machines/machine-core.js';
import { modelsCatalogStore } from '../models-catalog/store.js';
import { createEnvironmentsRoute } from '../routes/environments.route.js';
import { snapshotStore } from '../snapshots/store.js';
import { captureWipDocker, captureWipInRepo, captureWorkspaceDocker, pushWipTar, storeWorkspaceArchive, wipBranch } from './index.js';

const exec = promisify(execFile);
const docker = new Docker();
const captureImage = 'flotilla-envpool-capture-test';
async function ensureCaptureImage(): Promise<void> {
  try { await docker.getImage(captureImage).inspect(); return; } catch { /* build below */ }
  const context = mkdtempSync(join(tmpdir(), 'flt-capture-image-'));
  writeFileSync(join(context, 'Dockerfile'), 'FROM node:22-bookworm-slim\nRUN apt-get update && apt-get install -y --no-install-recommends git bash && rm -rf /var/lib/apt/lists/*\nUSER node\n');
  await exec('docker', ['build', '-q', '-t', captureImage, context], { maxBuffer: 1024 * 1024 });
}
let db = ''; let pool: pg.Pool; let url = ''; let core: MachineCore;
const owner = 'usr_envpool';
const repoDir = realpathSync(mkdtempSync(join(tmpdir(), 'flt-envpool-repo-')));
const starts: Record<string, any>[] = [];
const spawned: { argv: string[]; cwd: string; env: Record<string, string> }[] = [];
const deleted: string[] = [];
let containerEnv: Record<string, string> = {};
let failNextStart = false;
function lines(stream: NodeJS.ReadableStream): AsyncIterable<string> {
  return (async function* () { let rest = ''; for await (const c of stream) { rest += c.toString(); const parts = rest.split('\n'); rest = parts.pop()!; for (const x of parts) yield x; } if (rest) yield rest; })();
}
const transport = {
  spawn(argv: string[], opts: { cwd: string; env: Record<string, string> }) {
    spawned.push({ argv, cwd: opts.cwd, env: opts.env });
    const realArgv = argv.map((x) => x === '/workspace/repo' ? repoDir : x.split('/workspace/repo').join(repoDir));
    const child = spawn(realArgv[0], realArgv.slice(1), { cwd: repoDir, env: { PATH: process.env.PATH!, ...containerEnv, ...opts.env }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    return { stdout: lines(child.stdout!), stderr: lines(child.stderr!), exit: new Promise((r) => child.once('exit', (code, signal) => r({ code, signal }))), signal: async (sig) => { try { if (child.pid) process.kill(-child.pid, sig); } catch { /* exited */ } } } satisfies ProcessHandle;
  }
};
const driver = {
  async startThreadContainer(input: Record<string, unknown>) {
    starts.push(input); containerEnv = (input.env as Record<string, string>) ?? {};
    if (failNextStart) { failNextStart = false; throw new Error('resume failed'); }
    return { containerId: `c${starts.length}` };
  },
  transport: () => transport,
  async stop() {}, async remove() {}, async deleteWorkspace(t: string) { deleted.push(t); }
};
const setupSpec = () => parseEnvironmentSpec({
  setup: {
    initialize: { script: 'printf "init sudo=%s env=%s phase=%s\\n" "$FLOTILLA_SUDO" "$FLOTILLA_TEST_ENV" "$FLOTILLA_SETUP_PHASE"' },
    refresh: { script: 'printf "refresh sudo=%s env=%s phase=%s\\n" "$FLOTILLA_SUDO" "$FLOTILLA_TEST_ENV" "$FLOTILLA_SETUP_PHASE"' }
  },
  commands: [{ name: 'test', command: 'printf "named-test-ok\\n"', description: 'run tests' }]
});
async function project(id: string): Promise<string> {
  await pool.query(`INSERT INTO projects (id,owner_id,name,repo,trust,budget) VALUES ($1,$2,$1,$3,'untrusted','{}')`, [id, owner, JSON.stringify({ fullName: 'o/r', baseBranch: 'main' })]);
  return id;
}
async function thread(id: string, projectId: string | null): Promise<string> {
  await pool.query(`INSERT INTO threads (id,code,project_id,role,owner_id,title,status,engine,budget,spent) VALUES ($1,$1,$2,'thread',$3,'t','idle','{"adapter":"fake"}','{}','{}')`, [id, projectId, owner]);
  return id;
}

beforeAll(async () => {
  db = (await exec('docker', ['run', '-d', '--rm', '-p', '127.0.0.1::5432', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', 'postgres:16'])).stdout.trim();
  const port = (await exec('docker', ['port', db, '5432/tcp'])).stdout.trim().split(':').pop();
  url = `postgres://postgres@127.0.0.1:${port}/postgres`;
  for (let i = 0; i < 40; i++) { try { const c = new pg.Client({ connectionString: url }); await c.connect(); await c.end(); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  await migrate(url); pool = new pg.Pool({ connectionString: url });
  await ensureCaptureImage();
  await pool.query(`INSERT INTO users (id,email,role) VALUES ($1,'envpool@x','member')`, [owner]);
  core = new MachineCore(url, { cap: { ...machineCapFromEnv({}), ramMb: 16384 }, secondMs: 1 });
  core.attach({ driver: driver as never, emit: async () => undefined });
  await exec('git', ['init', '-q', '-b', 'main'], { cwd: repoDir });
  await exec('git', ['config', 'user.email', 'test@x'], { cwd: repoDir });
  await exec('git', ['config', 'user.name', 'Test'], { cwd: repoDir });
  writeFileSync(join(repoDir, 'app.txt'), 'one\n');
  await exec('git', ['add', '.'], { cwd: repoDir });
  await exec('git', ['commit', '-qm', 'one'], { cwd: repoDir });
}, 120_000);
afterAll(async () => { await core?.pool.end(); await pool?.end(); if (db) spawn('sh', ['-c', `sleep 3; docker rm -f ${db}`], { detached: true, stdio: 'ignore' }).unref(); });

it('CAPY-185/187/188: pool boot runs initialize/refresh in bash from the repo dir with thread env, and named commands record exit state', async () => {
  const p = await project('prj_envpool'); const t = await thread('thr_envpool', p);
  const store = environmentStore(url);
  await store.replace(p, setupSpec(), { source: 'user', actor: owner });
  const boot = () => core.boot(t, p, (memMb, cpus) => driver.startThreadContainer({ memMb, cpus, image: 'base', env: { FLOTILLA_TEST_ENV: 'thread-env' } }), driver as never);
  await boot();
  const setupRows = async () => (await pool.query(`SELECT * FROM environment_processes WHERE thread_id=$1 AND kind='setup' ORDER BY updated_at`, [t])).rows;
  let rows = await setupRows();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ name: 'initialize', state: 'passed', exit_code: 0 });
  expect(rows[0].output).toContain('init sudo=0 env=thread-env phase=initialize');
  const scriptSpawn = spawned.find((x) => x.argv[0] === 'bash' && x.argv[2]?.includes('FLOTILLA_SETUP_PHASE'));
  expect(scriptSpawn?.cwd).toBe('/workspace/repo');
  expect((await store.current(p)).spec.setup).toMatchObject({ initialize: { timeoutSec: 900 }, refresh: { timeoutSec: 300 } });
  expect(() => parseEnvironmentSpec({ setup: { initialize: { timeoutSec: 59 } } })).toThrow(/60-3600/);
  expect(() => parseEnvironmentSpec({ setup: { refresh: { timeoutSec: 3601 } } })).toThrow(/60-3600/);

  writeFileSync(join(repoDir, 'app.txt'), 'two\n');
  await exec('git', ['add', '.'], { cwd: repoDir });
  await exec('git', ['commit', '-qm', 'two'], { cwd: repoDir });
  await core.release(t);
  await pool.query(`UPDATE machine_leases SET state='sleeping',container_id=NULL,slept_at=now() WHERE thread_id=$1`, [t]);
  await boot();
  rows = await setupRows();
  expect(rows.map((x) => x.name)).toEqual(['initialize', 'refresh']);
  expect(rows[1]).toMatchObject({ state: 'passed', exit_code: 0 });
  expect(rows[1].output).toContain('refresh sudo=0 env=thread-env phase=refresh');

  const machine = environmentMachine(t);
  const result = await store.executor(t, machine).command((await store.current(p)).spec, 'test');
  expect(result).toMatchObject({ state: 'passed', exitCode: 0 });
  const [cmd] = (await pool.query(`SELECT * FROM environment_processes WHERE thread_id=$1 AND kind='command' AND name='test'`, [t])).rows;
  expect(cmd).toMatchObject({ state: 'passed', exit_code: 0 });
  expect(cmd.output).toContain('named-test-ok');
  await core.release(t);
}, 30_000);

it('environment executor records a failed launch without leaving an unhandled timeout rejection', async () => {
  const badTransport = { spawn: () => ({
    stdout: (async function* () {})(), stderr: (async function* () {})(),
    exit: Promise.reject(new Error('exec create failed: no such directory')),
    signal: async () => { throw new Error('exec missing'); }
  }) };
  const ex = new EnvironmentExecutor('thr_badlaunch', { transport: badTransport as never, caps: { repoDir: '/workspace/repo', sudo: false }, env: {} }, { secondMs: 1 });
  await expect(ex.run('setup', 'initialize', 'echo never-runs', 1)).resolves.toMatchObject({ state: 'failed', exitCode: null, output: 'exec create failed: no such directory' });
  await new Promise((resolve) => setTimeout(resolve, 10));
});

it('CAPY-184: Ask to set up starts a setup-skill thread whose spec write is verified on its machine', async () => {
  const p = await project('prj_envask'); const setupThread = 'thr_envask_setup';
  const created: Record<string, any>[] = [];
  const runner = { createThread: async (input: Record<string, any>) => { created.push(input); await thread(setupThread, p); return { id: setupThread }; } };
  const app = new Hono();
  app.onError((err, c) => err instanceof ApiFailure ? apiError(c, err.kind, err.message) : apiError(c, 'Internal', String(err)));
  app.use('*', async (c, next) => { c.set('userId' as never, owner as never); await next(); });
  app.route('/api/v1', createEnvironmentsRoute(() => environmentStore(url), () => runner as never, (user, engine) => modelsCatalogStore(url).resolve(user, engine)).app);
  const response = await app.request(`http://x/api/v1/projects/${p}/environment/ask-setup`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ notes: 'use pnpm' }) });
  expect(response.status).toBe(201);
  expect(created[0]).toMatchObject({ ownerId: owner, projectId: p, title: 'Set up development environment', engine: { adapter: 'fake', connectionId: 'free' } });
  expect(created[0].prompt).toContain('$flotilla-setup');
  expect(created[0].prompt).toContain('environment.verify');

  const store = environmentStore(url);
  await store.replace(p, setupSpec(), { source: 'agent', threadId: setupThread, baseVersion: 0 });
  const off = registerEnvironmentMachine(setupThread, { transport: transport as never, caps: { repoDir: '/workspace/repo', sudo: false }, env: { FLOTILLA_TEST_ENV: 'thread-env' } });
  const verified = await store.tool(setupThread, p, 'environment.verify', {}, () => environmentMachine(setupThread)) as any;
  expect(verified).toMatchObject({ version: 1, verification: { state: 'passed', phase: 'initialize', exitCode: 0 } });
  expect((await store.history(p))[0].verification).toMatchObject({ state: 'passed', phase: 'initialize' });
  off();
}, 30_000);

it('CAPY-183/212: snapshot history feeds the next boot plan, WIP pushes before deletion, and failed wake rebuilds after capture', async () => {
  const p = await project('prj_envsnap');
  await pool.query(`INSERT INTO environment_versions (project_id,version,spec,source) VALUES ($1,1,$2,'user')`, [p, JSON.stringify(setupSpec())]);
  await pool.query(`INSERT INTO snapshot_builds (id,project_id,environment_version,tier,state,images,steps) VALUES ('snb_envpool',$1,1,64,'succeeded',$2,'[]')`, [p, JSON.stringify([{ tier: 64, ref: 'snapshot:image' }])]);
  expect((await snapshotStore(url).history(p))[0]).toMatchObject({ state: 'succeeded', environmentVersion: 1 });
  expect((await snapshotStore(url).bootPlan(p, 'base:image')).image).toBe('snapshot:image');

  const remote = mkdtempSync(join(tmpdir(), 'flt-wip-remote-'));
  const work = mkdtempSync(join(tmpdir(), 'flt-wip-work-'));
  await exec('git', ['init', '-q', '--bare', remote]);
  await exec('git', ['init', '-q', '-b', 'main'], { cwd: work });
  await exec('git', ['config', 'user.email', 'test@x'], { cwd: work });
  await exec('git', ['config', 'user.name', 'Test'], { cwd: work });
  writeFileSync(join(work, 'app.txt'), 'base\n');
  await exec('git', ['add', '.'], { cwd: work });
  await exec('git', ['commit', '-qm', 'base'], { cwd: work });
  await exec('git', ['remote', 'add', 'origin', remote], { cwd: work });
  writeFileSync(join(work, 'wip.txt'), 'unfinished\n');
  await captureWipInRepo(work, wipBranch('thr_wip'));
  const branch = (await exec('git', ['--git-dir', remote, 'rev-parse', 'refs/heads/flotilla/wip/thr_wip'])).stdout.trim();
  expect(branch).toMatch(/^[0-9a-f]{40}$/);
  expect((await exec('git', ['--git-dir', remote, 'show', 'refs/heads/flotilla/wip/thr_wip:wip.txt'])).stdout).toBe('unfinished\n');

  const bundleDir = mkdtempSync(join(tmpdir(), 'flt-wip-bundle-'));
  await exec('git', ['bundle', 'create', join(bundleDir, 'wip.bundle'), 'HEAD'], { cwd: work });
  const tarPath = join(bundleDir, 'wip.tar');
  await exec('tar', ['-cf', tarPath, '-C', bundleDir, 'wip.bundle']);
  process.env.FLOTILLA_ALLOW_LOCAL_GIT_REMOTES = '1';
  try {
    await pushWipTar(readFileSync(tarPath), { project: { id: 'prj_wiphost', repo: { fullName: remote, baseBranch: 'main' }, trust: 'untrusted' } as never, threadId: 'thr_wip_host', root: mkdtempSync(join(tmpdir(), 'flt-wip-mirrors-')) });
  } finally { delete process.env.FLOTILLA_ALLOW_LOCAL_GIT_REMOTES; }
  expect((await exec('git', ['--git-dir', remote, 'show', 'refs/heads/flotilla/wip/thr_wip_host:wip.txt'])).stdout).toBe('unfinished\n');

  const captureThread = 'thr_dockerwip'; const volume = `flt-workspace-${captureThread}`;
  await docker.getVolume(volume).remove({ force: true }).catch(() => undefined);
  const captureParent = mkdtempSync(join(tmpdir(), 'flt-wip-volume-src-'));
  await exec('cp', ['-a', work, join(captureParent, 'repo')]);
  await exec('docker', ['run', '--rm', '--user', 'root', '-v', `${volume}:/workspace`, '-v', `${captureParent}:/src:ro`, captureImage, 'bash', '-c', 'cp -a /src/repo /workspace/repo && chown -R node:node /workspace/repo']);
  const capturedTar = await captureWipDocker(docker, captureThread, captureImage);
  expect(capturedTar).not.toBeNull();
  process.env.FLOTILLA_ALLOW_LOCAL_GIT_REMOTES = '1';
  try {
    await pushWipTar(capturedTar!, { project: { id: 'prj_wipdocker', repo: { fullName: remote, baseBranch: 'main' }, trust: 'untrusted' } as never, threadId: captureThread, root: mkdtempSync(join(tmpdir(), 'flt-wip-mirrors-')) });
  } finally { delete process.env.FLOTILLA_ALLOW_LOCAL_GIT_REMOTES; }
  expect((await exec('git', ['--git-dir', remote, 'show', `refs/heads/flotilla/wip/${captureThread}:wip.txt`])).stdout).toBe('unfinished\n');
  const workspaceArchive = await captureWorkspaceDocker(docker, captureThread, captureImage);
  expect(workspaceArchive).not.toBeNull();
  const archiveRoot = mkdtempSync(join(tmpdir(), 'flt-wip-archives-'));
  const archivePath = await storeWorkspaceArchive(workspaceArchive!, captureThread, archiveRoot);
  const secondArchivePath = await storeWorkspaceArchive(workspaceArchive!, captureThread, archiveRoot);
  expect(secondArchivePath).not.toBe(archivePath);
  expect((await exec('tar', ['-tf', archivePath])).stdout).toMatch(/(^|\n)\.\/repo\/wip\.txt\n/);
  await docker.getVolume(volume).remove({ force: true }).catch(() => undefined);

  const t = await thread('thr_envrebuild', null);
  const captured: string[] = [];
  core.attach({ beforeDelete: async (threadId) => { captured.push(threadId); } });
  await core.boot(t, null, () => driver.startThreadContainer({}), driver as never);
  await core.release(t);
  await pool.query(`UPDATE machine_leases SET state='sleeping',container_id=NULL,slept_at=now() WHERE thread_id=$1`, [t]);
  failNextStart = true; deleted.length = 0;
  const rebuilt = await core.boot(t, null, () => driver.startThreadContainer({}), driver as never);
  expect(rebuilt).toMatchObject({ fresh: true, woke: true });
  expect(captured).toContain(t);
  expect(deleted).toEqual([t]);
  await core.release(t);
}, 30_000);
