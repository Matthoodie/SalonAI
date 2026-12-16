import test from 'node:test'
import assert from 'node:assert/strict'
import {workerOptions,runWorker} from '../src/whatsapp/processingWorker.js'
const env={APP_ENV:'staging',DATABASE_URL:'postgres://localhost/zrihtan_staging',
 WHATSAPP_PHONE_NUMBER_ID:'222222222',WHATSAPP_MESSAGING_ACCOUNT_ID:'111111111'}
const args=['--staging','--database','zrihtan_staging','--salon','1','--run','--limit','1']
const enabled={...env,WHATSAPP_PROCESSING_MODE:'batch'}
test('worker: check without activation',()=>assert.equal(workerOptions(args.map(x=>x==='--run'?'--check':x),env).run,false))
test('worker: default single cycle',()=>assert.equal(workerOptions(args,enabled).cycles,1))
test('worker: maximum bounded cycles',()=>assert.equal(workerOptions([...args,'--cycles','20'],enabled).cycles,20))
for(const [name,a,e] of [
 ['disabled',args,env],['manual',args,{...env,WHATSAPP_PROCESSING_MODE:'manual'}],
 ['wrong environment',args,{...enabled,APP_ENV:'production'}],
 ['missing phone',args,{...enabled,WHATSAPP_PHONE_NUMBER_ID:''}],
 ['wrong database',args,{...enabled,DATABASE_URL:'postgres://localhost/salonai_dev'}],
 ['zero limit',[...args.slice(0,-1),'0'],enabled],['high limit',[...args.slice(0,-1),'11'],enabled],
 ['invalid cycles',[...args,'--cycles','21'],enabled],['unknown flag',[...args,'--all'],enabled],
 ['invalid salon',args.map((x,i)=>i===4?'0':x),enabled]
])test('worker refuses before opening pool: '+name,async()=>{
 let opened=false
 const r=await runWorker(a,e,async()=>{opened=true})
 assert.equal(r.ok,false);assert.equal(opened,false);assert.equal(r.database_writes_possible,false)
})
test('worker: sanitizes connection failure',async()=>{
 const r=await runWorker(args,enabled,async()=>{throw Error('SECRET')})
 assert.equal(r.error,'WORKER_FAILED');assert.ok(!JSON.stringify(r).includes('SECRET'))
})
