export type CommandEvidence = { type: 'command'; cmd: string[]; exitCode: number; outputTail: string; capturedBy: 'flotilla' | 'model' };
export type Evidence = CommandEvidence | { type: 'screenshot'; mediaId: string } | { type: 'link'; url: string; status: number } | { type: 'research-report'; reportId: string; checkerPassed: boolean };
export type DoneDecision = { state: 'done' | 'unverified'; failures: string[] };
export type StandardReport = { facts: string[]; inferences: string[]; done: string[]; waitingOnYou: string[]; couldntVerify: string[] };

export function validateEvidence(items: Evidence[]): string[] {
  const failures: string[] = [];
  if (!items.length) failures.push('done requires captured evidence');
  for (const [i, x] of items.entries()) {
    if (x.type === 'command') {
      if (x.capturedBy !== 'flotilla') failures.push(`evidence ${i + 1}: command evidence was typed by the model`);
      if (!Array.isArray(x.cmd) || !x.cmd.length || x.cmd.some((p) => typeof p !== 'string' || !p)) failures.push(`evidence ${i + 1}: command argv is invalid`);
      if (x.exitCode !== 0) failures.push(`evidence ${i + 1}: command exit code was ${x.exitCode}`);
    }
    if (x.type === 'screenshot' && !/^med_[a-zA-Z0-9_-]+$/.test(x.mediaId)) failures.push(`evidence ${i + 1}: screenshot media id is invalid`);
    if (x.type === 'link' && (!/^https:\/\//.test(x.url) || x.status < 200 || x.status >= 400)) failures.push(`evidence ${i + 1}: link is not live`);
    if (x.type === 'research-report' && !x.checkerPassed) failures.push(`evidence ${i + 1}: research checker did not pass`);
  }
  return failures;
}
export function decideDone(requested: 'done' | 'unverified', items: Evidence[]): DoneDecision {
  if (requested !== 'done') return { state: 'unverified', failures: [] };
  const failures = validateEvidence(items);
  return { state: failures.length ? 'unverified' : 'done', failures };
}
/** Digest placement for evidence-gated crew completion: unverified work is still in progress, never a new result. */
export function digestSection(status: 'queued' | 'working' | 'done' | 'unverified' | 'failed'): 'New' | 'In progress' | 'Needs you' {
  if (status === 'done') return 'New';
  if (status === 'failed') return 'Needs you';
  return 'In progress';
}
export function tail(text: string, max = 4000): string { return text.length <= max ? text : text.slice(-max); }
export async function captureCommandEvidence(transport: { spawn(argv: string[], opts: { cwd: string; env: Record<string, string> }): { stdout: AsyncIterable<string>; stderr: AsyncIterable<string>; exit: Promise<{ code: number | null }> } }, argv: string[], cwd: string): Promise<CommandEvidence> {
  const h = transport.spawn(argv, { cwd, env: {} });
  const read = async (iter: AsyncIterable<string>) => { let out = ''; for await (const x of iter) out += x; return out; };
  const [stdout, stderr, exit] = await Promise.all([read(h.stdout), read(h.stderr), h.exit]);
  return { type: 'command', cmd: argv, exitCode: exit.code ?? -1, outputTail: tail(`${stdout}${stderr ? `\nstderr:\n${stderr}` : ''}`), capturedBy: 'flotilla' };
}
export function renderStandardReport(report: StandardReport): string {
  const list = (x: string[]) => x.length ? x.map((v) => `- ${v}`).join('\n') : '- none';
  return `## Facts\n${list(report.facts)}\n\n## Inferences\n${list(report.inferences)}\n\n## Done\n${list(report.done)}\n\n## Waiting on you\n${list(report.waitingOnYou)}\n\n## Couldn't verify\n${list(report.couldntVerify)}\n`;
}
