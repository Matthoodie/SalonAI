import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {claimSimulation,simulateBatch,finishSimulation} from '../src/whatsapp/outboxWorker.js'
const scope={salonId:'1',environment:'test',mode:'simulate'}
const pool={connect(){assert.fail('unexpected connection')}}
for(const change of [{mode:undefined},{mode:'live'},{environment:'dev'},{environment:'staging'},{salonId:'0'},{salonId:1}]){
  test('simulation rejects '+Object.keys(change)[0]+' '+String(Object.values(change)[0]),async()=>{
    await assert.rejects(claimSimulation(pool,{...scope,...change}),/WA_SIM_INVALID/)
  })
}
for(const limit of [0,11,-1,1.5,'1']){
  test('reject batch bound '+typeof limit+' '+limit,async()=>{
    await assert.rejects(simulateBatch(pool,scope,limit,'success'),/WA_SIM_INVALID/)
  })
}
test('reject arbitrary outcomes and invalid tokens',async()=>{
  await assert.rejects(simulateBatch(pool,scope,1,'sent'),/WA_SIM_INVALID/)
  await assert.rejects(finishSimulation(pool,scope,{id:'1',token:'bad'},'success'),/WA_SIM_INVALID/)
})
for(const action of ['--run','--apply','--send']){
  test('inspection CLI rejects '+action,()=>{
    const r=spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/whatsapp-outbox-worker.js',import.meta.url)),
      '--test','--database','local_test','--salon','1',action],{encoding:'utf8',env:{...process.env,DATABASE_URL:'postgres://localhost/local_test'}})
    assert.equal(r.status,1)
    assert.equal(r.stderr.trim(),'WA_SIMULATION_CHECK_FAILED')
  })
}
