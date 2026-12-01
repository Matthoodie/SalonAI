import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {SITE_ORIGIN,pagePairs,seoMetadata,sitemap} from '../src/seo.mjs';
import {build} from '../scripts/build.mjs';
import {home,articlePage,notFound} from '../src/render.mjs';
import {articles} from '../src/content.mjs';

test('all published-route candidates have reciprocal languages and one canonical',()=>{
 const pairs=pagePairs();assert.equal(pairs.length,5);
 const routes=new Set();
 for(const pair of pairs)for(const lang of ['hr','en']){
  const route=pair[lang];assert.ok(!routes.has(route));routes.add(route);
  const html=seoMetadata(lang,route);
  assert.equal((html.match(/rel="canonical"/g)||[]).length,1);
  assert.ok(html.includes(`rel="canonical" href="${SITE_ORIGIN+route}"`));
  for(const l of ['hr','en'])assert.ok(html.includes(`hreflang="${l}" href="${SITE_ORIGIN+pair[l]}"`));
  assert.ok(html.includes(`hreflang="x-default" href="${SITE_ORIGIN+pair.hr}"`));
 }
 assert.equal(routes.size,10);
});
test('unknown routes are rejected; 404 carries no canonical or social URL',()=>{
 assert.throws(()=>seoMetadata('hr','//evil.example/'));
 assert.throws(()=>seoMetadata('de','/'));
 const html=notFound();assert.match(html,/noindex,nofollow/);
 assert.doesNotMatch(html,/rel="canonical"|hreflang=|og:url/);
});
test('page types and social metadata match the content and supplied logo',()=>{
 assert.match(home('hr'),/property="og:type" content="website"/);
 for(const lang of ['hr','en'])for(const a of articles){
  const html=articlePage(lang,a);assert.match(html,/property="og:type" content="article"/);
  assert.match(html,/og:image" content="https:\/\/zrihtan.com\/assets\/zrihtan-share.png/);
  assert.match(html,/name="twitter:card" content="summary"/);
 }
});
test('sitemap contains only ten unique canonical content URLs, no 404 or staging',()=>{
 const s=sitemap();const urls=[...s.matchAll(/<loc>(.*?)<\/loc>/g)].map(x=>x[1]);
 assert.equal(urls.length,10);assert.equal(new Set(urls).size,10);
 assert.ok(urls.every(u=>u.startsWith(SITE_ORIGIN+'/')));
 assert.doesNotMatch(s,/404|localhost|staging|lastmod/);
 assert.equal((s.match(/hreflang="hr"/g)||[]).length,10);
 assert.equal((s.match(/hreflang="en"/g)||[]).length,10);
});
test('build writes sitemap but retains preview robots protections on every page',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'zrihtan-seo-'));
 try{
  const pages=await build(dir);assert.equal(pages.length,11);
  assert.equal(await fs.readFile(path.join(dir,'sitemap.xml'),'utf8'),sitemap());
  assert.match(await fs.readFile(path.join(dir,'robots.txt'),'utf8'),/Disallow: \//);
  assert.match(await fs.readFile(path.join(dir,'_headers'),'utf8'),/X-Robots-Tag: noindex, nofollow/);
  for(const route of pages){
   const html=await fs.readFile(path.join(dir,route.endsWith('/')?route.slice(1)+'index.html':route.slice(1)),'utf8');
   assert.match(html,/name="robots" content="noindex,nofollow"/);
   assert.equal((html.match(/rel="canonical"/g)||[]).length,route==='/404.html'?0:1);
  }
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('built social image dimensions agree with metadata and favicon is a separate small asset',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'zrihtan-brand-meta-'));
 try{
  await build(dir);
  const html=await fs.readFile(path.join(dir,'index.html'),'utf8');
  const imageURL=html.match(/property="og:image" content="([^"]+)"/)[1];
  const bytes=await fs.readFile(path.join(dir,new URL(imageURL).pathname.slice(1)));
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16),Number(html.match(/property="og:image:width" content="(\d+)"/)[1]));
  assert.equal(bytes.readUInt32BE(20),Number(html.match(/property="og:image:height" content="(\d+)"/)[1]));
  const iconURL=html.match(/rel="icon"[^>]+href="([^"]+)"/)[1];
  const icon=await fs.readFile(path.join(dir,new URL(iconURL,'http://localhost').pathname.slice(1)));
  assert.equal(icon.readUInt32BE(16),64);assert.equal(icon.readUInt32BE(20),64);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('web build uses bounded PNG derivatives and does not ship the archival original',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'zrihtan-brand-size-'));
 try{
  await build(dir);
  for(const [name,size,limit] of [['zrihtan-mark.png',256,100000],['zrihtan-favicon.png',64,12000],['zrihtan-share.png',512,300000]]){
   const b=await fs.readFile(path.join(dir,'assets',name));
   assert.equal(b.readUInt32BE(16),size);assert.equal(b.readUInt32BE(20),size);
   assert.equal(b[25],6,'RGBA PNG required');assert.ok(b.length<limit,name+' size budget');
  }
  await assert.rejects(fs.access(path.join(dir,'docs/brand/zrihtan-source.png')));
  assert.ok(!(await fs.readdir(path.join(dir,'assets'))).includes('zrihtan-source.png'));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
