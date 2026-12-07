import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { request as httpRequest } from 'node:http'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { inspectWhatsAppConfiguration, WEBHOOK_PATH } from '../src/whatsapp/configuration.js'
import { verifySignature, inspectEnvelope } from '../src/whatsapp/verification.js'
import { createWhatsAppWebhook } from '../src/whatsapp/webhook.js'
import { createStagingBoundary } from '../src/hosting/stagingBoundary.js'

const env = { APP_ENV:'test', WHATSAPP_WEBHOOK_MODE:'verify-only', WHATSAPP_APP_SECRET:'a'.repeat(32), WHATSAPP_VERIFY_TOKEN:'test_token_'.repeat(4), WHATSAPP_MESSAGING_ACCOUNT_ID:'111111111', WHATSAPP_PHONE_NUMBER_ID:'222222222' }
const ids = {accountId:env.WHATSAPP_MESSAGING_ACCOUNT_ID, phoneId:env.WHATSAPP_PHONE_NUMBER_ID}
const message = () => ({id:'wamid.synthetic', from:'test-sender', timestamp:'1796575743', type:'text', text:{body:'Synthetic W1 test'}})
const payload = () => ({object:'whatsapp_business_account', entry:[{id:ids.accountId,changes:[{field:'messages',value:{messaging_product:'whatsapp', metadata:{phone_number_id:ids.phoneId},messages:[message()]}}]}]})
const sign = body => 'sha256='+createHmac('sha256',env.WHATSAPP_APP_SECRET).update(body).digest('hex')
const challenge = token => WEBHOOK_PATH+'?'+new URLSearchParams({'hub.mode':'subscribe','hub.verify_token':token ?? env.WHATSAPP_VERIFY_TOKEN,'hub.challenge':'000123'})
async function serve(app, run) {
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s))})
 const send=async({url=WEBHOOK_PATH, method='POST', body=JSON.stringify(payload()), headers={}}={})=>{
  const response=await fetch('http://127.0.0.1:'+server.address().port+url,{method,headers:method==='POST'?{'Content-Type':'application/json','X-Hub-Signature-256':sign(body),...headers}:headers,...(['GET','HEAD'].includes(method)?{}:{body})})
  return {status:response.status,text:await response.text(),headers:response.headers}
 }
 try{return await run(send,server)}finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
}
function appFor(config=env) { const app=express();app.use(createWhatsAppWebhook({env:config}));app.use(express.json());app.use((q,s)=>s.status(418).end('protected downstream'));return app }
const check=async(options,status,code)=>serve(appFor(),async send=>{const r=await send(options);assert.equal(r.status,status,r.text);if(code)assert.equal(JSON.parse(r.text).error.code,code);assert.equal(r.headers.get('cache-control'),'no-store');assert.match(r.headers.get('x-robots-tag'),/noindex/);return r})

