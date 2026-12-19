import test from 'node:test'
import assert from 'node:assert/strict'
import {confirmOffer} from '../src/whatsapp/bookingCommit.js'
const issued=Date.UTC(2030,0,1),start=issued+3600000
const snapshot={salonId:'1',timezone:'Europe/Zagreb',issued,
  service:{id:'3',name:'Test',minutes:30,price:2000,slots:[{start,employeeId:'2',employee:'Test'}]}}
const result={phase:'proposal',proposal:{salonId:'1',serviceId:'3',employeeId:'2',startsAt:new Date(start).toISOString()}}
test('W3.3 exact confirmed offer',()=>assert.equal(confirmOffer(snapshot,result,issued).start,start))
for(const phase of ['slot','confirm','handoff','cancelled','expired','stopped']){
  test('W3.3 no write from '+phase,()=>assert.throws(()=>confirmOffer(snapshot,{...result,phase},issued)))
}
for(const patch of [{salonId:'7'},{serviceId:'8'},{employeeId:'9'},{startsAt:new Date(start+1800000).toISOString()}]){
  test('W3.3 reject substitution '+Object.keys(patch)[0],()=>assert.throws(()=>confirmOffer(snapshot,{...result,proposal:{...result.proposal,...patch}},issued)))
}
for(const offset of [-1,900000,900001]){
  test('W3.3 stale or invalid clock '+offset,()=>assert.throws(()=>confirmOffer(snapshot,result,issued+offset)))
}
test('W3.3 last valid second',()=>assert.equal(confirmOffer(snapshot,result,issued+899000).price,2000))
