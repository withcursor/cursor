import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { migrate } from '../db/migrate.js';
import { AuthStore } from '../auth/store.js';
import { SsoService, verifySamlResponse } from './index.js';

const exec=promisify(execFile);let container='';let pool:pg.Pool;let dburl='';let idp:Server;let idpBase='';let codeChallenge='';let nonceSeen='';
let idpEmail='sso@example.com';
const rsa=generateKeyPairSync('rsa',{modulusLength:2048,publicExponent:0x10001});const ec=generateKeyPairSync('ec',{namedCurve:'P-256'});
const pubJwk=rsa.publicKey.export({format:'jwk'}) as any;const ecJwk=ec.publicKey.export({format:'jwk'}) as any;
const cert=String(rsa.publicKey.export({format:'pem',type:'spki'})).replace(/-----BEGIN PUBLIC KEY-----|-----END PUBLIC KEY-----|\s/g,'');
function jwt(payload:Record<string,unknown>){const h=Buffer.from(JSON.stringify({alg:'RS256',kid:'test',typ:'JWT'})).toString('base64url');const p=Buffer.from(JSON.stringify(payload)).toString('base64url');return`${h}.${p}.${sign('sha256',Buffer.from(`${h}.${p}`),rsa.privateKey).toString('base64url')}`}
function saml(email:string,tamper=false){const assertion=`<Assertion ID="assert-1"><Issuer>local-idp</Issuer><Subject><NameID>${email}</NameID><SubjectConfirmation><SubjectConfirmationData Recipient="http://flotilla.local/acs" NotOnOrAfter="2099-01-01T00:00:00Z"/></SubjectConfirmation></Subject><Conditions NotOnOrAfter="2099-01-01T00:00:00Z"><AudienceRestriction><Audience>other-service</Audience><Audience>flotilla</Audience></AudienceRestriction></Conditions></Assertion>`;
 const digest=createHash('sha256').update(assertion).digest('base64');const info=`<SignedInfo><CanonicalizationMethod Algorithm="http://www.w3.org/2001/10/xml-exc-c14n#"/><SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/><Reference URI="#assert-1"><DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"/><DigestValue>${digest}</DigestValue></Reference></SignedInfo>`;
 const sig=sign('sha256',Buffer.from(info),rsa.privateKey).toString('base64');if(tamper)return`<Response><Assertion ID="assert-1"><Issuer>local-idp</Issuer><Subject><NameID>attacker@example.com</NameID></Subject></Assertion><Signature>${info}<SignatureValue>${sig}</SignatureValue><KeyInfo><X509Data><X509Certificate>${cert}</X509Certificate></X509Data></KeyInfo></Signature></Response>`;
 return`<Response>${assertion.replace('</Subject>','</Subject><Signature>'+info+`<SignatureValue>${sig}</SignatureValue><KeyInfo><X509Data><X509Certificate>${cert}</X509Certificate></X509Data></KeyInfo></Signature>`)}</Response>`}
