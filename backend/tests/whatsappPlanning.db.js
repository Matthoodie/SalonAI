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
  test('appointment plan DB '+label,async()=>{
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
        CREATE TABLE appointments(id bigint PRIMARY KEY,salon_id bigint,client_id bigint, ends_at timestamptz,employee_id bigint, service_id bigint, price_cents int,duration_minutes int,recipient_revision int DEFAULT 1,
          starts_at timestamptz DEFAULT now()+interval '2 days',updated_at timestamptz DEFAULT now(),status text DEFAULT 'confirmed');
        INSERT INTO appointments(id,salon_id,client_id) VALUES(1,1,1),(2,2,3)`)
      const pgm={sql:q=>db.query(q)}
      for(const step of [inbox,jobs,permissions,stops,renewal,up,workerUp,planning])await step(pgm)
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
import {up as planning,down as removePlan} from '../migrations/1797984000000_whatsapp-appointment-planning.js'
import {inspectPlan} from '../src/whatsapp/appointmentPlanning.js'
const enable=db=>db.query('INSERT INTO whatsapp_appointment_plans VALUES (1,1,true,1440)')
const book=(db,status='confirmed',hours=48)=>db.query(`INSERT INTO appointments(id,salon_id,client_id,status,starts_at)
  VALUES(3,1,1,$1,clock_timestamp()+make_interval(hours=>$2))`,[status,hours])
const list=async db=>(await db.query("SELECT kind FROM whatsapp_outbox WHERE state='queued' ORDER BY kind")).rows.map(x=>x.kind)
const update=(db,sql)=>db.query('UPDATE appointments SET updated_at=updated_at+interval \'1 second\','+sql+' WHERE id=3')
const report=(db,salonId='1')=>inspectPlan(db,{database,salonId})
const start=async(db,decide)=>{
  await decide('reminders')
  await enable(db)
  await book(db)
}
check('off by default and no backfill',async({db})=>{
  await book(db)
  assert.equal((await report(db)).planning_enabled,false)
  await enable(db)
  assert.deepEqual(await list(db),[])
})
check('confirmation + exactly one reminder',async({db,decide})=>{
  await start(db,decide)
  assert.deepEqual(await list(db),['confirmation','reminder'])
  const r=await report(db)
  assert.equal(r.reminder_minutes,1440)
  assert.equal(r.messages_sent,0)
  assert.equal(r.writes_performed,false)
  assert.equal((await report(db,'2')).confirmations,0)
  assert.doesNotMatch(JSON.stringify(r),/38591|client_id|phone_id|payload/)
})
check('UTC duration across DST',async({db,decide})=>{
  await db.query("SET TIME ZONE 'Europe/Zagreb'")
  await start(db,decide)
  await update(db,"starts_at='2099-03-29 05:00:00+02'")
  const r=await db.query(`SELECT extract(epoch FROM a.starts_at-o.scheduled_at)::int AS seconds
    FROM appointments a JOIN whatsapp_outbox o ON o.appointment_id=a.id WHERE kind='reminder' AND state='queued'`)
  assert.equal(r.rows[0].seconds,86400)
})
check('reschedule cancels stale rows',async({db,decide})=>{
  await start(db,decide)
  await update(db,"starts_at=starts_at+interval '1 hour'")
  assert.deepEqual(await list(db),['change','reminder'])
  assert.equal((await report(db)).superseded_or_cancelled,2)
  await update(db,"starts_at=now()+interval '3 hours'")
  assert.deepEqual(await list(db),['change'])
})
check('cancel removes reminders',async({db,decide})=>{
  await start(db,decide)
  await update(db,"status='cancelled'")
  assert.deepEqual(await list(db),['cancellation'])
})
check('only updates allowed',async({db})=>{
  await enable(db);await book(db)
  assert.deepEqual(await list(db),['confirmation'])
})
check('only reminders allowed',async({db,decide})=>{
  await decide('appointment_updates','withdrawn')
  await start(db,decide)
  assert.deepEqual(await list(db),['reminder'])
})
check('reminder language independent',async({db,decide})=>{
  await decide('reminders')
  await db.query("UPDATE whatsapp_permission_events SET language='en' WHERE purpose='reminders'")
  await enable(db);await book(db)
  const r=await db.query('SELECT language FROM whatsapp_outbox ORDER BY kind')
  assert.deepEqual(r.rows.map(x=>x.language),['hr','en'])
})
check('pending to confirmed',async({db})=>{
  await enable(db);await book(db,'pending')
  assert.deepEqual(await list(db),[])
  await update(db,"status='confirmed'")
  assert.deepEqual(await list(db),['confirmation'])
})
for(const state of ['no_show','completed','pending']){
  check('terminate '+state,async({db,decide})=>{
    await start(db,decide);await update(db,"status='"+state+"'")
    assert.deepEqual(await list(db),[])
  })
}
for(const [label,sql] of Object.entries({
  optout:`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
    VALUES(1,1,repeat('a',64),repeat('b',64),'message','fixture','1504902988','{"type":"text","from":"385910000000","text":{"body":"STOP"}}')`,
  contact:"UPDATE clients SET phone_normalized='385920000001' WHERE id=1",
  invalid:'UPDATE clients SET phone_normalized=NULL',
  client:'UPDATE clients SET active=false',salon:'UPDATE salons SET active=false',
  binding:'UPDATE whatsapp_inbox_bindings SET active=false'
})){
  check('block '+label,async({db,decide})=>{
    await start(db,decide);await db.query(sql)
    await update(db,"starts_at=starts_at+interval '2 hours'")
    assert.deepEqual(await list(db),[])
  })
}
check('client switch does not inherit permission',async({db,decide})=>{
  await start(db,decide);await update(db,'client_id=2')
  assert.deepEqual(await list(db),[])
})
check('near booking skips reminder',async({db,decide})=>{
  await decide('reminders');await enable(db);await book(db,'confirmed',2)
  assert.deepEqual(await list(db),['confirmation'])
})
check('past ignored',async({db})=>{
  await enable(db);await book(db,'confirmed',-2)
  assert.deepEqual(await list(db),[])
})
check('rollback also removes intents',async({db,decide})=>{
  await db.query('BEGIN');await start(db,decide)
  assert.equal((await list(db)).length,2)
  await db.query('ROLLBACK')
  assert.deepEqual(await list(db),[])
})
check('unchanged row creates no duplicate',async({db,decide})=>{
  await start(db,decide);await db.query('UPDATE appointments SET status=status WHERE id=3')
  assert.equal((await report(db)).superseded_or_cancelled,0)
  assert.deepEqual(await list(db),['confirmation','reminder'])
})
check('same revision change fails closed',async({db,decide})=>{
  await start(db,decide);await db.query('UPDATE appointments SET client_id=2 WHERE id=3')
  assert.deepEqual(await list(db),[])
})
check('off switch cancels queue',async({db,decide})=>{
  await start(db,decide);await db.query('UPDATE whatsapp_appointment_plans SET enabled=false')
  assert.deepEqual(await list(db),[])
})
check('delete plan cancels queue',async({db,decide})=>{
  await start(db,decide);await db.query('DELETE FROM whatsapp_appointment_plans')
  assert.deepEqual(await list(db),[])
})
check('other salon denied',async({db})=>{
  await assert.rejects(db.query('INSERT INTO whatsapp_appointment_plans VALUES(1,2,true,60)'),{code:'23503'})
  await assert.rejects(report(db,'99'))
  await assert.rejects(inspectPlan(db,{database:'wrong',salonId:'1'}))
})
check('invalid offset rejected',async({db})=>{
  await assert.rejects(db.query('INSERT INTO whatsapp_appointment_plans VALUES(1,1,true,0)'),{code:'23514'})
})
check('empty down and populated protection',async({pgm,db})=>{
  await removePlan(pgm);await planning(pgm);await enable(db)
  await assert.rejects(removePlan(pgm),/WA_PLAN_DOWN_DENIED/)
})
