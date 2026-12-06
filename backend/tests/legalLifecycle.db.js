import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import express from 'express'
import {withLegalFixture} from './helpers/legalAcceptanceCases.js'
import {releaseBundle} from './helpers/legalReleaseFixtures.js'
import {up} from '../migrations/1796428800000_expand-legal-document-releases.js'
import {createDocumentRouter} from '../src/legal/documentRouter.js'
import {createDocumentStatus,documentIds} from '../src/legal/documentStatus.js'
import {createReleaseReader,publishReviewedBundle} from '../src/legal/releaseService.js'
import {createLegalAcceptanceService} from '../src/legal/acceptanceService.js'
import {createExplicitAcceptanceService} from '../src/legal/explicitAcceptanceService.js'
import {contentHash} from '../src/legal/releaseValidation.js'

// Synthetic identity adapter only. Real Clerk authentication remains covered by its own tests and staging checks.
const url=new URL(process.env.DATABASE_URL||'invalid:'),dbName=decodeURIComponent(url.pathname.slice(1))
if(!['postgres:','postgresql:'].includes(url.protocol)||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||url.search||url.hash||!(dbName==='salonai_regression'||/(^|[_-])test([_-]|$)/i.test(dbName)))throw Error('LOCAL_TEST_DATABASE_REQUIRED')
const {default:pg}=await import('pg')
const pool=new pg.Pool({connectionString:url.toString(),max:8,connectionTimeoutMillis:5000,statement_timeout:15000})
after(()=>pool.end())
assert.equal((await pool.query('SELECT current_database() name')).rows[0].name,dbName)
const status=createDocumentStatus(JSON.parse(readFileSync(new URL('../src/legal/documentCatalog.json',import.meta.url))))
async function scenario(run,{enabled=true}={}){
 await withLegalFixture(pool,async f=>{
  await up({sql:s=>f.db.query(s)})
  const reader=createReleaseReader({db:f.db,status})
  const history=createLegalAcceptanceService({dbPool:f.pool,catalog:{requireAcceptableDocument(){throw Error('unused')}}})
  const explicit=enabled?createExplicitAcceptanceService({dbPool:f.pool,enabled:true}):null
  const app=express()
  app.use('/api/legal',createDocumentRouter({status:reader.documents,readDocument:reader.read,listOwn:history.listOwn,explicit,
   authenticate:(req,res,next)=>{const uid={'Bearer fixture-owner':'1','Bearer fixture-admin':'2','Bearer fixture-employee':'3','Bearer fixture-other-owner':'6'}[req.get('Authorization')];if(!uid)return res.status(401).json({error:{code:'UNAUTHENTICATED'}});req.currentUser={id:uid};next()},
   resolveSalon:async(req,res,next)=>{try{const sid=req.get('x-salon-id');const membership=(await f.db.query('SELECT role,active FROM salon_memberships WHERE user_id=$1 AND salon_id=$2',[req.currentUser.id,sid])).rows[0];if(!membership?.active)return res.status(403).json({error:{code:'LEGAL_ACCEPTANCE_FORBIDDEN'}});req.currentSalon={id:sid};req.currentMembership=membership;next()}catch(e){next(e)}}
  }))
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r))
  const base=`http://127.0.0.1:${server.address().port}/api/legal`
  const request=async(path,{body,actor='owner',salon='1',method=body?'POST':'GET'}={})=>{
   const response=await fetch(base+path,{method,headers:{Authorization:actor?'Bearer fixture-'+actor:'','x-salon-id':salon,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})})
   assert.match(response.headers.get('cache-control'),/no-store/)
   return {status:response.status,body:await response.json()}
  }
  const publish=async(options={})=>{const source=JSON.stringify(releaseBundle(options));return publishReviewedBundle(f.pool,source,contentHash(source))}
  const read=async(id='TERMS',version='1.0',language='hr')=>{const r=await request(`/documents/${id}/${version}?language=${language}`);assert.equal(r.status,200);return r.body}
  const acceptance=(d,more={})=>({document_id:d.id,version:d.version,language:d.language,content_sha256:d.content_sha256,accepted:true,request_id:randomUUID(),...more})
  try{await run({...f,request,publish,read,acceptance})}finally{await new Promise(r=>{server.close(r);server.closeAllConnections()})}
 })
}

