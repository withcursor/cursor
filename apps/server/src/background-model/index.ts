import { randomUUID } from 'node:crypto';
import { LocalTransport } from '@flotilla/adapter-host';
import { fakeAdapter } from '@flotilla/adapter-fake';
import type { ResolvedSelection } from '../models-catalog/types.js';
import { ModelPolicyApi, modelsCatalogStore } from '../models-catalog/store.js';
import { fenceSource } from '../fencing/index.js';

export type ModelTextClient = (input: { prompt: string; selection: ResolvedSelection }) => Promise<string>;
export type ResolveBackground = (userId: string, threadEngine?: unknown) => Promise<ResolvedSelection>;
export interface BackgroundAnswer { text: string; selection: ResolvedSelection; offline: boolean }

/** Runs one stateless background prompt through the resolved adapter without creating a thread/run. */
export const adapterTextClient: ModelTextClient = async ({ prompt, selection }) => {
  if (selection.adapter !== 'fake') throw new Error(`background adapter ${selection.adapter} is not safe for local one-shot execution`);
  const adapter = fakeAdapter;
  const events = adapter.start({ threadId: `background-${randomUUID()}` as never, runId: `bg-${randomUUID()}` as never, cwd: process.cwd(), prompt, attachments: [], model: selection.model ?? null, effort: selection.effort ?? null, contextWindow: selection.contextWindow ?? null, mcpConfigPath: null, rulesPaths: [], env: { PATH: process.env.PATH ?? '' }, auth: 'none', vendorBudget: { maxMicroUsd: null }, transport: new LocalTransport() });
  let text = '';
  for await (const e of events) {
    if (e.t === 'text') text += e.delta;
    else if (e.t === 'message') text += e.text;
    else if (e.t === 'done' && e.stopReason === 'error') throw new Error(e.error ?? 'background model failed');
  }
  return text.trim();
};

export function resolveBackground(databaseUrl?: string): ResolveBackground {
  return (userId, threadEngine) => new ModelPolicyApi(modelsCatalogStore(databaseUrl)).background(userId, threadEngine ?? null);
}

function gateContext(payload: Record<string, unknown>): string {
  const string = (key: string, max = 1000) => typeof payload[key] === 'string' ? String(payload[key]).slice(0, max) : undefined;
  const context: Record<string, unknown> = {};
  for (const key of ['event', 'repo', 'branch', 'author']) { const value = string(key, 300); if (value) context[key] = value; }
  const text = string('text', 4000); if (text) context.text = text;
  if (Array.isArray(payload.labels)) context.labels = payload.labels.filter((x) => typeof x === 'string').slice(0, 20).map((x) => x.slice(0, 200));
  return fenceSource('issue.body', JSON.stringify(context, null, 2));
}

/** CAPY-163: asks the configured fast gate model for a strict yes/no verdict. */
export function runWhenGate(client: ModelTextClient, resolve: ResolveBackground): (input: { runWhen: string; prompt: string; payload: Record<string, unknown>; model: Record<string, unknown> }) => Promise<boolean> {
  return async ({ runWhen, prompt, payload, model }) => {
    try {
      const selection = await resolve(String(payload.ownerId ?? payload.userId ?? ''), model);
      if (selection.badge !== 'free') return false;
      const answer = await client({ selection, prompt: `Answer only yes or no. Should this automation run when the condition is "${runWhen}"?\nAutomation prompt:\n${prompt}\nTrigger:\n${gateContext(payload)}` });
      return /^yes\b/i.test(answer.trim());
    } catch { return false; }
  };
}

/** CAPY-338: model-backed title generator with an offline fallback when no background model is configured/usable. */
export function backgroundTitleGenerator(client: ModelTextClient, resolve: ResolveBackground, fallback: (messages: string[]) => Promise<string>) {
  return async ({ messages, instructions, userId = '', threadEngine = null }: { messages: string[]; instructions: string[]; userId?: string; threadEngine?: unknown }): Promise<string> => {
    try {
      const selection = await resolve(userId, threadEngine);
      const text = await client({ selection, prompt: `Write one concise thread title, at most 80 characters, with no quotes.\nInstructions:${instructions.join('\n')}\nMessages:\n${fenceSource('issue.body', messages.join('\n').slice(0, 6000))}` });
      return text.split('\n')[0]?.trim().slice(0, 80) || fallback(messages);
    } catch { return fallback(messages); }
  };
}

/** CAPY-338: model-backed PR summary with the same offline fallback semantics. */
export async function backgroundPrSummary(input: { userId: string; title: string; diff: string; threadEngine?: unknown }, client: ModelTextClient, resolve: ResolveBackground): Promise<BackgroundAnswer | null> {
  try {
    const selection = await resolve(input.userId, input.threadEngine ?? null);
    return { selection, offline: false, text: await client({ selection, prompt: `Summarize this pull request in one short paragraph.\nTitle:\n${fenceSource('pr.body', input.title)}\nDiff:\n${fenceSource('pr.body', input.diff.slice(0, 8000))}` }) };
  } catch { return null; }
}
