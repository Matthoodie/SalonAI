import {copy, articles} from './content.mjs';
export const SITE_ORIGIN='https://zrihtan.com';
const xml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function pagePairs(){return [
 {hr:copy.hr.home,en:copy.en.home},
 {hr:copy.hr.articles,en:copy.en.articles},
 ...articles.map(a=>({hr:copy.hr.articles+a.slug.hr+'/',en:copy.en.articles+a.slug.en+'/'}))
];}
export function seoMetadata(lang,route){
 if(route==='/404.html')return '';
 if(!['hr','en'].includes(lang))throw Error('Unsupported language');
 const pair=pagePairs().find(p=>p[lang]===route);
 if(!pair)throw Error('Unknown SEO route: '+route);
 const url=SITE_ORIGIN+route;
 return `<link rel="canonical" href="${xml(url)}">`+
 ['hr','en'].map(l=>`<link rel="alternate" hreflang="${l}" href="${xml(SITE_ORIGIN+pair[l])}">`).join('')+
 `<link rel="alternate" hreflang="x-default" href="${xml(SITE_ORIGIN+pair.hr)}">`+
 `<meta property="og:url" content="${xml(url)}"><meta property="og:site_name" content="ZRIHTAN">`+
 `<meta property="og:locale:alternate" content="${lang==='hr'?'en_GB':'hr_HR'}">`+
 `<meta property="og:image" content="${SITE_ORIGIN}/assets/zrihtan-mark.png">`+
 `<meta property="og:image:width" content="1254"><meta property="og:image:height" content="1254">`+
 `<meta property="og:image:alt" content="ZRIHTAN">`+
 `<meta name="twitter:card" content="summary">`;
}
export function sitemap(){
 const entries=pagePairs().flatMap(pair=>['hr','en'].map(lang=>`  <url><loc>${xml(SITE_ORIGIN+pair[lang])}</loc>${['hr','en'].map(l=>`<xhtml:link rel="alternate" hreflang="${l}" href="${xml(SITE_ORIGIN+pair[l])}"/>`).join('')}<xhtml:link rel="alternate" hreflang="x-default" href="${xml(SITE_ORIGIN+pair.hr)}"/></url>`));
 return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'+entries.join('\n')+'\n</urlset>\n';
}
