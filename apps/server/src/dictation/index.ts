import { ApiFailure } from '../api-platform/types.js';

export type SttProvider={transcribe(audio:Buffer,mimeType:string):Promise<string>};
export type DictationTranscription={text:string;bytes:number;mimeType:string};
export class DictationService{
 constructor(readonly provider:SttProvider,readonly maxBytes=10*1024*1024){}
 async transcribe(audioBase64:string,mimeType:string):Promise<DictationTranscription>{
  if(typeof audioBase64!=='string'||!audioBase64)throw new ApiFailure('ValidationFailed','audioBase64 is required');
  if(!/^audio\/[\w.+-]+(?:\s*;\s*[\w.-]+=[\w.-]+)*$/.test(mimeType))throw new ApiFailure('ValidationFailed','an audio mime type is required');
  const audio=Buffer.from(audioBase64,'base64');if(!audio.length||audio.length>this.maxBytes)throw new ApiFailure('ValidationFailed','audio must be non-empty and at most 10 MiB');
  const text=(await this.provider.transcribe(audio,mimeType)).trim();if(!text)throw new ApiFailure('Conflict','speech transcription returned no text');
  return{text,bytes:audio.length,mimeType};
 }
}
export class HttpSttProvider implements SttProvider{
 constructor(readonly endpoint:string){const u=new URL(endpoint);if(u.protocol!=='https:')throw new ApiFailure('ValidationFailed','speech transcription provider must use https')}
 async transcribe(audio:Buffer,mimeType:string){const r=await fetch(this.endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({audioBase64:audio.toString('base64'),mimeType}),redirect:'error'});if(!r.ok)throw new ApiFailure('Conflict','speech transcription provider failed');const j=await r.json() as {text?:unknown};if(typeof j.text!=='string')throw new ApiFailure('Conflict','speech transcription provider returned no text');return j.text}
}
export function dictationService(env=process.env){if(!env.FLOTILLA_STT_URL)throw new ApiFailure('BillingAuthorityUnavailable','speech transcription is not configured');return new DictationService(new HttpSttProvider(env.FLOTILLA_STT_URL))}
