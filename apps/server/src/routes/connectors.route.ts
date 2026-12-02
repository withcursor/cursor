import { Hono, type Context } from 'hono';
import pg from 'pg';
import { apiError } from '../api-platform/types.js';
import { MarketplaceConnector, type MarketplacePlugin } from '../connectors/index.js';

const user=(c:Context)=>c.get('userId') as string;
const stores=new Map<string,MarketplaceConnector>();
export function marketplaceConnector(databaseUrl=process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'){
 let one=stores.get(databaseUrl);if(one)return one;
 const catalog=JSON.parse(process.env.FLOTILLA_MARKETPLACE_CATALOG??'[]') as MarketplacePlugin[];
 const installBase=process.env.FLOTILLA_MARKETPLACE_INSTALL_URL??'http://marketplace.invalid';
 one=new MarketplaceConnector(new pg.Pool({connectionString:databaseUrl,max:2}),catalog,installBase);stores.set(databaseUrl,one);return one;
}
export function createConnectorsRoute(getMarket=()=>marketplaceConnector()){
 const app=new Hono();
 app.get('/connectors/marketplace/plugins',async(c)=>c.json({items:getMarket().list()}));
 app.post('/connectors/marketplace/plugins/:key/install',async(c)=>{try{return c.json(await getMarket().install(user(c),c.req.param('key')??''),201)}catch(e){return apiError(c,'ValidationFailed',e instanceof Error?e.message:String(e))}});
 return{basePath:'/api/v1',app,public:false};
}
export default createConnectorsRoute();
