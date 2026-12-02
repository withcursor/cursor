import { randomBytes } from 'node:crypto';
import pg from 'pg';
import type { AgentAdapter, ProcessTransport } from '@flotilla/core/types';
import { ApiFailure } from '../api-platform/types.js';
import type { MachineCore } from '../machines/machine-core.js';
import { localKms, type Kms } from '../secrets/vault.js';

type Row = Record<string, any>;
type Driver = {
  startThreadContainer(input: Record<string, unknown>): Promise<{ containerId: string }>;
  transport(containerId: string): ProcessTransport;
  stop?(containerId: string): Promise<void>;
  remove?(containerId: string): Promise<void>;
};
export type ReviewMachineDeps = {
  machines: MachineCore;
  driver: Driver;
  adapters: Map<string, AgentAdapter>;
  repoUrl?: (repo: string) => string;
  workDir?: string;
  rewriteUrl?: (url: string) => string | undefined;
  kms?: Kms;
};
const id = (p: string) => `${p}_${randomBytes(8).toString('hex')}`;
const zero = { usd: 0, inputTokens: 0, outputTokens: 0, cacheTokens: 0, machineSec: 0 };
const budget = { maxUsd: null, maxTokens: null, maxWallSec: null, scope: 'thread', onHit: 'pause-and-ask', warnAt: 0.8 };
function urlHost(value: string | null | undefined): string | null {
  if (!value) return null;
  try { const u = new URL(value); return u.hostname || null; } catch { const ssh = /^git@([^:]+):/.exec(value); return ssh?.[1] ?? null; }
}

async function linesText(stream: AsyncIterable<string>): Promise<string> {
  const out: string[] = [];
  for await (const line of stream) out.push(line);
  return out.join('\n');
}
async function exec(transport: ProcessTransport, argv: string[], cwd: string): Promise<{ code: number | null; output: string }> {
  const h = transport.spawn(argv, { cwd, env: { PATH: process.env.PATH ?? '', GIT_TERMINAL_PROMPT: '0' } });
  const [out, err, done] = await Promise.all([linesText(h.stdout), linesText(h.stderr), h.exit]);
  return { code: done.code, output: [out, err].filter(Boolean).join('\n') };
}
async function must(transport: ProcessTransport, argv: string[], cwd: string): Promise<string> {
  const r = await exec(transport, argv, cwd);
  if (r.code !== 0) throw new Error(`${argv.join(' ')} failed: ${r.output.slice(-1000)}`);
  return r.output;
}

/** Executes a durable review run in a dedicated read-only 4 GB machine checkout pinned to the PR head. */
export class ReviewMachineRunner {
  constructor(readonly pool: pg.Pool, readonly deps: ReviewMachineDeps) {}
  private get kms(): Kms { return this.deps.kms ?? localKms(); }
  private async q(sql: string, args: unknown[] = []) { return (await this.pool.query(sql, args)).rows as Row[] }

