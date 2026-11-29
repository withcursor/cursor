import React,{useEffect,useState}from'react';
import{api}from'../../lib/api.js';
import{applyAppearanceToDocument,storedAppearance}from'../ui-viewers/model.js';

export type Manifest={name:string;short_name:string;start_url:string;display:string;icons:{src:string;sizes:string;type:string}[]};
export function manifestInstallable(m:Manifest):boolean{return!!(m.name&&m.short_name&&m.start_url&&['standalone','fullscreen','minimal-ui'].includes(m.display)&&m.icons.length)}
export async function registerServiceWorker(nav:Navigator=navigator):Promise<ServiceWorkerRegistration|undefined>{return'serviceWorker'in nav?nav.serviceWorker.register('/sw.js'):undefined}
export async function syncServerAppearance(doc:Document=document):Promise<void>{const server=await api('/settings/appearance');applyAppearanceToDocument({...storedAppearance(),themeId:server.themeId},doc)}
if(typeof window!=='undefined'){void registerServiceWorker().catch(()=>undefined);void syncServerAppearance().catch(()=>undefined)}
export function shellColumns(width:number):string{return width<640?'minmax(0,1fr)':'240px minmax(0,1fr)'}
export function vapidKeyBytes(key:string):Uint8Array<ArrayBuffer>{const padded=key+'='.repeat((4-key.length%4)%4);const text=atob(padded.replace(/-/g,'+').replace(/_/g,'/'));const out=new Uint8Array(new ArrayBuffer(text.length));for(let i=0;i<text.length;i++)out[i]=text.charCodeAt(i);return out}
export async function subscribeForPush(nav:Navigator=navigator):Promise<boolean>{
 if(!('serviceWorker'in nav)||!('PushManager'in window))return false;
 const reg=await nav.serviceWorker.ready;const {publicKey}=await api('/push/vapid-public-key');
 const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:vapidKeyBytes(publicKey)});
 const json=sub.toJSON();await api('/push/subscriptions',{method:'POST',body:JSON.stringify({endpoint:sub.endpoint,keys:json.keys})});return true;
}

export function ProjectLogoUpload(){
 const[projectId,setProjectId]=useState('');const[file,setFile]=useState<File|null>(null);const[logo,setLogo]=useState('');const[error,setError]=useState('');
 const upload=async(e:React.FormEvent)=>{e.preventDefault();setError('');if(!projectId.trim()||!file)return;const res=await fetch(`/api/v1/projects/${encodeURIComponent(projectId.trim())}/logo`,{method:'PUT',headers:{'content-type':file.type,'x-flotilla-csrf':sessionStorage.getItem('csrf')??''},body:file});if(!res.ok){setError(`upload failed ${res.status}`);return}setLogo(`/api/v1/projects/${encodeURIComponent(projectId.trim())}/logo?${Date.now()}`)};
 return<form aria-label='project logo upload' onSubmit={upload}><input aria-label='project id' value={projectId} onChange={e=>setProjectId(e.target.value)} placeholder='Project ID'/><input aria-label='project logo file' type='file' accept='image/png,image/jpeg,image/webp' onChange={e=>setFile(e.target.files?.[0]??null)}/><button>Upload logo</button>{logo&&<img aria-label='project logo' src={logo} alt='project logo' style={{maxWidth:96,maxHeight:96}}/>}{error&&<small>{error}</small>}</form>;
}

export function PwaShell({width=390}:{width?:number}){
 const[theme,setTheme]=useState('dark');const[pushEnabled,setPushEnabled]=useState(false);
 useEffect(()=>{registerServiceWorker().catch(()=>undefined);api('/settings/appearance').then(x=>setTheme(x.themeId)).catch(()=>{})},[]);
 const save=(themeId:string)=>{setTheme(themeId);applyAppearanceToDocument({...storedAppearance(),themeId},document);api('/settings/appearance',{method:'PUT',body:JSON.stringify({themeId})}).catch(()=>{})};
 return<main data-theme={theme} style={{width,maxWidth:'100%',overflowX:'hidden',margin:'0 auto',padding:12,boxSizing:'border-box'}}>
  <h1>Flotilla</h1>
  <div style={{display:'grid',gridTemplateColumns:shellColumns(width),gap:12,maxWidth:'100%'}}>
   <nav aria-label='thread list' style={{minWidth:0}}>{['Incident review','Docs update'].map(x=><a key={x} href='#thread' style={{display:'block',padding:8,overflowWrap:'anywhere'}}>{x}</a>)}</nav>
   <section aria-label='thread view' style={{minWidth:0}}><article style={{overflowWrap:'anywhere'}}>Thread events and responses remain readable on a 390px phone screen.</article>
    <form aria-label='composer' style={{display:'flex',gap:8,maxWidth:'100%'}}><textarea aria-label='message' style={{flex:'1 1 0',minWidth:0}}/><button>Send</button></form>
   </section>
  </div>
  <button disabled={pushEnabled} onClick={()=>void subscribeForPush().then(setPushEnabled)}>{pushEnabled?'Push enabled':'Enable push'}</button>
  <ProjectLogoUpload/>
  <label>Theme <select aria-label='server theme' value={theme} onChange={e=>save(e.target.value)}><option value='dark'>Dark</option><option value='light'>Light</option><option value='custom'>Custom</option></select></label>
 </main>;
}
export default{path:'/pwa',element:<PwaShell/>,nav:'PWA'};
