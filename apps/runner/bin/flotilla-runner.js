#!/usr/bin/env node
import { FlotillaRunner } from '../src/runner.js';
const args = process.argv.slice(2);
const value = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
async function main() {
  const runner = new FlotillaRunner({ server: value('--server') ?? process.env.FLOTILLA_URL, dataDir: value('--data-dir') ?? `${process.env.HOME}/.flotilla-runner`, out: console.log });
  const code = value('--code');
  if (code || !runner.config()) await runner.pairInteractive({ code, email: value('--email'), password: value('--password'), provider: value('--provider'), ssoToken: value('--sso-token') });
  if (args.includes('--once')) {
    const fixture = value('--fixture');
    await runner.runOnce(value('--agent') ?? 'fake-agent', fixture ? [fixture] : [], process.cwd());
    return;
  }
  await runner.heartbeat('online');
  console.log('flotilla-runner online; press Ctrl+C to stop');
  await new Promise(() => {});
}
main().catch((err) => { console.error(err.message); process.exit(1); });
