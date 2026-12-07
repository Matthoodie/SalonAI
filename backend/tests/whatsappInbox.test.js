import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import express from 'express'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createWhatsAppWebhook } from '../src/whatsapp/webhook.js'
import { inboxRecords, createWhatsAppInbox } from '../src/whatsapp/inboxRepository.js'
import { inspectWhatsAppConfiguration } from '../src/whatsapp/configuration.js'
import { config,env,payload,message,status } from './helpers/whatsappInboxFixtures.js'

async function request({persist,configEnv=env,body=JSON.stringify(payload()),signature}={}) {
 const app=express();app.use(createWhatsAppWebhook({env:configEnv,persist}))
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s))})
 try {
  const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/webhooks/whatsapp',{method:'POST',headers:{'Content-Type':'application/json','X-Hub-Signature-256':signature??'sha256='+createHmac('sha256',env.WHATSAPP_APP_SECRET).update(body).digest('hex')},body})
  return {status:r.status,body:await r.text()}
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
}
test('receive-only requires all verification settings and does not enable sending',()=>{const r=inspectWhatsAppConfiguration(env);assert.equal(r.ok,true);assert.equal(r.summary.durable_receiving_enabled,true);assert.equal(r.summary.sending_enabled,false);assert.equal(inspectWhatsAppConfiguration({...env,APP_ENV:'production'}).ok,false)})
test('HTTP 200 only after persistence resolves durably',async()=>{let complete=false;const r=await request({persist:async()=>{await new Promise(r=>setTimeout(r,15));complete=true;return {durable:true}}});assert.equal(complete,true);assert.equal(r.status,200);assert.deepEqual(JSON.parse(r.body),{received:true})})
for(const value of [undefined,{},false,{durable:false}])test('no durable confirmation returns 503 '+JSON.stringify(value),async()=>{assert.equal((await request({persist:async()=>value})).status,503)})
test('persistence exception returns sanitized 503',async()=>{const r=await request({persist:async()=>{throw Error('postgres://secret private body')}});assert.equal(r.status,503);assert.equal(r.body,'{"error":{"code":"WHATSAPP_INBOX_UNAVAILABLE"}}')})
test('bad signature never calls database',async()=>{let calls=0;assert.equal((await request({signature:'sha256='+'0'.repeat(64),persist:async()=>calls++})).status,401);assert.equal(calls,0)})
test('foreign resource never calls database',async()=>{let calls=0;const p=payload();p.entry[0].id='999999999';assert.equal((await request({body:JSON.stringify(p),persist:async()=>calls++})).status,403);assert.equal(calls,0)})
test('verify-only never calls database and remains 503',async()=>{let calls=0;assert.equal((await request({configEnv:{...env,WHATSAPP_WEBHOOK_MODE:'verify-only'},persist:async()=>calls++})).status,503);assert.equal(calls,0)})
test('disabled never calls database',async()=>{let calls=0;assert.equal((await request({configEnv:{},persist:async()=>calls++})).status,404);assert.equal(calls,0)})
test('canonical object order produces same content hash',()=>{const a=message(),b=Object.fromEntries(Object.entries(a).reverse());assert.deepEqual(inboxRecords(payload([a]),config),inboxRecords(payload([b]),config))})
test('duplicate in same batch collapses',()=>assert.equal(inboxRecords(payload([message(),message()]),config).length,1))
test('same key changed content within batch rejected',()=>{const b=message();b.text.body='changed';assert.throws(()=>inboxRecords(payload([message(),b]),config),{code:'WHATSAPP_INBOX_CONFLICT'})})
test('status transitions and timestamps remain distinct',()=>assert.equal(inboxRecords(payload([status('sent'),status('delivered'),status('read'),status('delivered','1796575750')],config,'statuses'),config).length,4))
test('provider contacts and internal envelope metadata are not persisted',()=>{const p=payload();p.entry[0].changes[0].value.messages[0].internal_1p_only_data={secret:'PRIVATE'};p.entry[0].changes[0].value.contacts=[{profile:{name:'PRIVATE'}}];p.entry[0].changes[0].value.internal_1p_only_data={secret:'PRIVATE'};assert.doesNotMatch(JSON.stringify(inboxRecords(p,config)),/PRIVATE|contacts|internal_1p/)})
test('media references are retained without download',()=>{const item={...message(),type:'image',image:{id:'synthetic-media',mime_type:'image/png'}};delete item.text;assert.equal(JSON.parse(inboxRecords(payload([item]),config)[0].payload).image.id,'synthetic-media')})
test('oversize repository payload rejected before connection',async()=>{let calls=0;const p=payload();p.extra='x'.repeat(128*1024);await assert.rejects(createWhatsAppInbox({pool:{connect:async()=>calls++}})(p,config),{code:'WHATSAPP_PAYLOAD_INVALID'});assert.equal(calls,0)})
test('connection failures are sanitized',async()=>{await assert.rejects(createWhatsAppInbox({pool:{connect:async()=>{throw Error('secret')}}})(payload(),config),{code:'WHATSAPP_INBOX_UNAVAILABLE'})})
test('commit failure never returns durable success',async()=>{let rolled=false,released=false;const db={query:async(sql)=>{if(sql.startsWith('SELECT id,'))return {rows:[{id:1,salon_id:1}]};if(sql.startsWith('INSERT'))return {rowCount:1};if(sql==='COMMIT')throw Error('lost connection secret');if(sql==='ROLLBACK')rolled=true;return {rows:[]}},release:()=>released=true};await assert.rejects(createWhatsAppInbox({pool:{connect:async()=>db}})(payload(),config),{code:'WHATSAPP_INBOX_UNAVAILABLE'});assert.equal(rolled,true);assert.equal(released,true)})
const script=fileURLToPath(new URL('../scripts/whatsapp-inbox-migrate.js',import.meta.url))
test('migration help requires no database',()=>{const r=spawnSync(process.execPath,[script,'--help'],{encoding:'utf8',env:{...process.env,DATABASE_URL:''}});assert.equal(r.status,0,r.stderr)})
for(const [args,url] of [[['--test','--apply','--database','salonai_dev'],'postgres://secret@localhost/salonai_dev'],[['--dev','--apply','--database','salonai_dev'],'postgres://secret@remote.invalid/salonai_dev'],[['--test','--apply','--database','wrong'],'postgres://secret@localhost/salonai_test'],[['--apply'],'']])test('migration rejects unsafe arguments '+JSON.stringify(args)+' '+url.includes('remote'),()=>{const r=spawnSync(process.execPath,[script,...args],{encoding:'utf8',env:{...process.env,DATABASE_URL:url}});assert.equal(r.status,1);assert.doesNotMatch(r.stderr,/secret|remote.invalid/)})

test('repository requires explicit valid resource configuration',()=>{for(const cfg of [undefined,{}, {accountId:123456,phoneId:'222222222'}])assert.throws(()=>inboxRecords(payload(),cfg),{code:'WHATSAPP_RESOURCE_DENIED'})})
