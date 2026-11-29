import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { FlotillaRunner } from '../src/runner.js';

test('CAPY-251/277: installers validate arguments/refuse admin and Drive copies unpack once without sync', async () => {
  const root = resolve('..', '..', 'deploy', 'install');
  assert.match(readFileSync(join(root, 'install.ps1'), 'utf8'), /refuses to run as administrator/);
  assert.match(readFileSync(join(root, 'install.ps1'), 'utf8'), /\[System\.IO\.Path\]::IsPathRooted\(\$Dir\)/);
  assert.throws(() => execFileSync(join(root, 'install.sh'), ['--version'], { encoding: 'utf8', stdio: 'pipe' }), /--version needs a value/);
  assert.throws(() => execFileSync(join(root, 'install.sh'), ['--version', 'x', '--dir', 'relative'], { encoding: 'utf8', env: { ...process.env, FLOTILLA_TEST_UID: '1000', HOME: '/tmp/u' }, stdio: 'pipe' }), /--dir must be absolute/);
  assert.throws(() => execFileSync(join(root, 'install.sh'), ['--version', 'x'], { encoding: 'utf8', env: { ...process.env, FLOTILLA_TEST_UID: '0', FLOTILLA_DRY_RUN: '1', HOME: '/tmp/u' }, stdio: 'pipe' }), /refuses to run as root/);
  const dry = execFileSync(join(root, 'install.sh'), ['--version', 'v1.2.3', '--dir', '/tmp/flotilla-install'], { encoding: 'utf8', env: { ...process.env, FLOTILLA_TEST_UID: '1000', FLOTILLA_DRY_RUN: '1', HOME: '/tmp/u' } });
  assert.match(dry, /would install flotilla-runner v1\.2\.3 into \/tmp\/flotilla-install/);

  const dir = mkdtempSync(join(tmpdir(), 'flotilla-drive-'));
  try {
    const src = join(dir, 'src'); mkdirSync(src, { recursive: true }); writeFileSync(join(src, 'note.txt'), 'first');
    const tar = join(dir, 'drive.tar'); execFileSync('tar', ['-cf', tar, '-C', src, '.']);
    const home = join(dir, 'home'); mkdirSync(home);
    const runner = new FlotillaRunner({server:'http://127.0.0.1:1',dataDir:join(dir,'runner.json')});
    const first = await runner.unpackDriveCopy(tar, home); assert.equal(first.unpacked, true); assert.equal(readFileSync(join(first.target, 'note.txt'), 'utf8'), 'first');
    writeFileSync(join(src, 'note.txt'), 'edited later'); execFileSync('tar', ['-cf', tar, '-C', src, '.']);
    const second = await runner.unpackDriveCopy(tar, home); assert.equal(second.unpacked, false); assert.equal(readFileSync(join(first.target, 'note.txt'), 'utf8'), 'first'); assert.equal(existsSync(join(first.target, '.copy-complete')), true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
