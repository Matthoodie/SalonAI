import {execFileSync} from 'node:child_process'
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,randomInt} from 'node:crypto'
import pg from 'pg'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {processTestInbox,watchTestInbox} from "../src/whatsapp/bookingSessions.js"
const connectionString=process.env.DATABASE_URL
const database=decodeURIComponent(new URL(connectionString).pathname.slice(1))
inspectionOptions(['--test','--database',database,'--salon','1','--check'],process.env)
for(const scenario of ['restart','rollback','two contacts','two salons','double','STOP','NE','expired','stale','unknown','lost final',
  'changed','inactive','other sender','misses','limit','repeat','watch','batch','english']){
  test('W4.1 DB '+scenario,async()=>{
    const db=new pg.Client({connectionString,options:'-c search_path=public',statement_timeout:8000})
    await db.connect()
    let salon,otherSalon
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
      const options={database,salonId:salon,bindingId:binding,language:scenario==='english'?'en':'hr'}
      const run=(opts={})=>processTestInbox(db,{...options,...opts})
      const ask=async(text,opts={})=>{
        await add(text)
        const rows=await run(opts)
        assert.equal(rows.length,1)
        return rows[0]
      }
      const restart=async()=>{
        if(scenario==='restart'){
          const child=`
            import pg from 'pg'
            import {processTestInbox} from '../src/whatsapp/bookingSessions.js'
            const db=new pg.Client({connectionString:process.env.DATABASE_URL})
            await db.connect()
            try{console.log(JSON.stringify(await processTestInbox(db,JSON.parse(process.argv[1]))))}
            finally{await db.end()}
          `
          return JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',child,JSON.stringify(options)],
            {cwd:new URL('.',import.meta.url),encoding:'utf8',timeout:20000}))
        }
        const other=new pg.Client({connectionString})
        await other.connect()
        try{return await processTestInbox(other,options)}finally{await other.end()}
      }
      const open=()=>q("SELECT snapshot,turns FROM wa_sessions WHERE salon_id=$1 AND state='open'",[salon])
      const count=async table=>(await q('SELECT count(*)::int n FROM '+table+' WHERE salon_id=$1',[salon])).n
      let expected=0
      if(scenario==='watch'){
        const worker=watchTestInbox(db,options,{cycles:3})
        const inject=async()=>{
          await new Promise(resolve=>setTimeout(resolve,80))
          await add('Gel')
        }
        const [report]=await Promise.all([worker,inject()])
        assert.deepEqual(report,{events:1,bookings:0,messages_sent:0,ai_calls:0})
        assert.equal((await open()).turns,1)
      }else if(scenario==='two contacts'){
        await q("INSERT INTO clients(salon_id,name,phone_country_code,phone_number,phone_normalized) VALUES($1,'Other','+1','2025550174','+12025550174')",[salon])
        await ask('Gel')
        const a=await open()
        await add('Gel','12025550174')
        await run()
        assert.equal(await count('wa_sessions'),2)
        await add('1','12025550174')
        await run()
        const b=await q("SELECT snapshot FROM wa_sessions WHERE salon_id=$1 AND turns=2",[salon])
        assert.notEqual(a.snapshot.clientId,b.snapshot.clientId)
        await ask('1')
        const wrong=b.snapshot.code===a.snapshot.code?'000000':b.snapshot.code
        await ask('DA '+wrong)
        assert.equal(await count('wa_booking_receipts'),0)
      }else if(scenario==='two salons'){
        await ask('Gel')
        const a=await open()
        otherSalon=(await q("INSERT INTO salons(name,timezone) VALUES($1,'Europe/Zagreb') RETURNING id",['other '+randomUUID()])).id
        const second=(await q("INSERT INTO whatsapp_inbox_bindings(salon_id,account_id,phone_id,active) VALUES($1,$2,'345679',true) RETURNING id",[otherSalon,String(randomInt(10000000,99999999))])).id
        await q("INSERT INTO clients(salon_id,name,phone_country_code,phone_number,phone_normalized) VALUES($1,'Other','+1','2025550173','+12025550173')",[otherSalon])
        await q(`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
          VALUES($1,$2,$3,$3,'message',$4,floor(extract(epoch from clock_timestamp()))::text,$5)`,
          [second,otherSalon,randomUUID().replaceAll('-','').repeat(2),randomUUID(),{type:'text',from:scope.sender,text:{body:'1'}}])
        await assert.rejects(run({bindingId:second}))
        assert.equal((await run({salonId:otherSalon,bindingId:second}))[0].outcome,'silent')
        assert.deepEqual(await open(),a)
      }else if(scenario==='batch'){
        await add('Gel')
        await add('1')
        assert.equal((await run({limit:1})).length,1)
        assert.equal((await run()).length,1)
        assert.equal((await open()).turns,2)
      }else if(scenario==='stale'){
        await add('Gel',scope.sender,901)
        assert.equal((await run())[0].outcome,'silent')
        assert.equal(await count('wa_sessions'),0)
      }else if(scenario==='misses'){
        await ask('xyz')
        await ask('xyz')
        assert.equal(await open(),undefined)
      }else if(scenario==='limit'){
        for(let i=0;i<6;i++)await ask('Gel')
        assert.equal(await open(),undefined)
      }else if(scenario==='unknown'){
        assert.equal((await ask('Gel',{simulateUnknown:true})).outcome,'uncertain')
        assert.equal((await ask('1')).outcome,'silent')
        assert.equal(await open(),undefined)
      }else{
        const offer=await ask('Gel kod Ane')
        assert.match(offer.message,/Ana/)
        const first=await open()
        assert.ok(first.snapshot.conversation.filter.employee)
        assert.equal(JSON.stringify(first).includes(scope.sender),false)
        if(scenario==='other sender'){
          await add('1','12025550174')
          assert.equal((await run())[0].outcome,'silent')
          assert.deepEqual(await open(),first)
        }
        await add('1')
        const selection=(await restart())[0]
        const pin=selection.message.match(/\d{6}/)?.[0]
        assert.ok(pin,selection.message)
        const yes=(scenario==='english'?'YES ':'DA ')+pin
        if(scenario==='expired')await q("UPDATE wa_sessions SET expires_at=now() WHERE salon_id=$1",[salon])
        if(scenario==='changed')await q('UPDATE services SET price_cents=3000 WHERE salon_id=$1',[salon])
        if(scenario==='inactive')await q('UPDATE clients SET active=false WHERE salon_id=$1',[salon])
        await add(['NE','STOP','repeat'].includes(scenario)?(scenario==='STOP'?'STOP':'NE'):yes)
        if(scenario==='rollback'){
          const fail={query:(sql,...args)=>{
            if(sql.includes('INSERT INTO wa_session_events'))throw Error('INTERRUPTED')
            return db.query(sql,...args)
          }}
          await assert.rejects(processTestInbox(fail,options),/INTERRUPTED/)
          assert.equal(await count('appointments'),0)
          assert.equal(await count('wa_booking_receipts'),0)
          assert.equal((await open()).turns,2)
          await restart()
        }else if(scenario==='double'){
          const rows=(await Promise.all([restart(),run()])).flat()
          assert.equal(rows.length,1)
          assert.equal(rows[0].booking_actions,1)
          await ask(yes)
        }else if(scenario==='lost final'){
          assert.equal((await run({simulateUnknown:true}))[0].outcome,'uncertain')
        }else await restart()
        if(['restart','rollback','double','lost final','english','other sender'].includes(scenario))expected=1
        assert.equal(await open(),undefined)
        if(scenario==='repeat'){
          await ask('Gel')
          assert.equal(await count('wa_sessions'),2)
        }
      }
      assert.deepEqual(await run(),[])
      assert.equal(await count('appointments'),expected)
      assert.equal(await count('wa_booking_receipts'),expected)
      assert.equal(await count('whatsapp_outbox'),0)
      assert.equal(await count('wa_session_events'),await count('whatsapp_inbox_events'))
    }finally{
      try{
        for(const salonId of [otherSalon,salon].filter(Boolean)){
          for(const table of ['wa_session_events','wa_sessions','wa_booking_receipts','appointments','whatsapp_test_delivery','whatsapp_inbound_opt_outs','whatsapp_inbox_events','whatsapp_inbox_bindings'])
            await db.query('DELETE FROM '+table+' WHERE salon_id=$1',[salonId])
          await db.query('DELETE FROM salons WHERE id=$1',[salonId])
        }
      }finally{await db.end()}
    }
  })
}
