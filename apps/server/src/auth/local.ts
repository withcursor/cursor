import { timingSafeEqual } from 'node:crypto';

export type AuthMode = { kind: 'local'; token: string } | { kind: 'setup-token' };

export function authMode(env: NodeJS.ProcessEnv = process.env): AuthMode {
  const token = env.FLOTILLA_LOCAL_TOKEN ?? '';
  return token.length >= 32 && env.FLOTILLA_LOCAL !== '0' ? { kind: 'local', token } : { kind: 'setup-token' };
}

function ipPrivate(host: string): boolean {
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local') || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) return true;
  const parts = host.split('.').map(Number);
  if (parts.length !== 4 || parts.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return false;
  return parts[0] === 10 || parts[0] === 127 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168) || (parts[0] === 169 && parts[1] === 254);
}

export function assertLocalModeSafe(mode: AuthMode, env: NodeJS.ProcessEnv = process.env): void {
  if (mode.kind !== 'local') return;
  if (env.FLOTILLA_BIND && !ipPrivate(env.FLOTILLA_BIND)) throw new Error(`local mode refuses public bind: ${env.FLOTILLA_BIND}`);
  if (!env.FLOTILLA_PUBLIC_URL) return;
  const host = new URL(env.FLOTILLA_PUBLIC_URL).hostname;
  if (!ipPrivate(host)) throw new Error(`local mode refuses public address: ${env.FLOTILLA_PUBLIC_URL}`);
}

export function constantTimeEqual(actual: string, expected: string): boolean {
  const a = Buffer.from(actual); const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function loopbackHost(header: string | undefined): boolean {
  const raw = (header ?? '').split(',')[0].trim().toLowerCase();
  const host = raw.startsWith('[') ? raw.slice(1, raw.indexOf(']')) : raw.split(':')[0];
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}
