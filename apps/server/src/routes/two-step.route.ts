import { Hono, type Context } from 'hono';
import { apiError } from '../api-platform/types.js';
import { authStore, cookieSession } from '../auth/store.js';
import { TwoStepService } from '../two-step/index.js';

export function createTwoStepRoute(auth=()=>authStore()){
 const app=new Hono();const svc=()=>new TwoStepService(auth().pool,auth());const body=async(c:Context)=>((await c.req.json().catch(()=>null))??{}) as any;
 const user=async(c:Context)=>{const s=await auth().session(cookieSession(c.req.header('cookie')));return s&&(c.req.method==='GET'||c.req.header('x-flotilla-csrf')===s.csrfToken)?s:null};
 const fail=(c:Context,e:unknown)=>apiError(c,'ValidationFailed',e instanceof Error?e.message:String(e));
 app.post('/two-step/totp/enroll',async(c)=>{const s=await user(c);if(!s)return c.text('forbidden',403);try{return c.json(await svc().enrollTotp(s.userId),201)}catch(e){return fail(c,e)}});
 app.post('/two-step/totp/verify',async(c)=>{const s=await user(c);if(!s)return c.text('forbidden',403);try{const b=await body(c);return c.json(await svc().verifyTotpEnrollment(s.userId,String(b.code??'')))}catch(e){return fail(c,e)}});
 app.post('/two-step/passkeys',async(c)=>{const s=await user(c);if(!s)return c.text('forbidden',403);try{return c.json(await svc().registerPasskey(s.userId,await body(c)),201)}catch(e){return fail(c,e)}});
 app.patch('/two-step/passkeys/:credentialId',async(c)=>{const s=await user(c);if(!s)return c.text('forbidden',403);try{const b=await body(c);await svc().renamePasskey(s.userId,c.req.param('credentialId')??'',String(b.name??''));return c.json({ok:true})}catch(e){return fail(c,e)}});
 app.get('/security',async(c)=>{const s=await user(c);if(!s)return c.text('forbidden',403);return c.json(await svc().security(s.userId))});
 app.post('/security/emails',async(c)=>{const s=await user(c);if(!s)return c.text('forbidden',403);try{const b=await body(c);return c.json(await svc().addEmail(s.userId,String(b.email??'')),201)}catch(e){return fail(c,e)}});
 app.post('/security/emails/primary',async(c)=>{const s=await user(c);if(!s)return c.text('forbidden',403);try{const b=await body(c);await svc().makePrimaryEmail(s.userId,String(b.email??''));return c.json({ok:true})}catch(e){return fail(c,e)}});
 return{basePath:'/api/v1',app,public:false};
}
export default createTwoStepRoute();
