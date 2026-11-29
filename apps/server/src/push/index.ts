import crypto from 'node:crypto';
import type pg from 'pg';
import { ApiFailure } from '../api-platform/types.js';
import { localKms } from '../secrets/vault.js';

type Jwk=crypto.JsonWebKey;
export type PushKeys={p256dh:string;auth:string};
export type VapidKeys={publicKey:string;privateJwk:Jwk};
export type PushSubscriptionRow={id:string;userId:string;endpoint:string;keys:PushKeys};
export type PushSendResult={subscriptionId:string;status:number;endpoint:string};
type FetchLike=(url:string,init:{method:string;headers:Record<string,string>;body:Buffer})=>Promise<{status:number}>;
const b64u=(x:Buffer|string)=>Buffer.from(x).toString('base64url');
const unb64=(x:string)=>Buffer.from(x,'base64url');
const hkdfExtract=(salt:Buffer,ikm:Buffer)=>crypto.createHmac('sha256',salt).update(ikm).digest();
const hkdfExpand=(prk:Buffer,info:Buffer,len:number)=>crypto.createHmac('sha256',prk).update(Buffer.concat([info,Buffer.from([1])])).digest().subarray(0,len);
export function deriveWebPushKeys(input:{ecdhSecret:Buffer;auth:Buffer;uaPublic:Buffer;asPublic:Buffer;salt:Buffer}):{ikm:Buffer;cek:Buffer;nonce:Buffer}{
 const keyInfo=Buffer.concat([Buffer.from('WebPush: info'),Buffer.from([0]),input.uaPublic,input.asPublic]);
 const ikm=hkdfExpand(hkdfExtract(input.auth,input.ecdhSecret),keyInfo,32);
 const prk=hkdfExtract(input.salt,ikm);
 return{ikm,cek:hkdfExpand(prk,Buffer.concat([Buffer.from('Content-Encoding: aes128gcm'),Buffer.from([0])]),16),nonce:hkdfExpand(prk,Buffer.concat([Buffer.from('Content-Encoding: nonce'),Buffer.from([0])]),12)};
}
export function generateVapidKeys():VapidKeys{
 const pair=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const jwk=pair.publicKey.export({format:'jwk'}) as Jwk;
 return{publicKey:b64u(Buffer.concat([Buffer.from([4]),unb64(String(jwk.x)),unb64(String(jwk.y))])),privateJwk:pair.privateKey.export({format:'jwk'}) as Jwk};
}
export function signVapidJwt(input:{audience:string;subject:string;publicKey:string;privateJwk:Jwk;now?:number}):string{
 const now=input.now??Math.floor(Date.now()/1000);
 const h=b64u(JSON.stringify({typ:'JWT',alg:'ES256'}));
 const p=b64u(JSON.stringify({aud:input.audience,exp:now+12*3600,sub:input.subject}));
 const sig=crypto.sign('sha256',Buffer.from(`${h}.${p}`),{key:crypto.createPrivateKey({key:input.privateJwk,format:'jwk'}),dsaEncoding:'ieee-p1363'});
 return`${h}.${p}.${b64u(sig)}`;
}
export function encryptWebPushPayload(payload:string,keys:PushKeys):Buffer{
 if(!keys.p256dh||!keys.auth)throw new ApiFailure('ValidationFailed','push subscription requires p256dh and auth keys');
 const ua=unb64(keys.p256dh);if(ua.length!==65||ua[0]!==4)throw new ApiFailure('ValidationFailed','p256dh must be an uncompressed P-256 point');
 const ecdh=crypto.createECDH('prime256v1');ecdh.generateKeys();const asPublic=ecdh.getPublicKey(undefined,'uncompressed');
 const secret=ecdh.computeSecret(ua);
 const salt=crypto.randomBytes(16);
 const{cek,nonce}=deriveWebPushKeys({ecdhSecret:secret,auth:unb64(keys.auth),uaPublic:ua,asPublic,salt});
 const cipher=crypto.createCipheriv('aes-128-gcm',cek,nonce);
 const plain=Buffer.concat([Buffer.from(payload),Buffer.from([2])]);
 const encrypted=Buffer.concat([cipher.update(plain),cipher.final(),cipher.getAuthTag()]);
 const rs=Buffer.alloc(4);rs.writeUInt32BE(4096);
 return Buffer.concat([salt,rs,Buffer.from([asPublic.length]),asPublic,encrypted]);
}
export class WebPushService{
 constructor(readonly pool:pg.Pool,readonly opts:{fetchImpl?:FetchLike;vapid?:VapidKeys;subject?:string;allowLocalMock?:boolean}={}){}
 private async q(sql:string,args:unknown[]=[]){return(await this.pool.query(sql,args)).rows as Record<string,any>[]}
 async vapidKeys():Promise<VapidKeys>{
  if(this.opts.vapid)return this.opts.vapid;
  const [row]=await this.q('SELECT public_key,private_jwk FROM push_vapid_keys ORDER BY created_at LIMIT 1');
  if(row)return{publicKey:row.public_key,privateJwk:JSON.parse(localKms().open(Buffer.from(String(row.private_jwk.sealed),'base64url'),'push-vapid:main').toString())};
  const keys=generateVapidKeys();const sealed=localKms().seal(Buffer.from(JSON.stringify(keys.privateJwk)),'push-vapid:main').toString('base64url');
  await this.q('INSERT INTO push_vapid_keys(id,public_key,private_jwk) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',['vpk_main',keys.publicKey,JSON.stringify({sealed})]);
  const [stored]=await this.q('SELECT public_key,private_jwk FROM push_vapid_keys WHERE id=$1',['vpk_main']);
  return{publicKey:stored.public_key,privateJwk:JSON.parse(localKms().open(Buffer.from(String(stored.private_jwk.sealed),'base64url'),'push-vapid:main').toString())};
 }
 allowedHosts():string[]{return[...(process.env.FLOTILLA_PUSH_HOSTS??'fcm.googleapis.com,updates.push.services.mozilla.com,web.push.apple.com,push.apple.com,notify.windows.com').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)]}
 validEndpoint(endpoint:string):boolean{
  try{const u=new URL(endpoint);if(u.protocol==='https:'){const host=u.hostname.toLowerCase();return this.allowedHosts().some(x=>host===x||host.endsWith(`.${x}`))}return!!this.opts.allowLocalMock&&u.protocol==='http:'&&['127.0.0.1','localhost','::1'].includes(u.hostname)}catch{return false}
 }
 async subscribe(userId:string,input:{endpoint?:string;keys?:PushKeys}):Promise<{id:string}>{
  const endpoint=String(input.endpoint??'');if(!this.validEndpoint(endpoint))throw new ApiFailure('ValidationFailed','push endpoint must be HTTPS');
  const keys=input.keys??{} as PushKeys;if(!keys.p256dh||!keys.auth)throw new ApiFailure('ValidationFailed','push keys are required');
  const existing=(await this.q('SELECT id,user_id FROM push_subscriptions WHERE endpoint=$1',[endpoint]))[0];
  if(existing&&existing.user_id!==userId)throw new ApiFailure('Conflict','push endpoint is already registered');
  if(existing){await this.q('UPDATE push_subscriptions SET keys=$2 WHERE id=$1',[existing.id,JSON.stringify(keys)]);return{id:existing.id}}
  const id=`ps_${crypto.randomBytes(8).toString('hex')}`;
  try{await this.q('INSERT INTO push_subscriptions(id,user_id,endpoint,keys) VALUES($1,$2,$3,$4)',[id,userId,endpoint,JSON.stringify(keys)])}catch(err){if((err as {code?:string}).code==='23505')throw new ApiFailure('Conflict','push endpoint is already registered');throw err}
  return{id};
 }
 async send(subscription:PushSubscriptionRow,payload:Record<string,unknown>):Promise<PushSendResult>{
  if(!this.validEndpoint(subscription.endpoint))throw new ApiFailure('ValidationFailed','push endpoint must be HTTPS');
  const vapid=await this.vapidKeys();const endpoint=new URL(subscription.endpoint);
  const jwt=signVapidJwt({audience:endpoint.origin,subject:this.opts.subject??'mailto:ops@localhost',publicKey:vapid.publicKey,privateJwk:vapid.privateJwk});
  const body=encryptWebPushPayload(JSON.stringify(payload),subscription.keys);
  const res=await(this.opts.fetchImpl??fetch)(subscription.endpoint,{method:'POST',headers:{TTL:'60',Urgency:'normal','Content-Encoding':'aes128gcm',Authorization:`vapid t=${jwt},k=${vapid.publicKey}`},body});
  return{subscriptionId:subscription.id,status:res.status,endpoint:subscription.endpoint};
 }
 async dispatchNotification(notificationId:string):Promise<PushSendResult[]>{
  const [n]=await this.q('SELECT n.id,n.user_id,n.kind,n.body FROM notifications n JOIN users u ON u.id=n.user_id AND u.deleted_at IS NULL WHERE n.id=$1',[notificationId]);if(!n||!['mention','failure'].includes(n.kind))return[];
  const subs=(await this.q('SELECT * FROM push_subscriptions WHERE user_id=$1',[n.user_id])).map(r=>({id:r.id,userId:r.user_id,endpoint:r.endpoint,keys:r.keys}));
  const out:PushSendResult[]=[];
  for(const s of subs){if((await this.q(`SELECT 1 FROM push_deliveries WHERE notification_id=$1 AND subscription_id=$2 AND status='sent'`,[n.id,s.id])).length)continue;try{const sent=await this.send(s,{notificationId:n.id,kind:n.kind,body:String(n.body).slice(0,500)});out.push(sent);const ok=sent.status>=200&&sent.status<300;await this.q('INSERT INTO push_deliveries(id,notification_id,subscription_id,status,error) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[`pd_${crypto.randomBytes(8).toString('hex')}`,n.id,s.id,ok?'sent':'failed',ok?null:`push service returned ${sent.status}`])}catch(err){await this.q('INSERT INTO push_deliveries(id,notification_id,subscription_id,status,error) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[`pd_${crypto.randomBytes(8).toString('hex')}`,n.id,s.id,'failed',String((err as Error).message??err)])}}
  return out;
 }
 async scan(limit=20):Promise<number>{
  await this.q('INSERT INTO push_scan_state(id,last_seen) VALUES($1,now()) ON CONFLICT DO NOTHING',['main']);
  const [state]=await this.q('SELECT last_seen::text AS last_seen FROM push_scan_state WHERE id=$1',['main']);
  const rows=await this.q(`SELECT id,created_at::text AS created_at_text FROM notifications WHERE kind IN ('mention','failure') AND created_at>$1 ORDER BY created_at LIMIT $2`,[state?.last_seen??new Date(0),limit]);
  for(const r of rows)await this.dispatchNotification(r.id);
  if(rows.length)await this.q('UPDATE push_scan_state SET last_seen=$1 WHERE id=$2',[rows[rows.length-1]?.created_at_text,'main']);
  return rows.length;
 }
}
export type Appearance={themeId:'light'|'dark'|'custom'};
export class AppearanceStore{
 constructor(readonly pool:pg.Pool){}
 private async q(sql:string,args:unknown[]=[]){return(await this.pool.query(sql,args)).rows as Record<string,any>[]}
 async get(userId:string):Promise<Appearance>{const[r]=await this.q('SELECT theme_id FROM user_appearance_settings WHERE user_id=$1',[userId]);return{themeId:r?.theme_id??'dark'}}
 async put(userId:string,input:unknown):Promise<Appearance>{const theme=(input as any)?.themeId;if(!['light','dark','custom'].includes(theme))throw new ApiFailure('ValidationFailed','themeId must be light, dark or custom');await this.q('INSERT INTO user_appearance_settings(user_id,theme_id) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET theme_id=$2,updated_at=now()',[userId,theme]);return{themeId:theme}}
}
