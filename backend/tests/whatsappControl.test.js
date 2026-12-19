import test from 'node:test'
import assert from 'node:assert/strict'
import {phoneParts,stagingScope} from '../src/whatsapp/bookingControl.js'
import {identityFlow} from '../src/whatsapp/bookingIdentity.js'
for(const raw of ['+385911234567','385911234567','+38640123456','+381611234567','+38761123456','+38267123456','12025550173']){
  test('W4.3 supported prefix '+raw.slice(0,4),()=>{
    const p=phoneParts(raw)
    assert.equal(p.country+p.local,'+'+raw.replace(/^\+/,''))
  })
}
for(const raw of [null,'','00385911234567','3850911234567','+3851234','+385 91','+38512345678901','+11111111111','+999123456789']){
  test('W4.3 malformed phone '+raw,()=>assert.throws(()=>phoneParts(raw)))
}
for(const APP_ENV of ['staging','test','production','development'])test('W4.3 blocked '+APP_ENV,()=>assert.throws(()=>stagingScope({APP_ENV})))
test('W4.3 plain name in dedicated name step',async()=>{
  const flow=await identityFlow(null,'1',null,'hair','hr')
  assert.deepEqual(await flow.resolve('Iva Kovač'),{type:'person',name:'Iva Kovač'})
  assert.equal(await flow.resolve('NE hvala'),null)
})
