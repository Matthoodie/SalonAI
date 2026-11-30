import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
export async function createServer(base=root){
 await fs.access(path.join(base,'index.html'));
 return http.createServer(async(req,res)=>{
  res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'});return res.end();}
  try{
   const raw=(req.url||'/').split('?')[0];let decoded;
   try{decoded=decodeURIComponent(raw);}catch{res.writeHead(400);return res.end('Bad request');}
   if(decoded.includes('\\')||decoded.includes('\0')||decoded.split('/').some(x=>x==='..'||x.startsWith('.'))){res.writeHead(400);return res.end('Bad request');}
   let target=path.resolve(base,'.'+decoded);if(!target.startsWith(path.resolve(base)+path.sep)&&target!==path.resolve(base)){res.writeHead(400);return res.end();}
   let stat;try{stat=await fs.stat(target);}catch{}
   if(stat?.isDirectory()){if(!decoded.endsWith('/')){res.writeHead(308,{Location:decoded+'/'});return res.end();}target=path.join(target,'index.html');}
   let data;let status=200;try{data=await fs.readFile(target);}catch{target=path.join(base,'404.html');data=await fs.readFile(target);status=404;}
   const type={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.txt':'text/plain; charset=utf-8','.xml':'application/xml; charset=utf-8'}[path.extname(target)]||'application/octet-stream';
   res.writeHead(status,{'Content-Type':type});res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(500);res.end('Preview error');}
 });
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);if(args.length&&!(args.length===2&&args[0]==='--port'))throw Error('Usage: node scripts/preview.mjs [--port 4174]');
 const port=args.length?Number(args[1]):4174;if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid port');
 const server=await createServer();server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'Port occupied. Stop the other preview or use --port 4175.':'Preview failed: '+e.code);process.exitCode=1;});
 server.listen(port,'127.0.0.1',()=>console.log(`ZRIHTAN L1 preview: http://127.0.0.1:${port}\nLocal only. Ctrl+C stops preview. No backend required.`));
}
