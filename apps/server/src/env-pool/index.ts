import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type Docker from 'dockerode';
import { ensureMirror, type GitProject } from '../git/mirror.js';

const exec = promisify(execFile);
const mirrorLocks = new Map<string, Promise<unknown>>();
async function serialized<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prior = mirrorLocks.get(key) ?? Promise.resolve();
  const next = prior.then(fn, fn);
  mirrorLocks.set(key, next.catch(() => undefined));
  return next;
}
export const wipBranch = (threadId: string) => `flotilla/wip/${threadId}`;
async function git(repoDir: string, args: string[]): Promise<void> { await exec('git', ['-C', repoDir, ...args]); }

/** Commits every tracked/untracked workspace change and pushes it to the thread's backup branch. */
export async function captureWipInRepo(repoDir: string, branch: string): Promise<void> {
  if (!/^flotilla\/wip\/[A-Za-z0-9_-]+$/.test(branch)) throw new Error('invalid WIP branch');
  await git(repoDir, ['config', 'user.name', 'Flotilla']);
  await git(repoDir, ['config', 'user.email', 'flotilla@localhost']);
  await git(repoDir, ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', 'add', '-A']);
  await git(repoDir, ['-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', 'commit', '--allow-empty', '-qm', 'WIP before machine deletion']);
  await git(repoDir, ['push', 'origin', `HEAD:refs/heads/${branch}`]);
}

/** Production pre-delete capture: commit the sleeping workspace in a short-lived container and copy out a git bundle for the host-side mirror push. */
export async function captureWipDocker(docker: Docker, threadId: string, image = process.env.FLOTILLA_THREAD_IMAGE ?? 'flotilla-thread:dev'): Promise<Buffer | null> {
  if (!/^[A-Za-z0-9_-]+$/.test(threadId)) throw new Error('invalid thread id');
  const script = `set -e
ulimit -f 524288
if [ ! -d /workspace/repo/.git ]; then exit 0; fi
cd /workspace/repo
git config user.name Flotilla
git config user.email flotilla@localhost
git -c core.hooksPath=/dev/null -c core.fsmonitor=false add -A
git -c core.hooksPath=/dev/null -c core.fsmonitor=false commit --allow-empty -qm 'WIP before machine deletion'
git -c core.hooksPath=/dev/null -c core.fsmonitor=false bundle create /tmp/wip.bundle HEAD`;
  const box = await docker.createContainer({
    Image: image, Cmd: ['bash', '-c', script], User: 'node', Tty: false,
    Env: ['GIT_TERMINAL_PROMPT=0'], Labels: { 'flotilla.wip-capture': threadId },
    HostConfig: { NetworkMode: 'none', CapDrop: ['ALL'], SecurityOpt: ['no-new-privileges'], PidsLimit: 128, Memory: 512 * 1024 * 1024, MemorySwap: 512 * 1024 * 1024, OomKillDisable: false, NanoCpus: 1e9, Mounts: [{ Type: 'volume', Source: `flt-workspace-${threadId}`, Target: '/workspace', ReadOnly: false }] }
  });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; void box.kill().catch(() => undefined); }, 30_000);
  timer.unref();
  try {
    await box.start();
    const result = await box.wait();
    if (timedOut) throw new Error('WIP capture timed out');
    if ((result as { StatusCode?: number }).StatusCode !== 0) {
      const logs = await box.logs({ stdout: true, stderr: true }).catch(() => Buffer.from(''));
      throw new Error(`WIP capture failed: ${Buffer.from(logs).toString('utf8').replace(/[^\x20-\x7e\n]/g, '').slice(-500)}`);
    }
    try {
      const stream = await docker.getContainer(box.id).getArchive({ path: '/tmp/wip.bundle' });
      const chunks: Buffer[] = []; let size = 0;
      for await (const chunk of stream) {
        size += chunk.length;
        if (size > 256 * 1024 * 1024) { (stream as NodeJS.ReadableStream & { destroy(): void }).destroy(); throw new Error('WIP bundle exceeds 256 MiB'); }
        chunks.push(Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    } catch (err) {
      if (err instanceof Error && err.message === 'WIP bundle exceeds 256 MiB') throw err;
      return null;
    }
  } finally { clearTimeout(timer); await box.remove({ force: true }).catch(() => undefined); }
}


/** Backs up a repository-free workspace as a bounded tar archive before deletion. */
export async function captureWorkspaceDocker(docker: Docker, threadId: string, image = process.env.FLOTILLA_THREAD_IMAGE ?? 'flotilla-thread:dev'): Promise<Buffer | null> {
  if (!/^[A-Za-z0-9_-]+$/.test(threadId)) throw new Error('invalid thread id');
  const box = await docker.createContainer({
    Image: image, Cmd: ['bash', '-c', 'ulimit -f 524288; cd /workspace && tar -cf /tmp/workspace.tar .'], User: 'node', Tty: false,
    Labels: { 'flotilla.workspace-backup': threadId },
    HostConfig: { NetworkMode: 'none', CapDrop: ['ALL'], SecurityOpt: ['no-new-privileges'], PidsLimit: 128, Memory: 512 * 1024 * 1024, MemorySwap: 512 * 1024 * 1024, OomKillDisable: false, NanoCpus: 1e9, Mounts: [{ Type: 'volume', Source: `flt-workspace-${threadId}`, Target: '/workspace', ReadOnly: true }] }
  });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; void box.kill().catch(() => undefined); }, 30_000);
  timer.unref();
  try {
    await box.start();
    const result = await box.wait();
    if (timedOut) throw new Error('workspace backup timed out');
    if ((result as { StatusCode?: number }).StatusCode !== 0) throw new Error(`workspace backup failed with exit ${(result as { StatusCode?: number }).StatusCode}`);
    try {
      const stream = await docker.getContainer(box.id).getArchive({ path: '/tmp/workspace.tar' });
      const chunks: Buffer[] = []; let size = 0;
      for await (const chunk of stream) {
        size += chunk.length;
        if (size > 256 * 1024 * 1024) { (stream as NodeJS.ReadableStream & { destroy(): void }).destroy(); throw new Error('workspace archive exceeds 256 MiB'); }
        chunks.push(Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    } catch (err) {
      if (err instanceof Error && err.message === 'workspace archive exceeds 256 MiB') throw err;
      return null;
    }
  } finally { clearTimeout(timer); await box.remove({ force: true }).catch(() => undefined); }
}

/** Stores the Docker archive payload locally with operator-only file permissions; restoration is a manual disaster-recovery path. */
export async function storeWorkspaceArchive(tar: Buffer, threadId: string, root = '/data/wip-archives'): Promise<string> {
  if (!/^[A-Za-z0-9_-]+$/.test(threadId)) throw new Error('invalid thread id');
  const tmp = mkdtempSync(join(tmpdir(), 'flt-workspace-backup-'));
  try {
    const outer = join(tmp, 'outer.tar');
    writeFileSync(outer, tar);
    const entries = (await exec('tar', ['-tf', outer])).stdout.split('\n').map((x) => x.replace(/^\.\//, '')).filter((x) => x && x !== './');
    if (entries.some((x) => x !== 'workspace.tar' && x !== 'tmp/' && x !== 'tmp')) throw new Error('workspace backup archive has unexpected entries');
    await exec('tar', ['-xf', outer, '-C', tmp]);
    mkdirSync(root, { recursive: true, mode: 0o700 });
    const stamp = `${new Date().toISOString().replace(/[:.]/g, "-")}-${randomBytes(4).toString("hex")}`;
    const target = join(root, `${threadId}.${stamp}.tar`);
    const staging = join(root, `.${threadId}.${stamp}.tar.tmp`);
    writeFileSync(staging, readFileSync(join(tmp, 'workspace.tar')), { mode: 0o600 });
    renameSync(staging, target);
    return target;
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

function gitEnv(token: string | undefined, fullName: string): NodeJS.ProcessEnv {
  let github = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(fullName);
  try { github ||= new URL(fullName).hostname.toLowerCase() === 'github.com'; } catch { /* owner/repo form */ }
  if (!token || !github) return { ...process.env, GIT_CONFIG_NOSYSTEM: '1' };
  return { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.extraHeader', GIT_CONFIG_VALUE_0: `Authorization: Bearer ${token}` };
}

/** Imports a captured workspace bundle into the project mirror and pushes only the thread WIP backup branch upstream. */
export async function pushWipTar(tar: Buffer, input: { project: GitProject; threadId: string; root?: string; token?: string }): Promise<void> {
  if (!/^[A-Za-z0-9_-]+$/.test(input.threadId)) throw new Error('invalid thread id');
  const branch = wipBranch(input.threadId);
  const tmp = mkdtempSync(join(tmpdir(), 'flt-wip-push-'));
  try {
    const tarPath = join(tmp, 'wip.tar');
    writeFileSync(tarPath, tar);
    const entries = (await exec('tar', ['-tf', tarPath])).stdout.split('\n').map((x) => x.replace(/^\.\//, '')).filter((x) => x && x !== './');
    if (entries.some((x) => x !== 'wip.bundle' && x !== 'tmp/' && x !== 'tmp')) throw new Error('WIP archive has unexpected entries');
    await exec('tar', ['-xf', tarPath, '-C', tmp]);
    const bundle = join(tmp, 'wip.bundle');
    await serialized(input.project.id, async () => {
      const mirror = await ensureMirror(input.project, input.root ?? '/data/mirrors');
      const env = gitEnv(input.token, input.project.repo.fullName);
      await exec('git', ['--git-dir', mirror, 'fetch', bundle, `HEAD:refs/heads/${branch}`], { env, maxBuffer: 256 * 1024 * 1024 });
      await exec('git', ['--git-dir', mirror, 'push', 'origin', `refs/heads/${branch}:refs/heads/${branch}`], { env, maxBuffer: 256 * 1024 * 1024 });
    });
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