beforeAll(async()=>{container=(await exec('docker',['run','-d','--rm','-p','127.0.0.1::5432','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:16'])).stdout.trim();const port=(await exec('docker',['port',container,'5432/tcp'])).stdout.trim().split(':').pop();dburl=`postgres://postgres@127.0.0.1:${port}/postgres`;let ok=false;for(let i=0;i<80&&!ok;i++){try{const c=new pg.Client({connectionString:dburl});await c.connect();await c.end();ok=true}catch{await new Promise(r=>setTimeout(r,250))}}await migrate(dburl);pool=new pg.Pool({connectionString:dburl});
 idp=createServer(async(req,res)=>{const u=new URL(req.url??'','http://x');if(u.pathname==='/authorize'){codeChallenge=u.searchParams.get('code_challenge')??'';nonceSeen=u.searchParams.get('nonce')??'';res.writeHead(302,{location:`${u.searchParams.get('redirect_uri')}?code=code-1&state=${u.searchParams.get('state')}`});return res.end()}
 if(u.pathname==='/token'){let s='';for await(const c of req)s+=c;const form=new URLSearchParams(s);const good=createHash('sha256').update(form.get('code_verifier')??'').digest('base64url')===codeChallenge;res.writeHead(good?200:400,{'content-type':'application/json'});return res.end(JSON.stringify(good?{id_token:jwt({iss:idpBase,aud:'client-1',sub:'sub-1',email:idpEmail,email_verified:true,nonce:nonceSeen,exp:Math.floor(Date.now()/1000)+300})}:{error:'bad_verifier'}))}
 if(u.pathname==='/jwks'){res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify({keys:[{...pubJwk,kid:'test',alg:'RS256',use:'sig'}]}))}res.writeHead(404).end()});
 await new Promise<void>(r=>idp.listen(0,'127.0.0.1',r));idpBase=`http://127.0.0.1:${(idp.address() as {port:number}).port}`;
},30_000);
afterAll(async()=>{idp?.close();await pool?.end();if(container)spawn('sh',['-c',`sleep 3; docker rm -f ${container}`],{detached:true,stdio:'ignore'}).unref()});
it('CAPY-368/369/370: OIDC PKCE+JWKS, signed SAML, DNS verification, require-SSO, passkeys and provider switching',async()=>{
 const sso=new SsoService(pool);const start=await sso.startDomain('Example.COM');expect(start.txtName).toBe('_flotilla-challenge.example.com');
 await expect(sso.verifyDomain('example.com',async()=>[['wrong']])).resolves.toBe(false);await expect(sso.verifyDomain('example.com',async()=>[[start.txtValue]])).resolves.toBe(true);
 let provider=await sso.upsertProvider({domain:'example.com',kind:'oidc',name:'Workspace',config:{issuer:idpBase,clientId:'client-1',authorizationUrl:`${idpBase}/authorize`,tokenUrl:`${idpBase}/token`,jwksUrl:`${idpBase}/jwks`}});
 const begin=await sso.startOidc(provider.id,'http://flotilla.local/callback');const authUrl=new URL(begin.url);expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
 const authorize=await fetch(authUrl,{redirect:'manual'});const location=new URL(authorize.headers.get('location')!);const login=await sso.finishOidc(location.searchParams.get('state')!,location.searchParams.get('code')!);expect(login).toMatchObject({email:'sso@example.com',subject:'sub-1'});
 idpEmail='renamed@example.com';const begin2=await sso.startOidc(provider.id,'http://flotilla.local/callback');const auth2=await fetch(new URL(begin2.url),{redirect:'manual'});const loc2=new URL(auth2.headers.get('location')!);const relogin=await sso.finishOidc(loc2.searchParams.get('state')!,loc2.searchParams.get('code')!);expect(relogin.userId).toBe(login.userId);
 await sso.upsertProvider({id:provider.id,domain:'example.com',kind:'oidc',name:'Workspace',config:{issuer:`${idpBase}/replacement`,clientId:'client-1',authorizationUrl:`${idpBase}/authorize`,tokenUrl:`${idpBase}/token`,jwksUrl:`${idpBase}/jwks`}});
 expect((await pool.query('SELECT count(*)::int n FROM sso_identities WHERE provider_id=$1',[provider.id])).rows[0].n).toBe(0);
 const goodSaml=saml('saml@example.com');expect(verifySamlResponse(goodSaml,cert,{audience:'flotilla',recipient:'http://flotilla.local/acs'}).email).toBe('saml@example.com');expect(()=>verifySamlResponse(saml('saml@example.com',true),cert,{audience:'flotilla',recipient:'http://flotilla.local/acs'})).toThrow('digest is invalid');
 provider=await sso.upsertProvider({id:provider.id,domain:'example.com',kind:'saml',name:'Okta SAML',config:{certificate:cert,audience:'flotilla',recipient:'http://flotilla.local/acs'}});expect(provider.kind).toBe('saml');const samlLogin=await sso.signInSaml(provider.id,goodSaml);expect(samlLogin.email).toBe('saml@example.com');await expect(sso.signInSaml(provider.id,saml('saml@example.com',true))).rejects.toThrow('digest is invalid');await expect(sso.signInSaml(provider.id,goodSaml)).rejects.toThrow('already been used');
 const auth=new AuthStore(dburl);await auth.ensure();await pool.query(`INSERT INTO users (id,email,role) VALUES ('usr_pw','pw@example.com','member')`);await pool.query('INSERT INTO flotilla_auth_credentials (user_id,password_hash) VALUES ($1,$2)',['usr_pw',await auth.hash('pw')]);await expect(auth.login('pw@example.com','pw')).resolves.toBeTruthy();await sso.setRequireSso('example.com',true);await expect(auth.login('pw@example.com','pw')).resolves.toBeNull();
 await sso.startDomain('unconfigured.com');const un=(await sso.startDomain('unconfigured.com'));await sso.verifyDomain('unconfigured.com',async()=>[[un.txtValue]]);await expect(sso.setRequireSso('unconfigured.com',true)).rejects.toThrow('before requiring SSO');
 const challenge=await sso.startPasskey(samlLogin.sessionId);const signature=sign('sha256',Buffer.from(challenge.challenge),ec.privateKey).toString('base64url');const key=await sso.finishPasskey(samlLogin.sessionId,{credentialId:'cred-1',publicKey:ecJwk,signature});expect(key.credentialId).toBe('cred-1');
 await expect(sso.startPasskey('ses_not_sso')).rejects.toThrow('after SSO');
},30_000);
