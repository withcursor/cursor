import { machineCore } from '../machines/machine-core.js';
import { snapshotStore } from '../snapshots/store.js';
import type { AgentAdapter } from '@flotilla/core/types';
import { Hono } from 'hono';
import Docker from 'dockerode';
import { claudeCodeAdapter } from '@flotilla/adapter-claude-code';
import { codexAdapter } from '@flotilla/adapter-codex';
import { fakeAdapter } from '@flotilla/adapter-fake';
import { devinCliAdapter } from '@flotilla/adapter-devin-cli';
import { EventStore } from '../events/store.js';
import { DockerMachineDriver } from '../machines/dockerDriver.js';
import { ThreadRunner } from '../runner/runner.js';
import { parseVariables, secretsStore } from '../secrets/store.js';
import { mcpStore } from '../mcp/store.js';
import { deviceExecutionStore } from './device-execution.route.js';
import { modelPolicyApi, modelsCatalogStore, withConnectionKeys } from '../models-catalog/store.js';

export function threadAdapterEntries(enabled = process.env.FLOTILLA_ADAPTER_DEVIN_CLI === '1'): Array<[string, AgentAdapter]> {
  const base: Array<[string, AgentAdapter]> = [['fake', fakeAdapter], ['claude-code', claudeCodeAdapter], ['codex', codexAdapter]];
  return enabled ? [...base, ['devin', devinCliAdapter]] : base;
}
let singleton: ThreadRunner | null = null;
export function defaultRunner(): ThreadRunner {
  singleton ??= new ThreadRunner({ store: new EventStore(process.env.DATABASE_URL ?? 'postgres://postgres@postgres:5432/flotilla'), driver: new DockerMachineDriver(new Docker()), adapters: new Map<string, AgentAdapter>(threadAdapterEntries()), vault: withConnectionKeys(secretsStore()), resolveEngine: (user, engine) => modelsCatalogStore().resolve(user, engine), runOut: modelPolicyApi(), mcp: mcpStore(), machines: machineCore(), snapshots: snapshotStore() });
  return singleton;
}
function userId(c: unknown): string { return (c as { get(key: string): string }).get('userId'); }
export function createThreadsRoute(runner = defaultRunner(), policy = modelPolicyApi) {
  const app = new Hono();
  app.post('/threads', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    if (!body.title || !body.prompt) return c.json({ error: 'title and prompt required' }, 400);
    const env = parseVariables(body.environmentVariables);
    const resolved = await modelsCatalogStore().resolve(userId(c), body.engine ?? { adapter: 'fake' });
    const engine = { adapter: resolved.adapter, model: resolved.model, effort: resolved.effort, connectionId: resolved.connectionId, ...(resolved.contextWindow ? { contextWindow: resolved.contextWindow } : {}) };
    const priorThreadId = body.requestId ? (await runner.pool.query(`SELECT e.thread_id FROM events e JOIN threads t ON t.id=e.thread_id WHERE e.request_id=$1 AND e.kind='thread.created' AND t.owner_id=$2 LIMIT 1`, [body.requestId, userId(c)])).rows[0]?.thread_id as string | undefined : undefined;
    const row = await runner.createThread({ ownerId: userId(c), projectId: body.projectId ?? null, title: body.title, prompt: body.prompt, engine, maxUsd: body.maxUsd ?? null, requestId: body.requestId, env, attachments: body.attachments });
    if (body.deviceId) {
      const placed = priorThreadId ? !!(await runner.pool.query('SELECT 1 FROM device_placements WHERE thread_id=$1', [row.id])).rows[0] : false;
      if (!placed) try { await deviceExecutionStore().placeThread(userId(c), row.id as string, body.deviceId); } catch (err) { if (!priorThreadId) await runner.pool.query('DELETE FROM threads WHERE id=$1', [row.id]).catch(() => undefined); throw err; }
    }
    return c.json(row, 201);
  });
  app.post('/threads/:id/message', async (c) => { const body = await c.req.json().catch(() => ({})); const cmd = await policy().slash(c.req.param('id'), userId(c), String(body.text ?? '')); if (cmd) { await runner.answerApproval(cmd.approvalId, cmd.optionId, undefined, userId(c)); return c.body(null, 202); } await runner.message(c.req.param('id'), body.text ?? '', body.mode ?? 'queue', userId(c)); return c.body(null, 202); });
  app.post('/threads/:id/interrupt', async (c) => { await runner.interrupt(c.req.param('id'), userId(c)); return c.body(null, 202); });
  app.post('/threads/:id/stop', async (c) => { await runner.stop(c.req.param('id'), userId(c)); return c.body(null, 202); });
  app.post('/approvals/:id/answer', async (c) => { const body = await c.req.json().catch(() => ({})); const row = await runner.answerApproval(c.req.param('id'), body.optionId ?? '', body.value, userId(c)); return row ? c.json(row) : c.json({ error: 'not found' }, 404); });
  return { basePath: '/api/v1', app, public: false };
}
export default createThreadsRoute();
