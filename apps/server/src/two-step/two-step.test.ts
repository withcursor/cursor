import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { migrate } from '../db/migrate.js';
import { AuthStore } from '../auth/store.js';
import { TwoStepService, hotp, totp } from './index.js';

const exec=promisify(execFile);let container='';let pool:pg.Pool;let auth:AuthStore;
beforeAll(async()=>{container=(await exec('docker',['run','-d','--rm','-p','127.0.0.1::5432','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:16'])).stdout.trim();const port=(await exec('docker',['port',container,'5432/tcp'])).stdout.trim().split(':').pop();const url=`postgres://postgres@127.0.0.1:${port}/postgres`;let ok=false;for(let i=0;i<80&&!ok;i++){try{const c=new pg.Client({connectionString:url});await c.connect();await c.end();ok=true}catch{await new Promise(r=>setTimeout(r,250))}}await migrate(url);pool=new pg.Pool({connectionString:url});auth=new AuthStore(url);await auth.ensure()},30_000);
afterAll(async()=>{await pool?.end();if(container)spawn('sh',['-c',`sleep 3; docker rm -f ${container}`],{detached:true,stdio:'ignore'}).unref()});
it('CAPY-371/372/514: TOTP, WebAuthn software assertion, recovery codes, org levels, passkey names, sign-in method and emails',async()=>{
 expect(hotp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',Math.floor(59/30),8)).toBe('94287082');
 const svc=new TwoStepService(pool,auth);await pool.query(`INSERT INTO users (id,email,role) VALUES ('usr_2fa','u@example.com','member')`);await pool.query('INSERT INTO flotilla_auth_credentials (user_id,password_hash) VALUES ($1,$2)',['usr_2fa',await auth.hash('pw')]);await pool.query(`INSERT INTO orgs (id,name,created_by) VALUES ('org_2fa','Org','usr_2fa')`);await pool.query(`INSERT INTO user_org_states (user_id,active_org_id) VALUES ('usr_2fa','org_2fa')`);
 const en=await svc.enrollTotp('usr_2fa');const now=Date.now();await expect(svc.verifyTotpEnrollment('usr_2fa','000000',now)).rejects.toThrow('TOTP');const rec=await svc.verifyTotpEnrollment('usr_2fa',totp(en.secret,now),now);expect(rec.codes).toHaveLength(8);
 await svc.setOrgLevel('org_2fa','passkeys-only');await expect(svc.beginPasswordLogin('u@example.com','pw')).rejects.toThrow('passkey is required');
 const ec=generateKeyPairSync('ec',{namedCurve:'P-256'});const jwk=ec.publicKey.export({format:'jwk'}) as any;const pk=await svc.registerPasskey('usr_2fa',{credentialId:'cred-2fa',publicKey:jwk,name:'Laptop key'});expect(pk.name).toBe('Laptop key');await svc.renamePasskey('usr_2fa','cred-2fa','Desktop key');
 const begin=await svc.beginPasswordLogin('u@example.com','pw');if(begin.complete)throw new Error('expected second step');expect(begin.methods).toEqual(['passkey']);
 const ad=Buffer.alloc(37);createHash('sha256').update('localhost').digest().copy(ad);ad[32]=1;ad.writeUInt32BE(1,33);const client=Buffer.from(JSON.stringify({type:'webauthn.get',challenge:begin.challenge,origin:'http://localhost'}));const sig=sign('sha256',Buffer.concat([ad,createHash('sha256').update(client).digest()]),ec.privateKey);const sess=await svc.completePasskeyAssertion(begin.challengeId,{credentialId:'cred-2fa',authenticatorData:ad.toString('base64url'),clientDataJSON:client.toString('base64url'),signature:sig.toString('base64url')});expect(sess.userId).toBe('usr_2fa');expect((await pool.query('SELECT sign_in_method FROM sessions WHERE id=$1',[sess.id])).rows[0].sign_in_method).toBe('passkey');
 await svc.setOrgLevel('org_2fa','any');const b2=await svc.beginPasswordLogin('u@example.com','pw');if(b2.complete)throw new Error('expected challenge');await expect(svc.completeTotp(b2.challengeId,'000000')).rejects.toThrow('TOTP');const s2=await svc.completeTotp(b2.challengeId,totp(en.secret));expect((await pool.query('SELECT sign_in_method FROM sessions WHERE id=$1',[s2.id])).rows[0].sign_in_method).toBe('totp');
 const b3=await svc.beginPasswordLogin('u@example.com','pw');if(b3.complete)throw new Error('expected challenge');expect(b3.methods).toContain('recovery-code');await svc.completeRecovery(b3.challengeId,rec.codes[0]);const b4=await svc.beginPasswordLogin('u@example.com','pw');if(b4.complete)throw new Error('expected challenge');await expect(svc.completeRecovery(b4.challengeId,rec.codes[0])).rejects.toThrow('recovery code');
 const em=await svc.addEmail('usr_2fa','second@example.com');expect(em).not.toHaveProperty('verificationToken');const outbox=(await pool.query('SELECT token FROM user_email_outbox WHERE user_id=$1 AND email=$2',['usr_2fa','second@example.com'])).rows[0];await svc.verifyEmail(outbox.token);await svc.makePrimaryEmail('usr_2fa','second@example.com');expect((await pool.query('SELECT email FROM users WHERE id=$1',['usr_2fa'])).rows[0].email).toBe('second@example.com');
 expect(await svc.security('usr_2fa')).toMatchObject({passkeys:[{credentialId:'cred-2fa',name:'Desktop key'}]});
},30_000);
