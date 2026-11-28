import { createHash } from 'node:crypto';
import { lookup as dnsLookup } from 'node:dns';
import { lookup } from 'node:dns/promises';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { fenceUntrusted } from '@flotilla/core/kernel/fenceUntrusted';

export type SearchResult = { url: string; title: string; snippet?: string };
export type SearchProvider = { name: string; search(query: string): Promise<SearchResult[]> };
export type FetchResult = { url: string; finalUrl: string; etag?: string; lastModified?: string; text: string; hash: string; fenced: string; cache: 'hit' | 'miss' | 'revalidated' };
export type FetchedText = { hash: string; text: string; fetchedAt: number; ttlMin: number; finalUrl?: string; etag?: string; lastModified?: string };
export type FetchGate = { assertAllowed(url: string): Promise<void> };
export function canonicalUrl(url: string): string { try { return new URL(url).href; } catch { return url; } }
export type Fetcher = (url: string) => Promise<{ status: number; text: string; etag?: string; lastModified?: string; finalUrl?: string }>;

export class HttpSearchProvider implements SearchProvider {
  constructor(public name: string, private endpoint: string, private fetchJson: (url: string) => Promise<unknown> = async (u) => (await fetch(u)).json()) {}
  async search(query: string): Promise<SearchResult[]> {
    const data = await this.fetchJson(`${this.endpoint}?q=${encodeURIComponent(query)}`) as { results?: Array<string | SearchResult> };
    return (data.results ?? []).map((r) => typeof r === 'string' ? { url: r, title: r } : r);
  }
}

export class MemoryFetchStore {
  private items = new Map<string, FetchedText>();
  constructor(private maxEntries = 200) {}
  get(key: string, now: number): FetchedText | undefined { const hit = this.items.get(key); return hit && now - hit.fetchedAt < hit.ttlMin * 60_000 ? hit : undefined; }
  put(key: string, value: FetchedText): void {
    this.items.set(key, value);
    const now = value.fetchedAt;
    for (const [k, v] of this.items) if (now - v.fetchedAt >= v.ttlMin * 60_000) this.items.delete(k);
    while (this.items.size > this.maxEntries) this.items.delete(this.items.keys().next().value as string);
  }
  byHash(hash: string): FetchedText | undefined { return [...this.items.values()].find((v) => v.hash === hash); }
  byHashForUrl(hash: string, url: string): FetchedText | undefined {
    const wanted = canonicalUrl(url);
    return [...this.items.values()].find((v) => v.hash === hash && v.finalUrl != null && canonicalUrl(v.finalUrl) === wanted);
  }
  forUrl(url: string, now: number): FetchedText | undefined {
    return [...this.items.entries()].filter(([key]) => key.startsWith(`${url}\n`)).map(([, value]) => value).filter((v) => now - v.fetchedAt < v.ttlMin * 60_000).sort((a, b) => b.fetchedAt - a.fetchedAt)[0];
  }
}

