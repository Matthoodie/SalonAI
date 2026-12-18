import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {eligibilityArgs} from '../src/whatsapp/outboxEligibility.js'
for(const salonId of [1,null,'0','-1','1 OR 1=1','9223372036854775808']){
  test('eligibility rejects salon '+JSON.stringify(salonId),()=>{
    assert.throws(()=>eligibilityArgs({salonId}),/WA_ELIGIBILITY_INPUT/)
  })
}
test('eligibility keeps bigint precision',()=>{
  assert.deepEqual(eligibilityArgs({salonId:'9223372036854775807',accountId:'12345',phoneId:'98765'}),
    ['9223372036854775807','12345','98765'])
})
test('unusable resource identifiers fail closed',()=>{
  assert.deepEqual(eligibilityArgs({salonId:'1',accountId:' 12345',phoneId:12345}),['1',null,null])
})
const cli=fileURLToPath(new URL('../scripts/whatsapp-outbox-eligibility.js',import.meta.url))
for(const action of ['--send','--apply','--run','--simulate']){
  test('eligibility CLI rejects '+action,()=>{
    const r=spawnSync(process.execPath,[cli,'--test','--database','local_test','--salon','1',action],
      {encoding:'utf8',env:{...process.env,DATABASE_URL:'postgres://localhost/local_test'}})
    assert.equal(r.status,1)
    assert.equal(r.stderr.trim(),'WA_ELIGIBILITY_CHECK_FAILED')
  })
}
