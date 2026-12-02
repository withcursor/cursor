import React,{useEffect,useMemo,useRef,useState} from 'react';import{builtInThemes,exploreList,exitLineClass,findInTerminal,parseCsv,searchSettings,settingsMap,singleHtmlPage,applyAppearanceToDocument,validateCustomTheme,sortRows,terminalLinks,viewerFor,waveformLevels,type ExploreItem,type SettingEntry}from './model.js';
import{wordDiff,parseStl,parseGcode,parseCad,parseObj,parseXlsx,parseDocxPages,parsePdfPages,trackWaveforms,pointFromClick,nearestPoint,type PinnedNote,type AudioTrack}from './model.js';
import{Mermaid}from '../thread-media/index.js';
import{api}from '../../lib/api.js';
const csv='name,cost\nzeta,3\nalpha,1';const explore:ExploreItem[]=[{id:'gh',kind:'plugin',name:'GitHub tools',popular:100,stack:['typescript'],private:false},{id:'sec',kind:'skill',name:'Secret internal',popular:99,stack:['typescript'],private:true},{id:'lin',kind:'skill',name:'Linear triage',popular:60,stack:['typescript','react'],private:false}];const settings:SettingEntry[]=[{path:'/settings/shortcuts',title:'Shortcuts',keywords:['keyboard','remap']},{path:'/settings/notifications',title:'Notifications',keywords:['push','slack']},{path:'/viewers',title:'Appearance',keywords:['theme','font']}];
export function SpreadsheetTable({rows}:{rows:string[][]}){const[sort,setSort]=useState(0);const shown=useMemo(()=>sortRows(rows,sort),[rows,sort]);return<table aria-label='spreadsheet'><thead><tr>{shown[0]?.map((x,i)=><th key={i}><button onClick={()=>setSort(i)}>{x}</button></th>)}</tr></thead><tbody>{shown.slice(1).map((r,i)=><tr key={i}>{r.map((x,j)=><td key={j}>{x}</td>)}</tr>)}</tbody></table>}
export function PdfPages({pages}:{pages:string[]}){return<div aria-label='pdf document'>{pages.map((x,i)=><article className='pdf-page' key={i}><h3>Page {i+1}</h3><p>{x||'Rendered PDF page'}</p></article>)}</div>}
export function NativeMedia({kind,src}:{kind:'video'|'audio';src:string}){return kind==='video'?<video controls aria-label='video player' src={src}/>:<audio controls aria-label='audio player' src={src}/>}
export function WordPages({pages}:{pages:string[][]}){return<div aria-label='word document'>{pages.map((p,i)=><article className='word-page' key={i}><h3>Page {i+1}</h3>{p.map((x,j)=><p key={j}>{x}</p>)}</article>)}</div>}
export function RenderedMarkdownDiff({before,after}:{before:string;after:string}){const d=wordDiff(before,after);return<div aria-label='rendered markdown diff'>{d.right.map((x,i)=><span key={i} className={x.changed?'diff-insert':''}>{x.text}</span>)}<hr/>{d.left.map((x,i)=><span key={i} className={x.changed?'diff-delete':''}>{x.text}</span>)}</div>}
function AudioTrackView({track}:{track:AudioTrack}){const[level,setLevel]=useState(track.level);const waveform=trackWaveforms([{...track,level}])[0].waveform;return<section><h3>{track.name}</h3><div aria-label={`waveform ${track.name}`}>{waveform.map((x,i)=><i key={i} style={{display:'inline-block',width:4,marginRight:2,verticalAlign:'bottom',background:'#d4d4d4',height:`${Math.max(1,x*40)}px`}}/>)}</div><label>Levels <input aria-label={`levels ${track.name}`} type='range' min='0' max='1' step='.01' value={level} onChange={e=>setLevel(Number(e.target.value))}/></label></section>}
export function AudioTracks({tracks}:{tracks:AudioTrack[]}){return<div aria-label='audio tracks'>{tracks.map(t=><AudioTrackView key={t.id} track={t}/>)}</div>}
export function Model3D({source,notes,onAnnotate}:{source:string;notes:PinnedNote[];onAnnotate?:(point:[number,number,number])=>void}){const points=source.includes('vertex')?parseStl(source):source.includes('CARTESIAN_POINT')?parseCad(source):source.trimStart().startsWith('v ')?parseObj(source):parseGcode(source);let max=1;for(const p of points)for(const v of p)max=Math.max(max,Math.abs(v));const canvas=useRef<HTMLCanvasElement|null>(null);useEffect(()=>{const c=canvas.current?.getContext('2d');if(!c)return;c.clearRect(0,0,360,240);c.strokeStyle='#d4d4d4';c.beginPath();for(const p of points.slice(0,1000)){const x=180+p[0]/max*100,y=120+p[1]/max*60;c.lineTo(x,y)}c.stroke()},[source,max]);return<div aria-label='3d model viewer'><canvas ref={canvas} role='img' aria-label='3d model canvas' width='360' height='240' onClick={e=>{const r=e.currentTarget.getBoundingClientRect();const raw=pointFromClick(e.clientX-r.left,e.clientY-r.top);onAnnotate?.(nearestPoint(points,e.clientX-r.left,e.clientY-r.top)??raw)}}/><svg viewBox='0 0 360 240' aria-label='model projection'>{points.slice(0,500).map((p,i)=><circle key={i} cx={180+p[0]/max*100} cy={120+p[1]/max*60} r='2'/>)}</svg><ul aria-label='pinned notes'>{notes.map(n=><li key={n.id}>{n.point.join(',')}: {n.body}</li>)}</ul></div>}
function MermaidBlock({code}:{code:string}){return<Mermaid code={code.trim()}/>}
export function MarkdownViewer({text}:{text:string}){const blocks=text.split(/```mermaid\s*([\s\S]*?)```/g);return<article aria-label='markdown rendered'>{blocks.map((part,i)=>i%2?<MermaidBlock key={i} code={part}/>:<span key={i}>{part.split(/\r?\n/).map((x,j)=>x.startsWith('#')?<h2 key={j}>{x.replace(/^#+\s*/,'')}</h2>:x.trim()?<p key={j}>{x}</p>:null)}</span>)}</article>}
export function AnnotatedModel({filePath,source}:{filePath:string;source:string}){const[notes,setNotes]=useState<PinnedNote[]>([]);const[body,setBody]=useState('check geometry');useEffect(()=>{api(`/viewer-notes?file=${encodeURIComponent(filePath)}`).then(r=>setNotes(r.items.map((x:any)=>({id:x.id,point:x.point,body:x.body})))).catch(()=>{})},[filePath]);const annotate=(point:[number,number,number])=>{const text=body.trim()||'Pinned note';api('/viewer-notes',{method:'POST',body:JSON.stringify({filePath,point,body:text})}).then(x=>setNotes(n=>[...n,{id:x.id,point,body:text}])).catch(()=>{})};return<section><h2>3D annotations</h2><input aria-label='pin note text' value={body} onChange={e=>setBody(e.target.value)}/><Model3D source={source} notes={notes} onAnnotate={annotate}/></section>}

export function FileViewer({name,sizeBytes,text='',sourceUrl='',rows=[],pdfPages=[],wordPages=[],notes=[],onAnnotate}:{name:string;sizeBytes:number;text?:string;sourceUrl?:string;rows?:string[][];pdfPages?:string[];wordPages?:string[][];notes?:PinnedNote[];onAnnotate?:(p:[number,number,number])=>void}){const d=viewerFor(name,sizeBytes);const[source,setSource]=useState(false);useEffect(()=>setSource(false),[name,sizeBytes]);if(d.tooLarge)return<p>Text files are capped at 2 MB.</p>;const head=<p>{d.kind} viewer {d.sourceToggle&&<button onClick={()=>setSource(!source)}>{source?'Rendered':'Source'}</button>}</p>;if(source)return<>{head}<pre aria-label='source view'>{text}</pre></>;if(d.kind==='markdown')return<>{head}<MarkdownViewer text={text}/></>;if(d.kind==='csv'||d.kind==='xlsx')return<>{head}<SpreadsheetTable rows={rows.length?rows:parseCsv(text)}/></>;if(d.kind==='html')return<>{head}<iframe title='sandboxed html' sandbox='' srcDoc={text}/></>;if(d.kind==='image')return<>{head}<img alt={name} src={sourceUrl}/></>;if(d.kind==='pdf')return<>{head}<PdfPages pages={pdfPages}/></>;if(d.kind==='video'||d.kind==='audio')return<>{head}<NativeMedia kind={d.kind} src={sourceUrl}/></>;if(d.kind==='word')return<>{head}<WordPages pages={wordPages}/></>;if(['model3d','cad','gcode'].includes(d.kind))return<>{head}<Model3D source={text} notes={notes} onAnnotate={onAnnotate}/></>;return<>{head}<pre>{text}</pre></>}

type LoadedFile={name:string;sizeBytes:number;text:string;sourceUrl:string;rows:string[][];pdfPages:string[];wordPages:string[][]};
const demoTracks:AudioTrack[]=[{id:'voice',name:'Voice',samples:[.2,.5,.9,.3,.7,.2,.4,.8],level:.8},{id:'music',name:'Music',samples:[.8,.3,.6,.9,.2,.7,.5,.4],level:.5}];
export function UiViewers(){
 const[source,setSource]=useState(false);
 const[themeId,setThemeId]=useState(()=>{try{return localStorage.getItem('flotilla.theme')??'dark'}catch{return'dark'}});
 const[fontSize,setFontSize]=useState(()=>{try{return Number(localStorage.getItem('flotilla.codeFontSize')??13)}catch{return 13}});
 const[scrollNew,setScrollNew]=useState(()=>{try{return localStorage.getItem('flotilla.scrollNewMessages')==='true'}catch{return false}});
 const[file,setFile]=useState<LoadedFile|null>(null);
 useEffect(()=>{applyAppearanceToDocument({themeId,codeFontSize:fontSize,scrollNewMessages:scrollNew},document,builtInThemes);try{localStorage.setItem('flotilla.theme',themeId);if(fontSize>=9&&fontSize<=32)localStorage.setItem('flotilla.codeFontSize',String(fontSize));localStorage.setItem('flotilla.scrollNewMessages',String(scrollNew))}catch{}},[themeId,fontSize,scrollNew]);
 useEffect(()=>()=>{if(file?.sourceUrl)URL.revokeObjectURL(file.sourceUrl)},[file?.sourceUrl]);
 const openFile=async(f:File)=>{
  const bytes=new Uint8Array(await f.arrayBuffer());
  const decision=viewerFor(f.name,bytes.length);
  const binary=['xlsx','word','pdf','video','audio','image'].includes(decision.kind);
  const text=binary?'':new TextDecoder().decode(bytes);
  setFile({
   name:f.name,sizeBytes:bytes.length,text,sourceUrl:URL.createObjectURL(f),
   rows:decision.kind==='xlsx'?await parseXlsx(bytes):[],pdfPages:decision.kind==='pdf'?parsePdfPages(bytes):[],wordPages:decision.kind==='word'?await parseDocxPages(bytes):[]
  });
 };
 const[q,setQ]=useState('theme');
 const decision=viewerFor('data.csv',120);
 const rows=useMemo(()=>sortRows(parseCsv(csv),0),[]);
 const found=searchSettings(settings,q);
 const groups=settingsMap(settings);
 const lines=['open https://example.invalid/docs','command finished'];
 return<main><h1>Viewers and Explore</h1>
 <section><h2>File viewer</h2>
  <input aria-label='open file' type='file' onChange={e=>{const f=e.target.files?.[0];if(f)void openFile(f)}}/>
  <p>{decision.kind} viewer {decision.sourceToggle&&<button onClick={()=>setSource(!source)}>{source?'Rendered':'Source'}</button>}</p>
  <table><tbody>{rows.map((r,i)=><tr key={i}>{r.map((x,j)=><td key={j}>{x}</td>)}</tr>)}</tbody></table>
  {file?<FileViewer name={file.name} sizeBytes={file.sizeBytes} text={file.text} sourceUrl={file.sourceUrl} rows={file.rows} pdfPages={file.pdfPages} wordPages={file.wordPages}/>:<FileViewer name='data.csv' sizeBytes={120} text={csv}/>}
  <p>Text files are capped at 2 MB; HTML is sandboxed; media kinds include image, PDF, video and audio.</p>
 </section>
 <section><h2>Appearance</h2>{builtInThemes.map(t=><button key={t.id} aria-pressed={themeId===t.id} onClick={()=>setThemeId(t.id)}>{t.name}</button>)}<label>Code font <input value={fontSize} onChange={e=>setFontSize(Number(e.target.value))} type='number'/></label><label><input type='checkbox' checked={scrollNew} onChange={e=>setScrollNew(e.target.checked)}/> Scroll to new messages</label><button onClick={()=>{validateCustomTheme({id:'custom',name:'Custom',builtIn:false,vars:{bg:'#181818',fg:'#f4f4f4'}});setThemeId('custom')}}>Use custom theme</button></section>
 <section><h2>Explore</h2>{exploreList(explore,['typescript']).popular.map(x=><article key={x.id}><b>{x.name}</b><small>{x.kind} popular {x.popular}</small></article>)}</section>
 <section><h2>Settings search</h2><input aria-label='settings search' value={q} onChange={e=>setQ(e.target.value)}/>{found.map(x=><a key={x.path} href={`#${x.path}`}>{x.title}</a>)}<small>{Object.keys(groups).join(', ')}</small></section>
 <section><h2>Terminal</h2>{terminalLinks(lines[0]).map((x,i)=>x.href?<a key={i} href={x.href}>{x.text}</a>:<span key={i}>{x.text}</span>)}<div className={exitLineClass(1)}>exit 1</div><small>{findInTerminal(lines,'command').join(',')}</small></section>
 <section><h2>Markdown diff</h2><RenderedMarkdownDiff before='hello brave world' after='hello new world there'/></section>
 <section><h2>Audio tracks</h2><AudioTracks tracks={demoTracks}/></section>
 <section><h2>Audio levels</h2>{waveformLevels([0,.2,.8,.1],4).map((x,i)=><i key={i} style={{display:'inline-block',width:4,marginRight:2,background:'#d4d4d4',height:`${x*20}px`}}/>)}</section>
 <AnnotatedModel filePath='part.stl' source='solid x facet normal 0 0 1 outer loop vertex 0 0 0 vertex 1 0 0 vertex 0 1 0 endloop endfacet endsolid'/>
 <section><h2>Generated HTML</h2><textarea readOnly value={singleHtmlPage('Demo','<h1>Demo</h1>')}/></section>
 </main>}
export default{path:'/viewers',element:<UiViewers/>,nav:'Viewers'}
