import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { FlotillaRunner } from '../src/runner.js';

function apiMock() {
  const devices = new Map(); const validCodes = new Set(); let codeNo = 0; const heartbeats = [];
  const server = createServer(async (req, res) => {
    const body = await new Promise((resolve) => { let x = ''; req.on('data', (d) => { x += d; }); req.on('end', () => resolve(x ? JSON.parse(x) : {})); });
    const send = (status, data, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(data)); };
    if (req.url === '/api/v1/auth/login') return send(200, { userId: 'usr_r', csrfToken: 'csrf' }, { 'set-cookie': 'flotilla_session=sess' });
    if (req.url === '/api/v1/devices/pairing-codes') { const code = `code-${++codeNo}`; validCodes.add(code); return send(201, { id: 'dpc_1', code, expiresAt: new Date().toISOString() }); }
    if (req.url === '/api/v1/device-pairing/pair') {
      if (!validCodes.has(body.code)) return send(403, { error: 'invalid or expired pairing code' });
      const device = { id: `dev_${codeNo}`, ownerId: 'usr_r', name: body.name, platform: body.platform, trust: 'pending', status: 'never-connected' };
      const token = `tok_${device.id}`; devices.set(token, device); return send(201, { device, token });
    }
    if (req.url === '/api/v1/device-plane/heartbeat') {
      const token = (req.headers.authorization ?? '').replace('Bearer ', ''); const device = devices.get(token);
      heartbeats.push(body.status); if (!device || device.trust === 'revoked') return send(401, { error: 'invalid device token' });
      device.status = body.status; return send(200, device);
    }
    return send(404, { error: 'not found' });
  });
  return { server, devices, heartbeats };
}
const listen = (server) => new Promise((r) => server.listen(0, '127.0.0.1', () => r(server.address().port)));
const close = (server) => new Promise((r) => server.close(r));

test('CAPY-228/250/255/257/260: runner pairs, prints link/code/QR, runs fake adapter headlessly, foreground fatal exit and re-pairs after revoke', async (t) => {
  const mock = apiMock(); const port = await listen(mock.server); const base = `http://127.0.0.1:${port}`; const dir = mkdtempSync(join(tmpdir(), 'flt-runner-'));
  t.after(async () => { await close(mock.server); rmSync(dir, { recursive: true, force: true }); });
  const approveAll = () => { const t = setInterval(() => { for (const d of mock.devices.values()) d.trust = 'trusted'; if ([...mock.devices.values()].every((d) => d.trust === 'trusted') && mock.devices.size) clearInterval(t); }, 2); };
  const lines = []; const one = new FlotillaRunner({ server: base, dataDir: join(dir, 'one'), name: 'runner-one', platform: 'linux', out: (x) => lines.push(x) });
  const firstPair = one.pairInteractive({ email: 'a@example.com', password: 'pw', approvePollMs: 5 });
  approveAll();
  const paired = await firstPair;
  assert.deepEqual(await new FlotillaRunner({ server: base, dataDir: join(dir, 'sso') }).signInSso('google', 'fixture-session'), { method: 'google', fixture: true });
  await assert.rejects(() => new FlotillaRunner({ server: base, dataDir: join(dir, 'sso2') }).signInSso('github'), /browser SSO provider flow/);
  assert.equal(paired.device.name, 'runner-one'); assert.equal(paired.device.trust, 'trusted');
  const rendered = lines.join('\n'); assert.match(rendered, /#\/settings\/devices\?pairing-code=code-1/);
  assert.throws(() => new FlotillaRunner({ server: 'http://example.com' }), /must use https/);
  assert.doesNotThrow(() => new FlotillaRunner({ server: 'http://[::1]:8080' })); assert.match(rendered, /Pairing code: code-1/); assert.ok(rendered.includes('█'), 'text QR is printed');

  const two = new FlotillaRunner({ server: base, dataDir: join(dir, 'two'), name: 'runner-two', platform: 'linux' });
  const secondCode = await one.createPairingCode();
  const secondPair = two.pairInteractive({ code: secondCode, approvePollMs: 5 });
  approveAll();
  const pair2 = await secondPair; assert.equal(pair2.device.trust, 'trusted');
  const fake = join(process.cwd(), '../../packages/adapters/fake/bin/fake-agent'); const fixture = join(process.cwd(), '../../packages/adapters/fake/fixtures/pr-happy.jsonl');
  const run = await two.executeHeadless(fake, [fixture], process.cwd());
  assert.equal(run.exitCode, 0); assert.ok(run.stdout.includes('"t"')); assert.ok(mock.heartbeats.includes('online'));

  for (const d of mock.devices.values()) if (d.id === paired.device.id) d.trust = 'revoked';
  await assert.rejects(() => one.heartbeat('online'), /revoked/); assert.equal(one.config().token, undefined); assert.ok(one.config().auth);
  const again = await one.runOnce(fake, [fixture], process.cwd()); assert.equal(again.rePairRequired, true); assert.equal(again.pairingStarted, true); assert.match(again.code, /^code-/); assert.equal(one.config().token, undefined); assert.equal(new FlotillaRunner({ server: 'https://other.example', dataDir: join(dir, 'one') }).config(), null);

  const fatal = spawn(process.execPath, [join(process.cwd(), 'bin/flotilla-runner.js')], { cwd: process.cwd(), stdio: ['ignore', 'ignore', 'pipe'] });
  const fatalCode = await new Promise((r) => fatal.once('exit', r)); assert.equal(fatalCode, 1);
  for (const f of ['templates/flotilla-runner.service', 'templates/com.flotilla.runner.plist', 'templates/tmux.conf']) assert.ok(readFileSync(join(process.cwd(), f), 'utf8').includes('flotilla-runner'));
  const cli = readFileSync(join(process.cwd(), 'bin/flotilla-runner.js'), 'utf8'); assert.ok(!cli.includes('daemon'), 'runner remains a foreground process');
});
