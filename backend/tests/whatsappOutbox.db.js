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
  test('outbox DB '+label,async()=>{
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
      for(const step of [inbox,jobs,permissions,stops,renewal,up])await step(pgm)
      await db.query(`INSERT INTO whatsapp_inbox_bindings(salon_id,account_id,phone_id,active)
        VALUES(1,'11111111','22222222',true),(2,'33333333','44444444',true)`)
      const decide=(purpose='appointment_updates',decision='granted')=>db.query(`
        INSERT INTO whatsapp_permission_events(salon_id,client_id,revision,purpose,decision,language,source,evidence_ref,request_id)
        VALUES(1,1,1,$1,$2,'hr','signed_form',$3,$4)`,[purpose,decision,randomUUID(),randomUUID()])
      await decide()
      const args={salonId:'1',appointmentId:'1',bindingId:'1',clientId:'1',
        kind:'confirmation',scheduledAt:new Date(Date.now()+3600000).toISOString()}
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
const denied={code:'WA_OUTBOX_INELIGIBLE'}
check('tenant totals and minimized records',async({add,inspect,db})=>{
  assert.equal((await inspect()).total,'0')
  await add()
  const a=await inspect()
  assert.equal(a.queued,'1')
  assert.equal(a.due,'0')
  assert.equal((await inspect('2')).total,'0')
  assert.equal(a.writes_performed,false)
  const r=(await db.query('SELECT * FROM whatsapp_outbox')).rows[0]
  assert.equal(r.purpose,'appointment_updates')
  assert.doesNotMatch(JSON.stringify(r),/385910000000|phone|payload|token/)
})
check('parallel retries return the same id',async({add,pool,inspect})=>{
  const rows=await Promise.all(Array.from({length:6},()=>add({},pool)))
  assert.equal(new Set(rows.map(r=>r.id)).size,1)
  assert.equal(rows.filter(r=>!r.duplicate).length,1)
  assert.equal((await inspect()).total,'1')
})
check('same appointment version cannot be silently rescheduled',async({add})=>{
  await add()
  await assert.rejects(add({scheduledAt:new Date().toISOString()}),{code:'WA_OUTBOX_CONFLICT'})
})
check('appointment transaction rollback removes intent',async({add,db,inspect})=>{
  await db.query('BEGIN')
  await add()
  await db.query('ROLLBACK')
  assert.equal((await inspect()).total,'0')
})
check('different client denied',async({add})=>assert.rejects(add({clientId:'2'}),denied))
check('other salon denied',async({add})=>assert.rejects(add({appointmentId:'2',clientId:'3'}),denied))
check('other binding denied',async({add})=>assert.rejects(add({bindingId:'2'}),denied))
check('reminder requires its own permission',async({add,decide})=>{
  await assert.rejects(add({kind:'reminder'}),denied)
  await decide('reminders')
  await add({kind:'reminder'})
})
check('withdrawn permission',async({decide,add})=>{
  await decide('appointment_updates','withdrawn')
  await assert.rejects(add(),denied)
})
check('STOP blocks scheduling',async({db,add})=>{
  await db.query(`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
    VALUES(1,1,repeat('a',64),repeat('b',64),'message','fixture','1504902988','{"type":"text","from":"385910000000","text":{"body":"STOP"}}')`)
  await assert.rejects(add(),denied)
})
for(const [label,sql] of Object.entries({
  inactive:'UPDATE clients SET active=false',binding:'UPDATE whatsapp_inbox_bindings SET active=false',
  salon:'UPDATE salons SET active=false',phone:"UPDATE clients SET phone_normalized='385920000001'",
  late:"UPDATE appointments SET starts_at=now()+interval '5 minutes'",past:'UPDATE appointments SET starts_at=now()',
  completed:"UPDATE appointments SET status='completed'"}))
  check('reject '+label,async({db,add})=>{await db.query(sql);await assert.rejects(add(),denied)})
check('cancellation requires cancelled appointment',async({db,add})=>{
  await assert.rejects(add({kind:'cancellation'}),denied)
  await db.query("UPDATE appointments SET status='cancelled'")
  await assert.rejects(add(),denied)
  await add({kind:'cancellation'})
})
check('cancel once and never revive on retry',async({add,cancel,inspect})=>{
  const item=await add()
  assert.equal((await cancel(item.id,'2')).cancelled,false)
  assert.equal((await cancel(item.id)).cancelled,true)
  assert.equal((await cancel(item.id)).cancelled,false)
  assert.equal((await add()).state,'cancelled')
  assert.equal((await inspect()).cancelled,'1')
})
check('new reminder requires old cancellation',async({db,add,decide,cancel})=>{
  await decide('reminders')
  const item=await add({kind:'reminder'})
  await db.query("UPDATE appointments SET updated_at=updated_at+interval '1 second'")
  await assert.rejects(add({kind:'reminder'}),{code:'WA_OUTBOX_CONFLICT'})
  await cancel(item.id)
  await add({kind:'reminder'})
})
check('cannot mutate intent',async({db,add})=>{
  await add()
  await assert.rejects(db.query("UPDATE whatsapp_outbox SET kind='change'"),/WA_OUTBOX_TRANSITION/)
})
check('migrate down only while empty',async({pgm,add})=>{
  await down(pgm);await up(pgm);await add({kind:'change'})
  await assert.rejects(down(pgm),/WA_OUTBOX_DOWN_DENIED/)
})
