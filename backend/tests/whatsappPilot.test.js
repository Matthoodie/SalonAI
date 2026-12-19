import test from 'node:test'
import assert from 'node:assert/strict'
import {pilotScope} from '../src/whatsapp/pilotScope.js'
import {sendPilot} from '../src/whatsapp/bookingPilot.js'
import {preview} from '../src/whatsapp/bookingLanguage.js'
const s={phoneId:'123456789',sender:'12025550173'}
for(const [title,r,state] of [
  ['timeout',null,'unknown'],['empty',{},'unknown'],['bad id',{messages:[{id:'foo'}]},'unknown'],
  ['ambiguous',{messages:[{id:'wamid.test'},{id:'wamid.test2'}]},'unknown'],
  ['accepted',{messages:[{id:'wamid.test'}]},'accepted'],['rejection',{error:{code:10}},'rejected']
])test('W3.5 '+title,async()=>{
  let calls=0
  const result=await sendPilot(async(url,o)=>{
    calls++
    assert.equal(o.redirect,'error')
    assert.equal(JSON.parse(o.body).to,s.sender)
    if(!r)throw Error()
    return {ok:!r.error,status:r.error?403:200,json:async()=>r}
  },s,'fake','test')
  assert.equal(result.state,state)
  assert.equal(calls,1)
})
for(const body of ['','x'.repeat(1501),null])test('W3.5 rejects invalid body '+body?.length,()=>assert.rejects(sendPilot(assert.fail,s,'fake',body)))
for(const APP_ENV of ['production','development','staging','test'])test('W3.5 refuses unarmed '+APP_ENV,()=>assert.throws(()=>pilotScope({APP_ENV})))
const session=()=>preview({groups:[{items:[{name:'Gel',category:'Test',qualified:true,minutes:20,price:2000,id:'1'}]}],
  employees:[],timezone:'Europe/Zagreb',language:'hr',pilot:{code:'123456'},find:async()=>[{employee:'Ana',employeeId:'3',start:Date.now()+3600000}]})
for(const text of ['DA','1','NE','STOP','DA 123457','yes','DA 123456!','da 123456'])test('W3.5 confirmation '+text,async()=>{
  const ask=session()
  await ask('gel')
  assert.match((await ask('1')).message,/DA 123456/)
  assert.equal(Boolean((await ask(text)).confirmation),text==='da 123456')
})
