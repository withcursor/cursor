import pg from 'pg';
import {CloudOidcService,MachineCloudFiles} from '../cloud-oidc/index.js';

/** Refreshes cloud workload identity files before their one-hour expiry. */
export default {name:'cloud-oidc',async start({log,env}:{log:Pick<Console,'info'|'warn'|'error'>;env:NodeJS.ProcessEnv}){
 if(env.FLOTILLA_CLOUD_OIDC==='0')return async()=>undefined;
 const pool=new pg.Pool({connectionString:env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'});const svc=new CloudOidcService(pool,env.FLOTILLA_PUBLIC_URL??'http://localhost:8080');const tick=()=>void svc.refreshDue(new MachineCloudFiles(pool)).catch((e)=>log.warn(`cloud OIDC refresh failed: ${String((e as Error).message??e)}`));const timer=setInterval(tick,60_000);timer.unref();const first=setTimeout(tick,5_000);first.unref();return async()=>{clearInterval(timer);clearTimeout(first);await pool.end()};
}}
