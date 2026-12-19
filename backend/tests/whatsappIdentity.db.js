import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID,randomInt} from 'node:crypto'
import pg from 'pg'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {processTestInbox} from "../src/whatsapp/bookingSessions.js"
const connectionString=process.env.DATABASE_URL
const database=decodeURIComponent(new URL(connectionString).pathname.slice(1))
inspectionOptions(['--test','--database',database,'--salon','1','--check'],process.env)
for(const scenario of ['new','decline','wrong pin','new en','bad name','stale price','new race','duplicate contact',
  'pet','wrong pet','duplicate pet','archived','changed owner','renamed','mixed person','mixed pet','new grooming',
  'changed type','replay','rollback','parallel','price only','stop','pet en']){
  test('W4.2 DB '+scenario,async()=>{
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
      const options={database,salonId:salon,bindingId:binding,language:scenario.endsWith(' en')?'en':'hr'}
      const run=(opts={})=>processTestInbox(db,{...options,...opts})
      const ask=async(text,opts={})=>{
        await add(text)
        const rows=await run(opts)
        assert.equal(rows.length,1)
        return rows[0]
      }
      const fresh=['new','decline','wrong pin','new en','bad name','stale price','new race','new grooming','replay','rollback','parallel','price only','stop'].includes(scenario)
      const business=scenario.startsWith('mixed')?'mixed':scenario==='new grooming'||(!fresh&&scenario!=='duplicate contact')?'grooming':'hair'
      const en=options.language==='en'
      await q('INSERT INTO salon_setup(salon_id,business_type) VALUES($1,$2)',[salon,business])
      if(fresh)scope.sender='12025550177'
      const client=(await q('SELECT id FROM clients WHERE salon_id=$1',[salon])).id
      const other=(await q("INSERT INTO clients(salon_id,name,phone_country_code,phone_number,phone_normalized) VALUES($1,'Other','+1','2025550174','+12025550174') RETURNING id",[salon])).id
      const pet=async(owner,name)=>(await q("INSERT INTO client_pets(salon_id,client_id,name,species) VALUES($1,$2,$3,'dog') RETURNING id",[salon,owner,name])).id
      const luna=await pet(client,'Luna')
      await pet(client,'Roki')
      await pet(other,'Max')
      if(scenario==='duplicate pet')await pet(client,'Luna')
      if(scenario==='duplicate contact')await q("UPDATE clients SET phone_number='2025550173',phone_normalized='+12025550173' WHERE id=$1",[other])
      const count=async table=>(await q('SELECT count(*)::int n FROM '+table+' WHERE salon_id=$1',[salon])).n
      const ready=['new','new en','pet','mixed person','mixed pet','replay','rollback','parallel','pet en'].includes(scenario)
      const offer=await ask(scenario==='price only'?'Koliko košta Gel?':'Želim termin za Gel')
      if(['duplicate contact','new grooming'].includes(scenario)){
        assert.match(offer.message,/salonu/)
      }else if(scenario==='price only'){
        assert.match(offer.message,/20,00/)
      }else{
        assert.match(offer.message,/Ana/)
        const prompt=await ask('1')
        assert.doesNotMatch(prompt.message,/Luna|Roki|Max|\d{6}/)
        const reply=fresh?(en?'NAME Iva Smith':'IME Iva Kovač'):
          scenario==='mixed person'?'JA':scenario==='mixed pet'?'LJUBIMAC Luna':'Luna'
        const invalid=['wrong pet','duplicate pet','bad name'].includes(scenario)
        const details=await ask(invalid?(scenario==='wrong pet'?'Max':scenario==='bad name'?'IME A1':'Luna'):reply)
        assert.equal(await count('clients'),2)
        assert.equal(await count('appointments'),0)
        if(invalid){
          assert.doesNotMatch(details.message,/\d{6}/)
          assert.match((await ask('xyz')).message,/salonu/)
        }else{
          const pin=details.message.match(/\d{6}/)?.[0]
          assert.ok(pin,details.message)
          if(!fresh&&scenario!=='mixed person')assert.match(details.message,/Luna/)
          if(scenario==='new race')await q("UPDATE clients SET phone_number='2025550177',phone_normalized='+12025550177' WHERE id=$1",[other])
          if(scenario==='stale price')await q('UPDATE services SET price_cents=1100 WHERE id=$1',[service])
          if(scenario==='archived')await q('UPDATE client_pets SET active=false WHERE id=$1',[luna])
          if(scenario==='renamed')await q("UPDATE client_pets SET name='Lulu' WHERE id=$1",[luna])
          if(scenario==='changed owner')await q('UPDATE client_pets SET client_id=$1 WHERE id=$2',[other,luna])
          if(scenario==='changed type')await q("UPDATE salon_setup SET business_type='hair' WHERE salon_id=$1",[salon])
          const yes=(en?'YES ':'DA ')+pin
          await add(({decline:'NE','wrong pin':'DA 000000',stop:'STOP'})[scenario]??yes)
          if(scenario==='rollback'){
            const broken={query:(sql,...args)=>{
              if(sql.includes('INSERT INTO wa_session_events'))throw Error('INTERRUPTED')
              return db.query(sql,...args)
            }}
            await assert.rejects(processTestInbox(broken,options),/INTERRUPTED/)
            assert.equal(await count('clients'),2)
            assert.equal(await count('appointments'),0)
          }
          if(scenario==='parallel'){
            const db2=new pg.Client({connectionString})
            await db2.connect()
            try{await Promise.all([run(),processTestInbox(db2,options)])}finally{await db2.end()}
          }else await run()
          if(scenario==='replay')await ask(yes)
        }
      }
      assert.equal(await count('clients'),fresh&&ready?3:2)
      assert.equal(await count('appointments'),Number(ready))
      assert.equal(await count('wa_booking_receipts'),Number(ready))
      assert.equal(await count('whatsapp_outbox'),0)
      if(ready){
        const row=await q(`SELECT a.pet_id,a.recipient_type,c.name,c.phone_normalized FROM appointments a
          JOIN clients c ON c.id=a.client_id AND c.salon_id=a.salon_id WHERE a.salon_id=$1`,[salon])
        const grooming=!fresh&&scenario!=='mixed person'
        assert.equal(row.recipient_type,grooming?'pet':'person')
        assert.equal(row.pet_id,grooming?luna:null)
        assert.equal(row.phone_normalized,'+'+scope.sender)
        if(fresh)assert.equal(row.name,en?'Iva Smith':'Iva Kovač')
        assert.equal((await q('SELECT snapshot FROM wa_sessions WHERE salon_id=$1',[salon])).snapshot,null)
      }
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
