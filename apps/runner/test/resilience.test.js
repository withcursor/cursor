import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { FlotillaRunner } from '../src/runner.js';

const listen = (server) => new Promise((r) => server.listen(0, '127.0.0.1', () => r(server.address().port)));
const close = (server) => new Promise((r) => server.close(r));

test('CAPY-235/240/245: runner holds a keep-awake inhibitor only during execution and uploads checkpoints/history fixtures', async (t) => {
  const calls = []; const posts = [];
  const server = createServer(async (req, res) => {
    const body = await new Promise((resolve) => { let x = ''; req.on('data', (d) => { x += d; }); req.on('end', () => resolve(x ? JSON.parse(x) : {})); });
    const send = (status, data) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (req.url === '/api/v1/device-plane/heartbeat') return send(200, { id: 'dev_r', ownerId: 'usr_r', trust: 'trusted', status: body.status, settings: { keepAwakeWhileRunning: true, cloudCheckpoints: true, moveToCloudWhenOffline: false } });
    if (req.url?.startsWith('/api/v1/device-resilience/')) { posts.push({ path: req.url, body }); return send(201, { uploaded: true, threadId: 'thr_import' }); }
    return send(404, { error: 'not found' });
  });
  const port = await listen(server); const dir = mkdtempSync(join(tmpdir(), 'flt-resilience-'));
  t.after(async () => { await close(server); rmSync(dir, { recursive: true, force: true }); });
  const spawned = [];
  const spawner = (command, args, opts) => { spawned.push({ command, args }); return spawn(command, args, opts); };
  const runner = new FlotillaRunner({ server: `http://127.0.0.1:${port}`, dataDir: dir, platform: 'linux', spawner });
  runner.saveConfig({ server: runner.server, token: 'tok', device: { id: 'dev_r' }, auth: { cookie: 's' } });
  const run = await runner.executeHeadless('/bin/sh', ['-c', 'printf ok'], dir);
  assert.equal(run.exitCode, 0);
  assert.equal(spawned[0].command, 'systemd-inhibit');
  assert.deepEqual(spawned[0].args.slice(0, 2), ['--what=sleep:idle', '--why=flotilla agent running']);
  assert.equal(spawned[1].command, '/bin/sh');

  const repo = join(dir, 'repo'); execFileSync('git', ['init', '-b', 'main', repo]); execFileSync('git', ['-C', repo, 'config', 'user.email', 'r@example.invalid']); execFileSync('git', ['-C', repo, 'config', 'user.name', 'Runner']); writeFileSync(join(repo, 'x.txt'), 'one\n'); execFileSync('git', ['-C', repo, 'add', 'x.txt']); execFileSync('git', ['-C', repo, 'commit', '-m', 'init'], { stdio: 'ignore' }); writeFileSync(join(repo, 'x.txt'), 'two\n');writeFileSync(join(repo, 'new.txt'), 'new work\n');
  const beforeAuto = posts.filter((x) => x.path.includes('/checkpoints')).length;const auto = await runner.runOnce('/bin/sh', ['-c', 'printf again'], repo, 'thr_dr');assert.equal(auto.checkpoint.uploaded, true);assert.ok(posts.filter((x) => x.path.includes('/checkpoints')).length > beforeAuto);
  const cp = await runner.checkpointWork(repo, 'thr_dr');
  assert.equal(cp.uploaded, true);
  const checkpoint = posts.find((x) => x.path.includes('/checkpoints'));
  assert.equal(checkpoint.body.threadId, 'thr_dr'); assert.match(checkpoint.body.bundle.status, /x\.txt/); assert.match(checkpoint.body.bundle.diff, /two/);assert.equal(checkpoint.body.bundle.untracked[0].name, 'new.txt');assert.match(checkpoint.body.bundle.untracked[0].data, /new work/);
  const historyPath = join(dir, 'history.jsonl');writeFileSync(historyPath, JSON.stringify({ role: 'user', text: 'hello' }) + '\n');
  const imported = await runner.importHistory('claude-code', historyPath, undefined, { explicitOptIn: true, localOnly: true });
  assert.equal(imported.threadId, 'thr_import');
  const history = posts.find((x) => x.path.includes('/import-history'));
  assert.equal(history.body.source, 'claude-code'); assert.equal(history.body.explicitOptIn, true); assert.equal(history.body.localOnly, true); assert.equal(history.body.messages[0].text, 'hello');
  assert.ok(calls.length === 0);
});
