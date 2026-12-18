import {up as jobs} from '../migrations/1796860800000_create-whatsapp-processing-jobs.js'
import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import pg from 'pg'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {enqueueOutbox,cancelOutbox,inspectOutbox} from '../src/whatsapp/outbox.js'
import {up as inbox} from '../migrations/1796601600000_create-whatsapp-inbox.js'
import {up as permissions} from '../migrations/1797379200000_whatsapp-contact-permissions.js'
import {up as stops} from '../migrations/1797465600000_whatsapp-inbound-opt-outs.js'
import {up as renewal} from '../migrations/1797638400000_whatsapp-purpose-renewal.js'
import {up,down} from '../migrations/1797724800000_whatsapp-outbox.js'
const connectionString=process.env.DATABASE_URL
const database=decodeURIComponent(new URL(connectionString).pathname.slice(1))
inspectionOptions(['--test','--database',database,'--salon','1','--check'],process.env)
const admin=new pg.Pool({connectionString,max:1})
after(()=>admin.end())
function check(label,fn){
  test('outbox simulation DB '+label,async()=>{
    const schema='wa_box_'+randomUUID().replaceAll('-','')
    assert.equal((await admin.query('SELECT current_database() n')).rows[0].n,database)
    await admin.query('CREATE SCHEMA '+schema)
    const pool=new pg.Pool({connectionString,options:'-c search_path='+schema,max:4,statement_timeout:8000})
    const db=await pool.connect()
    try{
      assert.equal((await db.query('SELECT current_schema() s')).rows[0].s,schema)
      await db.query(`CREATE TABLE salons(id bigint PRIMARY KEY,active boolean DEFAULT true);
        INSERT INTO salons(id) VALUES(1),(2);
        CREATE TABLE clients(id bigint PRIMARY KEY,salon_id bigint,phone_normalized text,active boolean DEFAULT true);
        INSERT INTO clients(id,salon_id,phone_normalized) VALUES(1,1,'+385910000000'),(2,1,'385920000000'),(3,2,'385910000000');
        CREATE TABLE appointments(id bigint PRIMARY KEY,salon_id bigint,client_id bigint,
          starts_at timestamptz DEFAULT now()+interval '2 days',updated_at timestamptz DEFAULT now(),status text DEFAULT 'confirmed');
        INSERT INTO appointments(id,salon_id,client_id) VALUES(1,1,1),(2,2,3)`)
      const pgm={sql:q=>db.query(q)}
      for(const step of [inbox,jobs,permissions,stops,renewal,up,workerUp])await step(pgm)
      await db.query(`INSERT INTO whatsapp_inbox_bindings(salon_id,account_id,phone_id,active)
        VALUES(1,'11111111','22222222',true),(2,'33333333','44444444',true)`)
      const decide=(purpose='appointment_updates',decision='granted')=>db.query(`
        INSERT INTO whatsapp_permission_events(salon_id,client_id,revision,purpose,decision,language,source,evidence_ref,request_id)
        VALUES(1,1,1,$1,$2,'hr','signed_form',$3,$4)`,[purpose,decision,randomUUID(),randomUUID()])
      await decide()
      const args={salonId:'1',appointmentId:'1',bindingId:'1',clientId:'1',
        kind:'confirmation',scheduledAt:new Date(Date.now()-10000).toISOString()}
      const add=(overrides={},client=db)=>enqueueOutbox(client,{...args,...overrides})
      const cancel=(outboxId,salonId='1')=>cancelOutbox(db,{salonId,outboxId,reason:'superseded'})
      const inspect=(salonId='1')=>inspectOutbox(db,{salonId,database})
      await fn({db,pool,pgm,decide,add,cancel,inspect})
    }finally{
      await db.query('ROLLBACK').catch(()=>{})
      db.release()
      await pool.end()
      await admin.query('DROP SCHEMA '+schema+' CASCADE')
    }
  })
}
import {up as workerUp,down as workerDown} from '../migrations/1797811200000_whatsapp-outbox-simulation.js'
import {claimSimulation as claim,finishSimulation as finish,inspectSimulation as view,simulateBatch as batch} from '../src/whatsapp/outboxWorker.js'
const scope={database,accountId:'11111111',phoneId:'22222222',salonId:'1',mode:'simulate',environment:'test'}
const other={...scope,salonId:'2'}
const expire=db=>db.query("UPDATE whatsapp_outbox_simulations SET lease_until=now()-interval '1 second'")
const ready=db=>db.query("UPDATE whatsapp_outbox_simulations SET next_attempt_at=now()-interval '1 second'")
check('empty queue',async({pool,db})=>{
  assert.equal(await claim(pool,scope),null)
  assert.equal((await view(db,scope)).total,'0')
})
check('future item ignored',async({pool,add})=>{
  await add({scheduledAt:new Date(Date.now()+3600000).toISOString()})
  assert.equal(await claim(pool,scope),null)
})
check('a single concurrent claim wins',async({pool,add})=>{
  await add()
  const rows=await Promise.all(Array.from({length:8},()=>claim(pool,scope)))
  assert.equal(rows.filter(Boolean).length,1)
})
check('skips locked parent',async({pool,db,add})=>{
  await add()
  await db.query('BEGIN')
  await db.query('SELECT id FROM whatsapp_outbox FOR UPDATE')
  assert.equal(await claim(pool,scope),null)
  await db.query('ROLLBACK')
  assert.equal((await claim(pool,scope)).attempts,1)
})
check('completed simulation never consumes the original intent',async({pool,db,add,inspect})=>{
  await add()
  const before=await inspect()
  assert.deepEqual(await batch(pool,scope,10,'success'),{states:['simulated'],messages_sent:0,booking_actions:0})
  assert.deepEqual(await inspect(),before)
  assert.equal(await claim(pool,scope),null)
  const r=await view(db,scope)
  assert.equal(r.simulated,'1')
  assert.equal(r.eligible,'0')
  assert.equal(r.writes_performed,false)
  assert.doesNotMatch(JSON.stringify(r),/phone|token|38591|payload/)
})
check('tenant isolation',async({pool,db,add})=>{
  await add()
  assert.equal((await view(db,other)).total,'0')
  assert.equal(await claim(pool,other),null)
  const a=await claim(pool,scope)
  assert.equal(await finish(pool,other,a,'success'),'stale')
  assert.equal(await finish(pool,scope,a,'success'),'simulated')
  assert.equal(await finish(pool,scope,a,'success'),'stale')
})
check('expiry and fencing',async({pool,db,add})=>{
  await add()
  const a=await claim(pool,scope)
  await expire(db)
  assert.equal((await view(db,scope)).expired,'1')
  assert.equal(await finish(pool,scope,a,'success'),'stale')
  const b=await claim(pool,scope)
  assert.equal(b.attempts,2)
  assert.notEqual(a.token,b.token)
  assert.equal(await finish(pool,scope,a,'success'),'stale')
  assert.equal(await finish(pool,scope,b,'success'),'simulated')
})
check('third crash closes without fourth attempt',async({pool,db,add})=>{
  await add()
  for(let i=1;i<=3;i++){
    assert.equal((await claim(pool,scope)).attempts,i)
    await expire(db)
  }
  assert.deepEqual((await batch(pool,scope,2,'success')).states,['failed'])
  assert.equal((await view(db,scope)).failed,'1')
  assert.equal(await claim(pool,scope),null)
})
check('bounded backoff',async({pool,db,add})=>{
  await add()
  for(let i=1;i<=2;i++){
    assert.deepEqual((await batch(pool,scope,1,'transient')).states,['retry'])
    const delay=(await db.query('SELECT extract(epoch from next_attempt_at-now()) AS delay FROM whatsapp_outbox_simulations')).rows[0].delay
    assert.ok(delay>i*15-5&&delay<=i*15)
    assert.equal(await claim(pool,scope),null)
    await ready(db)
  }
  assert.deepEqual((await batch(pool,scope,1,'transient')).states,['failed'])
  assert.equal(await claim(pool,scope),null)
})
check('permanent failure',async({pool,add})=>{
  await add()
  assert.deepEqual((await batch(pool,scope,2,'permanent')).states,['failed'])
  assert.equal(await claim(pool,scope),null)
})
check('retry then success',async({pool,add,db})=>{
  await add()
  await batch(pool,scope,1,'transient')
  await ready(db)
  assert.deepEqual((await batch(pool,scope,1,'success')).states,['simulated'])
})
check('cancel before simulation',async({pool,add,cancel})=>{
  await cancel((await add()).id)
  assert.equal(await claim(pool,scope),null)
})
check('cancel during lease',async({pool,add,cancel,db})=>{
  await add()
  const a=await claim(pool,scope)
  await cancel(a.id)
  assert.equal(await finish(pool,scope,a,'success'),'stale')
  assert.equal((await view(db,scope)).cancelled,'1')
})
check('cancel during backoff',async({pool,add,cancel,db})=>{
  const a=await add()
  await batch(pool,scope,1,'transient')
  await cancel(a.id)
  assert.equal((await view(db,scope)).retry,'0')
  assert.equal((await view(db,scope)).cancelled,'1')
})
check('batch limit with two items',async({pool,add,db})=>{
  await add()
  await add({kind:'change'})
  await batch(pool,scope,1,'success')
  assert.equal((await view(db,scope)).eligible,'1')
})
check('refuse public schema or wrong database',async({pool,db})=>{
  await assert.rejects(claim(admin,scope))
  await assert.rejects(claim(pool,{...scope,database:'salonai_dev'}))
  await assert.rejects(view(db,{...scope,database:'salonai_dev'}))
  await assert.rejects(view(db,{...scope,salonId:'99'}))
})
check('down refuses populated history',async({pool,pgm,add})=>{
  await add()
  await batch(pool,scope,1,'success')
  await assert.rejects(workerDown(pgm),/WA_SIM_NOT_EMPTY/)
})
check('empty rollback preserves source',async({pgm,inspect,add})=>{
  await add()
  await workerDown(pgm)
  assert.equal((await inspect()).total,'1')
})

