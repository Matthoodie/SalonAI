import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {inspectPlan} from '../src/whatsapp/appointmentPlanning.js'
for(const salonId of [1,null,'0','-1','1 OR 1=1','9223372036854775808']){
  test('plan rejects salon '+JSON.stringify(salonId),async()=>{
    await assert.rejects(inspectPlan(null,{salonId}),/WA_PLAN_SCOPE/)
  })
}
const cli=fileURLToPath(new URL('../scripts/whatsapp-planning.js',import.meta.url))
for(const action of ['--send','--apply','--run','--enable']){
  test('planning CLI rejects '+action,()=>{
    const r=spawnSync(process.execPath,[cli,'--test','--database','local_test','--salon','1',action],
      {encoding:'utf8',env:{...process.env,DATABASE_URL:'postgres://localhost/local_test'}})
    assert.equal(r.status,1)
    assert.equal(r.stderr.trim(),'WA_PLANNING_CHECK_FAILED')
  })
}
