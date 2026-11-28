import test from 'node:test'
import assert from 'node:assert/strict'
import {createAuthenticatedTransport, bindApiSession} from '../src/api/authenticatedFetch.js'
import {fetchAvailableWorkspaces} from '../src/api/workspaceApi.js'
import {createSalonApiContext} from '../src/api/salonApiContext.js'
import {supportConversationApi} from '../src/api/supportConversationApi.js'
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve}}
const response=()=>new Response('{"data":"ok"}',{headers:{'Content-Type':'application/json'}})

test('requires an active session before any request',async()=>{
 let calls=0;const api=createAuthenticatedTransport({fetchImpl:async()=>{calls++;return response()}})
 await assert.rejects(api.request('/api/auth/workspaces'),{code:'UNAUTHENTICATED'});assert.equal(calls,0)
})
test('fresh token per call; preserves salon/body/content-type and overrides caller Authorization',async()=>{
 let n=0;const inputs=[];const api=createAuthenticatedTransport({fetchImpl:async(p,o)=>{inputs.push([p,o]);return response()}})
 api.bind(async()=>`token-${++n}`)
 const original=new Headers({'X-Salon-Id':'3','Content-Type':'application/json',Authorization:'wrong'})
 await api.request('/api/appointments',{method:'POST',headers:original,body:'{}'})
 await api.request('/api/auth/workspaces')
 assert.equal(inputs[0][1].headers.get('Authorization'),'Bearer token-1')
 assert.equal(inputs[1][1].headers.get('Authorization'),'Bearer token-2')
 assert.equal(inputs[0][1].headers.get('X-Salon-Id'),'3')
 assert.equal(inputs[0][1].headers.get('Content-Type'),'application/json')
 assert.equal(inputs[0][1].body,'{}');assert.equal(original.get('Authorization'),'wrong')
 assert.equal(inputs[0][1].redirect,'error');assert.equal(inputs[0][1].cache,'no-store')
})
for(const token of [null,undefined,'','bad token','bad,token'])test(`missing or malformed token ${String(token)} sends nothing`,async()=>{
 let calls=0;const api=createAuthenticatedTransport({fetchImpl:async()=>{calls++;return response()}});api.bind(async()=>token)
 await assert.rejects(api.request('/api/auth/workspaces'),{code:'UNAUTHENTICATED'});assert.equal(calls,0)
})
test('token provider failure does not leak its error or send a request',async()=>{
 const api=createAuthenticatedTransport({fetchImpl:()=>assert.fail('network called')});api.bind(async()=>{throw Error('SECRET')})
 await assert.rejects(api.request('/api/auth/workspaces'),e=>e.code==='UNAUTHENTICATED'&&!e.message.includes('SECRET'))
})
for(const path of ['https://evil.test/api/x','//evil.test/api/x','/other','/api/../other','/api/\\evil'])test(`rejects non-API destination ${path}`,async()=>{
 const api=createAuthenticatedTransport({fetchImpl:()=>assert.fail('network called')});api.bind(()=>assert.fail('token read'))
 await assert.rejects(api.request(path),TypeError)
})
test('abort while awaiting token prevents request',async()=>{
 const token=deferred(),signal=new AbortController();const api=createAuthenticatedTransport({fetchImpl:()=>assert.fail('network called')})
 api.bind(()=>token.promise);const pending=api.request('/api/x',{signal:signal.signal});signal.abort();token.resolve('old')
 await assert.rejects(pending,{name:'AbortError'})
})
test('logout while token pending prevents request',async()=>{
 const token=deferred();const api=createAuthenticatedTransport({fetchImpl:()=>assert.fail('network called')})
 const release=api.bind(()=>token.promise);const pending=api.request('/api/x');release();token.resolve('old')
 await assert.rejects(pending,{name:'AbortError'})
})
test('switch session discards old token; old cleanup cannot clear new session',async()=>{
 const token=deferred(),seen=[];const api=createAuthenticatedTransport({fetchImpl:async(p,o)=>{seen.push(o.headers.get('Authorization'));return response()}})
 const releaseOld=api.bind(()=>token.promise);const pending=api.request('/api/x');api.bind(async()=>'new');releaseOld();token.resolve('old')
 await assert.rejects(pending,{name:'AbortError'});await api.request('/api/x');assert.deepEqual(seen,['Bearer new'])
})
test('logout aborts request and discards late response even if fetch ignores signal',async()=>{
 const network=deferred();let signal;const api=createAuthenticatedTransport({fetchImpl:async(p,o)=>{signal=o.signal;return network.promise}})
 const release=api.bind(async()=>'token');const pending=api.request('/api/x');await new Promise(setImmediate);release();assert.equal(signal.aborted,true);network.resolve(response())
 await assert.rejects(pending,{name:'AbortError'})
})
test('logout during response body consumption discards body',async()=>{
 const bytes=deferred();const api=createAuthenticatedTransport({fetchImpl:async()=>({arrayBuffer:()=>bytes.promise})})
 const release=api.bind(async()=>'token');const pending=api.request('/api/x');await new Promise(setImmediate);release();bytes.resolve(new Uint8Array())
 await assert.rejects(pending,{name:'AbortError'})
})
test('logout after response before JSON consumption rejects stale result',async()=>{
 const api=createAuthenticatedTransport({fetchImpl:async()=>response()});const release=api.bind(async()=>'token');const result=await api.request('/api/x');release()
 await assert.rejects(result.json(),{name:'AbortError'})
})
test('photo bytes and MIME preserved',async()=>{
 const bytes=new Uint8Array([0,1,255,128]);const api=createAuthenticatedTransport({fetchImpl:async()=>new Response(bytes,{headers:{'Content-Type':'image/png'}})})
 api.bind(async()=>'token');const blob=await(await api.request('/api/pets/1/photo')).blob();assert.equal(blob.type,'image/png');assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),bytes)
})
test('FormData does not acquire an incorrect Content-Type',async()=>{
 const form=new FormData();form.set('photo',new Blob(['x']),'x.png')
 const api=createAuthenticatedTransport({fetchImpl:async(p,o)=>{assert.equal(o.body,form);assert.equal(o.headers.has('Content-Type'),false);return response()}})
 api.bind(async()=>'token');await api.request('/api/pets/1/photo',{method:'POST',body:form})
})
for(const status of [401,403,500])test(`HTTP ${status} is returned once without retrying a write`,async()=>{
 let calls=0;const api=createAuthenticatedTransport({fetchImpl:async()=>{calls++;return new Response('{"error":{"code":"DENIED"}}',{status})}})
 api.bind(async()=>'token');const r=await api.request('/api/x',{method:'POST',body:'{}'});assert.equal(r.status,status);assert.equal(r.ok,false);assert.equal((await r.json()).error.code,'DENIED');assert.equal(calls,1)
})
test('workspace, salon and operator API singletons use authenticated transport',async()=>{
 const original=globalThis.fetch,seen=[];const release=bindApiSession(async()=>'integration-token')
 globalThis.fetch=async(path,options)=>{
  seen.push([path,options.headers.get('Authorization'),options.headers.get('X-Salon-Id')])
  if(path==='/api/auth/workspaces')return new Response(JSON.stringify({data:{authenticated:true,user:{id:1,active:true},workspaces:[]}}))
  if(path==='/api/support/operations/access')return new Response('{"data":{"allowed":true}}')
  return response()
 }
 try{
  assert.deepEqual((await fetchAvailableWorkspaces()).workspaces,[])
  const salon=createSalonApiContext();salon.setSalon(5);await salon.request('/api/services')
  assert.equal(await supportConversationApi.access(),true)
  assert.deepEqual(seen,[['/api/auth/workspaces','Bearer integration-token',null],['/api/services','Bearer integration-token','5'],['/api/support/operations/access','Bearer integration-token',null]])
 }finally{release();globalThis.fetch=original}
})
