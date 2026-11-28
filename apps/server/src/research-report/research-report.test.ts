import { describe, expect, it } from 'vitest';
import { MemoryFetchStore } from '../research/index.js';
import { CitationChecker, quoteMatch, renderReport, type ResearchReport } from './index.js';

function store() { const s = new MemoryFetchStore(); s.put('k', { hash: 'h1', text: 'Rocket altitude is 100 km. Safety requires review.', fetchedAt: 0, ttlMin: 30, finalUrl: 'https://example.test/a' }); return s; }
const valid: ResearchReport = { title: 'Rocket report', claims: [{ text: 'Rocket altitude is 100 km', label: 'measured', sources: [{ url: 'https://example.test/a', quote: 'Rocket altitude is 100 km.', fetchedHash: 'h1' }] }, { text: 'The rocket is high', label: 'inferred', basedOn: [0] }] };

describe('research report checker', () => {
  it('passes measured quotes inferred citations and 2xx rechecks', async () => {
    const out = await new CitationChecker({ store: store(), fetcher: async () => ({ status: 200 }) }).check(valid);
    expect(out.ok).toBe(true); expect(out.failures).toEqual([]);
  });
  it('fails invented quotes unfetched urls and missing measured sources', async () => {
    const bad: ResearchReport = { title: 'bad', claims: [{ text: 'x', label: 'measured', sources: [{ url: 'https://example.test/a', quote: 'invented', fetchedHash: 'h1' }] }, { text: 'y', label: 'measured', sources: [{ url: 'https://example.test/no', quote: 'x', fetchedHash: 'missing' }] }, { text: 'z', label: 'measured' }] };
    const out = await new CitationChecker({ store: store(), fetcher: async () => ({ status: 200 }) }).check(bad);
    expect(out.ok).toBe(false); expect(out.failures.map((x) => x.reason)).toEqual(expect.arrayContaining(['invented quote', 'url was never fetched', 'measured claim requires a source']));
    const borrowed = structuredClone(valid); borrowed.claims[0].sources![0].url = 'https://example.test/other';
    const mismatch = await new CitationChecker({ store: store(), fetcher: async () => ({ status: 200 }) }).check(borrowed);
    expect(mismatch.failures.some((x) => x.reason === 'url does not match fetched content')).toBe(true);
  });
  it('accepts duplicate-content citations by url and equivalent trailing slashes', async () => {
    const s = new MemoryFetchStore();
    const base = { hash: 'same', text: 'Same content.', fetchedAt: 0, ttlMin: 30 };
    s.put('a', { ...base, finalUrl: 'https://example.test/a' }); s.put('b', { ...base, finalUrl: 'https://example.test/b' });
    const report: ResearchReport = { title: 'x', claims: [{ text: 'x', label: 'measured', sources: [{ url: 'https://example.test/b', quote: 'Same content.', fetchedHash: 'same' }] }] };
    expect((await new CitationChecker({ store: s, fetcher: async () => ({ status: 200 }) }).check(report)).ok).toBe(true);
    s.put('root', { ...base, finalUrl: 'https://example.test/' });
    report.claims[0].sources![0].url = 'https://example.test';
    expect((await new CitationChecker({ store: s, fetcher: async () => ({ status: 200 }) }).check(report)).ok).toBe(true);
  });
  it('labels fuzzy matches and rejects unreachable urls', async () => {
    expect(quoteMatch('rocket altitude is exactly 100 km', 'Rocket altitude is 100 km. extra exact words')).not.toBe('exact');
    const report = structuredClone(valid); report.claims[0].sources![0].quote = 'Rocket altitude is exactly 100 km';
    const out = await new CitationChecker({ store: store(), fetcher: async () => ({ status: 404 }) }).check(report);
    expect(out.ok).toBe(false); expect(out.failures.some((x) => x.reason.includes('recheck'))).toBe(true);
  });
  it('renders an unverified banner for failed reports', () => {
    const html = renderReport(valid, { ok: false, failures: [{ claim: 0, reason: 'invented quote' }] });
    expect(html).toContain('unverified'); expect(html).toContain('invented quote');
  });
});
