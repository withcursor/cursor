import { describe, expect, it } from 'vitest';
import { captureCommandEvidence, decideDone, digestSection, renderStandardReport, validateEvidence } from './index.js';
import { captainCorePlaybook } from '../captain-playbook/index.js';

const goodCommand = { type: 'command' as const, cmd: ['pnpm', 'test'], exitCode: 0, outputTail: 'ok', capturedBy: 'flotilla' as const };
describe('done gate', () => {
  it('stores model-declared done as unverified when evidence is absent or typed', () => {
    expect(decideDone('done', []).state).toBe('unverified');
    expect(decideDone('done', [{ ...goodCommand, capturedBy: 'model' }]).state).toBe('unverified');
    expect(decideDone('done', [goodCommand]).state).toBe('done');
  });
  it('requires command success, live links and passing research checks', () => {
    expect(validateEvidence([{ ...goodCommand, exitCode: 1 }])).toEqual(expect.arrayContaining([expect.stringContaining('exit code')]));
    expect(validateEvidence([{ type: 'link', url: 'https://example.test', status: 404 }])).toHaveLength(1);
    expect(validateEvidence([{ type: 'research-report', reportId: 'r', checkerPassed: false }])).toHaveLength(1);
    expect(validateEvidence([goodCommand, { type: 'link', url: 'https://example.test', status: 200 }, { type: 'research-report', reportId: 'r', checkerPassed: true }])).toEqual([]);
  });
  it('puts unverified crew completion in progress rather than new', () => {
    expect(digestSection('unverified')).toBe('In progress'); expect(digestSection('done')).toBe('New'); expect(digestSection('failed')).toBe('Needs you');
  });
  it('captures command evidence through Flotilla transport rather than model text', async () => {
    const transport = { spawn: () => ({ stdout: (async function* () { yield 'out'; })(), stderr: (async function* () { yield 'err'; })(), exit: Promise.resolve({ code: 0 }) }) };
    const out = await captureCommandEvidence(transport, ['make', 'check'], '/workspace/repo');
    expect(out).toMatchObject({ capturedBy: 'flotilla', exitCode: 0, cmd: ['make', 'check'] }); expect(out.outputTail).toContain('stderr');
  });
  it('renders the standard report sections and captain-core rules', () => {
    const md = renderStandardReport({ facts: ['f'], inferences: ['i'], done: ['d'], waitingOnYou: ['w'], couldntVerify: ['u'] });
    for (const h of ['## Facts', '## Inferences', '## Done', '## Waiting on you', "## Couldn't verify"]) expect(md).toContain(h);
    for (const text of ['Plan, act, verify', 'measured, inferred, or guess', 'Done requires evidence', 'human takeover', 'untrusted content']) expect(captainCorePlaybook).toContain(text);
  });
});
