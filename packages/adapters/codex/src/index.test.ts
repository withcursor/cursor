import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { StartInput } from '@flotilla/core/types';
import { argvFor, parseCodexJsonl } from './index.js';

const input = (over: Partial<StartInput> = {}): StartInput => ({ threadId: 'thr_t' as StartInput['threadId'], runId: 'run_r' as StartInput['runId'], cwd: '/workspace', prompt: 'do it', attachments: [], model: null, effort: null, mcpConfigPath: null, rulesPaths: [], env: {}, auth: 'vendor-login', vendorBudget: { maxMicroUsd: null }, transport: { spawn: () => { throw new Error('unused'); } }, ...over });

describe('codex adapter', () => {
  it('builds start argv', () => { expect(argvFor(input({ model: 'gpt-5' }))).toEqual(['codex', 'exec', '--json', '--dangerously-bypass-approvals-and-sandbox', '--model', 'gpt-5', 'do it']); });
  it('builds resume argv', () => { expect(argvFor({ ...input(), adapterSessionId: 'sess_1' })).toEqual(['codex', 'exec', 'resume', 'sess_1', '--json', '--dangerously-bypass-approvals-and-sandbox', 'do it']); });
  // Fixture event shapes follow https://github.com/openai/codex/blob/main/codex-rs/exec/src/exec_events.rs
  it('parses fixture session, text, tools, usage, and done', () => {
    const events = parseCodexJsonl(readFileSync(new URL('../fixtures/happy.jsonl', import.meta.url), 'utf8'));
    expect(events).toEqual([
      { t: 'session', adapterSessionId: 'codex-sess' },
      { t: 'tool_call', id: 'cmd_1', name: 'shell', input: { command: 'bash -lc ls' } },
      { t: 'tool_result', id: 'cmd_1', ok: true, output: 'ok' },
      { t: 'tool_call', id: 'file_1', name: 'file_change', input: { changes: [{ path: 'a.ts', kind: 'add' }] } },
      { t: 'tool_result', id: 'file_1', ok: true, output: 'add a.ts' },
      { t: 'tool_call', id: 'mcp_1', name: 'mcp__docs__search', input: { q: 'x' } },
      { t: 'tool_result', id: 'mcp_1', ok: true, output: 'found' },
      { t: 'text', delta: 'Hello' },
      { t: 'usage', inputTokens: 10, outputTokens: 4, cacheTokens: 2, cumulative: true },
      { t: 'done', stopReason: 'end_turn', error: undefined }
    ]);
  });
  it('parses turn.failed from the failure fixture as done error', () => {
    expect(parseCodexJsonl(readFileSync(new URL('../fixtures/failed.jsonl', import.meta.url), 'utf8'))).toEqual([
      { t: 'session', adapterSessionId: 'codex-failed' },
      { t: 'done', stopReason: 'error', error: 'boom' }
    ]);
  });
  it('parses a top-level error event as done error', () => {
    expect(parseCodexJsonl('{"type":"error","message":"fatal"}')).toEqual([{ t: 'done', stopReason: 'error', error: 'fatal' }]);
  });

  it('does not emit a result for an in-progress command with null exit_code', () => {
    expect(parseCodexJsonl('{"type":"item.started","item":{"id":"c","type":"command_execution","command":"ls","status":"in_progress","exit_code":null}}')).toEqual([
      { t: 'tool_call', id: 'c', name: 'shell', input: { command: 'ls' } },
      { t: 'done', stopReason: 'cancelled' }
    ]);
  });
  it('never references auth.json or child_process', () => {
    const src = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
    expect(src).not.toContain('auth.json'); expect(src).not.toContain('child_process');
  });
});