import {inspectEligibility as inspectGate} from '../src/whatsapp/outboxEligibility.js'
const stop=(db,key='a',phone='385910000000')=>db.query(`
  INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
  VALUES(1,1,repeat($1,64),repeat('b',64),'message',$1,'1504902988',$2)`,
  [key,{type:'text',from:phone,text:{body:'STOP'}}])
for(const [label,sql,reason] of [
  ['salon','UPDATE salons SET active=false WHERE id=1','salon_inactive'],
  ['binding','UPDATE whatsapp_inbox_bindings SET active=false WHERE id=1','binding_mismatch'],
  ['phone resource',"UPDATE whatsapp_inbox_bindings SET phone_id='987654321' WHERE id=1",'binding_mismatch'],
  ['account',"UPDATE whatsapp_inbox_bindings SET account_id='987654321' WHERE id=1",'binding_mismatch'],
  ['contact','UPDATE clients SET active=false WHERE id=1','contact_unavailable'],
  ['missing phone','UPDATE clients SET phone_normalized=NULL WHERE id=1','contact_unavailable'],
  ['phone revision',"UPDATE clients SET phone_normalized='385920000001' WHERE id=1",'contact_changed'],
  ['restored phone',"UPDATE clients SET phone_normalized='385920000001' WHERE id=1; UPDATE clients SET phone_normalized='+385910000000' WHERE id=1",'contact_changed'],
  ['appointment version',"UPDATE appointments SET updated_at=updated_at+interval '1 microsecond' WHERE id=1",'appointment_changed'],
  ['other client','UPDATE appointments SET client_id=2 WHERE id=1','appointment_changed'],
  ['completed',"UPDATE appointments SET status='completed' WHERE id=1",'wrong_status'],
  ['cancelled',"UPDATE appointments SET status='cancelled' WHERE id=1",'wrong_status'],
  ['past','UPDATE appointments SET starts_at=now() WHERE id=1','expired']
]){
  check('final guard '+label,async({pool,db,add})=>{
    await add()
    const a=await claim(pool,scope)
    await db.query(sql)
    assert.equal((await inspectGate(db,scope)).reasons[reason],'1')
    assert.equal(await finish(pool,scope,a,'success'),'failed')
    assert.equal(await claim(pool,scope),null)
    assert.equal((await view(db,scope)).simulated,'0')
  })
}
check('guard ignores STOP for different phone',async({pool,db,add})=>{
  await add()
  await stop(db,'b','385920000000')
  assert.deepEqual((await batch(pool,scope,1,'success')).states,['simulated'])
})
check('STOP after claim overrides transient outcome',async({pool,db,add})=>{
  await add()
  const a=await claim(pool,scope)
  await stop(db)
  assert.equal((await inspectGate(db,scope)).reasons.opt_out,'1')
  assert.equal(await finish(pool,scope,a,'transient'),'failed')
})
check('renewal followed by another STOP',async({pool,db,add})=>{
  await stop(db)
  await db.query(`INSERT INTO whatsapp_permission_events(salon_id,client_id,revision,purpose,decision,language,source,evidence_ref,request_id,renewal_scope)
    VALUES(1,1,1,'appointment_updates','granted','hr','signed_form',$1,$2,wa_stop_scope(1,'385910000000'))`,[randomUUID(),randomUUID()])
  await add()
  assert.equal((await inspectGate(db,scope)).ready_for_simulation,'1')
  const a=await claim(pool,scope)
  await stop(db,'c')
  assert.equal(await finish(pool,scope,a,'success'),'failed')
})
for(const decision of ['granted','withdrawn']){
  check('new decision '+decision,async({pool,db,add,decide})=>{
    await add()
    const a=await claim(pool,scope)
    await decide('appointment_updates',decision)
    assert.equal((await inspectGate(db,scope)).reasons.permission_changed,'1')
    assert.equal(await finish(pool,scope,a,'success'),'failed')
  })
}
check('reminder allowed independently of appointment updates',async({pool,add,decide})=>{
  await decide('reminders')
  await add({kind:'reminder'})
  await decide('appointment_updates','withdrawn')
  assert.deepEqual((await batch(pool,scope,1,'success')).states,['simulated'])
})
check('expired reminder after claim',async({pool,db,add,decide})=>{
  await decide('reminders')
  await add({kind:'reminder'})
  const a=await claim(pool,scope)
  await db.query('UPDATE appointments SET starts_at=now() WHERE id=1')
  assert.equal(await finish(pool,scope,a,'success'),'failed')
})
check('cancellation notice for cancelled future appointment',async({db,pool,add})=>{
  await db.query("UPDATE appointments SET status='cancelled' WHERE id=1")
  await add({kind:'cancellation'})
  assert.deepEqual((await batch(pool,scope,1,'success')).states,['simulated'])
})
check('no configured resources fails closed',async({db,pool,add})=>{
  await add()
  const bad={...scope,phoneId:null}
  const r=await inspectGate(db,bad)
  assert.equal(r.resources_configured,false)
  assert.equal(r.ready_for_simulation,'0')
  assert.deepEqual((await batch(pool,bad,1,'success')).states,['failed'])
})
check('read-only report and duplicate prevention',async({pool,db,add})=>{
  await add()
  assert.equal((await inspectGate(db,other)).total,'0')
  const r=await inspectGate(db,scope)
  assert.equal(r.ready_for_simulation,'1')
  assert.equal(r.delivery_authorized,false)
  assert.equal(r.writes_performed,false)
  assert.doesNotMatch(JSON.stringify(r),/38591|11111111|22222222|token|client_id/)
  assert.equal((await view(db,scope)).processing,'0')
  await batch(pool,scope,1,'success')
  const result=await inspectGate(db,scope)
  assert.equal(result.ready_for_simulation,'0')
  assert.equal(result.reasons.simulation_exists,'1')
  assert.deepEqual((await batch(pool,scope,1,'success')).states,[])
})
check('future and cancelled reports',async({db,add,cancel})=>{
  const a=await add({scheduledAt:new Date(Date.now()+3600000).toISOString()})
  assert.equal((await inspectGate(db,scope)).reasons.not_due,'1')
  await cancel(a.id)
  assert.equal((await inspectGate(db,scope)).reasons.cancelled,'1')
})
check('wrong database or missing salon',async({db})=>{
  await assert.rejects(inspectGate(db,{...scope,database:'wrong'}))
  await assert.rejects(inspectGate(db,{...scope,salonId:'99'}))
  assert.equal((await inspectGate(db,scope)).total,'0')
})