test('lifecycle: disabled deployment returns drafts and never creates acceptance',()=>scenario(async f=>{
 for(const language of ['hr','en']){const r=await f.request('/documents?language='+language);assert.equal(r.status,200);assert.equal(r.body.documents.length,7);assert.ok(r.body.documents.every(d=>!d.available))}
 assert.equal((await f.request('/receipts',{body:{accepted:true}})).status,409)
 assert.deepEqual((await f.request('/acceptance-status')).body,{enabled:false});assert.equal(await f.count(),0)
},{enabled:false}))
test('lifecycle: approved bundle -> list -> exact HR/EN content, without implicit acceptance',()=>scenario(async f=>{
 assert.equal((await f.publish({ids:documentIds})).inserted_count,14)
 for(const language of ['hr','en']){const list=await f.request('/documents?language='+language);assert.ok(list.body.documents.every(d=>d.available));for(const id of documentIds){const d=await f.read(id,'1.0',language);assert.equal(contentHash(d.content_text),d.content_sha256);assert.equal(d.is_current,true)}}
 assert.equal(await f.count(),0)
}))
test('lifecycle: read -> eligibility -> explicit accept -> own history',()=>scenario(async f=>{
 await f.publish();const d=await f.read();const eligible=await f.request('/acceptance-status?document_id=TERMS&version=1.0&language=hr');assert.equal(eligible.body.enabled,true);assert.equal(eligible.body.already_accepted,false)
 const result=await f.request('/receipts',{body:f.acceptance(d)});assert.equal(result.status,201);assert.equal(result.body.receipt.content_sha256,d.content_sha256)
 const history=await f.request('/receipts');assert.equal(history.body.receipts.length,1);assert.equal(history.body.receipts[0].accepted_at,result.body.receipt.accepted_at)
 assert.equal((await f.request('/acceptance-status?document_id=TERMS&version=1.0&language=hr')).body.already_accepted,true)
}))
test('lifecycle: TERMS and DPA produce separate receipts',()=>scenario(async f=>{
 await f.publish({ids:['TERMS','DPA']});for(const id of ['TERMS','DPA'])assert.equal((await f.request('/receipts',{body:f.acceptance(await f.read(id))})).status,201);assert.equal(await f.count(),2)
}))
for(const [title,change,status] of [
 ['unchecked',b=>b.accepted=false,400],['wrong content hash',b=>b.content_sha256='0'.repeat(64),409],
 ['client supplied actor',b=>b.actor_user_id=99,400],['client supplied salon',b=>b.salon_id=2,400]
])test('lifecycle: reject '+title,()=>scenario(async f=>{await f.publish();const b=f.acceptance(await f.read());change(b);assert.equal((await f.request('/receipts',{body:b})).status,status);assert.equal(await f.count(),0)}))
for(const actor of ['admin','employee'])test('lifecycle: '+actor+' can read but cannot accept or inspect owner history',()=>scenario(async f=>{
 await f.publish();const d=await f.read();assert.equal((await f.request('/documents/TERMS/1.0?language=hr',{actor})).status,200);assert.equal((await f.request('/receipts',{actor,body:f.acceptance(d)})).status,403);assert.equal((await f.request('/receipts',{actor})).status,403);assert.equal(await f.count(),0)
}))
test('lifecycle: cross-salon access denied and another owner history isolated',()=>scenario(async f=>{
 await f.publish();const b=f.acceptance(await f.read());await f.request('/receipts',{body:b});assert.equal((await f.request('/receipts',{salon:'2'})).status,403);assert.equal((await f.request('/receipts',{actor:'other-owner',salon:'1',body:{...b,request_id:randomUUID()}})).status,403);assert.deepEqual((await f.request('/receipts',{actor:'other-owner',salon:'2'})).body.receipts,[])
}))
test('lifecycle: unauthenticated read/status/accept/history all rejected',()=>scenario(async f=>{
 for(const path of ['/documents','/documents/TERMS/1.0?language=hr','/acceptance-status','/receipts'])assert.equal((await f.request(path,{actor:''})).status,401)
 assert.equal((await f.request('/receipts',{actor:'',body:{accepted:true}})).status,401);assert.equal(await f.count(),0)
}))
test('lifecycle: lost-response retry returns original receipt and timestamp',()=>scenario(async f=>{
 await f.publish();const b=f.acceptance(await f.read());const first=await f.request('/receipts',{body:b});const retry=await f.request('/receipts',{body:b});assert.equal(first.status,201);assert.equal(retry.status,200);assert.equal(retry.body.replayed,true);assert.deepEqual(retry.body.receipt,first.body.receipt);assert.equal(await f.count(),1)
}))
test('lifecycle: concurrent HTTP requests create exactly one receipt',()=>scenario(async f=>{
 await f.publish();const b=f.acceptance(await f.read());const r=await Promise.all([f.request('/receipts',{body:b}),f.request('/receipts',{body:b})]);assert.deepEqual(r.map(x=>x.status).sort(),[200,201]);assert.equal(await f.count(),1)
}))
test('lifecycle: new edition invalidates stale requests, old receipt remains replayable',()=>scenario(async f=>{
 await f.publish();const d=await f.read();const b=f.acceptance(d);await f.request('/receipts',{body:b});await f.publish({version:'2.0',effective:'2022-01-01T00:00:00.000Z'});assert.equal((await f.read()).is_current,false)
 assert.equal((await f.request('/receipts',{body:{...b,request_id:randomUUID()}})).status,409);assert.equal((await f.request('/receipts',{body:b})).status,200)
 const next=await f.read('TERMS','2.0');assert.equal((await f.request('/receipts',{body:f.acceptance(next)})).status,201);assert.equal((await f.request('/receipts')).body.receipts.length,2)
}))
test('lifecycle: acceptance in another language does not overwrite existing receipt',()=>scenario(async f=>{
 await f.publish();await f.request('/receipts',{body:f.acceptance(await f.read())});const en=await f.read('TERMS','1.0','en');assert.equal((await f.request('/acceptance-status?document_id=TERMS&version=1.0&language=en')).body.already_accepted,true);assert.equal((await f.request('/receipts',{body:f.acceptance(en)})).status,409);assert.equal(await f.count(),1)
}))
test('lifecycle: future release is unreadable and cannot be accepted',()=>scenario(async f=>{
 await f.publish({effective:'2999-01-01T00:00:00.000Z'});assert.equal((await f.request('/documents/TERMS/1.0?language=hr')).status,404);assert.equal((await f.request('/acceptance-status?document_id=TERMS&version=1.0&language=hr')).status,409);assert.equal(await f.count(),0)
}))
test('lifecycle: informational documents remain read-only',()=>scenario(async f=>{
 await f.publish({ids:['PRIVACY']});assert.equal((await f.request('/receipts',{body:f.acceptance(await f.read('PRIVACY'))})).status,400);assert.equal(await f.count(),0)
}))
test('lifecycle: disabling write route preserves existing receipts and reading',()=>scenario(async f=>{
 await f.publish();const d=await f.read();assert.equal(d.status,'approved');await createExplicitAcceptanceService({dbPool:f.pool,enabled:true}).accept(1,1,f.acceptance(d));assert.equal((await f.request('/receipts',{body:f.acceptance(d)})).status,409);assert.equal((await f.request('/receipts')).body.receipts.length,1);assert.equal(await f.count(),1)
},{enabled:false}))
