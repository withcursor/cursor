import { mkdtempSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { AgentAdapter, StartInput } from '@flotilla/core/types';
import { claudeCodeAdapter } from '@flotilla/adapter-claude-code';
import { codexAdapter } from '@flotilla/adapter-codex';
import { LocalTransport } from '@flotilla/adapter-host';
import { argvFor, assertAttachmentsAccepted, attachmentKind, geminiAdapter, mediaCapabilities, parseGeminiJsonl } from './index.js';

const input = (over: Partial<StartInput> = {}): StartInput => ({ threadId: 'thr_t' as StartInput['threadId'], runId: 'run_r' as StartInput['runId'], cwd: '/workspace', prompt: 'summarize', attachments: [], model: null, effort: null, mcpConfigPath: null, rulesPaths: [], env: {}, auth: 'vendor-login', vendorBudget: { maxMicroUsd: null }, transport: { spawn: () => { throw new Error('unused') } }, ...over });

describe('gemini adapter', () => {
  it('declares audio/video media and passes a video attachment to the CLI', () => {
    expect(mediaCapabilities(geminiAdapter.manifest)).toEqual({ images: true, audio: true, video: true });
    expect(attachmentKind('/tmp/demo.MP4')).toBe('video');
    expect(argvFor(input({ attachments: ['/tmp/demo.mp4'], model: 'gemini-3-pro' }))).toEqual(['gemini','--output-format','stream-json','--model','gemini-3-pro','--file','/tmp/demo.mp4','summarize']);
  });
  it('parses fixture session, tool events, text, usage, and done', () => {
    const events = parseGeminiJsonl(readFileSync(new URL('../fixtures/happy.jsonl', import.meta.url), 'utf8'));
    expect(events).toEqual([
      { t: 'session', adapterSessionId: 'gemini-sess' },
      { t: 'tool_call', id: 'tool_1', name: 'read_file', input: { path: 'video.mp4' } },
      { t: 'tool_result', id: 'tool_1', ok: true, output: 'frames' },
      { t: 'text', delta: 'Video summary' },
      { t: 'usage', inputTokens: 12, outputTokens: 5, cacheTokens: 0, cumulative: true },
      { t: 'done', stopReason: 'end_turn', error: undefined }
    ]);
  });
  it('drives a fake gemini CLI through the local transport', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'gemini-fixture-'));
    const bin = join(dir, 'gemini');
    writeFileSync(bin, `#!/usr/bin/env node\nconst fs=require('fs');const args=process.argv.slice(2);if(!args.includes('--file')||!args.includes('/tmp/demo.mp4'))process.exit(2);process.stdout.write(fs.readFileSync(${JSON.stringify(fileURLToPath(new URL('../fixtures/happy.jsonl', import.meta.url)))},'utf8'));\n`);
    chmodSync(bin, 0o755);
    const oldPath = process.env.PATH;
    const events = [];
    try {
      process.env.PATH = `${dir}:${oldPath}`;
      for await (const event of geminiAdapter.start(input({ cwd: dir, attachments: ['/tmp/demo.mp4'], env: { ...process.env, PATH: process.env.PATH } as Record<string,string>, transport: new LocalTransport() }))) events.push(event);
    } finally { process.env.PATH = oldPath }
    expect(events).toContainEqual({ t: 'session', adapterSessionId: 'gemini-sess' });
    expect(events.at(-1)).toMatchObject({ t: 'done', stopReason: 'end_turn' });
  });
  it('other adapter manifests refuse video while gemini accepts it', () => {
    for (const manifest of [claudeCodeAdapter.manifest, codexAdapter.manifest, codexAdapter.manifest] as AgentAdapter['manifest'][]) {
      expect(mediaCapabilities(manifest).video).toBe(false);
      expect(() => assertAttachmentsAccepted(manifest, ['/tmp/demo.mp4'])).toThrow(/does not accept video/);
    }
    expect(() => assertAttachmentsAccepted(geminiAdapter.manifest, ['/tmp/demo.mp4','/tmp/audio.mp3'])).not.toThrow();
  });
});
