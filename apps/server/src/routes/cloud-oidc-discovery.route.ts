import {Hono} from 'hono';import pg from 'pg';import {CloudOidcService} from '../cloud-oidc/index.js';
let pool:pg.Pool|undefined;const svc=()=>new CloudOidcService(pool??=new pg.Pool({connectionString:process.env.DATABASE_URL}),process.env.FLOTILLA_PUBLIC_URL??'http://localhost:8080');
export function createCloudOidcDiscoveryRoute(){const app=new Hono();app.get('/cloud-oidc/issuers/:org/.well-known/openid-configuration',async c=>c.json(await svc().discovery(c.req.param('org')??'')));app.get('/cloud-oidc/issuers/:org/jwks',async c=>c.json(await svc().jwks(c.req.param('org')??'')));return{basePath:'/api/v1',app,public:true}}
export default createCloudOidcDiscoveryRoute();
