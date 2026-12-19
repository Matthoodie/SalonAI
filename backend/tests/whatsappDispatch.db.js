import {up as settingsUp} from '../migrations/1798156800000_whatsapp-settings.js'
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
  test('dispatch DB '+label,async()=>{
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
      for(const step of [inbox,jobs,permissions,stops,renewal,up,workerUp,planning,dispatchUp,settingsUp])await step(pgm)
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
import {up as dispatchUp,down as dispatchDown} from '../migrations/1798070400000_whatsapp-dispatch.js'
import {testDispatch,inspectDispatch,templateFingerprint} from '../src/whatsapp/dispatch.js'
const good=async()=>({status:200,json:async()=>({messages:[{id:'wamid.fixture'}]})})
async function ready(db,decide){
  const read=await setup(db,decide)
  const draft=await read()
  const id=(await db.query("SELECT id FROM whatsapp_outbox WHERE kind='confirmation'")).rows[0].id
  await db.query('INSERT INTO wa_dispatch_policy VALUES(1,1,true,5,50000,10000)')
  await db.query(`INSERT INTO wa_template_approvals VALUES(1,1,$1,$2,$3,true,now()+interval '1 hour')`,
    [draft.name,draft.languageCode,templateFingerprint(scope,draft)])
  return id
}
const view=db=>inspectDispatch(db,scope)
const statusEvent=(db,status,recipient_id='385910000000')=>db.query(`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
    VALUES(1,1,$1,repeat('b',64),'status','wamid.fixture','1504902988',$2)`,
    [randomUUID().replaceAll('-','').repeat(2),{status,recipient_id}])
check('empty inspection',async({db})=>{
  const r=await view(db)
  assert.equal(r.policy_enabled,false)
  assert.equal(r.attempts,0)
  assert.deepEqual(r.outcomes,{})
  assert.equal(r.writes_performed,false)
  await assert.rejects(inspectDispatch(db,{...scope,database:'wrong'}))
})
check('fixed endpoint and template only',async({db,pool,decide})=>{
  const id=await ready(db,decide)
  let request
  const result=await testDispatch(pool,scope,id,async(url,opts)=>{request={url,opts};return good()})
  assert.equal(result.state,'accepted')
  assert.equal(result.delivery_confirmed,false)
  assert.equal(request.url,'https://graph.facebook.com/v27.0/22222222/messages')
  assert.equal(request.opts.redirect,'error')
  assert.equal(request.opts.method,'POST')
  const body=JSON.parse(request.opts.body)
  assert.equal(body.to,'385910000000')
  assert.equal(body.type,'template')
  assert.equal(body.template.language.code,'hr')
  assert.equal(body.template.components[0].parameters[3].text,'First, Second')
  assert.equal((await view(db)).reserved_30d_micros,'10000')
  assert.doesNotMatch(JSON.stringify(await view(db)),/38591|wamid|First|Ana|TEST_ONLY/)
})
for(const [key,sql] of Object.entries({
  disabled:'UPDATE wa_dispatch_policy SET enabled=false',
  inactive:'UPDATE salons SET active=false',binding:'UPDATE whatsapp_inbox_bindings SET active=false',
  changed:"UPDATE clients SET phone_normalized='385920000001'",
  cancelled:"UPDATE appointments SET status='cancelled',updated_at=clock_timestamp() WHERE id=3",
  withdrawn:"UPDATE whatsapp_permission_events SET decision='withdrawn'",
  expired:"UPDATE wa_template_approvals SET valid_until=now()-interval '1 second'",
  unapproved:'UPDATE wa_template_approvals SET approved=false',
  missing:'DELETE FROM wa_template_approvals',
  mismatch:"UPDATE wa_template_approvals SET fingerprint=repeat('a',64)",
  plan:'UPDATE whatsapp_appointment_plans SET enabled=false',
  stop:`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
    VALUES(1,1,repeat('a',64),repeat('b',64),'message','fixture','1504902988','{"type":"text","from":"385910000000","text":{"body":"STOP"}}')`
}))check('block '+key,async({pool,db,decide})=>{
  const id=await ready(db,decide)
  await db.query(sql)
  let n=0
  const r=await testDispatch(pool,scope,id,async()=>{n++;return good()})
  assert.equal(r.requests,0)
  assert.equal(n,0)
  assert.equal((await view(db)).attempts,0)
})
check('other salon or phone',async({pool,db,decide})=>{
  const id=await ready(db,decide)
  for(const patch of [{salonId:'2'},{phoneId:'77777777'},{accountId:'66666666'}])
    assert.equal((await testDispatch(pool,{...scope,...patch},id,good)).requests,0)
  assert.equal((await view(db)).attempts,0)
})
check('future reminder blocked despite approval',async({pool,db,decide})=>{
  const read=await setup(db,decide)
  const draft=await read('reminder')
  await db.query('INSERT INTO wa_dispatch_policy VALUES(1,1,true,5,50000,10000)')
  await db.query(`INSERT INTO wa_template_approvals VALUES(1,1,$1,$2,$3,true,now()+interval '1 hour')`,
    [draft.name,draft.languageCode,templateFingerprint(scope,draft)])
  const id=(await db.query("SELECT id FROM whatsapp_outbox WHERE kind='reminder'")).rows[0].id
  assert.equal((await testDispatch(pool,scope,id,good)).requests,0)
})
check('one concurrent winner',async({pool,db,decide})=>{
  const id=await ready(db,decide)
  let n=0
  await Promise.all(Array.from({length:6},()=>testDispatch(pool,scope,id,async()=>{n++;return good()})))
  assert.equal(n,1)
  assert.equal((await view(db)).attempts,1)
})
for(const field of ['max_24h=1','budget_30d_micros=10000'])check('parallel cap '+field,async({pool,db,decide})=>{
  const id=await ready(db,decide)
  await db.query('UPDATE wa_dispatch_policy SET '+field)
  await db.query("INSERT INTO appointment_items VALUES(4,1,1,1,'Next'); INSERT INTO appointments(id,salon_id,client_id,employee_id) VALUES(4,1,1,1)")
  const next=(await db.query("SELECT id FROM whatsapp_outbox WHERE appointment_id=4 AND kind='confirmation'")).rows[0].id
  const results=await Promise.all([id,next].map(x=>testDispatch(pool,scope,x,good)))
  assert.deepEqual(results.map(x=>x.state).sort(),['accepted','limit'])
  assert.equal((await view(db)).attempts,1)
})
for(const [expected,stub] of [['unknown',async()=>{throw Error('timeout')}],
  ['rejected',async()=>({status:401,json:async()=>({error:{code:190}})})]])check('no retry '+expected,async({pool,db,decide})=>{
  const id=await ready(db,decide)
  assert.equal((await testDispatch(pool,scope,id,stub)).state,expected)
  assert.equal((await testDispatch(pool,scope,id,good)).requests,0)
  assert.equal((await view(db)).outcomes[expected],1)
})
check('out of order webhook states and mismatched recipient',async({pool,db,decide})=>{
  const id=await ready(db,decide)
  await testDispatch(pool,scope,id,good)
  await statusEvent(db,'read','385910000001')
  assert.equal((await view(db)).outcomes.accepted,1)
  for(const status of ['sent','failed','delivered','read']){
    await statusEvent(db,status)
    assert.equal((await view(db)).outcomes[status],1)
  }
  await statusEvent(db,'sent')
  assert.deepEqual((await view(db)).outcomes,{read:1})
})
check('blocked after reservation',async({pool,db,decide})=>{
  const id=await ready(db,decide)
  const wrapper={connect:async()=>{
    const c=await pool.connect()
    return {release:b=>c.release(b),query:async(...a)=>{
      const r=await c.query(...a)
      if(a[0]==='COMMIT')await db.query('UPDATE wa_dispatch_policy SET enabled=false')
      return r
    }}
  }}
  assert.equal((await testDispatch(wrapper,scope,id,good)).requests,0)
  assert.equal((await view(db)).outcomes.blocked,1)
})
check('crash after commit',async({pool,db,decide})=>{
  const id=await ready(db,decide)
  const wrapper={connect:async()=>{
    const c=await pool.connect()
    return {release:b=>c.release(b),query:async(...a)=>{
      const r=await c.query(...a)
      if(a[0]==='COMMIT')throw Error('crash')
      return r
    }}
  }}
  await assert.rejects(testDispatch(wrapper,scope,id,good))
  assert.equal((await testDispatch(pool,scope,id,good)).requests,0)
  assert.equal((await view(db)).outcomes.unknown,1)
})
check('down and constraints',async({db,pgm})=>{
  await dispatchDown(pgm);await dispatchUp(pgm)
  await assert.rejects(db.query('INSERT INTO wa_dispatch_policy VALUES(1,2,true,1,10,5)'),{code:'23503'})
  await assert.rejects(db.query('INSERT INTO wa_dispatch_policy VALUES(1,1,true,1,10,15)'),{code:'23514'})
  await db.query('INSERT INTO wa_dispatch_policy VALUES(1,1,true,1,10,5)')
  await assert.rejects(dispatchDown(pgm),/WA_DISPATCH_DOWN_DENIED/)
})

import {readSettings,saveSettings} from '../src/whatsapp/settings.js'
const prefs={version:0,confirmation:true,change:false,cancellation:true,reminder:false,reminder_minutes:60}
check('settings preserve isolation and stay inactive',async({pool,db})=>{
  const result=await saveSettings(pool,'1','1',prefs)
  assert.deepEqual(result.preferences,{...prefs,version:1})
  assert.equal(result.policy_enabled,false)
  assert.equal(result.planning_enabled,false)
  assert.equal((await readSettings(db,'2')).preferences.version,0)
  assert.deepEqual(result.history,[])
  assert.equal(result.reserved_30d_micros,'0')
})
check('concurrent owner saves reject stale version',async({pool})=>{
  const outcomes=await Promise.allSettled([1,2].map(n=>saveSettings(pool,'1',String(n),prefs)))
  assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1)
  assert.equal(outcomes.find(r=>r.status==='rejected').reason.message,'WA_SETTINGS_STALE')
})
check('settings suppress reminder and change, preserve cancellation',async({pool,db,decide})=>{
  await setup(db,decide)
  await saveSettings(pool,'1','1',prefs)
  const kinds=async()=> (await db.query("SELECT kind FROM whatsapp_outbox WHERE state='queued'")).rows.map(r=>r.kind)
  assert.deepEqual(await kinds(),['confirmation'])
  await db.query("UPDATE appointments SET starts_at=starts_at+interval '1 hour',updated_at=clock_timestamp() WHERE id=3")
  assert.deepEqual(await kinds(),[])
  await db.query("UPDATE appointments SET status='cancelled',updated_at=clock_timestamp() WHERE id=3")
  assert.deepEqual(await kinds(),['cancellation'])
})
check('settings use client purpose language and reminder lead time',async({db,pool,decide})=>{
  await saveSettings(pool,'1','1',{...prefs,confirmation:false,reminder:true})
  await setup(db,decide)
  const rows=(await db.query("SELECT kind,language,scheduled_at=starts_at-interval '60 minutes' AS correct FROM whatsapp_outbox o JOIN appointments a ON a.id=o.appointment_id")).rows
  assert.deepEqual(rows,[{kind:'reminder',language:'en',correct:true}])
  await saveSettings(pool,'1','1',{...prefs,version:1,reminder:true,reminder_minutes:20})
  assert.equal((await db.query("SELECT state FROM whatsapp_outbox")).rows[0].state,'cancelled')
})
check('settings expose only summary, no message identifiers',async({db,decide})=>{
  const key=await ready(db,decide)
  await db.query(`INSERT INTO wa_dispatch_attempts(outbox_id,salon_id,binding_id,reserve_micros,fingerprint,recipient_key)
    VALUES($1,1,1,1200,repeat('a',64),wa_recipient_key(1,'385910000000'))`,[key])
  const s=await readSettings(db,'1')
  assert.equal(s.used_24h,1)
  assert.equal(s.reserved_30d_micros,'1200')
  assert.equal(s.history[0].outcome,'unknown')
  assert.deepEqual(Object.keys(s.history[0]).sort(),['kind','language','outcome','reserved_at'])
  assert.deepEqual((await readSettings(db,'2')).history,[])
})
check('dispatch rechecks disabled preference on queued row',async({db,pool,decide})=>{
  const id=await ready(db,decide)
  await db.query('INSERT INTO wa_notification_preferences(salon_id,confirmation,change,cancellation,reminder,reminder_minutes,version,updated_by) VALUES(1,false,true,true,true,60,1,1)')
  assert.equal((await testDispatch(pool,scope,id,good)).requests,0)
})

// W2.5 exercises the frontend contract and the mounted settings router.
// Every scenario uses check()'s disposable PostgreSQL schema. The only HTTP
// endpoint here is loopback. The provider transport is always injected.
import express from 'express'
import {once} from 'node:events'
import {createSettingsRouter} from '../src/whatsapp/settings.js'
import {settingsRequest} from '../../frontend/src/api/whatsappSettings.js'

async function withSettings(pool,run){
  const app=express()
  app.use(express.json(),(req,res,next)=>{
    req.currentUser={id:'1'}
    req.currentSalon={id:'1',active:true}
    req.currentMembership={userId:'1',salonId:'1',role:'owner',active:true}
    next()
  })
  app.use('/api/salon-setup/whatsapp',createSettingsRouter(pool))
  const server=app.listen(0,'127.0.0.1')
  try{
    await once(server,'listening')
    const request=(path,options)=>{
      assert.equal(path,'/api/salon-setup/whatsapp')
      return fetch('http://127.0.0.1:'+server.address().port+path,{...options,redirect:'error'})
    }
    await run(draft=>settingsRequest('1',undefined,draft,request))
  }finally{
    server.closeAllConnections()
    await new Promise(resolve=>server.close(resolve))
  }
}

const selected={...prefs,change:true,reminder:true}
const queued=async(db,kind)=>{
  const {rows}=await db.query("SELECT id FROM whatsapp_outbox WHERE salon_id=1 AND state='queued' AND kind=$1",[kind])
  assert.equal(rows.length,1,kind)
  return rows[0].id
}
async function allowDraft(db,id){
  const d=await appointmentDraft(db,scope,id)
  assert.equal(d.delivery_authorized,false)
  await db.query(`INSERT INTO wa_template_approvals VALUES(1,1,$1,$2,$3,true,now()+interval '1 hour')
    ON CONFLICT(binding_id,template_name,language_code) DO UPDATE SET fingerprint=excluded.fingerprint`,
    [d.name,d.languageCode,templateFingerprint(scope,d)])
  return d
}
const enableFixturePolicy=db=>db.query('INSERT INTO wa_dispatch_policy VALUES(1,1,true,5,50000,10000)')
const moveVisit=db=>db.query(`UPDATE appointments SET starts_at=starts_at+interval '2 hours',
  updated_at=updated_at+interval '1 second' WHERE id=3`)
const cancelVisit=db=>db.query(`UPDATE appointments SET status='cancelled',
  updated_at=updated_at+interval '1 second' WHERE id=3`)

for(const lang of ['hr','en']){
  check('W2.5 lifecycle '+lang,async({pool,db,decide})=>withSettings(pool,async ui=>{
    const initial=await ui()
    assert.equal(initial.preferences.version,0)
    const saved=await ui(selected)
    assert.equal(saved.planning_enabled,false)
    assert.equal(saved.policy_enabled,false)
    assert.equal(saved.preferences.version,1)
    await assert.rejects(ui(selected),/stale/)
    await db.query('UPDATE whatsapp_permission_events SET language=$1',[lang])
    await setup(db,decide)
    await enableFixturePolicy(db)
    const firstReminder=await queued(db,'reminder')
    assert.equal((await appointmentDraft(db,scope,firstReminder)).language,'en')
    const calls=[]
    const transport=async(url,options)=>{
      calls.push(JSON.parse(options.body))
      return {status:200,json:async()=>({messages:[{id:'wamid.test'+calls.length}]})}
    }
    for(const kind of ['confirmation','change','cancellation']){
      if(kind==='change'){
        await moveVisit(db)
        assert.equal(await appointmentDraft(db,scope,firstReminder),null)
        assert.notEqual(await queued(db,'reminder'),firstReminder)
      }
      if(kind==='cancellation'){
        await cancelVisit(db)
        assert.equal((await db.query("SELECT id FROM whatsapp_outbox WHERE state='queued' AND kind='reminder'")).rowCount,0)
      }
      const id=await queued(db,kind)
      assert.equal((await testDispatch(pool,scope,id,transport)).requests,0)
      const draft=await allowDraft(db,id)
      assert.equal(draft.kind,kind)
      assert.equal(draft.language,lang)
      assert.equal((await testDispatch(pool,scope,id,transport)).state,'accepted')
      assert.equal((await testDispatch(pool,scope,id,transport)).requests,0)
      const body=calls.at(-1)
      assert.equal(body.template.language.code,lang==='hr'?'hr':'en_US')
      assert.equal(body.template.name,'zrihtan_'+kind+'_v1')
      assert.deepEqual(body.template.components[0].parameters.map(p=>p.text),draft.values)
      for(const status of ['delivered','sent','read']){
        await db.query(`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
          VALUES(1,1,$1,repeat('b',64),'status',$2,'1504902988',$3)`,
          [randomUUID().replaceAll('-','').repeat(2),'wamid.test'+calls.length,{status,recipient_id:'385910000000'}])
      }
      const report=await ui()
      assert.equal(report.used_24h,calls.length)
      assert.equal(report.reserved_30d_micros,String(calls.length*10000))
      assert.equal(report.history.find(row=>row.kind===kind).outcome,'read')
      assert.doesNotMatch(JSON.stringify(report),/38591|wamid|First|Ana|TEST_ONLY/)
    }
    assert.equal(calls.length,3)
    assert.deepEqual((await readSettings(db,'2')).history,[])
  }))
}

check('W2.5 reminder crosses due time and uses its own language',async({pool,db,decide})=>withSettings(pool,async ui=>{
  await ui({...selected,confirmation:false,change:false})
  await setup(db,decide)
  await enableFixturePolicy(db)
  const future=await queued(db,'reminder')
  await allowDraft(db,future)
  let calls=0
  const mock=async(url,opts)=>{
    calls++
    assert.equal(JSON.parse(opts.body).template.language.code,'en_US')
    return good()
  }
  assert.equal((await testDispatch(pool,scope,future,mock)).requests,0)
  await db.query(`UPDATE appointments SET starts_at=clock_timestamp()+interval '60 minutes 2 seconds',
    updated_at=updated_at+interval '1 second' WHERE id=3`)
  const current=await queued(db,'reminder')
  assert.notEqual(current,future)
  await db.query(`SELECT pg_sleep(least(2.2,greatest(0,extract(epoch from scheduled_at-clock_timestamp()))+0.03))
    FROM whatsapp_outbox WHERE id=$1`,[current])
  assert.equal((await testDispatch(pool,scope,current,mock)).state,'accepted')
  assert.equal((await testDispatch(pool,scope,current,mock)).requests,0)
  assert.equal(calls,1)
  await statusEvent(db,'delivered')
  const result=await ui()
  assert.equal(result.history[0].language,'en')
  assert.equal(result.history[0].outcome,'delivered')
}))

for(const reason of ['STOP','withdraw','switch off','reschedule','contact change','binding revoked','missing approval']){
  check('W2.5 pending confirmation blocked after '+reason,async({pool,db,decide})=>withSettings(pool,async ui=>{
    const saved=await ui(selected)
    const id=await ready(db,decide)
    if(reason==='STOP')await db.query(`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
      VALUES(1,1,repeat('a',64),repeat('b',64),'message','fixture','1504902988','{"type":"text","from":"385910000000","text":{"body":"ODJAVA"}}')`)
    if(reason==='withdraw')await decide('appointment_updates','withdrawn')
    if(reason==='switch off')await ui({...saved.preferences,confirmation:false})
    if(reason==='reschedule')await moveVisit(db)
    if(reason==='contact change')await db.query("UPDATE clients SET phone_normalized='385920000001' WHERE id=1")
    if(reason==='binding revoked')await db.query('UPDATE whatsapp_inbox_bindings SET active=false WHERE id=1')
    if(reason==='missing approval')await db.query('DELETE FROM wa_template_approvals')
    let calls=0
    const result=await testDispatch(pool,scope,id,async()=>{calls++;return good()})
    assert.equal(result.requests,0)
    assert.equal(calls,0)
    const state=await ui()
    assert.equal(state.used_24h,0)
    assert.equal(state.reserved_30d_micros,'0')
    assert.deepEqual(state.history,[])
  }))
}

for(const limit of ['daily','budget','timeout']){
  check('W2.5 one reservation after '+limit,async({pool,db,decide})=>withSettings(pool,async ui=>{
    await ui(selected)
    const id=await ready(db,decide)
    if(limit==='daily')await db.query('UPDATE wa_dispatch_policy SET max_24h=1')
    if(limit==='budget')await db.query('UPDATE wa_dispatch_policy SET budget_30d_micros=10000')
    let calls=0
    const transport=async()=>{
      calls++
      if(limit==='timeout')throw Error('synthetic timeout')
      return good()
    }
    const result=await testDispatch(pool,scope,id,transport)
    assert.equal(result.state,limit==='timeout'?'unknown':'accepted')
    assert.equal((await testDispatch(pool,scope,id,transport)).state,'already_reserved')
    if(limit!=='timeout'){
      await moveVisit(db)
      const changeId=await queued(db,'change')
      await allowDraft(db,changeId)
      assert.equal((await testDispatch(pool,scope,changeId,transport)).state,'limit')
    }
    assert.equal(calls,1)
    const summary=await ui()
    assert.equal(summary.used_24h,1)
    assert.equal(summary.reserved_30d_micros,'10000')
    assert.equal(summary.history.length,1)
    assert.equal(summary.history[0].outcome,result.state)
  }))
}
