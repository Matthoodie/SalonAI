import test from 'node:test'
import assert from 'node:assert/strict'
import {settingsRequest} from '../src/api/whatsappSettings.js'
const p={version:0,confirmation:true,change:true,cancellation:true,reminder:false,reminder_minutes:60}
const data={salon_id:'1',preferences:p,can_edit:false,receiving_configured:false,planning_enabled:false,policy_enabled:false,history:[]}
const mock=patch=>async()=>Response.json({data:{...data,...patch}})
test('read settings for current salon',async()=>assert.deepEqual(await settingsRequest(1,null,null,mock({})),data))
test('save only preferences',async()=>{
  const r=await settingsRequest(1,null,p,async(path,o)=>{
    assert.equal(path,'/api/salon-setup/whatsapp')
    assert.equal(o.method,'PUT')
    assert.deepEqual(JSON.parse(o.body),p)
    return mock({preferences:{...p,version:1}})()
  })
  assert.equal(r.preferences.version,1)
})
for(const patch of [{salon_id:'2'},{history:[{}]},{can_edit:1},{preferences:null}])
  test('reject '+JSON.stringify(patch),()=>assert.rejects(settingsRequest(1,null,null,mock(patch)),/invalid/))
test('reject activation',()=>assert.rejects(settingsRequest(1,null,{...p,enabled:true},mock({})),/input/))
test('stale version',()=>assert.rejects(settingsRequest(1,null,p,async()=>new Response(null,{status:409})),/stale/))
