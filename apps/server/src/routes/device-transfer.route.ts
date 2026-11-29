import{Hono,type Context}from'hono';import pg from'pg';import{DeviceTransferStore}from'../device-transfer/index.js';
const user=(c:Context)=>c.get('userId')as string;let one:DeviceTransferStore|null=null;export function deviceTransferStore(databaseUrl=process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'){one??=new DeviceTransferStore(new pg.Pool({connectionString:databaseUrl}));return one}
export function createDeviceTransferRoute(getStore=()=>deviceTransferStore()){const app=new Hono();app.get('/orgs/:org/device-transfer/devices',async c=>c.json({items:await getStore().adminList(c.req.param('org'),user(c))}));return{basePath:'/api/v1',app,public:false}}
export default createDeviceTransferRoute();
