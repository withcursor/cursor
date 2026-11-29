import { X509Certificate, createHash, createPublicKey, randomBytes, verify as cryptoVerify } from 'node:crypto';
import pg from 'pg';
import { ApiFailure } from '../api-platform/types.js';

export type FetchLike = typeof fetch;
export type SsoProvider = { id:string; domain:string; kind:'oidc'|'saml'; name:string; config:Record<string,any>; enabled:boolean };
export type SsoSignIn = { sessionId:string; userId:string; providerId:string; subject:string; email:string };
const rid=(p:string)=>`${p}_${randomBytes(12).toString('hex')}`;
const b64u=(b:Buffer)=>b.toString('base64url');
const normCert=(x:string)=>x.replace(/-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\s/g,'');
const domainOf=(email:string)=>email.split('@')[1]?.toLowerCase()??'';
function jwtParts(token:string){const p=token.split('.');if(p.length!==3)throw new ApiFailure('ValidationFailed','OIDC id_token must be a compact JWT');return p}
export function verifyRs256Jwt(token:string,jwks:{keys:Record<string,any>[]},input:{issuer:string;audience:string;nonce:string;now?:number}):Record<string,any>{
 const [h,p,s]=jwtParts(token);const header=JSON.parse(Buffer.from(h,'base64url').toString());const body=JSON.parse(Buffer.from(p,'base64url').toString());
 if(header.alg!=='RS256')throw new ApiFailure('ValidationFailed','OIDC id_token must use RS256');
 const jwk=jwks.keys.find((k)=>k.kid===header.kid&&k.kty==='RSA');if(!jwk)throw new ApiFailure('ValidationFailed','OIDC signing key was not found');
 if(!cryptoVerify('sha256',Buffer.from(`${h}.${p}`),createPublicKey({key:jwk,format:'jwk'}),Buffer.from(s,'base64url')))throw new ApiFailure('ValidationFailed','OIDC id_token signature is invalid');
 const now=Math.floor((input.now??Date.now())/1000);const aud=Array.isArray(body.aud)?body.aud:[body.aud];
 if(body.iss!==input.issuer||!aud.includes(input.audience)||body.nonce!==input.nonce||typeof body.exp!=='number'||body.exp<=now||(body.nbf!==undefined&&body.nbf>now))throw new ApiFailure('ValidationFailed','OIDC issuer, audience, nonce or expiry is invalid');
 return body;
}
const canon=(xml:string)=>xml.replace(/>\s+</g,'><').replace(/<\?xml[^?]*\?>/g,'').trim();
function signedElement(xml:string,id:string):string{
 const re=new RegExp(`<(Response|Assertion)\\b[^>]*(?:ID|Id)="${id.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}"[^>]*>[\\s\\S]*?<\\/\\1>`);const m=xml.match(re);
 if(!m)throw new ApiFailure('ValidationFailed','SAML signed element was not found');return m[0];
}
export function verifySamlResponse(xml:string,configuredCert:string,input:{audience:string;recipient:string}):{subject:string;email:string;assertionId:string;expiresAt:Date}{
 const cert=xml.match(/<(?:\w+:)?X509Certificate>([^<]+)<\/(?:\w+:)?X509Certificate>/)?.[1]?.replace(/\s/g,'');
 if(!cert||cert!==normCert(configuredCert))throw new ApiFailure('ValidationFailed','SAML signing certificate does not match the configured provider');
 const signedInfo=xml.match(/<(?:\w+:)?SignedInfo[\s\S]*?<\/(?:\w+:)?SignedInfo>/)?.[0];const sig64=xml.match(/<(?:\w+:)?SignatureValue>([^<]+)<\/(?:\w+:)?SignatureValue>/)?.[1]?.replace(/\s/g,'');
 if(!signedInfo||!sig64)throw new ApiFailure('ValidationFailed','SAML response is missing SignedInfo or SignatureValue');
 let key;try{key=new X509Certificate(`-----BEGIN CERTIFICATE-----\n${cert}\n-----END CERTIFICATE-----`).publicKey}catch{key=createPublicKey(`-----BEGIN PUBLIC KEY-----\n${cert}\n-----END PUBLIC KEY-----`)}
 if(!cryptoVerify('sha256',Buffer.from(signedInfo),key,Buffer.from(sig64,'base64')))throw new ApiFailure('ValidationFailed','SAML signature is invalid');
 const ref=signedInfo.match(/URI="#([^"]+)"/)?.[1];const digest=signedInfo.match(/<(?:\w+:)?DigestValue>([^<]+)<\/(?:\w+:)?DigestValue>/)?.[1]?.replace(/\s/g,'');
 if(!ref||!digest)throw new ApiFailure('ValidationFailed','SAML SignedInfo is missing a reference digest');
 const element=signedElement(xml,ref);const assertionId=element.match(/(?:ID|Id)="([^"]+)"/)?.[1];if(!assertionId)throw new ApiFailure('ValidationFailed','SAML signed element is missing an ID');const withoutSignature=element.replace(/<(?:\w+:)?Signature[\s\S]*?<\/(?:\w+:)?Signature>/,'');
 if(createHash('sha256').update(canon(withoutSignature)).digest('base64')!==digest)throw new ApiFailure('ValidationFailed','SAML assertion digest is invalid');
 const expiry=withoutSignature.match(/NotOnOrAfter="([^"]+)"/)?.[1];if(!expiry||new Date(expiry).getTime()<=Date.now())throw new ApiFailure('ValidationFailed','SAML assertion is expired or missing expiry');
 const audiences=[...withoutSignature.matchAll(/<(?:\w+:)?Audience[^>]*>([^<]+)<\/(?:\w+:)?Audience>/g)].map((x)=>x[1]);const recipient=withoutSignature.match(/Recipient="([^"]+)"/)?.[1];
 if(!audiences.includes(input.audience)||recipient!==input.recipient)throw new ApiFailure('ValidationFailed','SAML audience or recipient does not match this deployment');
 const email=withoutSignature.match(/<(?:\w+:)?NameID[^>]*>([^<]+)<\/(?:\w+:)?NameID>/)?.[1];
 if(!email||!email.includes('@'))throw new ApiFailure('ValidationFailed','SAML NameID must be an email address');
 return{subject:email,email,assertionId,expiresAt:new Date(expiry)};
}
export class SsoService{
 constructor(readonly pool:pg.Pool,readonly fetchImpl:FetchLike=fetch){}
 async startDomain(domain:string):Promise<{domain:string;txtName:string;txtValue:string}>{
  const d=domain.toLowerCase();if(!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(d))throw new ApiFailure('ValidationFailed','domain must be a DNS name');
  const token=`flotilla-verification=${b64u(randomBytes(24))}`;await this.pool.query('INSERT INTO sso_domains (domain,verification_token) VALUES ($1,$2) ON CONFLICT (domain) DO UPDATE SET verification_token=$2',[d,token]);
  return{domain:d,txtName:`_flotilla-challenge.${d}`,txtValue:token};
 }
 async verifyDomain(domain:string,resolver:(name:string)=>Promise<string[][]>):Promise<boolean>{
  const row=(await this.pool.query('SELECT verification_token FROM sso_domains WHERE domain=$1',[domain.toLowerCase()])).rows[0];if(!row)throw new ApiFailure('NotFound','domain verification was not started');
  const values=(await resolver(`_flotilla-challenge.${domain.toLowerCase()}`)).flat();if(!values.includes(row.verification_token))return false;
  await this.pool.query('UPDATE sso_domains SET verified_at=now() WHERE domain=$1',[domain.toLowerCase()]);return true;
 }
 async setRequireSso(domain:string,require:boolean):Promise<void>{
  if(require){const provider=(await this.pool.query('SELECT 1 FROM sso_providers WHERE domain=$1 AND enabled',[domain.toLowerCase()])).rows[0];if(!provider)throw new ApiFailure('ValidationFailed','configure an enabled SSO provider before requiring SSO')}
  const r=await this.pool.query('UPDATE sso_domains SET require_sso=$2 WHERE domain=$1 AND verified_at IS NOT NULL',[domain.toLowerCase(),require]);if(!r.rowCount)throw new ApiFailure('NotFound','verified domain not found')
 }
 async upsertProvider(input:{id?:string;domain:string;kind:'oidc'|'saml';name:string;config:Record<string,unknown>;enabled?:boolean}):Promise<SsoProvider>{
  const d=input.domain.toLowerCase();const dom=(await this.pool.query('SELECT 1 FROM sso_domains WHERE domain=$1 AND verified_at IS NOT NULL',[d])).rows[0];if(!dom)throw new ApiFailure('ValidationFailed','domain must be verified before configuring SSO');
  if(input.kind==='saml'&&(!input.config.certificate||!input.config.audience||!input.config.recipient))throw new ApiFailure('ValidationFailed','SAML providers require certificate, audience and recipient');
  const id=input.id??rid('sso');const prior=input.id?(await this.pool.query('SELECT config FROM sso_providers WHERE id=$1',[id])).rows[0]:null;
  const client=await this.pool.connect();try{await client.query('BEGIN');
   await client.query('INSERT INTO sso_providers (id,domain,kind,name,config,enabled) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO UPDATE SET domain=$2,kind=$3,name=$4,config=$5,enabled=$6',[id,d,input.kind,input.name,JSON.stringify(input.config),input.enabled!==false]);
   const oldConfig=(prior?.config??{}) as Record<string,unknown>;const trustChanged=oldConfig.issuer!==undefined&&oldConfig.issuer!==input.config.issuer||oldConfig.certificate!==undefined&&oldConfig.certificate!==input.config.certificate;
   if(trustChanged){
    await client.query('DELETE FROM sessions WHERE id IN (SELECT session_id FROM sso_sessions WHERE provider_id=$1)',[id]);
    await client.query('DELETE FROM sso_identities WHERE provider_id=$1',[id]);
   }
   await client.query('COMMIT');
  }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
  return{id,domain:d,kind:input.kind,name:input.name,config:input.config,enabled:input.enabled!==false};
 }
 async provider(id:string):Promise<SsoProvider>{const r=(await this.pool.query('SELECT * FROM sso_providers WHERE id=$1 AND enabled',[id])).rows[0];if(!r)throw new ApiFailure('NotFound','SSO provider not found');return{id:r.id,domain:r.domain,kind:r.kind,name:r.name,config:r.config,enabled:r.enabled}}
 async startOidc(providerId:string,redirectUri:string):Promise<{url:string;state:string}>{
  const p=await this.provider(providerId);if(p.kind!=='oidc')throw new ApiFailure('ValidationFailed','provider is not OIDC');
  const state=b64u(randomBytes(24));const nonce=b64u(randomBytes(18));const verifier=b64u(randomBytes(32));const expires=new Date(Date.now()+600_000);
  await this.pool.query('INSERT INTO sso_challenges (state,provider_id,nonce,verifier,redirect_uri,expires_at) VALUES ($1,$2,$3,$4,$5,$6)',[state,providerId,nonce,verifier,redirectUri,expires]);
  const u=new URL(String(p.config.authorizationUrl));u.searchParams.set('response_type','code');u.searchParams.set('client_id',String(p.config.clientId));u.searchParams.set('redirect_uri',redirectUri);u.searchParams.set('scope','openid email');u.searchParams.set('state',state);u.searchParams.set('nonce',nonce);u.searchParams.set('code_challenge',createHash('sha256').update(verifier).digest('base64url'));u.searchParams.set('code_challenge_method','S256');
  return{url:u.toString(),state};
 }
 async finishOidc(state:string,code:string):Promise<SsoSignIn>{
  const rows=(await this.pool.query('DELETE FROM sso_challenges WHERE state=$1 AND expires_at>now() RETURNING *',[state])).rows;if(!rows[0])throw new ApiFailure('ValidationFailed','OIDC state is unknown or expired');
  const p=await this.provider(rows[0].provider_id);const form=new URLSearchParams({grant_type:'authorization_code',code,code_verifier:rows[0].verifier,redirect_uri:rows[0].redirect_uri,client_id:String(p.config.clientId)});
  const tr=await this.fetchImpl(String(p.config.tokenUrl),{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:form});if(!tr.ok)throw new ApiFailure('ValidationFailed',`OIDC token exchange failed with ${tr.status}`);
  const token=await tr.json() as any;if(typeof token.id_token!=='string')throw new ApiFailure('ValidationFailed','OIDC token response omitted id_token');
  const jr=await this.fetchImpl(String(p.config.jwksUrl));if(!jr.ok)throw new ApiFailure('ValidationFailed',`OIDC JWKS fetch failed with ${jr.status}`);
  const claims=verifyRs256Jwt(token.id_token,await jr.json() as any,{issuer:String(p.config.issuer),audience:String(p.config.clientId),nonce:rows[0].nonce});
  if(claims.email_verified!==true)throw new ApiFailure('ValidationFailed','OIDC provider did not verify the email address');
  return this.signIn(p,String(claims.sub),String(claims.email??''));
 }
 async signInSaml(providerId:string,xml:string):Promise<SsoSignIn>{const p=await this.provider(providerId);if(p.kind!=='saml')throw new ApiFailure('ValidationFailed','provider is not SAML');const x=verifySamlResponse(xml,String(p.config.certificate),{audience:String(p.config.audience),recipient:String(p.config.recipient)});return this.signIn(p,x.subject,x.email,{assertionId:x.assertionId,expiresAt:x.expiresAt})}
 private async signIn(p:SsoProvider,subject:string,email:string,saml?:{assertionId:string;expiresAt:Date}):Promise<SsoSignIn>{
  if(!subject||!email.includes('@')||domainOf(email)!==p.domain)throw new ApiFailure('ValidationFailed','SSO identity email does not match the verified domain');
  const client=await this.pool.connect();try{await client.query('BEGIN');
   const existing=await client.query('SELECT user_id FROM sso_identities WHERE provider_id=$1 AND subject=$2',[p.id,subject]);
   let user=existing.rows[0]?{id:existing.rows[0].user_id}:null;
   if(!user)user=(await client.query('SELECT id FROM users WHERE email=$1 AND deleted_at IS NULL',[email])).rows[0];
   if(!user){const id=rid('usr');await client.query('INSERT INTO users (id,email,role) VALUES ($1,$2,$3)',[id,email,'member']);user={id}}
   const alive=(await client.query('SELECT 1 FROM users WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',[user.id])).rows[0];if(!alive)throw new ApiFailure('ValidationFailed','SSO account is deleted');
   const current=(await client.query('SELECT config FROM sso_providers WHERE id=$1 AND enabled FOR UPDATE',[p.id])).rows[0]?.config as Record<string,unknown>|undefined;
   if(!current||current.issuer!==p.config.issuer||current.certificate!==p.config.certificate)throw new ApiFailure('ValidationFailed','SSO provider trust changed during sign-in; restart the flow');
   if(saml)try{await client.query('INSERT INTO sso_saml_assertions (provider_id,assertion_id,expires_at) VALUES ($1,$2,$3)',[p.id,saml.assertionId,saml.expiresAt])}catch(e){if((e as {code?:string}).code==='23505')throw new ApiFailure('ValidationFailed','SAML assertion has already been used');throw e}
   await client.query('INSERT INTO sso_identities (id,user_id,provider_id,subject,email) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (provider_id,subject) DO UPDATE SET user_id=$2,email=$5',[rid('ssi'),user.id,p.id,subject,email]);
   const sessionId=rid('ses');await client.query('INSERT INTO sessions (id,user_id,csrf_token,expires_at,sign_in_method) VALUES ($1,$2,$3,$4,\'sso\')',[sessionId,user.id,b64u(randomBytes(24)),new Date(Date.now()+30*86400_000)]);
   await client.query('INSERT INTO sso_sessions (session_id,provider_id,subject) VALUES ($1,$2,$3)',[sessionId,p.id,subject]);await client.query('COMMIT');
   return{sessionId,userId:user.id,providerId:p.id,subject,email};
  }catch(e){await client.query('ROLLBACK');throw e}finally{client.release()}
 }
 async startPasskey(sessionId:string):Promise<{challenge:string}>{
  const s=(await this.pool.query('SELECT 1 FROM sso_sessions WHERE session_id=$1',[sessionId])).rows[0];if(!s)throw new ApiFailure('ValidationFailed','passkeys can only be added after SSO sign-in');
  const challenge=b64u(randomBytes(32));await this.pool.query('INSERT INTO passkey_challenges (session_id,challenge,expires_at) VALUES ($1,$2,$3) ON CONFLICT (session_id) DO UPDATE SET challenge=$2,expires_at=$3',[sessionId,challenge,new Date(Date.now()+300_000)]);return{challenge};
 }
 async finishPasskey(sessionId:string,input:{credentialId:string;publicKey:Record<string,unknown>;signature:string}):Promise<{id:string;credentialId:string}>{
  const rows=(await this.pool.query('DELETE FROM passkey_challenges WHERE session_id=$1 AND expires_at>now() RETURNING challenge',[sessionId])).rows;if(!rows[0])throw new ApiFailure('ValidationFailed','passkey challenge is unknown or expired');
  const key=createPublicKey({key:{...input.publicKey,kty:'EC',crv:'P-256'},format:'jwk'});if(!cryptoVerify('sha256',Buffer.from(rows[0].challenge),key,Buffer.from(input.signature,'base64url')))throw new ApiFailure('ValidationFailed','passkey challenge signature is invalid');
  const user=(await this.pool.query('SELECT u.id FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.id=$1',[sessionId])).rows[0];if(!user)throw new ApiFailure('NotFound','session user not found');
  const id=rid('pk');await this.pool.query('INSERT INTO passkeys (id,user_id,credential_id,public_key) VALUES ($1,$2,$3,$4)',[id,user.id,input.credentialId,JSON.stringify(input.publicKey)]);return{id,credentialId:input.credentialId};
 }
}
