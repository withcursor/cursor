import { describe, expect, it } from 'vitest';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect } from 'node:net';
import { FakeComputeBackend, assertConfined, callDriver, createHostdServer, validateSpec } from './index.js';
import { renderLaunchdAgent, renderSystemdUserUnit } from './units.js';

describe('hostd', () => {
  it('fake backend implements every fixed compute verb', async () => {
    const b = new FakeComputeBackend('/data/flotilla-computers');
    const spec = validateSpec({ id: 'cap-1', backend: 'fake', cpus: 2, memoryMb: 4096, diskGb: 32, dataPath: '/data/flotilla-computers/cap-1' }, '/data/flotilla-computers');
    expect((await b.create(spec)).state).toBe('created'); expect((await b.start('cap-1')).transport).toContain('fake-exec');
    expect((await b.snapshot('cap-1')).snapshot).toBe('snap-cap-1'); expect((await b.restore('cap-1','snap-cap-1')).state).toBe('stopped');
    expect((await b.recreate('cap-1')).state).toBe('created'); expect((await b.transport('cap-1')).transport).toContain('fake-exec');
    expect((await b.cdpEndpoint('cap-1')).endpoint).toContain('fake-cdp'); expect((await b.destroy('cap-1')).destroyed).toBe(true);
    expect((await b.capacity()).memoryMb).toBeGreaterThan(0);
  });
  it('rejects unknown verbs shell strings and escaping paths', async () => {
    const b = new FakeComputeBackend('/data/flotilla-computers');
    expect((await callDriver(b,{verb:'exec',args:{}},'/data/flotilla-computers')).ok).toBe(false);
    expect((await callDriver(b,{verb:'create',args:{id:'cap-1',backend:'fake',cpus:1,memoryMb:2048,diskGb:16,command:'rm -rf /'}},'/data/flotilla-computers')).error).toContain('shell');
    expect(() => assertConfined('/etc/passwd','/data/flotilla-computers')).toThrow('outside');
  });
  it('requires the token file secret on the unix socket', async () => {
    const dir = await mkdtemp(join(tmpdir(),'hostd-')); const tokenFile = join(dir,'token'); const sock = join(dir,'hostd.sock');
    await writeFile(tokenFile,'test-token'); const server = await createHostdServer({socketPath:sock,tokenFile,dataDir:dir,driver:new FakeComputeBackend(dir)});
    const ask = (x: object) => new Promise<Record<string,unknown>>((resolve)=>{const c=connect(sock);let raw='';c.on('data',d=>{raw+=d;if(raw.includes('\n')){c.end();resolve(JSON.parse(raw))}});c.write(JSON.stringify(x)+'\n')});
    expect((await ask({token:'bad',verb:'capacity'})).error).toBe('unauthorized');
    expect((await ask({token:'test-token',verb:'capacity'})).ok).toBe(true);
    server.close();
  });
  it('renders non-root service artifacts without installer side effects', () => {
    expect(renderSystemdUserUnit()).toContain('WantedBy=default.target'); expect(renderSystemdUserUnit()).toContain('NoNewPrivileges=true'); expect(renderSystemdUserUnit()).not.toContain('root');
    expect(renderLaunchdAgent()).toContain('ai.flotilla.hostd');
  });
});
