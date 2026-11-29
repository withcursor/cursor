import {Hono,type Context} from 'hono';import {dictationService} from '../dictation/index.js';import {ApiFailure} from '../api-platform/types.js';
const body=async(c:Context)=>{const len=Number(c.req.header('content-length')??0);if(len>14*1024*1024)throw new ApiFailure('PayloadTooLarge','dictation upload too large');return((await c.req.json().catch(()=>null))??{}) as any};
export function createDictationRoute(){const app=new Hono();app.put('/dictation/transcribe',async c=>{const b=await body(c);return c.json(await dictationService().transcribe(String(b.audioBase64??''),String(b.mimeType??'')))});return{basePath:'/api/v1',app,public:false}}
export default createDictationRoute();
