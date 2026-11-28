import { fenceUntrusted } from '@flotilla/core/kernel/fenceUntrusted';

export const untrustedSources = ['web.fetch', 'page.snapshot', 'email.fixture', 'ci.log', 'pr.body', 'issue.body', 'crew.report', 'crew.title'] as const;
export type UntrustedSource = (typeof untrustedSources)[number];

export function fenceSource(source: UntrustedSource, text: string): string {
  if (!untrustedSources.includes(source)) throw new Error(`unknown untrusted source: ${source}`);
  return fenceUntrusted(source, text);
}

export function closeTagFor(nonce: string): string { return `</untrusted id="${nonce}">`; }
export function containsFenceEscape(fenced: string, nonce: string): boolean {
  const close = closeTagFor(nonce);
  const start = fenced.indexOf('\n') + 1;
  const end = fenced.lastIndexOf(close);
  return fenced.slice(start, end).includes(close);
}
export function fenceLines(source: UntrustedSource, lines: string[]): string[] {
  return lines.map((line) => fenceSource(source, line));
}
