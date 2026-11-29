#!/usr/bin/env node
import { FlotillaRunner } from '../src/runner.js';
const args = process.argv.slice(2);
const value = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
async function main() {
  const runner = new FlotillaRunner({ server: value('--server') ?? process.env.FLOTILLA_URL, dataDir: value('--data-dir') ?? `${process.env.HOME}/.flotilla-runner`, out: console.log });
  const code = value('--code');
  if (code || !runner.config()?.token) await runner.pairInteractive({ code, email: value('--email') ?? process.env.FLOTILLA_EMAIL, password: process.env.FLOTILLA_PASSWORD, provider: value('--provider'), ssoToken: process.env.FLOTILLA_SSO_TOKEN });
  if (args.includes('--once')) {
    const fixture = value('--fixture');
    if(value('--drive'))await runner.unpackDriveCopy(value('--drive'));
    const result = await runner.runOnce(value('--agent') ?? 'fake-agent', fixture ? [fixture] : [], process.cwd(), value('--thread'));
    if (result.rePairRequired) throw new Error('device requires re-pairing');
    return;
  }
  await runner.heartbeat('online');
  console.log('flotilla-runner online; press Ctrl+C to stop');
  const timer = setInterval(() => { runner.heartbeat('online').catch((err) => { console.error(err.message); process.exit(1); }); }, 30_000);
  process.once('SIGINT', () => { clearInterval(timer); process.exit(0); });
  process.once('SIGTERM', () => { clearInterval(timer); process.exit(0); });
}
main().catch((err) => { console.error(err.message); process.exit(1); });
