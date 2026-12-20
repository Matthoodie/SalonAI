import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,randomInt} from 'node:crypto'
import pg from 'pg'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {controlledStep} from "../src/whatsapp/bookingSessions.js"
import {beginControl,retryControl} from "../src/whatsapp/bookingControl.js"
const connectionString=process.env.DATABASE_URL
const database=decodeURIComponent(new URL(connectionString).pathname.slice(1))
inspectionOptions(['--test','--database',database,'--salon','1','--check'],process.env)
for(const scenario of ['number lock','empty restart','confirm','quote','plain','retry once','stale da','plain concurrent','replay','restart','wrong quote','wrong pin','old','foreign',
  'reject','lost','crash','lost final','stop','expired','disable','wrong challenge','concurrent','change','burst','limit']){
  test('W4.3 DB '+scenario,async()=>{
    const db=new pg.Client({connectionString,options:'-c search_path=public',statement_timeout:8000})
    await db.connect()
    let salon
    const q=async(sql,args)=>(await db.query(sql,args)).rows[0]
    try{
      const r=await q('SELECT current_database() n,host(inet_server_addr()) ip')
      assert.equal(r.n,database)
      assert.ok(['127.0.0.1','::1'].includes(r.ip))
      salon=(await q("INSERT INTO salons(name,timezone) VALUES($1,'Europe/Zagreb') RETURNING id",['pilot '+randomUUID()])).id
      const scope={database,salonId:salon,accountId:String(randomInt(10000000,99999999)),phoneId:'345678',sender:'12025550173'}
      const service=(await q("INSERT INTO services(salon_id,name,category,price_cents,default_duration_minutes) VALUES($1,'Gel','Test',2000,30) RETURNING id",[salon])).id
      const employee=(await q("INSERT INTO employees(salon_id,name) VALUES($1,'Ana') RETURNING id",[salon])).id
      await q("INSERT INTO employee_services(salon_id,employee_id,service_id) VALUES($1,$2,$3)",[salon,employee,service])
      await q("INSERT INTO employee_working_hours(employee_id,day_of_week,start_time,end_time) SELECT $1,d,'08:00','18:00' FROM generate_series(1,7) d",[employee])
      await q("INSERT INTO clients(salon_id,name,phone_country_code,phone_number,phone_normalized) VALUES($1,'Pilot','+1','2025550173','+12025550173')",[salon])
      const binding=(await q('INSERT INTO whatsapp_inbox_bindings(salon_id,account_id,phone_id,active) VALUES($1,$2,$3,true) RETURNING id',[salon,scope.accountId,scope.phoneId])).id
      const add=async(body,sender=scope.sender,age=0,quote=null)=>(await q(`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
        VALUES($1,$2,$3,$3,'message',$4,(floor(extract(epoch from clock_timestamp()))-$5::int)::text,$6) RETURNING id`,
        [binding,salon,randomUUID().replaceAll('-','').repeat(2),randomUUID(),age,{type:'text',from:sender,...(quote?{context:{id:quote}}:{}),text:{body}}])).id
      const first=await add('W16')
      await q("INSERT INTO whatsapp_test_delivery(salon_id,binding_id,event_id,state,http_status,provider_id,finished_at) VALUES($1,$2,$3,'accepted',200,'wamid.example',now())",[salon,binding,first])
      Object.assign(scope,{mode:'--test',bindingId:binding,clientId:(await q('SELECT id::text FROM clients WHERE salon_id=$1',[salon])).id})
      const start=await beginControl(db,scope)
      await assert.rejects(beginControl(db,scope))
      let calls=0,pin
      const deliver=async body=>{
        calls++
        if(scenario==='crash')throw Error('INTERRUPTED')
        if(scenario==='lost'||(scenario==='lost final'&&calls===3))return {state:'unknown'}
        if(scenario==='reject')return {state:'rejected'}
        pin=body.match(/DA (\d{6})/)?.[1]
        return {state:'accepted',id:'wamid.test'+calls}
      }
      const run=()=>controlledStep(db,scope,deliver)
      const second=async()=>{
        const other=new pg.Client({connectionString})
        await other.connect()
        try{return await controlledStep(other,scope,deliver)}finally{await other.end()}
      }
      assert.equal((await run()).state,'waiting')
      await add((scenario==='wrong challenge'?'bad':start)+' Gel',scenario==='foreign'?'12025550174':scope.sender,scenario==='old'?240:0)
      if(scenario==='burst')await add('1')
      if(scenario==='disable')await q('UPDATE wa_booking_controls SET enabled=false WHERE salon_id=$1',[salon])
      if(scenario==='expired')await q("UPDATE wa_booking_controls SET expires_at=now() WHERE salon_id=$1",[salon])
      if(scenario==='number lock'){
        const other=new pg.Client({connectionString})
        await other.connect()
        try{
          await db.query('BEGIN')
          await db.query("SELECT pg_advisory_xact_lock(hashtextextended('wa-client/'||$1::text||'/12025550179',0))",[salon])
          await other.query("SET lock_timeout='250ms'")
          const insert=number=>other.query("INSERT INTO clients(salon_id,name,phone_country_code,phone_number,phone_normalized) VALUES($1,'Lock','+1',$2,$3)",[salon,number,'+1'+number])
          await insert('2025550178')
          await assert.rejects(insert('2025550179'),{code:'55P03'})
        }finally{await db.query('ROLLBACK');await other.end()}
      }else if(scenario==='empty restart'){
        await q("UPDATE wa_booking_controls SET expires_at=now() WHERE salon_id=$1",[salon])
        assert.match(await beginControl(db,scope),/^W43 /)
        assert.equal((await run()).state,'waiting')
      }else if(['burst','wrong challenge','old'].includes(scenario))await assert.rejects(run())
      else if(scenario==='foreign')assert.equal((await run()).state,'waiting')
      else if(['disable','expired'].includes(scenario))assert.equal((await run()).state,'off')
      else if(scenario==='crash'){
        await assert.rejects(run(),/INTERRUPTED/)
        assert.equal((await second()).state,'blocked')
        assert.equal(calls,1)
      }else if(['reject','lost'].includes(scenario)){
        assert.equal((await run()).finished,true)
        assert.equal((await run()).state,'off')
        assert.equal(calls,1)
      }else{
        assert.equal((await run()).state,'accepted')
        if(scenario==='limit'){
          for(let i=0;i<5;i++){await add('Gel');await run()}
          assert.equal(calls,6)
          assert.equal((await run()).state,'off')
        }else if(scenario==='stop'){
          await add('STOP')
          await assert.rejects(run())
          assert.equal(calls,1)
        }else{
          await add('1')
          await second()
          pin=(await q("SELECT snapshot->>'code' pin FROM wa_sessions WHERE salon_id=$1",[salon])).pin
          assert.ok(pin)
          const agePrompt=()=>q("UPDATE wa_booking_replies SET accepted_at=clock_timestamp()-interval '3 seconds' WHERE salon_id=$1 AND turn=2",[salon])
          if(['plain','plain concurrent','change'].includes(scenario))await agePrompt()
          if(scenario==='stale da')await q("UPDATE wa_booking_replies SET accepted_at=now()-interval '3 minutes' WHERE salon_id=$1",[salon])
          if(scenario==='retry once'){
            for(const word of ['DA','da']){
              await q("UPDATE wa_booking_replies SET accepted_at=NULL WHERE salon_id=$1",[salon])
              await add(word)
              await run()
            }
            assert.equal(calls,4)
            await assert.rejects(retryControl(db,scope))
            await q("UPDATE wa_booking_controls SET expires_at=now() WHERE salon_id=$1",[salon])
            await assert.rejects(retryControl(db,scope))
            for(let i=1;i<=4;i++)await q(`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
              VALUES($1,$2,$3,$3,'status',$4,'1','{"status":"read"}')`,[binding,salon,randomUUID().replaceAll('-','').repeat(2),'wamid.test'+i])
            await assert.rejects(beginControl(db,scope))
            const retry=await retryControl(db,scope)
            assert.notEqual(retry,start)
            await assert.rejects(retryControl(db,scope))
            await add(retry+' Gel')
            await second()
            await add('1')
            await run()
            await agePrompt()
          }
          if(scenario==='change')await q('UPDATE services SET price_cents=7000 WHERE id=$1',[service])
          const yes=['quote','wrong quote','plain','change','stale da','plain concurrent','retry once'].includes(scenario)?'da':scenario==='wrong pin'?'DA 000000':'DA '+pin
          await add(yes,scope.sender,0,scenario==='quote'?'wamid.test2':scenario==='wrong quote'?'wamid.test1':null)
          if(scenario==='wrong quote')await assert.rejects(run())
          else if(['concurrent','plain concurrent'].includes(scenario))await Promise.all([run(),second()])
          else await second()
          if(scenario==='replay'){await add(yes);assert.equal((await run()).state,'off')}
          assert.equal(calls,scenario==='wrong quote'?2:scenario==='retry once'?7:3)
        }
      }
      const expected=Number(['plain','plain concurrent','retry once','confirm','quote','replay','restart','lost final','concurrent'].includes(scenario))
      for(const table of ['appointments','wa_booking_receipts'])
        assert.equal((await q('SELECT count(*)::int n FROM '+table+' WHERE salon_id=$1',[salon])).n,expected)
      assert.equal((await q('SELECT count(*)::int n FROM wa_booking_replies WHERE salon_id=$1',[salon])).n,calls)
      assert.equal((await q('SELECT count(*)::int n FROM whatsapp_outbox WHERE salon_id=$1',[salon])).n,0)
    }finally{
      try{
        if(salon){
          for(const table of ['wa_booking_replies','wa_booking_controls','wa_session_events','wa_sessions','wa_booking_receipts','appointments','whatsapp_test_delivery','whatsapp_inbound_opt_outs','whatsapp_inbox_events','whatsapp_inbox_bindings'])
            await db.query('DELETE FROM '+table+' WHERE salon_id=$1',[salon])
          await db.query('DELETE FROM salons WHERE id=$1',[salon])
        }
      }finally{await db.end()}
    }
  })
}
