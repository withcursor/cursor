import { canonicalUrl, type MemoryFetchStore } from '../research/index.js';

export type ReportLabel = 'measured' | 'inferred' | 'guess';
export type ReportSource = { url: string; quote: string; fetchedHash: string };
export type ReportClaim = { text: string; label: ReportLabel; sources?: ReportSource[]; basedOn?: number[] };
export type ResearchReport = { title: string; claims: ReportClaim[]; unverified?: string[] };
export type ClaimFailure = { claim: number; reason: string; fuzzy?: boolean };
export type FetchProbe = (url: string, init?: { method?: string }) => Promise<{ status: number }>;

const norm = (x: string) => x.toLowerCase().replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const tokens = (x: string) => norm(x).split(' ').filter(Boolean);
export function quoteMatch(quote: string, text: string): 'exact' | 'fuzzy' | null {
  if (norm(text).includes(norm(quote))) return 'exact';
  const q = new Set(tokens(quote)); const t = new Set(tokens(text));
  if (!q.size) return null;
  const overlap = [...q].filter((x) => t.has(x)).length / q.size;
  return overlap >= 0.9 ? 'fuzzy' : null;
}

export class CitationChecker {
  constructor(private deps: { store: Pick<MemoryFetchStore, 'byHash' | 'byHashForUrl'>; fetcher?: FetchProbe }) {}
  async check(report: ResearchReport): Promise<{ ok: boolean; failures: ClaimFailure[] }> {
    const failures: ClaimFailure[] = [];
    report.claims.forEach((claim, i) => {
      if (claim.label === 'measured' && !claim.sources?.length) failures.push({ claim: i, reason: 'measured claim requires a source' });
      if (claim.label === 'inferred' && !claim.basedOn?.length) failures.push({ claim: i, reason: 'inferred claim requires supporting claims' });
      for (const index of claim.basedOn ?? []) if (!report.claims[index]) failures.push({ claim: i, reason: `missing supporting claim ${index}` });
    });
    for (const [i, claim] of report.claims.entries()) for (const source of claim.sources ?? []) {
      const loose = this.deps.store.byHash(source.fetchedHash) as { finalUrl?: string } | undefined;
      const fetched = this.deps.store.byHashForUrl(source.fetchedHash, source.url) as { text?: string; finalUrl?: string } | undefined;
      if (!fetched) { failures.push({ claim: i, reason: loose ? 'url does not match fetched content' : 'url was never fetched' }); continue; }
      if (canonicalUrl(fetched.finalUrl ?? source.url) !== canonicalUrl(source.url)) { failures.push({ claim: i, reason: 'url does not match fetched content' }); continue; }
      const match = quoteMatch(source.quote, fetched.text ?? '');
      if (!match) failures.push({ claim: i, reason: 'invented quote' });
      else if (match === 'fuzzy') failures.push({ claim: i, reason: 'quote is fuzzy', fuzzy: true });
      if (this.deps.fetcher) {
        let status = 0;
        try { status = (await this.deps.fetcher(source.url, { method: 'HEAD' })).status; if (status === 405 || status === 501) status = (await this.deps.fetcher(source.url)).status; } catch { status = 0; }
        if (status < 200 || status >= 400) failures.push({ claim: i, reason: `url recheck failed: ${status || 'error'}` });
      }
    }
    return { ok: !failures.some((x) => !x.fuzzy), failures };
  }
}

export function renderReport(report: ResearchReport, result: { ok: boolean; failures: ClaimFailure[] }): string {
  const banner = result.ok ? '' : `<section class="unverified"><strong>unverified</strong><ul>${result.failures.map((x) => `<li>claim ${x.claim + 1}: ${x.reason}</li>`).join('')}</ul></section>`;
  const claims = report.claims.map((c, i) => `<li><strong>${c.label}</strong> ${c.text}${c.sources?.length ? `<ul>${c.sources.map((s) => `<li><a href="${s.url}">source</a>: “${s.quote}”</li>`).join('')}</ul>` : ''}${c.basedOn?.length ? `<p>based on claims ${c.basedOn.map((x) => x + 1).join(', ')}</p>` : ''}</li>`).join('');
  return `<article><h1>${report.title}</h1>${banner}<ol>${claims}</ol>${report.unverified?.length ? `<h2>Unverified</h2><ul>${report.unverified.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}</article>`;
}
