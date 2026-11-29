import { randomBytes } from 'node:crypto';import pg from 'pg';import { ApiFailure } from '../api-platform/types.js';import { migrate } from '../db/migrate.js';
export type ViewerNote={id:string;filePath:string;point:[number,number,number];body:string;createdAt:string};
type Row=Record<string,any>;
export class ViewerNotesStore{
 readonly pool:pg.Pool;private ready?:Promise<unknown>;
 constructor(private readonly databaseUrl:string){this.pool=new pg.Pool({connectionString:databaseUrl,max:2})}
 private async q(sql:string,params:unknown[]=[]){this.ready??=migrate(this.databaseUrl).catch(e=>{this.ready=undefined;throw e});await this.ready;return(await this.pool.query(sql,params)).rows as Row[]}
 async list(userId:string,filePath:string):Promise<ViewerNote[]>{if(!filePath)throw new ApiFailure('ValidationFailed','filePath is required');return(await this.q('SELECT * FROM viewer_model_notes WHERE user_id=$1 AND file_path=$2 ORDER BY created_at,id',[userId,filePath])).map(r=>({id:r.id,filePath:r.file_path,point:r.point,body:r.body,createdAt:r.created_at.toISOString()}))}
 async add(userId:string,filePath:string,point:unknown,body:unknown):Promise<ViewerNote>{if(!Array.isArray(point)||point.length!==3||point.some(x=>typeof x!=='number'||!Number.isFinite(x)))throw new ApiFailure('ValidationFailed','point must be three finite numbers');if(typeof body!=='string'||!body.trim())throw new ApiFailure('ValidationFailed','note body is required');if(!filePath)throw new ApiFailure('ValidationFailed','filePath is required');const id=`vnt_${randomBytes(8).toString('hex')}`;const[r]=await this.q('INSERT INTO viewer_model_notes (id,user_id,file_path,point,body) VALUES ($1,$2,$3,$4,$5) RETURNING *',[id,userId,filePath,JSON.stringify(point),body.trim()]);return{id:r.id,filePath:r.file_path,point:r.point,body:r.body,createdAt:r.created_at.toISOString()}}
}
const stores=new Map<string,ViewerNotesStore>();export function viewerNotesStore(url=process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'){let s=stores.get(url);if(!s)stores.set(url,s=new ViewerNotesStore(url));return s}
