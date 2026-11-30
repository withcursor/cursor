import React from 'react';

export type NavFeature={path:string;nav?:string|null};
type NavLink={path:string;label:string};

const primary:NavLink[]=[{path:'/threads',label:'Threads'},{path:'/needs-you',label:'Needs you'},{path:'/inbox',label:'Inbox'},{path:'/captains',label:'Captains'},{path:'/pulls',label:'Pull requests'},{path:'/issues',label:'Issues'}];
const workspace=['/projects','/environments','/automations','/skills','/rules','/mcp','/connections','/models','/drive','/previews'];
const settings:NavLink[]=[{path:'/settings/compute',label:'Compute'},{path:'/settings/security',label:'Security'},{path:'/settings/devices',label:'Devices'},{path:'/settings/cloud-credentials',label:'Cloud credentials'},{path:'/settings/notifications',label:'Notifications'},{path:'/settings/shortcuts',label:'Shortcuts'},{path:'/usage',label:'Usage'}];
const grouped=new Set(['/new',...primary.map(x=>x.path),...workspace,...settings.map(x=>x.path)]);

export function navGroups(features:NavFeature[]){
 const has=new Set(features.map(f=>f.path));
 const label=(path:string)=>features.find(f=>f.path===path)?.nav??path;
 return{
  primary:primary.filter(x=>x.path==='/threads'||has.has(x.path)),
  workspace:workspace.filter(p=>has.has(p)).map(path=>({path,label:label(path)})),
  settings:settings.filter(x=>has.has(x.path)),
  more:features.filter((f):f is {path:string;nav:string}=>!!f.nav&&!grouped.has(f.path)).map(f=>({path:f.path,label:f.nav})).filter((x,i,a)=>a.findIndex(y=>y.path===x.path)===i).sort((a,b)=>a.label.localeCompare(b.label)),
 };
}

function Link({link,current}:{link:NavLink;current:string}){
 const active=current===link.path||current.startsWith(`${link.path}/`)||(link.path==='/threads'&&current==='');
 return <a className='nav-link' href={`#${link.path}`} aria-current={active?'page':undefined}>{link.label}</a>;
}

export const Sidebar=React.memo(function Sidebar({features,current}:{features:NavFeature[];current:string}){
 const g=navGroups(features);const inMore=g.more.some(x=>x.path===current);
 return <aside className='sidebar' aria-label='main navigation'>
  <a className='brand' href='#/threads'><span className='brand-mark' aria-hidden='true'/>Flotilla</a>
  <a className='button new-thread' href='#/new'><span aria-hidden='true'>+</span>New thread</a>
  {g.primary.map(x=><Link key={x.path} link={x} current={current}/>)}
  {g.workspace.length>0&&<div className='nav-section'>Workspace</div>}
  {g.workspace.map(x=><Link key={x.path} link={x} current={current}/>)}
  {g.settings.length>0&&<div className='nav-section'>Settings</div>}
  {g.settings.map(x=><Link key={x.path} link={x} current={current}/>)}
  {g.more.length>0&&<details open={inMore||undefined}><summary className='nav-section'>More</summary>{g.more.map(x=><Link key={x.path} link={x} current={current}/>)}</details>}
 </aside>;
});

export function Shell({features,current,children}:{features:NavFeature[];current:string;children:React.ReactNode}){
 return <div className='app'><Sidebar features={features} current={current}/><div className='content'>{children}</div></div>;
}
