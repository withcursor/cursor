import {Hono,type Context} from 'hono';import {dictationService} from '../dictation/index.js';
const body=async(c:Context)=>((await c.req.json().catch(()=>null))??{}) as any;
export function createDictationRoute(){const app=new Hono();app.post('/dictation/transcribe',async c=>{const b=await body(c);return c.json(await dictationService().transcribe(String(b.audioBase64??''),String(b.mimeType??'')))});return{basePath:'/api/v1',app,public:false}}
export default createDictationRoute();