test('configuration defaults to disabled without secrets',()=>assert.deepEqual(inspectWhatsAppConfiguration({}).summary,{mode:'disabled',webhook_path:WEBHOOK_PATH,verification_enabled:false,durable_receiving_enabled:false,sending_enabled:false,network_requests:0,database_writes:0}))
test('valid verify-only configuration needs no access token',()=>assert.equal(inspectWhatsAppConfiguration(env).ok,true))
for(const [key,value] of [['WHATSAPP_WEBHOOK_MODE','true'],['WHATSAPP_WEBHOOK_MODE','enabled'],['APP_ENV','production'],['APP_ENV',''],['WHATSAPP_APP_SECRET','secret'],['WHATSAPP_VERIFY_TOKEN','short'],['WHATSAPP_VERIFY_TOKEN',' '.repeat(32)],['WHATSAPP_MESSAGING_ACCOUNT_ID','1e20'],['WHATSAPP_PHONE_NUMBER_ID',123456]]) {
 test('invalid configuration rejected: '+key+' '+String(value),()=>{const bad={...env,[key]:value};assert.equal(inspectWhatsAppConfiguration(bad).ok,false);assert.throws(()=>createWhatsAppWebhook({env:bad}),/^Error: WHATSAPP_CONFIGURATION_INVALID$/)})
}
for(const key of ['WHATSAPP_APP_SECRET','WHATSAPP_VERIFY_TOKEN','WHATSAPP_MESSAGING_ACCOUNT_ID','WHATSAPP_PHONE_NUMBER_ID'])test('required configuration '+key,()=>{const copy={...env};delete copy[key];assert.equal(inspectWhatsAppConfiguration(copy).ok,false)})
test('configuration summary contains no secrets or IDs',()=>{const output=JSON.stringify(inspectWhatsAppConfiguration(env));for(const key of Object.keys(env).filter(k=>k!=='APP_ENV'&&k!=='WHATSAPP_WEBHOOK_MODE'))assert.equal(output.includes(env[key]),false)})
for(const method of ['GET','POST'])test('disabled route '+method,()=>serve(appFor({}),async send=>{assert.equal((await send({method})).status,404)}))
test('GET returns exact challenge without quotes',async()=>{const r=await check({method:'GET',url:challenge()},200);assert.equal(r.text,'000123');assert.match(r.headers.get('content-type'),/^text\/plain/)})
test('wrong verification token rejected without reflection',async()=>{const r=await check({method:'GET',url:challenge('secret_wrong')},403);assert.equal(r.text.includes('secret_wrong'),false)})
for(const url of [WEBHOOK_PATH,challenge()+'&hub.challenge=9',challenge()+'&hub.verify_token=x',challenge().replace('subscribe','unsubscribe'),challenge().replace('000123','%3Cscript%3E'),challenge().replace('000123','9'.repeat(129)),WEBHOOK_PATH+'?x='+'x'.repeat(4100)]) {
 test('GET invalid query '+url.slice(-35),async()=>{const r=await serve(appFor(),send=>send({method:'GET',url}));assert.ok([400,403].includes(r.status))})
}
for(const method of ['HEAD','PUT','DELETE','OPTIONS'])test('method denied '+method,()=>check({method},405))
test('valid signed event returns 503 until durable inbox exists',()=>check({},503,'WHATSAPP_INBOX_NOT_READY'))
test('unsigned request rejected',()=>check({headers:{'X-Hub-Signature-256':''}},401,'WHATSAPP_SIGNATURE_INVALID'))
for(const signature of ['sha1='+'a'.repeat(40),'sha256=abc','sha256='+'g'.repeat(64),'sha256='+'0'.repeat(64)])test('bad signature '+signature.slice(0,12),()=>check({headers:{'X-Hub-Signature-256':signature}},401))
test('raw-byte tampering rejected before JSON parsing',()=>check({body:'{invalid',headers:{'X-Hub-Signature-256':sign('{}')}},401))
test('correctly signed invalid JSON returns sanitized 400',()=>check({body:'{invalid'},400,'WHATSAPP_PAYLOAD_INVALID'))
test('UTF8 malformed bytes are rejected',()=>check({body:Buffer.from([0xff,0xfe])},400))
test('whitespace signed as sent is accepted for validation',()=>check({body:JSON.stringify(payload(),null,2)},503))
test('reformatted body does not reuse old signature',()=>check({body:JSON.stringify(payload(),null,2),headers:{'X-Hub-Signature-256':sign(JSON.stringify(payload()))}},401))
test('oversize request rejected',()=>check({body:'x'.repeat(128*1024+1)},413))
for(const headers of [{'Content-Type':'text/plain'},{'Content-Type':'application/json; charset=utf-16'},{'Content-Encoding':'gzip'}])test('unsupported body representation '+JSON.stringify(headers),()=>check({headers},415))
test('POST query rejected',()=>check({url:WEBHOOK_PATH+'?hub.verify_token=x'},400))
test('duplicate signature headers rejected',()=>serve(appFor(),async(send,server)=>{
 const body=JSON.stringify(payload());const result=await new Promise((resolve,reject)=>{
 const req=httpRequest({host:'127.0.0.1',port:server.address().port,path:WEBHOOK_PATH,method:'POST',headers:['Host','127.0.0.1','Content-Type','application/json','X-Hub-Signature-256',sign(body),'X-Hub-Signature-256',sign(body),'Content-Length',String(Buffer.byteLength(body))]},res=>{res.resume();res.on('end',()=>resolve(res.statusCode))});req.on('error',reject);req.end(body)
 });assert.equal(result,401)
}))
for(const [label,mutate,status] of [
 ['wrong account',p=>p.entry[0].id='999999999',403],
 ['numeric account',p=>p.entry[0].id=111111111,403],
 ['wrong phone',p=>p.entry[0].changes[0].value.metadata.phone_number_id='999999999',403],
 ['mixed batch',p=>p.entry.push({...structuredClone(p.entry[0]),id:'999999999'}),403],
 ['wrong object',p=>p.object='page',400],
 ['empty entry',p=>p.entry=[],400],
 ['empty changes',p=>p.entry[0].changes=[],400],
 ['unsupported field',p=>p.entry[0].changes[0].field='account_update',400],
 ['empty messages',p=>p.entry[0].changes[0].value.messages=[],400],
 ['no event',p=>delete p.entry[0].changes[0].value.messages,400],
 ['numeric timestamp',p=>p.entry[0].changes[0].value.messages[0].timestamp=123,400],
 ['missing message id',p=>delete p.entry[0].changes[0].value.messages[0].id,400],
 ['too many events',p=>p.entry[0].changes[0].value.messages=Array.from({length:101},message),400],
 ['text not string',p=>p.entry[0].changes[0].value.messages[0].text.body={},400],
])test('payload validation '+label,()=>{const p=payload();mutate(p);return check({body:JSON.stringify(p)},status)})
test('additional provider fields tolerated without reflection',async()=>{const p=payload();p.entry[0].changes[0].value.messages[0].internal_1p_only_data={secret:'PRIVATE_SENTINEL'};const r=await check({body:JSON.stringify(p)},503);assert.equal(r.text.includes('PRIVATE_SENTINEL'),false);assert.equal(r.text.includes('Synthetic'),false)})
for(const status of ['sent','delivered','read','failed'])test('status envelope '+status,()=>{const p=payload(),v=p.entry[0].changes[0].value;delete v.messages;v.statuses=[{id:'wamid.synthetic',recipient_id:'test-recipient',timestamp:'1796575743',status}];assert.deepEqual(inspectEnvelope(p,ids),{ok:true,messages:0,statuses:1});return check({body:JSON.stringify(p)},503)})
test('signature helper rejects parsed object',()=>assert.equal(verifySignature({},sign('{}'),env.WHATSAPP_APP_SECRET),false))
for(const url of ['/api/webhooks/whatsapp/','/api/webhooks/whatsapp/other','/api/webhooks/whatsapp-evil','/API/webhooks/whatsapp','/api/webhooks/%77hatsapp','/api/auth/workspaces'])test('exact routing does not consume '+url,()=>serve(appFor(),async send=>{assert.equal((await send({method:'GET',url})).status,418)}))
const stagingEnv={APP_ENV:'staging',NODE_ENV:'production',DATABASE_URL:'postgresql://test:fake@dpg-example/zrihtan_staging',STAGING_APP_ORIGIN:'https://staging.zrihtan.com',CLERK_SECRET_KEY:'sk_test_fake',CLERK_PUBLISHABLE_KEY:'pk_test_fake',VITE_CLERK_PUBLISHABLE_KEY:'pk_test_fake',STAGING_ALLOWED_CLERK_USER_IDS:'user_Test'}
test('staging composition permits only exact webhook ahead of Clerk gate',()=>{
 let authCalls=0;const app=express();app.use(createWhatsAppWebhook({env}));app.use(createStagingBoundary({env:stagingEnv,getAuth:()=>null,authenticate:()=>{authCalls++},health:async()=>true}));app.use((q,s)=>s.status(500).end('unexpected'));
 return serve(app,async send=>{
  assert.equal((await send({method:'GET',url:challenge()})).status,200)
  assert.equal((await send()).status,503)
  for(const url of ['/api/auth/workspaces','/api/legal/documents','/api/bookings','/api/webhooks/whatsapp/','/api/webhooks/%77hatsapp'])assert.equal((await send({method:'GET',url})).status,401)
  assert.equal((await send({method:'GET',url:'/healthz'})).status,200);assert.equal(authCalls,0)
 })
})
const cli=fileURLToPath(new URL('../scripts/whatsapp-config-check.js',import.meta.url))
for(const [label,args,vars,status] of [['help',['--help'],{},0],['disabled',['--check-env'],{},0],['valid',['--check-env'],env,0],['invalid',['--check-env'],{...env,WHATSAPP_APP_SECRET:'PRIVATE_SENTINEL'},1],['bad args',['--publish'],{},1]])test('offline CLI '+label,()=>{
 const r=spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:5000,env:{SystemRoot:process.env.SystemRoot??'',DATABASE_URL:'postgresql://INVALID/never_connect',...vars}});assert.equal(r.status,status,r.stderr);assert.equal((r.stdout+r.stderr).includes('PRIVATE_SENTINEL'),false);if(args[0]==='--check-env'){const j=JSON.parse(r.stdout);assert.equal(j.summary.network_requests,0);assert.equal(j.summary.database_writes,0)}
})

