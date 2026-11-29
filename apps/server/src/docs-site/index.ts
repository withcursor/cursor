import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

export const DEFAULT_DOCS:DocsPage[]=[{slug:'index',title:'Flotilla docs',markdown:'# Flotilla docs\n\nSelf-hosted Flotilla documentation. See the repository `docs/` directory for the complete operator guides.'},{slug:'troubleshooting',title:'Troubleshooting',markdown:'# Troubleshooting\n\nCheck machine state, environment setup logs, budget usage, CI wake behavior, preview networking and MCP configuration before changing a thread.'}];
export type DocsPage={slug:string;title:string;markdown:string};
export function markdownTitle(markdown:string,slug:string):string{return markdown.match(/^#\s+(.+)$/m)?.[1]??slug.replace(/[-_]/g,' ')}
export function renderMarkdown(markdown:string):string{
 const esc=(x:string)=>x.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 return markdown.split(/\r?\n/).map(line=>{
  if(line.startsWith('# '))return`<h1>${esc(line.slice(2))}</h1>`;
  if(line.startsWith('## '))return`<h2>${esc(line.slice(3))}</h2>`;
  if(!line.trim())return'';
  const text=esc(line).replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g,'<a href="$2">$1</a>').replace(/`([^`]+)`/g,'<code>$1</code>');
  return`<p>${text}</p>`;
 }).join('\n');
}
export function docsHtml(page:DocsPage):string{return`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${page.title.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')} - Flotilla docs</title></head><body><main>${renderMarkdown(page.markdown)}</main></body></html>`}
export class DocsSite{
 constructor(readonly root=join(process.cwd(),'docs'),readonly pages:DocsPage[]=[]){}
 async list():Promise<DocsPage[]>{
  if(this.pages.length)return this.pages;
  let names:string[]=[];try{names=(await readdir(this.root)).filter(x=>x.endsWith('.md'))}catch{}
  const out:DocsPage[]=[];
  for(const name of names){const markdown=await readFile(join(this.root,name),'utf8');const slug=name.replace(/\.md$/,'').toLowerCase();out.push({slug,title:markdownTitle(markdown,slug),markdown})}
  return out.length?out:DEFAULT_DOCS;
 }
 async page(slug:string):Promise<DocsPage|undefined>{
  const clean=slug.replace(/\.(md|html)$/,'').replace(/^\/+|\/+$/g,'').toLowerCase();
  if(!/^[a-z0-9][a-z0-9._/-]{0,120}$/.test(clean)||clean.split('/').includes('..'))return undefined;
  const memory=(await this.list()).find(x=>x.slug===clean);if(memory)return memory;
  try{const markdown=await readFile(join(this.root,`${clean}.md`),'utf8');return{slug:clean,title:markdownTitle(markdown,clean),markdown}}catch{return undefined}
 }
}
