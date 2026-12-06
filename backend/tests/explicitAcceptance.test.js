import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import {randomUUID} from 'node:crypto'
import {explicitBody,createExplicitAcceptanceService} from '../src/legal/explicitAcceptanceService.js'
import {createDocumentRouter} from '../src/legal/documentRouter.js'
const valid=()=>({document_id:'TERMS',version:'1.0',language:'hr',content_sha256:'a'.repeat(64),accepted:true,request_id:randomUUID()})
test('valid exact body accepted',()=>assert.equal(explicitBody(valid()).accepted,true))
for(const change of [b=>b.accepted=false,b=>b.accepted='true',b=>b.actor_user_id=1,b=>b.salon_id=1,b=>delete b.content_sha256,b=>b.content_sha256='bad',b=>b.document_id='PRIVACY',b=>b.request_id='abc',b=>b.language='de',b=>b.version='01.0'])test('reject invalid body '+change.toString(),()=>{const b=valid();change(b);assert.throws(()=>explicitBody(b))})
test('disabled service never connects',async()=>{const service=createExplicitAcceptanceService({dbPool:{connect(){throw Error('must not connect')}}});assert.deepEqual(await service.eligibility(1,1,{}),{enabled:false});await assert.rejects(service.accept(1,1,valid()),{code:'LEGAL_ACCEPTANCE_DISABLED'})})
async function server(t,{role='owner',explicit,authenticated=true}={}){
 const calls=[];const service=explicit??{eligibility:async()=>({enabled:true}),accept:async(...a)=>{calls.push(a);return {receipt:{},replayed:false}}}
 const app=express();app.use('/api/legal',createDocumentRouter({status:()=>({}),listOwn:async()=>[],explicit:service,authenticate:(req,res,next)=>{if(!authenticated)return res.status(401).end();req.currentUser={id:'7'};next()},resolveSalon:(req,res,next)=>{req.currentSalon={id:req.get('x-salon-id')};req.currentMembership={role};next()}}))
 const http=app.listen(0,'127.0.0.1');await new Promise(r=>http.once('listening',r));t.after(()=>new Promise(r=>{http.close(r);http.closeAllConnections()}))
 return {calls,request:(path='/receipts',options={})=>fetch(`http://127.0.0.1:${http.address().port}/api/legal${path}`,{method:'POST',body:JSON.stringify(valid()),...options,headers:{Authorization:'Bearer fixture','Content-Type':'application/json','x-salon-id':'1',...options.headers}})}
}
test('route uses authenticated user and resolved salon and no-store',async t=>{const s=await server(t);const r=await s.request();assert.equal(r.status,201);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(s.calls[0][0],'7');assert.equal(s.calls[0][1],'1')})
for(const role of ['admin','employee'])test('route denies '+role,async t=>{const s=await server(t,{role});assert.equal((await s.request()).status,403);assert.equal(s.calls.length,0)})
test('route denies unsigned request',async t=>{const s=await server(t,{authenticated:false});assert.equal((await s.request()).status,401);assert.equal(s.calls.length,0)})
test('route requires bearer transport',async t=>{const s=await server(t);assert.equal((await s.request('/receipts',{headers:{Authorization:''}})).status,401);assert.equal(s.calls.length,0)})
test('route requires explicit salon header',async t=>{const s=await server(t);assert.equal((await s.request('/receipts',{headers:{'x-salon-id':''}})).status,400);assert.equal(s.calls.length,0)})
for(const [title,options,status] of [['malformed JSON',{body:'{'},400],['oversized JSON',{body:JSON.stringify({x:'x'.repeat(5000)})},413],['wrong content type',{headers:{'Content-Type':'text/plain'}},415]])test(title,async t=>{const s=await server(t);const r=await s.request('/receipts',options);assert.equal(r.status,status);assert.equal(s.calls.length,0);assert.doesNotMatch(await r.text(),/SyntaxError|stack|node_modules/)})
test('query injection rejected',async t=>{const s=await server(t);assert.equal((await s.request('/receipts?salon_id=2')).status,400);assert.equal(s.calls.length,0)})
test('replay returns 200',async t=>{const s=await server(t,{explicit:{accept:async()=>({receipt:{},replayed:true})}});assert.equal((await s.request()).status,200)})
test('conflict returns sanitized code',async t=>{const s=await server(t,{explicit:{accept:async()=>{throw Object.assign(Error('secret'),{code:'LEGAL_RELEASE_UNAVAILABLE',statusCode:409})}}});const r=await s.request();assert.equal(r.status,409);assert.deepEqual(await r.json(),{error:{code:'LEGAL_RELEASE_UNAVAILABLE'}})})
