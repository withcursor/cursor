import React from'react';
export type Tab={id:string;kind:'overview'|'browser'|'desktop'|'shell';title:string;url?:string};
export function shortcutTab(tabs:Tab[],key:{ctrl:boolean;shift:boolean;key:string}):Tab[]{if(key.ctrl&&key.shift&&key.key.toLowerCase()==='l'&&!tabs.some(x=>x.kind==='browser'))return[...tabs,{id:'browser',kind:'browser',title:'Browser'}];return tabs}
export function desktopTab(tabs:Tab[],streamUrl:string):Tab[]{const rest=tabs.filter(x=>x.kind!=='desktop');return[...rest,{id:'desktop',kind:'desktop',title:'Machine Desktop',url:streamUrl}]}
export function MachineDesktopPane({tab}:{tab:Tab}){if(tab.kind==='desktop')return<iframe title='Machine Desktop' src={tab.url}/>;if(tab.kind==='browser')return<section><h2>In-app browser</h2><input aria-label='browser url'/></section>;return null}
