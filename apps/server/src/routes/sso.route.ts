import { createHash, timingSafeEqual } from 'node:crypto';
import { Hono, type Context } from 'hono';
import pg from 'pg';
import { apiError } from '../api-platform/types.js';
import { authStore, cookieSession } from '../auth/store.js';
import { sessionCookie } from './auth.route.js';
import { SsoService } from '../sso/index.js';

const services=new Map<string,SsoService>();
export function ssoService(databaseUrl=process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'){
 let x=services.get(databaseUrl);if(!x){x=new SsoService(new pg.Pool({connectionString:databaseUrl,max:2}));services.set(databaseUrl,x)}return x;
}
const body=async(c:Context)=>((await c.req.json().catch(()=>null))??{}) as Record<string,any>;
export function createSsoRoute(get=()=>ssoService(),auth=()=>authStore()){
 const app=new Hono();const user=async(c:Context,admin=false)=>{const s=await auth().session(cookieSession(c.req.header('cookie')));if(!s||c.req.header('x-flotilla-csrf')!==s.csrfToken)return null;if(admin){const u=(await auth().pool.query('SELECT role FROM users WHERE id=$1',[s.userId])).rows[0];if(u?.role!=='admin')return null}return s};
 const fail=(c:Context,e:unknown)=>apiError(c,'ValidationFailed',e instanceof Error?e.message:String(e));
 app.post('/sso/domains',async(c)=>{if(!(await user(c,true)))return c.text('forbidden',403);try{const b=await body(c);return c.json(await get().startDomain(String(b.domain??'')),201)}catch(e){return fail(c,e)}});
 app.post('/sso/domains/:domain/verify',async(c)=>{if(!(await user(c,true)))return c.text('forbidden',403);try{const resolver=async(name:string)=>{const r=await get().fetchImpl(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=TXT`);const j=await r.json() as any;return(j.Answer??[]).map((x:any)=>[String(x.data??'').replaceAll('"','')])};return c.json({verified:await get().verifyDomain(c.req.param('domain')??'',resolver)})}catch(e){return fail(c,e)}});
 app.post('/sso/domains/:domain/require',async(c)=>{if(!(await user(c,true)))return c.text('forbidden',403);try{const b=await body(c);await get().setRequireSso(c.req.param('domain')??'',b.require!==false);return c.json({ok:true})}catch(e){return fail(c,e)}});
 app.post('/sso/providers',async(c)=>{if(!(await user(c,true)))return c.text('forbidden',403);try{return c.json(await get().upsertProvider(await body(c) as never),201)}catch(e){return fail(c,e)}});
 app.post('/sso/oidc/start',async(c)=>{try{const b=await body(c);const out=await get().startOidc(String(b.providerId??''),String(b.redirectUri??`${new URL(c.req.url).origin}/api/v1/sso/oidc/callback`));c.header('set-cookie',`flotilla_oidc_state=${createHash('sha256').update(out.state).digest('hex')}; Path=/api/v1/sso/oidc; HttpOnly; SameSite=Lax${c.req.header('x-forwarded-proto')==='https'||c.req.url.startsWith('https:')?'; Secure':''}`);return c.json(out)}catch(e){return fail(c,e)}});
 app.get('/sso/oidc/callback',async(c)=>{try{const expected=c.req.header('cookie')?.split(';').map((x)=>x.trim()).find((x)=>x.startsWith('flotilla_oidc_state='))?.split('=')[1]??'';const actual=createHash('sha256').update(c.req.query('state')??'').digest('hex');if(expected.length!==actual.length||!timingSafeEqual(Buffer.from(expected),Buffer.from(actual)))return c.text('forbidden',403);const out=await get().finishOidc(c.req.query('state')??'',c.req.query('code')??'');c.header('set-cookie',sessionCookie(out.sessionId,c.req.url.startsWith('https:')));c.header('set-cookie',`flotilla_oidc_state=; Path=/api/v1/sso/oidc; HttpOnly; SameSite=Lax; Max-Age=0${c.req.header('x-forwarded-proto')==='https'||c.req.url.startsWith('https:')?'; Secure':''}`,{append:true});return c.json({userId:out.userId,providerId:out.providerId})}catch(e){return fail(c,e)}});
 app.post('/sso/saml/:provider',async(c)=>{try{const b=await body(c);const out=await get().signInSaml(c.req.param('provider')??'',String(b.response??''));c.header('set-cookie',sessionCookie(out.sessionId,c.req.url.startsWith('https:')));return c.json({userId:out.userId,providerId:out.providerId})}catch(e){return fail(c,e)}});
 app.post('/sso/passkeys/start',async(c)=>{const s=await user(c);if(!s)return c.text('unauthorized',401);try{return c.json(await get().startPasskey(s.id))}catch(e){return fail(c,e)}});
 app.post('/sso/passkeys/finish',async(c)=>{const s=await user(c);if(!s)return c.text('unauthorized',401);try{return c.json(await get().finishPasskey(s.id,await body(c) as never),201)}catch(e){return fail(c,e)}});
 return{basePath:'/api/v1',app,public:true};
}
export default createSsoRoute();
