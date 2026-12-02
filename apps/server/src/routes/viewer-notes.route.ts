import { Hono,type Context } from 'hono';import { viewerNotesStore } from '../viewer-notes/index.js';
const user=(c:Context)=>c.get('userId') as string;
export function createViewerNotesRoute(store=()=>viewerNotesStore()){const app=new Hono();app.get('/viewer-notes',async c=>c.json({items:await store().list(user(c),c.req.query('file')??'')}));app.post('/viewer-notes',async c=>{const b=await c.req.json().catch(()=>({}))as any;return c.json(await store().add(user(c),String(b.filePath??''),b.point,b.body),201)});return{basePath:'/api/v1',app,public:false}}
export default createViewerNotesRoute();
