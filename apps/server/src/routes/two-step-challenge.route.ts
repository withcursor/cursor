import { Hono, type Context } from 'hono';
import { apiError } from '../api-platform/types.js';
import { authStore } from '../auth/store.js';
import { sessionCookie } from './auth.route.js';
import { TwoStepService } from '../two-step/index.js';

const body=async(c:Context)=>((await c.req.json().catch(()=>null))??{}) as any;
const secure=(c:Context)=>c.req.header('x-forwarded-proto')==='https'||c.req.url.startsWith('https:');
const host=(c:Context)=>{const raw=(c.req.header('x-forwarded-host')??c.req.header('host')??'localhost').split(',')[0].trim();return raw.startsWith('[')?raw.slice(1,raw.indexOf(']')):raw.split(':')[0]};
function crossSite(c:Context){const site=c.req.header('sec-fetch-site');if(site==='cross-site')return true;const origin=c.req.header('origin');if(!origin)return false;try{return new URL(origin).hostname!==host(c)}catch{return true}}
function binding(cookie:string|undefined,id:string){const raw=cookie?.split(';').map((x)=>x.trim()).find((x)=>x.startsWith('flotilla_two_step='))?.split('=')[1]??'';const [cid,secret]=raw.split('.');return cid===id?secret:undefined}
export function createTwoStepChallengeRoute(){
 const app=new Hono();const svc=()=>new TwoStepService(authStore().pool,authStore());const fail=(c:Context,e:unknown)=>apiError(c,'ValidationFailed',e instanceof Error?e.message:String(e));
 const finish=(c:Context,s:{id:string;userId:string;csrfToken:string})=>{c.header('set-cookie',sessionCookie(s.id,secure(c)));c.header('set-cookie',`flotilla_two_step=; Path=/api/v1/two-step/challenges; HttpOnly; SameSite=Strict; Max-Age=0${secure(c)?'; Secure':''}`,{append:true});return c.json({userId:s.userId,csrfToken:s.csrfToken})};
 app.post('/two-step/challenges/:id/totp',async(c)=>{if(crossSite(c))return c.text('forbidden',403);try{const b=await body(c);const id=c.req.param('id')??'';return finish(c,await svc().completeTotp(id,String(b.code??''),undefined,binding(c.req.header('cookie'),id)))}catch(e){return fail(c,e)}});
 app.post('/two-step/challenges/:id/recovery',async(c)=>{if(crossSite(c))return c.text('forbidden',403);try{const b=await body(c);const id=c.req.param('id')??'';return finish(c,await svc().completeRecovery(id,String(b.code??''),binding(c.req.header('cookie'),id)))}catch(e){return fail(c,e)}});
 app.post('/two-step/challenges/:id/passkey',async(c)=>{if(crossSite(c))return c.text('forbidden',403);try{const id=c.req.param('id')??'';return finish(c,await svc().completePasskeyAssertion(id,await body(c),host(c),binding(c.req.header('cookie'),id)))}catch(e){return fail(c,e)}});
 app.post('/security/emails/verify',async(c)=>{try{const b=await body(c);await svc().verifyEmail(String(b.token??''));return c.json({ok:true})}catch(e){return fail(c,e)}});
 return{basePath:'/api/v1',app,public:true};
}
export default createTwoStepChallengeRoute();