  async execute(runId: string): Promise<void> {
    const [r] = await this.q('SELECT * FROM review_runs WHERE id=$1', [runId]);
    if (!r) return;
    const threadId = id('thr'); const agentRunId = id('run'); let containerId: string | null = null;
    try {
      const adapter = this.deps.adapters.get(String(r.adapter));
      if (!adapter) throw new ApiFailure('ValidationFailed', `adapter ${r.adapter} is not installed`);
      await this.pool.query(
        `INSERT INTO threads (id,code,role,owner_id,title,status,engine,budget,spent,machine_size) VALUES ($1,$2,'thread',$3,$4,'idle',$5,$6,$7,'medium')`,
        [threadId, `FLO-R${randomBytes(3).toString('hex').toUpperCase()}`, r.owner_id, `Review ${r.repo}#${r.pr_number}`, JSON.stringify({ adapter: r.adapter, model: null, effort: r.effort, connectionId: r.connection_id }), JSON.stringify(budget), JSON.stringify(zero)]
      );
      await this.q('UPDATE review_runs SET thread_id=$2,agent_run_id=$3,updated_at=now() WHERE id=$1', [runId, threadId, agentRunId]);
      const workDir = this.deps.workDir ?? '/workspace/review';
      if (!workDir.startsWith('/') || workDir === '/') throw new Error('review workDir must be a non-root absolute path');
      const [conn] = r.connection_id ? await this.q(`SELECT env_var,sealed_key,base_url FROM model_connections WHERE id=$1 AND scope='org' AND adapter=$2`, [r.connection_id, r.adapter]) : [];
      if (r.connection_id && !conn) throw new ApiFailure('NotFound', 'org review connection not found');
      if (!conn && r.adapter !== 'fake') throw new ApiFailure('ValidationFailed', 'reviews require an org review connection');
      const url = (this.deps.repoUrl ?? ((repo) => `https://github.com/${repo}.git`))(String(r.repo));
      const egress = new Set<string>(adapter.manifest.egressHosts ?? []);
      for (const host of [urlHost(url), urlHost(conn?.base_url)]) if (host) egress.add(host);
      const booted = await this.deps.machines.boot(threadId, null, async (memMb, cpus) => this.deps.driver.startThreadContainer({
        threadId, code: `REV-${threadId.slice(-6)}`, image: process.env.FLOTILLA_THREAD_IMAGE ?? 'flotilla-thread:dev', memMb, cpus,
        env: { GIT_TERMINAL_PROMPT: '0' }, roMounts: [], egressAllow: [...egress].sort()
      }), this.deps.driver as never);
      containerId = booted.containerId;
      const transport = this.deps.driver.transport(containerId);
      const parent = workDir.split('/').slice(0, -1).join('/') || '/';
      await must(transport, ['mkdir', '-p', parent], '/');
      const rewrite = this.deps.rewriteUrl?.(url);
      const cloneConfig = rewrite ? ['-c', `url.${rewrite}.insteadOf=${url}`] : [];
      await must(transport, ['git', '-c', 'credential.helper=', ...cloneConfig, 'clone', '--no-checkout', url, workDir], '/');
      await must(transport, ['git', 'config', 'remote.origin.pushurl', 'readonly:'], workDir);
      const prRef = `refs/pull/${r.pr_number}/head`;
      if ((await must(transport, ['git', '-c', 'credential.helper=', ...cloneConfig, 'ls-remote', 'origin', prRef], workDir)).trim()) {
        await must(transport, ['git', '-c', 'credential.helper=', ...cloneConfig, 'fetch', 'origin', `+${prRef}:${prRef}`], workDir);
      }
      await must(transport, ['git', '-c', 'credential.helper=', 'checkout', '--detach', String(r.head_sha)], workDir);
      const head = (await must(transport, ['git', 'rev-parse', 'HEAD'], workDir)).trim().split('\n').pop();
      if (head !== String(r.head_sha)) throw new Error(`checkout HEAD ${head} did not match requested PR head ${r.head_sha}`);
      const keyAuth = adapter.manifest.auth.find((a) => a.kind === 'api-key');
      const keyEnv = conn?.env_var ?? (keyAuth?.kind === 'api-key' ? keyAuth.envVar : null);
      const env: Record<string, string> = { PATH: process.env.PATH ?? '' };
      if (conn?.sealed_key && keyEnv) env[keyEnv] = this.kms.open(conn.sealed_key, `model-connection:${r.connection_id}`).toString('utf8');
      if (conn?.base_url && keyAuth?.kind === 'api-key' && keyAuth.baseUrlEnvVar) env[keyAuth.baseUrlEnvVar] = conn.base_url;
      let output = ''; let failed: string | null = null;
      for await (const event of adapter.start({
        threadId: threadId as never, runId: agentRunId as never, cwd: workDir,
        prompt: `Review ${r.repo} pull request ${r.pr_number} at exact head ${r.head_sha}.${r.instructions ? `\nInstructions: ${r.instructions}` : ''}`,
        attachments: [], model: null, effort: r.effort, mcpConfigPath: null, rulesPaths: [], env, auth: conn?.sealed_key ? 'api-key' : 'none',
        vendorBudget: { maxMicroUsd: null }, transport
      })) {
        if (event.t === 'text') output += event.delta;
        else if (event.t === 'message') output += event.text;
        else if (event.t === 'done' && event.stopReason !== 'end_turn') failed = event.error ?? `review agent ended with ${event.stopReason}`;
      }
      if (failed) throw new Error(failed);
      const [lease] = await this.q('SELECT mem_mb FROM machine_leases WHERE thread_id=$1', [threadId]);
      await this.q(`UPDATE review_runs SET status='completed',machine_mem_mb=$2,checkout_head=$3,agent_output=$4,error=NULL,updated_at=now() WHERE id=$1`, [runId, lease?.mem_mb ?? null, head, output.slice(-64 * 1024)]);
    } catch (err) {
      await this.q(`UPDATE review_runs SET status='failed',error=$2,updated_at=now() WHERE id=$1`, [runId, (err as Error).message.slice(-4000)]).catch(() => undefined);
    } finally {
      if (containerId) await this.deps.machines.release(threadId).catch(() => undefined);
    }
  }
}
