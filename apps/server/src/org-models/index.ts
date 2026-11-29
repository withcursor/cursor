import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { ApiFailure } from '../api-platform/types.js';
import { migrate } from '../db/migrate.js';
import { localKms } from '../secrets/vault.js';

type Row=Record<string,any>;
export type ModelMode='fast'|'pro'|'ultrafast'|'daybreak';
export type Tier='priority'|'standard';
export type ModeRequest={mode:ModelMode;model:string;tier:Tier;effort:string};
export type OrgModelSettings={membersConnectOwn:boolean;membersChooseRunout:boolean;onlyConnectionId:string|null;disabledModels:string[];compactAt:number};
const modes:Record<ModelMode,ModeRequest>={fast:{mode:'fast',model:'fake-fast',tier:'priority',effort:'low'},pro:{mode:'pro',model:'fake-pro',tier:'standard',effort:'medium'},ultrafast:{mode:'ultrafast',model:'fake-ultrafast',tier:'priority',effort:'minimal'},daybreak:{mode:'daybreak',model:'fake-daybreak',tier:'standard',effort:'high'}};
export function modeRequest(mode:string):ModeRequest{const r=modes[mode as ModelMode];if(!r)throw new ApiFailure('ValidationFailed','unknown model mode');return r}
export async function requestWithTierFallback<T extends {tier:Tier}>(input:T,provider:(req:T)=>Promise<unknown>):Promise<{tier:Tier;fellBack:boolean;result:unknown}>{try{return{tier:input.tier,fellBack:false,result:await provider(input)}}catch(err){if(input.tier!=='priority'||!(err as{code?:string}).code?.includes('tier'))throw err;const req={...input,tier:'standard' as Tier};return{tier:'standard',fellBack:true,result:await provider(req)}}}
export class OrgModelsStore{
 readonly pool:pg.Pool;private ready?:Promise<unknown>;
 constructor(private readonly databaseUrl:string){this.pool=new pg.Pool({connectionString:databaseUrl,max:3})}
 async q(sql:string,params:unknown[]=[]){this.ready??=migrate(this.databaseUrl).catch(e=>{this.ready=undefined;throw e});await this.ready;return(await this.pool.query(sql,params)).rows as Row[]}
 async role(orgId:string,userId:string){return(await this.q('SELECT role FROM org_members WHERE org_id=$1 AND user_id=$2',[orgId,userId]))[0]?.role as string|undefined}
 async admin(orgId:string,userId:string){const r=await this.role(orgId,userId);if(!r)throw new ApiFailure('NotFound','organization not found');if(!['owner','admin'].includes(r))throw new ApiFailure('Forbidden','organization admin required')}
 async createAzureConnection(orgId:string,userId:string,input:{endpoint:string;deployment:string;apiKey:string;models:string[];label?:string}){await this.admin(orgId,userId);if(!/^https?:\/\//.test(input.endpoint)||!input.deployment||!input.apiKey||!input.models.length)throw new ApiFailure('ValidationFailed','endpoint, deployment, apiKey and models are required');const id=`mcn_${randomBytes(8).toString('hex')}`;const kms=localKms();const rows=await this.q(`INSERT INTO model_connections (id,scope,owner_id,org_id,provider,kind,adapter,label,position,status,base_url,env_var,sealed_key,key_id,available_models,excluded_models,custom_models,azure_deployment,created_by) VALUES ($1,'org',NULL,$2,'azure-openai','api-key','fake',$3,0,'connected',$4,'AZURE_OPENAI_API_KEY',$5,$6,$7,'[]','[]',$8,$9) RETURNING id,label,base_url,azure_deployment`,[id,orgId,input.label??'Azure OpenAI',input.endpoint,kms.seal(Buffer.from(input.apiKey),`model-connection:${id}`),kms.keyId,JSON.stringify(input.models),input.deployment,userId]);return rows[0]}
 async listAzureModels(orgId:string,userId:string,connectionId:string){if(!await this.role(orgId,userId))throw new ApiFailure('NotFound','organization not found');const r=(await this.q(`SELECT available_models FROM model_connections WHERE id=$1 AND org_id=$2 AND provider='azure-openai' AND enabled=true`,[connectionId,orgId]))[0];if(!r)throw new ApiFailure('NotFound','connection not found');return r.available_models as string[]}
 async settings(orgId:string,userId:string):Promise<OrgModelSettings>{if(!await this.role(orgId,userId))throw new ApiFailure('NotFound','organization not found');const r=(await this.q('SELECT * FROM org_model_settings WHERE org_id=$1',[orgId]))[0];return r?{membersConnectOwn:r.members_connect_own,membersChooseRunout:r.members_choose_runout,onlyConnectionId:r.only_connection_id,disabledModels:r.disabled_models,compactAt:r.compact_at}:{membersConnectOwn:true,membersChooseRunout:true,onlyConnectionId:null,disabledModels:[],compactAt:80}}
 async putSettings(orgId:string,userId:string,x:Partial<OrgModelSettings>){await this.admin(orgId,userId);const v={...await this.settings(orgId,userId),...x};if(!Number.isInteger(v.compactAt)||v.compactAt<1||v.compactAt>100)throw new ApiFailure('ValidationFailed','compactAt must be 1-100');await this.q('INSERT INTO org_model_settings (org_id,members_connect_own,members_choose_runout,only_connection_id,disabled_models,compact_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6,now()) ON CONFLICT (org_id) DO UPDATE SET members_connect_own=$2,members_choose_runout=$3,only_connection_id=$4,disabled_models=$5,compact_at=$6,updated_at=now()',[orgId,v.membersConnectOwn,v.membersChooseRunout,v.onlyConnectionId,JSON.stringify(v.disabledModels),v.compactAt]);return v}
}
const stores=new Map<string,OrgModelsStore>();
export function orgModelsStore(url=process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'){let s=stores.get(url);if(!s)stores.set(url,s=new OrgModelsStore(url));return s}
