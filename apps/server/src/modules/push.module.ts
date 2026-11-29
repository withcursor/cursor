import pg from 'pg';
import { WebPushService } from '../push/index.js';

export default{name:'push',async start({log,env}:{log:Pick<Console,'info'|'warn'|'error'>;env:NodeJS.ProcessEnv}){
 if(env.FLOTILLA_PUSH==='0')return async()=>undefined;
 const pool=new pg.Pool({connectionString:env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla',max:2});
 const service=new WebPushService(pool);
 const tick=()=>void service.scan().catch(err=>log.warn(`push scan failed: ${String((err as Error).message??err)}`));
 const timer=setInterval(tick,5_000);timer.unref();const first=setTimeout(tick,1_000);first.unref();
 return async()=>{clearInterval(timer);clearTimeout(first);await pool.end()};
}};
