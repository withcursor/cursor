import { Hono } from 'hono';
import { DocsSite, docsHtml } from '../docs-site/index.js';

export function createDocsSiteRoute(site=new DocsSite()){
 const app=new Hono();
 const page=async(slug:string)=>site.page(slug||'troubleshooting');
 const wantsMarkdown=(path:string,query:string|undefined,accept:string)=>path.endsWith('.md')||query==='md'||accept.toLowerCase().includes('text/markdown');
 app.get('/docs',async c=>{
  const items=await site.list();const index={slug:'index',title:'Flotilla docs',markdown:`# Flotilla docs\n\n${items.map(x=>`- [${x.title}](/docs/${x.slug}.md)`).join('\n')}`};
  return wantsMarkdown(c.req.path,c.req.query('format'),c.req.header('accept')??'')?c.text(index.markdown,200,{'content-type':'text/markdown; charset=utf-8'}):c.html(docsHtml(index));
 });
 app.get('/docs/:slug',async c=>{
  const found=await page(c.req.param('slug'));if(!found)return c.text('Not found',404);
  return wantsMarkdown(c.req.path,c.req.query('format'),c.req.header('accept')??'')?c.text(found.markdown,200,{'content-type':'text/markdown; charset=utf-8'}):c.html(docsHtml(found));
 });
 return{basePath:'/',app,public:true};
}
export default createDocsSiteRoute();
