import { createHash, randomBytes } from 'node:crypto';
export type ExecResult={code:number;stdout:string;stderr:string};export type ProcessTransport={exec(argv:string[],input?:string):Promise<ExecResult>;close():Promise<void>};
export type GuestExecRequest={id:string;argv:string[];input?:string};export type GuestExecResponse={id:string;code:number;stdout:string;stderr:string};
export type KeyMaterial={publicKey:string;privateKeyFingerprint:string};
export function renderKeyMaterial(seed=randomBytes(32).toString('hex')):KeyMaterial{return{publicKey:`ssh-ed25519 ${Buffer.from(seed).toString('base64')} flotilla-guest`,privateKeyFingerprint:createHash('sha256').update(seed).digest('hex').slice(0,32)}}
export function encodeGuestExec(req:GuestExecRequest):string{if(!Array.isArray(req.argv)||req.argv.some(x=>typeof x!=='string'||!x))throw new Error('invalid guest argv');return`${JSON.stringify(req)}\n`}
export function decodeGuestExecResponse(line:string):GuestExecResponse{const out=JSON.parse(line)as GuestExecResponse;if(typeof out.id!=='string'||typeof out.code!=='number'||typeof out.stdout!=='string'||typeof out.stderr!=='string')throw new Error('invalid guest response');return out}
export class GuestExecTransport implements ProcessTransport{constructor(private channel:{send(line:string):Promise<string>},private key?:KeyMaterial){}
async exec(argv:string[],input?:string):Promise<ExecResult>{const id=`gx_${randomBytes(6).toString('hex')}`;const res=decodeGuestExecResponse(await this.channel.send(encodeGuestExec({id,argv,input})));if(res.id!==id)throw new Error('guest response id mismatch');return{code:res.code,stdout:res.stdout,stderr:res.stderr}}
async close():Promise<void>{} logSafeKeyFingerprint():string|null{return this.key?.privateKeyFingerprint??null}}