test('real createApp mounts webhook before business auth and JSON parser',async()=>{
 const old={};for(const key of Object.keys(env)){old[key]=process.env[key];process.env[key]=env[key]}
 try {
  const {createApp}=await import('../src/createApp.js')
  const app=createApp({authRouteMiddleware:[(q,s)=>s.status(401).end('auth required')],privateRouteMiddleware:[(q,s)=>s.status(401).end('auth required')]})
  await serve(app,async send=>{
   assert.equal((await send({method:'GET',url:challenge()})).status,200)
   assert.equal((await send()).status,503)
   assert.equal((await send({method:'GET',url:'/api/auth/workspaces'})).status,401)
   assert.equal((await send({method:'GET',url:'/api/legal/documents'})).status,401)
  })
 } finally {for(const [key,value] of Object.entries(old)){if(value===undefined)delete process.env[key];else process.env[key]=value}}
})

test('GET tolerates additional parameters while preserving exact challenge', async () => {
  const url = challenge() + '&extra_one=x&extra_two=y&extra_three=z'
  const result = await check({ method: 'GET', url }, 200)
  assert.equal(result.text, '000123')
})

test('GET additional parameters do not bypass token verification', async () => {
  await check({
    method: 'GET',
    url: challenge('wrong_token') + '&extra_one=x'
  }, 403, 'WHATSAPP_VERIFICATION_DENIED')
})

test('GET additional parameters do not allow duplicate required parameters', async () => {
  await check({
    method: 'GET',
    url: challenge() + '&extra_one=x&hub.challenge=123'
  }, 400, 'WHATSAPP_QUERY_INVALID')
})
