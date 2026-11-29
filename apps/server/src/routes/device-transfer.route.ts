import{Hono}from'hono';import pg from'pg';import{DeviceTransferStore}from'../device-transfer/index.js';
let one:DeviceTransferStore|null=null;export function deviceTransferStore(databaseUrl=process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'){one??=new DeviceTransferStore(new pg.Pool({connectionString:databaseUrl}));return one}
export function createDeviceTransferRoute(getStore=()=>deviceTransferStore()){const app=new Hono();app.get('/devices',async c=>c.json(await getStore().adminList()));return{basePath:'/api/v1',app,public:false}}
export default createDeviceTransferRoute();
