import{Hono,type Context}from'hono';import pg from'pg';import{AutomationPrincipalStore}from'../automation-principal/index.js';
const user=(c:Context)=>c.get('userId')as string;let one:AutomationPrincipalStore|null=null;
export function automationPrincipalStore(databaseUrl=process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'){one??=new AutomationPrincipalStore(new pg.Pool({connectionString:databaseUrl}));return one}
export function createAutomationPrincipalRoute(getStore=()=>automationPrincipalStore()){const app=new Hono();app.post('/automations/:id/run-as-principal',async c=>c.json(await getStore().run(c.req.param('id'),user(c)),201));return{basePath:'/api/v1',app,public:false}}
export default createAutomationPrincipalRoute();
