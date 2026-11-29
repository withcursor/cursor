import { execFileSync } from 'node:child_process';
import { execFile, spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { migrate } from '../db/migrate.js';
import { GitHubSigningStore } from './index.js';

const exec = promisify(execFile); let container=''; let pool:pg.Pool; let store:GitHubSigningStore;
const env = (extra: Record<string,string> = {}) => ({ ...process.env, ...extra });
beforeAll(async()=>{
  process.env.FLOTILLA_MASTER_KEY ||= Buffer.from('test-master-key-for-gpg').toString('base64');
  container=(await exec('docker',['run','-d','--rm','-p','127.0.0.1::5432','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:16'])).stdout.trim();
  const port=(await exec('docker',['port',container,'5432/tcp'])).stdout.trim().split(':').pop(); const url=`postgres://postgres@127.0.0.1:${port}/postgres`;
  let ready=false; for(let i=0;i<80&&!ready;i++){try{const c=new pg.Client({connectionString:url});await c.connect();await c.query('SELECT 1');await c.end();ready=true}catch{await new Promise(r=>setTimeout(r,250))}}
  if(!ready)throw new Error('postgres fixture did not become ready');
  await migrate(url);pool=new pg.Pool({connectionString:url});await pool.query(`INSERT INTO users (id,email,role) VALUES ('usr_gpg','gpg@example.invalid','member')`);store=new GitHubSigningStore(pool);
},30_000);
afterAll(async()=>{await pool?.end();if(container)spawn('sh',['-c',`sleep 3; docker rm -f ${container}`],{detached:true,stdio:'ignore'}).unref()});
it('CAPY-402: managed per-user GPG key keeps the private key sealed and signs a git commit that verifies',async()=>{
  const key=await store.ensure('usr_gpg');
  expect(key.fingerprint).toMatch(/^[A-F0-9]{40}$/);expect(key.publicKey).toContain('BEGIN PGP PUBLIC KEY BLOCK');
  expect((await store.ensure('usr_gpg')).fingerprint).toBe(key.fingerprint);
  const concurrent=await Promise.all([store.ensure('usr_gpg'),store.ensure('usr_gpg')]);expect(concurrent[0].fingerprint).toBe(key.fingerprint);expect(concurrent[1].fingerprint).toBe(key.fingerprint);
  const stored=await pool.query('SELECT sealed_secret FROM managed_gpg_keys WHERE user_id=$1',['usr_gpg']);
  expect(Buffer.from(stored.rows[0].sealed_secret).toString('utf8')).not.toContain('BEGIN PGP PRIVATE KEY BLOCK');
  const home=mkdtempSync(join(tmpdir(),'gpg-verify-home-'));
  execFileSync('gpg',['--batch','--import'],{input:await store.secretArmor('usr_gpg'),env:env({GNUPGHOME:home}),stdio:['pipe','pipe','pipe']});
  const repo=mkdtempSync(join(tmpdir(),'gpg-repo-'));
  const git=(args:string[])=>execFileSync('git',args,{cwd:repo,env:env({GNUPGHOME:home}),stdio:['pipe','pipe','pipe']}).toString();
  git(['init']);git(['config','user.name','Flotilla']);git(['config','user.email','usr_gpg@flotilla.local']);git(['config','user.signingkey',key.fingerprint]);git(['config','commit.gpgsign','true']);git(['config','gpg.program','gpg']);git(['config','color.ui','false']);
  writeFileSync(join(repo,'a.txt'),'signed\n');git(['add','a.txt']);git(['commit','-m','signed commit']);
  expect(git(['verify-commit','HEAD'])).toBe('');
  expect(git(['log','-1','--format=%GF']).trim()).toBe(key.fingerprint);
},30_000);
