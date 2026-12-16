import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {classifyInboxEvent,processOneInboxEvent} from '../src/whatsapp/processingService.js'
import {processingOptions,runProcessingCommand} from '../src/whatsapp/processingCommand.js'
const args=['--dev','--database','salonai_dev','--salon','1','--event','1','--check']
const env={DATABASE_URL:'postgres://localhost/salonai_dev',WHATSAPP_MESSAGING_ACCOUNT_ID:'111111111',WHATSAPP_PHONE_NUMBER_ID:'222222222'}
test('processing: check allowed with default disabled mode',()=>assert.equal(processingOptions(args,env).write,false))
test('processing: manual activation required before pool creation',async()=>{
 let opened=false;const result=await runProcessingCommand([...args.slice(0,-1),'--process-one'],env,()=>{opened=true})
 assert.equal(result.exitCode,1);assert.equal(result.report.error,'WA_PROCESS_DISABLED');assert.equal(opened,false)
})
test('processing: explicit manual single event accepted',()=>assert.equal(processingOptions([...args.slice(0,-1),'--process-one'],{...env,WHATSAPP_PROCESSING_MODE:'manual'}).write,true))
for(const event of ['0','-1','1 OR TRUE','01','9223372036854775808'])test('processing: invalid event '+event,()=>{const a=[...args];a[6]=event;assert.throws(()=>processingOptions(a,env))})
for(const key of ['WHATSAPP_MESSAGING_ACCOUNT_ID','WHATSAPP_PHONE_NUMBER_ID'])test('processing: missing scope '+key,()=>assert.throws(()=>processingOptions(args,{...env,[key]:''})))
test('processing: unknown flags and modes refused',()=>{
 assert.throws(()=>processingOptions([...args,'--all'],env))
 assert.throws(()=>processingOptions(args,{...env,WHATSAPP_PROCESSING_MODE:'auto'}))
})
test('processing: text ready is not booking or reply',()=>assert.equal(classifyInboxEvent({kind:'message',payload:{type:'text',text:{body:'reserve tomorrow'}}}),'text_ready'))
test('processing: status recorded',()=>assert.equal(classifyInboxEvent({kind:'status',payload:{status:'delivered'}}),'status_recorded'))
for(const source of [null,{}, {kind:'message',payload:{type:'image'}},{kind:'message',payload:{type:'text',text:{body:1}}}])test('processing: unsupported input needs review '+JSON.stringify(source),()=>assert.equal(classifyInboxEvent(source),'manual_review'))
test('processing: service strips token and source from output',async()=>{
 const repository={claim:async()=>({claimed:true,token:'SECRET',source:{kind:'message',payload:{type:'text',text:{body:'PRIVATE'}}}}),finish:async(s,t,outcome)=>{assert.equal(t,'SECRET');return {state:'done',outcome}}}
 const r=await processOneInboxEvent(repository,{})
 assert.equal(r.job.outcome,'text_ready');assert.equal(JSON.stringify(r).includes('SECRET'),false);assert.equal(JSON.stringify(r).includes('PRIVATE'),false)
})
test('processing: classifier failure requests retry without leaking error',async()=>{
 const repository={claim:async()=>({claimed:true,token:'secret',source:{}}),finish:async(s,t,outcome)=>{assert.equal(outcome,null);return {state:'retry'}}}
 const r=await processOneInboxEvent(repository,{},()=>{throw Error('PRIVATE')});assert.equal(r.job.state,'retry')
})
test('processing: invalid classifier outcome fails safely',async()=>{
 const repository={claim:async()=>({claimed:true,token:'secret',source:{}}),finish:async(s,t,outcome)=>{assert.equal(outcome,null);return {state:'retry'}}}
 await processOneInboxEvent(repository,{},()=> 'arbitrary')
})
test('processing: busy job never invokes classifier or finish',async()=>{
 const r=await processOneInboxEvent({claim:async()=>({claimed:false,reason:'busy',job:{state:'processing'}}),finish:()=>assert.fail()}, {},()=>assert.fail())
 assert.equal(r.reason,'busy')
})
test('processing: DB identity checked before processing',async()=>{
 let ended=false
 const r=await runProcessingCommand(args,env,async()=>({query:async()=>({rows:[{name:'wrong'}]}),end:async()=>{ended=true}}))
 assert.equal(r.exitCode,1);assert.equal(r.report.error,'WA_PROCESS_IDENTITY');assert.equal(ended,true)
})
test('processing: database errors sanitized',async()=>{
 const r=await runProcessingCommand(args,env,async()=>{throw Error('TOKEN_CONNECTION_STRING')})
 assert.equal(r.report.error,'WA_PROCESS_FAILED');assert.equal(JSON.stringify(r).includes('TOKEN'),false)
})
test('processing: help needs no environment or database',()=>{
 const p=fileURLToPath(new URL('../scripts/whatsapp-process-one.js',import.meta.url))
 assert.match(execFileSync(process.execPath,[p,'--help'],{encoding:'utf8'}),/Default processing mode: disabled/)
})
for(const item of [
 {args:['--test','--apply','--database','salonai_dev'],env:{DATABASE_URL:'postgres://localhost/salonai_dev'}},
 {args:['--dev','--apply','--database','salonai_dev'],env:{DATABASE_URL:'postgres://remote/salonai_dev'}},
 {args:['--dev','--apply','--database','salonai_dev'],env:{DATABASE_URL:'postgres://localhost/salonai_dev',APP_ENV:'staging'}},
 {args:['--dev','--apply','--database','salonai_dev'],env:{DATABASE_URL:'postgres://localhost/salonai_dev',APP_ENV:'production'}},
 {args:['--apply'],env:{}},
])test('processing migration: refuses invalid target '+JSON.stringify(item),()=>{
 const p=fileURLToPath(new URL('../scripts/whatsapp-processing-migrate.js',import.meta.url))
 assert.throws(()=>execFileSync(process.execPath,[p,...item.args],{encoding:'utf8',env:{...process.env,...item.env},stdio:'pipe'}))
})
