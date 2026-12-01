import React from 'react';
import {money} from './lib/api.js';

export function monogramLabel(name:string){
 const parts=name.trim().split(/\s+/).filter(Boolean);
 return (parts.length>1?parts[0][0]+parts[1][0]:name.trim().slice(0,2)||'fl').toUpperCase();
}

export function Monogram({name,large=false}:{name:string;large?:boolean}){
 return <span className={`monogram${large?' large':''}`} aria-hidden='true'>{monogramLabel(name)}</span>;
}

export function LiveBars(){
 return <span className='live-bars' aria-label='active'><i/><i/><i/></span>;
}

export function CostInstrument({spent,cap,label='thread'}:{spent?:number|null;cap?:number|null;label?:string}){
 const ratio=spent!=null&&cap?Math.min(1,spent/cap):null;
 return <span className='cost-instrument' aria-label={`${label} cost`}>
  <b>{money(spent??undefined)}</b>
  {cap!=null&&<><span className='cost-track'><i style={{width:`${Math.round((ratio??0)*100)}%`}}/></span><small>{money(cap)}</small></>}
 </span>;
}

export function ContextChip({label,value}:{label:string;value:string}){
 return <span className='context-chip'><small>{label}</small>{value}</span>;
}

export function OverviewRow({href,title,meta,needs=false}:{href:string;title:string;meta?:string;needs?:boolean}){
 return <a className={`overview-row${needs?' needs':''}`} href={href}><span>{title}</span>{meta&&<small>{meta}</small>}</a>;
}
