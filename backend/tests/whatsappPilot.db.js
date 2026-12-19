import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,randomInt} from 'node:crypto'
import pg from 'pg'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {pilot,inspectPilot} from '../src/whatsapp/bookingPilot.js'
const connectionString=process.env.DATABASE_URL
const database=decodeURIComponent(new URL(connectionString).pathname.slice(1))
inspectionOptions(['--test','--database',database,'--salon','1','--check'],process.env)
for(const scenario of ['confirm','decline','optout','unknown','rejected','wrong code','other sender','stale','two events','price change','inactive','duplicate run','lost final reply','stale client']){
  test('W3.5 DB '+scenario,async()=>{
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
      const add=async(body,sender=scope.sender,age=0)=>(await q(`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
        VALUES($1,$2,$3,$3,'message',$4,(floor(extract(epoch from clock_timestamp()))-$5::int)::text,$6) RETURNING id`,
        [binding,salon,randomUUID().replaceAll('-','').repeat(2),randomUUID(),age,{type:'text',from:sender,text:{body}}])).id
      const first=await add('W16')
      await q("INSERT INTO whatsapp_test_delivery(salon_id,binding_id,event_id,state,http_status,provider_id,finished_at) VALUES($1,$2,$3,'accepted',200,'wamid.example',now())",[salon,binding,first])
      let start,code,count=0,calls=0
      const run=()=>pilot(db,scope,{mode:'--test',announce:v=>{if(v.start)start=v.start},
        wait:async()=>{
          count++
          assert.ok(count<=4)
          if(count===1){
            if(scenario==='other sender')return void await add(start+' Gel','12025550174')
            if(scenario==='two events')await add('first')
            if(scenario==='inactive')await q('UPDATE whatsapp_inbox_bindings SET active=false WHERE id=$1',[binding])
            await add(start+' Gel',scope.sender,scenario==='stale'?900:0)
          }else if(scenario==='other sender'||scenario==='optout')await add('STOP')
          else if(count===2)await add('1')
          else{
            if(scenario==='stale client')await q('UPDATE clients SET active=false WHERE salon_id=$1',[salon])
            if(scenario==='price change')await q('UPDATE services SET price_cents=7000 WHERE id=$1',[service])
            await add(scenario==='decline'?'NE':scenario==='wrong code'?'DA':'DA '+code)
          }
        },send:async body=>{
          calls++
          if(calls===3&&scenario==='lost final reply')return {state:'unknown'}
          if(calls===2)code=body.match(/DA (\d{6})/)[1]
          return ['unknown','rejected'].includes(scenario)?{state:scenario}:{state:'accepted',id:'wamid.'+randomUUID()}
        }})
      if(['unknown','rejected','stale','two events','price change','inactive','lost final reply','stale client'].includes(scenario))await assert.rejects(run())
      else await run()
      const result=await inspectPilot(db,scope)
      const expected=['confirm','duplicate run','lost final reply'].includes(scenario)?1:0
      assert.equal(result.pilot_bookings,expected)
      assert.equal((await q('SELECT count(*)::int n FROM appointments WHERE salon_id=$1',[salon])).n,expected)
      if(scenario==='duplicate run')await assert.rejects(run())
      if(['stale','two events','inactive','other sender'].includes(scenario))assert.equal(calls,0)
      if(['unknown','rejected','optout'].includes(scenario))assert.equal(calls,1)
    }finally{
      try{
        if(salon){
          for(const table of ['wa_booking_pilot_turns','wa_booking_receipts','appointments','whatsapp_test_delivery','whatsapp_inbound_opt_outs','whatsapp_inbox_events','whatsapp_inbox_bindings'])
            await db.query('DELETE FROM '+table+' WHERE salon_id=$1',[salon])
          await db.query('DELETE FROM salons WHERE id=$1',[salon])
        }
      }finally{await db.end()}
    }
  })
}
