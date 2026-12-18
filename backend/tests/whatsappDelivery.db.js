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
  test('test delivery DB '+label,async()=>{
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
      for(const step of [inbox,jobs,permissions,stops,renewal,up,workerUp,delivery])await step(pgm)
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
import {up as delivery,down as removeDelivery} from '../migrations/1797897600000_whatsapp-test-delivery.js'
import {inspectDelivery,reserveAndReply} from '../src/whatsapp/testDelivery.js'
const scope={database,salonId:'1',accountId:'11111111',phoneId:'22222222',recipient:'385910000000'}
const accepted=async()=>({state:'accepted',id:'wamid.fixture',http:200})
async function inbound(db,body='ZRIHTAN W16 TEST',age=0,from=scope.recipient,status=null){
  await db.query(`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
    VALUES(1,1,$1,repeat('b',64),$2,$3,floor(extract(epoch from now())-$4::integer)::bigint::text,$5)`,
    [randomUUID().replaceAll('-','').repeat(2),status?'status':'message',status?'wamid.fixture':randomUUID(),age,
    status?{status}:{type:'text',from,text:{body}}])
}
check('inspection empty',async({db})=>{
  const r=await inspectDelivery(db,scope)
  assert.equal(r.slot_used,false)
  assert.equal(r.binding_matches,true)
  assert.equal(r.outbox_total,0)
  assert.equal(r.writes_performed,false)
  assert.equal(r.automatic_sending,false)
  await assert.rejects(inspectDelivery(db,{...scope,database:'wrong'}))
})
for(const [label,setup,overrides] of [
  ['empty',async()=>{}],['wrong phrase',db=>inbound(db,'hello')],
  ['old',db=>inbound(db,undefined,610)],['future',db=>inbound(db,undefined,-90)],
  ['other sender',db=>inbound(db,undefined,0,'385920000000')],
  ['other phone',inbound,{phoneId:'33333333'}],['other account',inbound,{accountId:'33333333'}],
  ['wrong database',inbound,{database:'wrong'}],
  ['newer message',async db=>{await inbound(db);await inbound(db,'hello')}],
  ['prior STOP',async db=>{await inbound(db,'STOP');await inbound(db)}],
  ['unresolved STOP',async db=>{await inbound(db,'STOP',0,'?');await inbound(db)}],
  ['inactive binding',async db=>{await inbound(db);await db.query('UPDATE whatsapp_inbox_bindings SET active=false')}],
  ['inactive salon',async db=>{await inbound(db);await db.query('UPDATE salons SET active=false')}]
]){
  check('block '+label,async({db})=>{
    await setup(db)
    let calls=0
    const r=await reserveAndReply(db,{...scope,...overrides},async()=>{calls++;return accepted()})
    assert.equal(r.requests,0)
    assert.equal(calls,0)
    assert.equal((await inspectDelivery(db,scope)).slot_used,false)
  })
}
check('concurrent attempts consume exactly one slot',async({db,pool})=>{
  await inbound(db)
  let calls=0
  const list=await Promise.all(Array.from({length:6},()=>reserveAndReply(pool,scope,async()=>{calls++;return accepted()})))
  assert.equal(calls,1)
  assert.equal(list.filter(x=>x.state==='accepted').length,1)
  await inbound(db)
  assert.equal((await reserveAndReply(db,scope,accepted)).requests,0)
})
check('no retry on connection loss',async({db})=>{
  await inbound(db)
  assert.equal((await reserveAndReply(db,scope,async()=>{throw Error('lost')})).state,'unknown')
  assert.equal((await reserveAndReply(db,scope,accepted)).requests,0)
  assert.equal((await inspectDelivery(db,scope)).attempt_state,'unknown')
})
check('rejection terminal',async({db})=>{
  await inbound(db)
  await reserveAndReply(db,scope,async()=>({state:'rejected',http:401}))
  assert.equal((await inspectDelivery(db,scope)).attempt_state,'rejected')
  assert.equal((await reserveAndReply(db,scope,accepted)).requests,0)
})
check('accepted vs delivered, sanitized status view',async({db})=>{
  await inbound(db)
  const r=await reserveAndReply(db,scope,accepted)
  assert.equal(r.delivery_confirmed,false)
  assert.deepEqual((await inspectDelivery(db,scope)).statuses,[])
  await inbound(db,'',0,null,'delivered')
  await inbound(db,'',0,null,'read')
  const info=await inspectDelivery(db,scope)
  assert.deepEqual(info.statuses,['delivered','read'])
  assert.doesNotMatch(JSON.stringify(info),/wamid|38591|11111111|22222222/)
})
check('STOP between reservation and transport',async({db})=>{
  await inbound(db)
  const wrapper={query:async(...a)=>{
    const r=await db.query(...a)
    if(r.command==='INSERT')await inbound(db,'STOP')
    return r
  }}
  assert.deepEqual(await reserveAndReply(wrapper,scope,accepted),{state:'blocked',requests:0,delivery_confirmed:false})
})
check('crash leaves durable reservation',async({db})=>{
  await inbound(db)
  const wrapper={query:async(...a)=>{
    const r=await db.query(...a)
    if(r.command==='INSERT')throw Error('crash')
    return r
  }}
  await assert.rejects(reserveAndReply(wrapper,scope,accepted))
  assert.equal((await inspectDelivery(db,scope)).attempt_state,'unknown')
  assert.equal((await reserveAndReply(db,scope,accepted)).requests,0)
})
check('down protected',async({db,pgm})=>{
  await removeDelivery(pgm)
  await delivery(pgm)
  await inbound(db)
  await reserveAndReply(db,scope,accepted)
  await assert.rejects(removeDelivery(pgm),/WA_TEST_DELIVERY_NOT_EMPTY/)
})
