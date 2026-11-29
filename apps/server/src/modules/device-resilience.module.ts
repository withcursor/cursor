import{resilienceStore}from'../routes/device-resilience.route.js';
export default{name:'device-resilience',async start(){const scan=()=>resilienceStore().scanExpired().catch(err=>console.warn('device resilience scan',(err as Error).message));void scan();const timer=setInterval(scan,60_000);timer.unref?.();return async()=>clearInterval(timer)}};
