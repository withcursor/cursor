import{Hono,type Context}from'hono';import pg from'pg';import{PhoneStore,type PhoneProvider}from'../phones/index.js';
const user=(c:Context)=>c.get('userId')as string;let one:PhoneStore|null=null;const provider:PhoneProvider={async listModels(){return[]},async hasAccount(){return false},async connect(){return{tokenRef:''}},async startSession(){throw new Error('phone provider unconfigured')},async endSession(){}};
export function phoneStore(databaseUrl=process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'){one??=new PhoneStore(new pg.Pool({connectionString:databaseUrl}),provider);return one}
export function createPhonesRoute(getStore=()=>phoneStore()){const app=new Hono();app.post('/orgs/:org/phones/attach',async c=>{const b=await c.req.json();return c.json(await getStore().attach(c.req.param('org'),user(c),String(b.threadId),b),201)});return{basePath:'/api/v1',app,public:false}}
export default createPhonesRoute();
