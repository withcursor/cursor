import{Hono}from'hono';import pg from'pg';import{LinearSyncStore,type LinearSyncApi}from'../linear-sync/index.js';import{defaultRunner}from'./threads.route.js';import{SecretsStore}from'../secrets/store.js';
let one:LinearSyncStore|null=null;const api=(pool:pg.Pool,secrets:SecretsStore):LinearSyncApi=>async(method,body)=>{
 if(method!=='linear.commentCreate')throw new Error(`unsupported Linear sync method ${method}`);
 const conn=(await pool.query('SELECT token_ref,created_by FROM linear_connections WHERE workspace_id=$1',[String(body.workspaceId??'')])).rows[0];
 if(!conn)throw new Error('Linear workspace is not connected');
 const ref=String(conn.token_ref);const m=ref.match(/^secret:personal\/([^/]+)\/(.+)$/);if(!m)throw new Error('Linear token is not a personal secret reference');
 const token=await secrets.openPersonal(m[1],m[2]);
 const query='mutation CommentCreate($input: CommentCreateInput!) { commentCreate(input: $input) { success comment { id } } }';
 const r=await fetch('https://api.linear.app/graphql',{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${token}`},body:JSON.stringify({query,variables:{input:{issueId:body.issueId,body:body.body}}})});
 const out=await r.json()as{errors?:unknown[];data?:{commentCreate?:{success?:boolean}}};if(!r.ok||out.errors?.length||out.data?.commentCreate?.success===false)throw new Error('Linear commentCreate failed');return out
};
export function linearSyncStore(databaseUrl=process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'){const pool=new pg.Pool({connectionString:databaseUrl});const secrets=new SecretsStore(databaseUrl);one??=new LinearSyncStore(pool,api(pool,secrets),{async interrupt(threadId){await defaultRunner().interrupt(threadId)},async askCaptain(captain,threadId,text){const owner=(await pool.query('SELECT owner_id FROM threads WHERE id=$1',[threadId])).rows[0];const row=(await pool.query(`SELECT id FROM threads WHERE role='captain' AND owner_id=$2 AND (id=$1 OR code=$1 OR title=$1) LIMIT 1`,[captain,String(owner?.owner_id??'')])).rows[0];if(!row)throw new Error('captain not found or not owned by linked thread owner');await defaultRunner().message(String(row.id),`Linear mention for thread ${threadId}: ${text}`,'queue')}},process.env.LINEAR_SYNC_SECRET);return one}
export function createLinearSyncRoute(getStore=()=>linearSyncStore()){const app=new Hono();app.post('/linear-sync/webhook',async c=>c.json(await getStore().webhook(await c.req.text(),c.req.header('linear-signature')??'')));return{basePath:'/api/v1',app,public:true}}
export default createLinearSyncRoute();
