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
  test('template DB '+label,async()=>{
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
import {appointmentDraft} from '../src/whatsapp/appointmentDraft.js'
const scope={database,salonId:'1',accountId:'11111111',phoneId:'22222222'}
async function setup(db,decide){
  await decide('reminders')
  await db.query(`ALTER TABLE salons ADD COLUMN name text DEFAULT 'Studio', ADD COLUMN timezone text DEFAULT 'Europe/Zagreb';
    CREATE TABLE employees(id bigint,salon_id bigint,name text);
    INSERT INTO employees VALUES(1,1,'Ana'),(2,2,'Private');
    CREATE TABLE appointment_items(appointment_id bigint,salon_id bigint,employee_id bigint,position int,service_name text);
    INSERT INTO appointment_items VALUES(3,1,1,2,'Second'),(3,1,1,1,'First'),(3,2,2,1,'Private');
    UPDATE whatsapp_permission_events SET language='en' WHERE purpose='reminders';
    INSERT INTO whatsapp_appointment_plans VALUES (1,1,true,1440);
    INSERT INTO appointments(id,salon_id,client_id,employee_id) VALUES(3,1,1,1)`)
  return async(kind='confirmation',patch={})=>{
    const row=(await db.query('SELECT id::text FROM whatsapp_outbox WHERE kind=$1 ORDER BY id DESC LIMIT 1',[kind])).rows[0]
    return appointmentDraft(db,{...scope,...patch},row.id)
  }
}
check('per-purpose language and ordered snapshots',async({db,decide})=>{
  const get=await setup(db,decide)
  await db.query('BEGIN READ ONLY')
  const a=await get(),b=await get('reminder')
  assert.equal(a.language,'hr')
  assert.equal(b.language,'en')
  assert.equal(b.delivery_authorized,false)
  assert.equal(a.values[3],'First, Second')
  assert.equal(a.values[4],'Ana')
  assert.doesNotMatch(JSON.stringify(a),/38591|Private|phone|payload/)
  await db.query('ROLLBACK')
})
check('scope',async({db,decide})=>{
  const get=await setup(db,decide)
  for(const patch of [{database:'wrong'},{salonId:'2'},{phoneId:'33333333'},{accountId:'33333333'}])
    assert.equal(await get('confirmation',patch),null)
  await assert.rejects(get('confirmation',{phoneId:null}),/WA_DRAFT_SCOPE/)
  await assert.rejects(appointmentDraft(db,scope,'0'),/WA_DRAFT_SCOPE/)
})
check('reschedule and cancellation',async({db,decide})=>{
  const get=await setup(db,decide)
  await db.query("UPDATE appointments SET starts_at=starts_at+interval '1 hour',updated_at=clock_timestamp() WHERE id=3")
  assert.equal(await get(),null)
  assert.equal((await get('change')).kind,'change')
  await db.query("UPDATE appointments SET status='cancelled',updated_at=clock_timestamp() WHERE id=3")
  assert.equal(await get('change'),null)
  assert.equal(await get('reminder'),null)
  assert.equal((await get('cancellation')).values.length,3)
})
check('withdrawn permission',async({db,decide})=>{
  const get=await setup(db,decide)
  await decide('appointment_updates','withdrawn')
  assert.equal(await get(),null)
  assert.equal((await get('reminder')).language,'en')
})
for(const [label,sql] of Object.entries({
  disabled:'UPDATE whatsapp_appointment_plans SET enabled=false',
  inactive:'UPDATE salons SET active=false',binding:'UPDATE whatsapp_inbox_bindings SET active=false',
  changed:"UPDATE clients SET phone_normalized='385920000001'",
  stop:`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
    VALUES(1,1,repeat('a',64),repeat('b',64),'message','fixture','1504902988','{"type":"text","from":"385910000000","text":{"body":"STOP"}}')`
}))check('no draft '+label,async({db,decide})=>{
  const get=await setup(db,decide);await db.query(sql);assert.equal(await get(),null)
})
check('invalid zone fails closed',async({db,decide})=>{
  const get=await setup(db,decide)
  await db.query("UPDATE salons SET timezone='Bad/Zone'")
  await assert.rejects(get(),/WA_TEMPLATE_TIMEZONE/)
})
