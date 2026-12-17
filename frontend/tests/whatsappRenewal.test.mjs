import {randomUUID} from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {permissionApi,readSummary} from '../src/api/whatsappPermissionApi.js'
const scope='a'.repeat(64)
const sample=()=>({client_id:'1',revision:'2',active:true,has_phone:true,blocked_by_opt_out:true,
  writes_enabled:true,renewal_scope:scope,history_truncated:false,history:[],
  permissions:['appointment_updates','reminders'].map(purpose=>({purpose,blocked_by_opt_out:true,
    permission_granted:false,decision:'unknown',language:null,recorded_at:null,event_id:null}))})
const renew=(api,d)=>api.record(d,'reminders','hr',randomUUID(),randomUUID(),undefined,true)
for(const [label,change] of Object.entries({scope:{renewal_scope:null},invalid:{renewal_scope:'ABC'},
  archived:{active:false},phone:{has_phone:false},disabled:{writes_enabled:false}})){
  test('renewal prevented '+label,async()=>{
    let count=0
    await assert.rejects(renew(permissionApi(()=>{count++}),{...sample(),...change}))
    assert.equal(count,0)
  })
}
test('renewal needs explicit action',async()=>{
  let count=0
  const api=permissionApi(async(path,options)=>{
    count++
    assert.equal(path,'/api/clients/1/whatsapp-permissions/renew')
    const body=JSON.parse(options.body)
    assert.equal(body.confirmed_new_form,true)
    assert.equal(body.renewal_scope,scope)
    assert.equal(body.decision,'granted')
    return {ok:true,json:async()=>({data:{revision:'2',event_id:'9',decision:'granted'}})}
  })
  await assert.rejects(api.record(sample(),'reminders','hr',randomUUID(),randomUUID()))
  await renew(api,sample())
  assert.equal(count,1)
})
test('partial renewal only for the selected purpose',()=>{
  const d=sample()
  Object.assign(d.permissions[0],{blocked_by_opt_out:false,permission_granted:true,
    decision:'granted',language:'hr',event_id:'9',recorded_at:'2026-12-17T10:00:00Z'})
  assert.deepEqual(readSummary(d,1).permissions.map(x=>x.permission_granted),[true,false])
})