export function readableText(html: string): string {
  let out = ''; let i = 0; let mode: 'text' | 'comment' | 'script' | 'style' = 'text'; let inlineDepth = 0; let closedInline = false;
  const starts = (x: string, at: number) => html.slice(at, at + x.length).toLowerCase() === x;
  const endTag = (name: string, at: number) => { const gt = html.indexOf('>', at + name.length + 2); return gt < 0 ? html.length : gt + 1; };
  while (i < html.length) {
    if (mode === 'comment') {
      if (html.startsWith('-->', i)) { mode = 'text'; i += 3; }
      else if (html.startsWith('--!>', i)) { mode = 'text'; i += 4; }
      else i += 1;
      continue;
    }
    if (mode === 'script' || mode === 'style') {
      if (html[i] === '<' && starts(`</${mode}`, i)) { mode = 'text'; i = endTag(mode, i); }
      else i += 1;
      continue;
    }
    if (html[i] !== '<') { out += html[i]; i += 1; continue; }
    if (html.startsWith('<!-->', i) || html.startsWith('<!--->', i)) { i += html.startsWith('<!--->', i) ? 6 : 5; continue; }
    if (html.startsWith('<!--', i)) { mode = 'comment'; i += 4; continue; }
    let quote = ''; let j = i + 1; let first = '';
    while (j < html.length) {
      const ch = html[j];
      if (quote) { if (ch === quote) quote = ''; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (!first && /[a-zA-Z]/.test(ch) && html[j - 1] !== '<') first = first;
      else if (ch === '>') break;
      j += 1;
    }
    if (j >= html.length) break;
    const inside = html.slice(i + 1, j).trimStart();
    const tagText = inside.replace(/^\/\s*/, '');
    const name = (/^([a-zA-Z][\w.-]*)/.exec(tagText)?.[1] ?? '').toLowerCase();
    if (!inside.startsWith('/') && (name === 'script' || name === 'style')) mode = name;
    const inline = new Set(['a','abbr','b','bdi','bdo','cite','code','data','em','i','kbd','mark','q','s','samp','small','span','strong','sub','sup','time','u','var']).has(name);
    const closing = inside.startsWith('/');
    const adjacentInline = inline && !closing && inlineDepth === 0 && closedInline;
    if (!inline || adjacentInline) out += ' ';
    if (inline) { inlineDepth = Math.max(0, inlineDepth + (closing ? -1 : 1)); closedInline = closing; }
    else closedInline = false;
    i = j + 1;
  }
  return out.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

export function privateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  const x = ip.toLowerCase();
  if (x.startsWith('::ffff:')) {
    const tail = x.slice(7);
    if (isIP(tail) === 4) return privateIp(tail);
    const parts = tail.split(':').filter(Boolean);
    if (parts.length <= 2 && parts.every((p) => /^[0-9a-f]{1,4}$/.test(p))) {
      const nums = parts.map((p) => parseInt(p, 16));
      const hi = nums.length === 2 ? nums[0] : 0; const lo = nums[nums.length - 1] ?? 0;
      return privateIp(`${(hi >>> 8) & 255}.${hi & 255}.${(lo >>> 8) & 255}.${lo & 255}`);
    }
  }
  return x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80:');
}

/** SSRF-safe default gate: public http(s) only, no private/link-local DNS results. Redirects are not followed by the default fetcher. */
export function createHttpGate(resolve: (host: string) => Promise<string[]> = async (host) => (await lookup(host, { all: true })).map((x) => x.address)): FetchGate {
  return { async assertAllowed(raw) {
    const u = new URL(raw);
    if (!['http:', 'https:'].includes(u.protocol)) throw new Error('unsupported url scheme');
    if (u.username || u.password) throw new Error('url credentials refused');
    const host = u.hostname.replace(/^\[|\]$/g, '');
    if (isIP(host)) { if (privateIp(host)) throw new Error('private destination refused'); return; }
    const ips = await resolve(host).catch(() => []);
    if (!ips.length || ips.some(privateIp)) throw new Error('private destination refused');
  } };
}

/** Probe a URL with DNS resolution pinned to an address validated as public. */
export function probePublicUrl(raw: string, method = 'GET'): Promise<{ status: number }> {
  return new Promise((resolve, reject) => {
    let u: URL;
    try { u = new URL(raw); } catch { reject(new Error('invalid url')); return; }
    if (!['http:', 'https:'].includes(u.protocol)) { reject(new Error('unsupported url scheme')); return; }
    if (u.username || u.password) { reject(new Error('url credentials refused')); return; }
    const lookupPinned: typeof dnsLookup = ((hostname: string, options: unknown, callback: (err: NodeJS.ErrnoException | null, address: string, family: number) => void) => {
      dnsLookup(hostname, { ...(options as object), all: true } as never, (err, addresses) => {
        if (err) { callback(err, '', 0); return; }
        const good = (addresses as unknown as Array<{ address: string; family: number }>).find((x) => !privateIp(x.address));
        if (!good) callback(new Error('private destination refused') as NodeJS.ErrnoException, '', 0);
        else callback(null, good.address, good.family);
      });
    }) as typeof dnsLookup;
    const req = (u.protocol === 'https:' ? httpsRequest : httpRequest)(u, { method, lookup: lookupPinned }, (res) => {
      res.resume(); res.on('end', () => resolve({ status: res.statusCode ?? 0 }));
    });
    req.on('error', reject); req.end();
  });
}

export class ResearchService {
  constructor(private deps: { search: SearchProvider; gate?: FetchGate; fetcher?: Fetcher; store?: MemoryFetchStore; ttlMin?: number; now?: () => number }) {}
  async webSearch(query: string): Promise<SearchResult[]> { return this.deps.search.search(query); }
  async webFetch(url: string): Promise<FetchResult> {
    if (this.deps.gate) await this.deps.gate.assertAllowed(url);
    const store = this.deps.store ?? new MemoryFetchStore();
    const now = (this.deps.now ?? Date.now)();
    const ttlMin = this.deps.ttlMin ?? Number(process.env.FLOTILLA_FETCH_TTL_MIN ?? 30);
    const fetcher = this.deps.fetcher ?? (async (u: string) => { const r = await fetch(u, { redirect: 'manual' }); return { status: r.status, text: await r.text(), etag: r.headers.get('etag') ?? undefined, lastModified: r.headers.get('last-modified') ?? undefined, finalUrl: r.url }; });
    const fresh = store.forUrl(url, now);
    if (fresh) return { url, finalUrl: fresh.finalUrl ?? url, etag: fresh.etag, lastModified: fresh.lastModified, text: fresh.text, hash: fresh.hash, fenced: fenceUntrusted('web.fetch', fresh.text), cache: 'hit' };
    const probe = await fetcher(url);
    if (probe.status >= 300) throw new Error(`fetch failed: ${probe.status}`);
    const key = `${url}\n${probe.etag ?? ''}\n${probe.lastModified ?? ''}`;
    const cached = store.get(key, now);
    if (cached) return { url, finalUrl: probe.finalUrl ?? url, etag: probe.etag, lastModified: probe.lastModified, text: cached.text, hash: cached.hash, fenced: fenceUntrusted('web.fetch', cached.text), cache: 'hit' };
    const text = readableText(probe.text);
    const hash = createHash('sha256').update(text).digest('hex');
    store.put(key, { hash, text, fetchedAt: now, ttlMin, finalUrl: probe.finalUrl ?? url, etag: probe.etag, lastModified: probe.lastModified });
    return { url, finalUrl: probe.finalUrl ?? url, etag: probe.etag, lastModified: probe.lastModified, text, hash, fenced: fenceUntrusted('web.fetch', text), cache: store.byHash(hash) ? 'miss' : 'miss' };
  }
}
