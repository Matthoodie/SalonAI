import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createContactPermissions,validatePermission} from '../src/whatsapp/contactPermissions.js'
const valid={salonId:'1',clientId:'1',purpose:'reminders',decision:'granted',source:'signed_form',
  evidenceRef:randomUUID(),requestId:randomUUID(),language:'hr',expectedRevision:'1',expectedEvent:null}
for(const [key,value] of Object.entries({salonId:'0',clientId:'-1',purpose:'marketing',decision:'yes',source:'inbound_opt_out',
  evidenceRef:'phone',requestId:'',language:null,expectedRevision:'0',expectedEvent:undefined,body:'private'})){
  test('permission rejects '+key+' before DB access',async()=>{
    let opened=false
    const service=createContactPermissions({connect:async()=>{opened=true}})
    await assert.rejects(service.record({...valid,[key]:value}),/WA_PERMISSION_(INPUT|SCOPE)/)
    assert.equal(opened,false)
  })
}
test('permission withdrawal accepts no recipient language',()=>validatePermission({...valid,decision:'withdrawn',language:null,source:'inbound_opt_out'}))
test('permission storage failure hides URL',async()=>{
 const service=createContactPermissions({connect:async()=>{throw Error('SECRET_URL')}})
 await assert.rejects(service.record(valid),{message:'WA_PERMISSION_DB'})
})
