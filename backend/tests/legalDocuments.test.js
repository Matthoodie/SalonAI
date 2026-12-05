import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import express from 'express'
import {createDocumentStatus,documentIds} from '../src/legal/documentStatus.js'
import {createDocumentRouter,legalErrorHandler,legalNoStore} from '../src/legal/documentRouter.js'
const manifest=JSON.parse(readFileSync(new URL('../src/legal/documentCatalog.json',import.meta.url)))
for(const lang of ['hr','en'])test(`catalog ${lang}: exactly seven draft summaries, no paths, hashes or content`,()=>{
 const status=createDocumentStatus(manifest)(lang)
 assert.equal(status.acceptance_enabled,false);assert.equal(status.language,lang)
 assert.deepEqual(status.documents.map(d=>d.id),documentIds)
 for(const row of status.documents)assert.deepEqual(Object.keys(row).sort(),['available','id','status','version'])
 assert.ok(status.documents.every(d=>d.status==='draft'&&d.available===false))
})
for(const change of [m=>m.mode='published',m=>m.documents.pop(),m=>m.documents[0].status='approved',m=>m.documents[0].reviewStatus='approved',m=>m.documents[0].effectiveAt='2026-01-01',m=>m.documents[0].language='en',m=>m.documents[0].version='1.0',m=>m.documents[0].id='OTHER'])test('changed catalog fails closed: '+change.toString(),()=>{
 const m=structuredClone(manifest);change(m);assert.throws(()=>createDocumentStatus(m),{code:'LEGAL_CATALOG_UNAVAILABLE'})
})
test('metadata snapshot cannot be altered via caller or response',()=>{
 const m=structuredClone(manifest),status=createDocumentStatus(m);m.documents[0].version='99.0'
 status('hr').documents[0].version='88.0';assert.equal(status('hr').documents[0].version,'0.1')
})
test('unsupported language fails',()=>assert.throws(()=>createDocumentStatus(manifest)('de'),{code:'LEGAL_LANGUAGE_INVALID'}))
async function server(t,{role='owner',listOwn=async()=>[],status=createDocumentStatus(manifest),authenticate}={}){
 const calls=[];const router=createDocumentRouter({status,listOwn:async(...a)=>{calls.push(a);return listOwn(...a)},
 authenticate:authenticate??((req,res,next)=>{if(req.get('Authorization')!=='Bearer test')return res.status(401).json({error:{code:'UNAUTHENTICATED'}});req.currentUser={id:'5'};next()}),
 resolveSalon:(req,res,next)=>{req.currentSalon={id:req.get('x-salon-id')};req.currentMembership={role};next()}})
 const app=express();app.use('/api/legal',legalNoStore,router,legalErrorHandler)
 const http=app.listen(0,'127.0.0.1');await new Promise(r=>http.once('listening',r));t.after(()=>new Promise(r=>{http.close(r);http.closeAllConnections()}))
 return {calls,request:(path,opts={})=>fetch(`http://127.0.0.1:${http.address().port}/api/legal${path}`,{...opts,headers:{Authorization:'Bearer test',...opts.headers}})}
}
const body=async res=>({status:res.status,data:await res.json()})
test('unauthenticated requests are denied with no-store',async t=>{const s=await server(t);const r=await s.request('/documents',{headers:{Authorization:''}});assert.equal(r.status,401);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(s.calls.length,0)})
test('documents work without salon and never read receipts',async t=>{const s=await server(t);const r=await s.request('/documents?language=en');assert.equal(r.status,200);assert.equal((await r.json()).language,'en');assert.equal(s.calls.length,0)})
for(const query of ['?language=de','?language=hr&language=en','?actor_user_id=6','?salon_id=9'])test('invalid document query '+query,async t=>{const s=await server(t);assert.equal((await s.request('/documents'+query)).status,400)})
test('POST rejects even malformed JSON, without reading database',async t=>{const s=await server(t);const r=await s.request('/receipts',{method:'POST',headers:{'Content-Type':'application/json'},body:'{broken'});assert.deepEqual(await body(r),{status:409,data:{error:{code:'LEGAL_ACCEPTANCE_DISABLED'}}});assert.equal(s.calls.length,0)})
test('POST remains authenticated',async t=>{const s=await server(t);assert.equal((await s.request('/receipts',{method:'POST',headers:{Authorization:''}})).status,401)})
test('owner receipts use server identity and selected salon, strip private fields',async t=>{
 const s=await server(t,{listOwn:async()=>[{document_id:'DPA',version:'1.0',language:'hr',accepted_at:'2026-01-01T00:00:00Z',actor_user_id:'5',request_id:'secret',content_sha256:'secret'}]})
 const r=await s.request('/receipts',{headers:{'x-salon-id':'8'}});assert.equal(r.status,200);assert.deepEqual(s.calls,[['5','8']]);assert.deepEqual(await r.json(),{receipts:[{document_id:'DPA',version:'1.0',language:'hr',accepted_at:'2026-01-01T00:00:00Z'}],limit:100})
})
for(const role of ['admin','employee'])test(role+' cannot read owner receipts',async t=>{const s=await server(t,{role});assert.equal((await s.request('/receipts',{headers:{'x-salon-id':'8'}})).status,403);assert.equal(s.calls.length,0)})
test('missing salon does not fall back',async t=>{const s=await server(t);assert.equal((await s.request('/receipts')).status,400);assert.equal(s.calls.length,0)})
test('query identity rejected',async t=>{const s=await server(t);assert.equal((await s.request('/receipts?actor_user_id=9',{headers:{'x-salon-id':'8'}})).status,400);assert.equal(s.calls.length,0)})
test('revoked owner in database is denied',async t=>{const s=await server(t,{listOwn:async()=>{throw Object.assign(Error('private'),{code:'LEGAL_ACCEPTANCE_FORBIDDEN',statusCode:403})}});assert.deepEqual(await body(await s.request('/receipts',{headers:{'x-salon-id':'8'}})),{status:403,data:{error:{code:'LEGAL_ACCEPTANCE_FORBIDDEN'}}})})
test('database error messages are sanitized',async t=>{const s=await server(t,{listOwn:async()=>{throw Error('postgres://password@host')}});assert.deepEqual(await body(await s.request('/receipts',{headers:{'x-salon-id':'8'}})),{status:500,data:{error:{code:'LEGAL_REQUEST_FAILED'}}})})
test('unknown legal path cannot fall through to another route',async t=>{const s=await server(t);assert.equal((await s.request('/documents/PRIVACY.hr.md')).status,404)})
test('invalid catalog response has controlled error and no-store',async t=>{const s=await server(t,{status:()=>{throw Object.assign(Error('private path'),{code:'LEGAL_CATALOG_UNAVAILABLE',statusCode:503})}});const r=await s.request('/documents');assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(r.status,503)})

test('createApp mounts legal router before JSON parser and preserves auth middleware',async t=>{
 const {createApp}=await import('../src/createApp.js')
 let checked=0
 const router=createDocumentRouter({authenticate:(req,res,next)=>{assert.equal(req.authBoundary,true);req.currentUser={id:'5'};next()},resolveSalon:(req,res,next)=>next(),status:createDocumentStatus(manifest),listOwn:async()=>{throw Error('must not read')}})
 const app=createApp({legalRouter:router,authRouteMiddleware:[(req,res,next)=>{checked++;req.authBoundary=true;next()}]})
 const http=app.listen(0,'127.0.0.1');await new Promise(r=>http.once('listening',r));t.after(()=>new Promise(r=>{http.close(r);http.closeAllConnections()}))
 const base=`http://127.0.0.1:${http.address().port}/api/legal`
 assert.equal((await fetch(base+'/documents')).status,200)
 const response=await fetch(base+'/receipts',{method:'POST',headers:{'Content-Type':'application/json'},body:'{broken'})
 assert.equal(response.status,409);assert.match(response.headers.get('cache-control'),/no-store/);assert.equal(checked,2)
})
