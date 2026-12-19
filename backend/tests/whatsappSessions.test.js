import test from 'node:test'
import assert from 'node:assert/strict'
import {checkScope,watchTestInbox} from '../src/whatsapp/bookingSessions.js'
import {preview} from '../src/whatsapp/bookingLanguage.js'
import {groupCatalog} from '../src/whatsapp/bookingCatalog.js'
const scope={database:'wa_test',salonId:'1',bindingId:'3'}
const env={DATABASE_URL:'postgres://localhost/wa_test'}
for(const patch of [{APP_ENV:'staging'},{APP_ENV:'production'},{RENDER:'true'},
  {DATABASE_URL:'postgres://remote/wa_test'},{WHATSAPP_WEBHOOK_MODE:'receive-only'},{WHATSAPP_DISPATCH_MODE:'pilot'}]){
  test('W4.1 blocked '+JSON.stringify(patch),()=>assert.throws(()=>checkScope(scope,{...env,...patch})))
}
for(const limit of [0,21,1.5])test('W4.1 invalid limit '+limit,()=>assert.throws(()=>checkScope({...scope,limit},env)))
const groups=groupCatalog([{id:'1',name:'Gel',category:'Test',price_cents:1200,default_duration_minutes:30,qualified:true}])
for(const language of ['hr','en'])test('W4.1 JSON restart '+language,async()=>{
  let resume
  const ask=async text=>{
    const f=preview({groups,language,timezone:'Europe/Zagreb',employees:[],durable:true,pilot:{code:'123456'},
      resume,find:async()=>Array.from({length:5},(_,i)=>({employee:'Ana',employeeId:'1',start:Date.now()+3600000*(i+1)}))})
    const r=await f(text)
    resume=r.snapshot&&JSON.parse(JSON.stringify(r.snapshot))
    return r
  }
  await ask('Gel')
  assert.equal(resume.slots.length,3)
  const target=resume.slots[1]
  assert.match((await ask('2')).message,/123456/)
  assert.equal((await ask('DA 111111')).done,false)
  const r=await ask(language==='hr'?'DA 123456':'YES 123456')
  assert.deepEqual(r.confirmation.service.slots,[target])
  assert.equal(resume,undefined)
})
test('W4.1 watch refuses DEV before accessing a connection',async()=>{
  await assert.rejects(watchTestInbox(null,{...scope,database:'salonai_dev'}),/WA_INSPECT/)
})
