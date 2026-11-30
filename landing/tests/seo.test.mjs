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
  assert.match(html,/og:image" content="https:\/\/zrihtan.com\/assets\/zrihtan-mark.png/);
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
