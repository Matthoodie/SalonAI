import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {build} from '../scripts/build.mjs';
import {createServer} from '../scripts/preview.mjs';
import {copy,articles} from '../src/content.mjs';
import {home,articlePage,articlePath,mailto,escape} from '../src/render.mjs';
for(const lang of ['hr','en']){
 test(`${lang}: language, unique main heading and preview notice`,()=>{const html=home(lang);assert.ok(html.includes(`<html lang="${lang}">`));assert.equal((html.match(/<h1>/g)||[]).length,1);assert.ok(html.includes(copy[lang].draft));assert.ok(html.includes('noindex,nofollow'));});
 test(`${lang}: demo opens email with correctly encoded subject and body`,()=>{const url=new URL(mailto(lang));assert.equal(url.pathname,'info@zrihtan.com');assert.equal(url.searchParams.get('subject'),copy[lang].subject);assert.equal(url.searchParams.get('body'),copy[lang].body);assert.ok(url.searchParams.get('body').includes('\n'));});
 test(`${lang}: no live API, analytics, storage, payment or staging links`,()=>{const html=home(lang);assert.doesNotMatch(html,/<form|<iframe|localStorage|staging\.zrihtan|sk_test_|pk_test_|<(?:script|img)[^>]+src="https?:/);assert.ok(html.includes(copy[lang].note));});
 test(`${lang}: every article has translated body and matching alternate`,()=>{for(const a of articles){const html=articlePage(lang,a);assert.equal((html.match(/<h1>/g)||[]).length,1);assert.ok(html.includes(a.title[lang]));assert.ok(html.includes(articlePath(a,lang==='hr'?'en':'hr')));assert.equal(a.sections[lang].length,5);assert.ok(a.sections[lang].every(([h,p])=>h.length>5&&p.length>80));}});
}
test('HTML escaping protects text attributes',()=>assert.equal(escape('<a x="&\'>'), '&lt;a x=&quot;&amp;&#39;&gt;'));
test('build, internal link targets, fragments and assets all resolve',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'zrihtan-l1-test-'));
 try{const pages=await build(dir);assert.equal(pages.length,11);assert.equal(new Set(pages).size,11);
 for(const route of pages){const file=path.join(dir,route.endsWith('/')?route.slice(1)+'index.html':route.slice(1));const html=await fs.readFile(file,'utf8');
 for(const match of html.matchAll(/(?:href|src)="([^"]+)"/g)){const href=match[1];if(href.startsWith('mailto:'))continue;const u=new URL(href,'http://localhost'+route);let target=path.join(dir,u.pathname.endsWith('/')?u.pathname.slice(1)+'index.html':u.pathname.slice(1));assert.ok((await fs.stat(target)).isFile(),href);if(u.hash){const content=await fs.readFile(target,'utf8');assert.ok(content.includes(`id="${u.hash.slice(1)}"`),href);}}
 }
 const first=await fs.readFile(path.join(dir,'index.html'));await build(dir);assert.deepEqual(await fs.readFile(path.join(dir,'index.html')),first);assert.match(await fs.readFile(path.join(dir,'robots.txt'),'utf8'),/Disallow: \//);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('local HTTP preview serves routes and rejects invalid methods/paths',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'zrihtan-l1-http-'));await build(dir);const server=await createServer(dir);await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
 const request=(url,method='GET')=>new Promise((resolve,reject)=>{const req=http.request({host:'127.0.0.1',port,path:url,method},res=>{let body='';res.on('data',x=>body+=x);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));});req.on('error',reject);req.end();});
 try{
 for(const route of ['/','/en/','/clanci/','/en/articles/',articlePath(articles[0],'hr')]){const r=await request(route);assert.equal(r.status,200);assert.match(r.headers['content-type'],/text\/html/);assert.equal(r.headers['x-robots-tag'],'noindex, nofollow');}
 assert.equal((await request('/en')).status,308);assert.equal((await request('/missing')).status,404);
 assert.equal((await request('/','POST')).status,405);assert.equal((await request('/%2e%2e/package.json')).status,400);assert.equal((await request('/.env')).status,400);assert.equal((await request('/%zz')).status,400);
 const head=await request('/','HEAD');assert.equal(head.status,200);assert.equal(head.body,'');
 const xml=await request('/sitemap.xml');assert.equal(xml.status,200);assert.match(xml.headers['content-type'],/application\/xml/);assert.match(xml.body,/<urlset/);
 const css=await request('/assets/site.css');assert.match(css.headers['content-type'],/text\/css/);
 }finally{await new Promise(r=>server.close(r));await fs.rm(dir,{recursive:true,force:true});}
});
