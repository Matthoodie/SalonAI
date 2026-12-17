import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readSummary,permissionApi} from '../src/api/whatsappPermissionApi.js'
import {permissionText} from '../src/components/WhatsApp/permissionText.js'

function sample(){
  return {client_id:'1',revision:'3',active:true,has_phone:true,blocked_by_opt_out:false,
    writes_enabled:false,history_truncated:false,history:[],
    permissions:['appointment_updates','reminders'].map(purpose=>({
      purpose,event_id:null,decision:'unknown',permission_granted:false,language:null,recorded_at:null
    }))}
}
const yes={event_id:'8',recorded_at:'2026-12-17T12:00:00Z',language:'hr',decision:'granted',permission_granted:true}
for(const [label,change] of Object.entries({
  other:{client_id:'2'}, missingRevision:{revision:null}, malformed:{history:{}},
  extra:{permissions:[...sample().permissions,{}]}, duplicate:{permissions:Array(2).fill(sample().permissions[0])},
  flag:{writes_enabled:'true'},badPhone:{has_phone:1},badRole:{history:[{actor_role:'fake'}]},
  historyLimit:{history:Array(21).fill({})},unknownGrant:{permissions:sample().permissions.map(p=>({...p,permission_granted:true}))}
}))test('reject '+label,()=>assert.throws(()=>readSummary({...sample(),...change},1)))
test('read uses scoped GET and signal',async()=>{
  const signal=new AbortController().signal
  const api=permissionApi(async(path,options)=>{
    assert.equal(path,'/api/clients/1/whatsapp-permissions')
    assert.deepEqual(options,{method:'GET',signal})
    return {ok:true,json:async()=>({data:sample()})}
  })
  assert.deepEqual(await api.read(1,signal),sample())
})
for(const status of [401,403,404,409,503])test('http '+status,async()=>{
  const api=permissionApi(async()=>({ok:false,status}))
  await assert.rejects(api.read(1),{status})
})
for(const change of [{writes_enabled:false},{has_phone:false},{active:false},{blocked_by_opt_out:true}])
  test('prevent grant '+Object.keys(change)[0],async()=>{
    let calls=0
    const api=permissionApi(()=>{calls++})
    await assert.rejects(api.record({...sample(),writes_enabled:true,...change},'reminders','hr',randomUUID(),randomUUID()))
    assert.equal(calls,0)
  })
for(const grant of [true,false])test('exact write contract '+grant,async()=>{
  const d=sample(),ref=randomUUID(),key=randomUUID()
  d.writes_enabled=true
  if(!grant)Object.assign(d.permissions[1],yes)
  const api=permissionApi(async(path,options)=>{
    assert.equal(options.method,'POST')
    const body=JSON.parse(options.body)
    assert.deepEqual(body,{purpose:'reminders',decision:grant?'granted':'withdrawn',language:'hr',
      evidence_ref:ref,request_id:key,expected_revision:'3',expected_event:grant?null:'8'})
    return {ok:true,json:async()=>({data:{revision:'3',event_id:'10',decision:body.decision}})}
  })
  await api.record(d,'reminders','hr',ref,key)
})
test('history and blocked grant',()=>{
  const d=sample()
  d.blocked_by_opt_out=true
  Object.assign(d.permissions[1],yes,{permission_granted:false})
  d.history=[{...d.permissions[1],revision:'3',actor_role:'owner',actor_id:42}]
  const clean=readSummary(d,1)
  assert.equal(clean.permissions[1].permission_granted,false)
  assert.equal('actor_id' in clean.history[0],false)
})
test('translations match',()=>assert.deepEqual(Object.keys(permissionText('en')).sort(),Object.keys(permissionText('hr')).sort()))
