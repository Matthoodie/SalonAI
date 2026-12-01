import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {home,articleIndex,articlePage,articlePath,notFound} from '../src/render.mjs';
import {articles,copy} from '../src/content.mjs';
import {sitemap} from '../src/seo.mjs';
export const root=fileURLToPath(new URL('../',import.meta.url));
export async function build(destination=path.join(root,'dist')){
 await fs.mkdir(destination,{recursive:true});
 const pages=[];
 const write=async(route,html)=>{const rel=route.endsWith('/')?route.slice(1)+'index.html':route.slice(1);const out=path.join(destination,rel);await fs.mkdir(path.dirname(out),{recursive:true});await fs.writeFile(out,html);pages.push(route);};
 for(const lang of ['hr','en']){await write(copy[lang].home,home(lang));await write(copy[lang].articles,articleIndex(lang));for(const a of articles)await write(articlePath(a,lang),articlePage(lang,a));}
 await write('/404.html',notFound());
 await fs.mkdir(path.join(destination,'assets'),{recursive:true});
 for(const file of ['site.css','site.js','zrihtan-mark.png','zrihtan-favicon.png','zrihtan-share.png'])await fs.copyFile(path.join(root,'public',file),path.join(destination,'assets',file));
 await fs.writeFile(path.join(destination,'robots.txt'),'User-agent: *\nDisallow: /\n');
 await fs.writeFile(path.join(destination,'_headers'),'/*\n  X-Robots-Tag: noindex, nofollow\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n');
 await fs.writeFile(path.join(destination,'sitemap.xml'),sitemap());
 return pages;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(`BUILD PASS: ${(await build()).length} HTML pages. LOCAL PREVIEW / NOINDEX. No network, database or email.`);
