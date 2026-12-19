import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import pg from 'pg'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {commitBooking} from '../src/whatsapp/bookingCommit.js'
import {offers,catalog} from '../src/whatsapp/bookingCatalog.js'
const connectionString=process.env.DATABASE_URL
const database=decodeURIComponent(new URL(connectionString).pathname.slice(1))
inspectionOptions(['--test','--database',database,'--salon','1','--check'],process.env)

function scenario(label,run){
  test('W3.3 '+label,async()=>{
    const pool=new pg.Pool({connectionString,max:4,options:'-c search_path=public'})
    const query=(sql,args)=>pool.query(sql,args)
    let salonId
    try{
      const identity=(await query('SELECT current_database() n,host(inet_server_addr()) ip')).rows[0]
      assert.equal(identity.n,database)
      assert.ok(['127.0.0.1','::1'].includes(identity.ip))
      salonId=(await query("INSERT INTO salons(name,timezone) VALUES($1,'Europe/Zagreb') RETURNING id::text",['W33 '+randomUUID()])).rows[0].id
      const service=(await query("INSERT INTO services(salon_id,name,category,price_cents,default_duration_minutes) VALUES($1,'Fixture','Test',2000,30) RETURNING id",[salonId])).rows[0]
      const staff=[]
      for(const name of ['Ana','Zora']){
        const e=(await query('INSERT INTO employees(salon_id,name) VALUES($1,$2) RETURNING id::text',[salonId,name])).rows[0].id
        staff.push(e)
        await query('INSERT INTO employee_services(salon_id,employee_id,service_id) VALUES($1,$2,$3)',[salonId,e,service.id])
        await query("INSERT INTO employee_working_hours(employee_id,day_of_week,start_time,end_time) SELECT $1,d,'08:00','18:00' FROM generate_series(1,7) d",[e])
      }
      const sender='12025550173'
      for(const phone of [sender,'12025550174'])await query(`INSERT INTO clients(salon_id,name,phone_country_code,phone_number,phone_normalized)
        VALUES($1,'Synthetic','+1',$2,$3)`,[salonId,phone.slice(1),'+'+phone])
      const item=(await catalog(pool,salonId)).groups[0].items[0]
      const offered=await offers(pool,salonId,item,Date.now()+600000)
      const snapshot={...offered,salonId,issued:Date.now()}
      const slot=offered.service.slots[0]
      const result={phase:'proposal',proposal:{salonId,employeeId:slot.employeeId,serviceId:item.id,startsAt:new Date(slot.start).toISOString()}}
      const requestId=randomUUID()
      const book=async(patch={})=>{
        const db=await pool.connect()
        try{return await commitBooking(db,{mode:'--test',database,salonId,sender,requestId,...patch},snapshot,result)}
        finally{db.release()}
      }
      const rows=async()=> (await query('SELECT source,status,price_cents FROM appointments WHERE salon_id=$1',[salonId])).rows
      await run({pool,book,rows,salonId,staff,item,snapshot,slot,query})
    }finally{
      try{
        if(salonId){
          await query('DELETE FROM wa_booking_receipts WHERE salon_id=$1',[salonId])
          await query('DELETE FROM appointments WHERE salon_id=$1',[salonId])
          await query('DELETE FROM salons WHERE id=$1',[salonId])
        }
      }finally{await pool.end()}
    }
  })
}
scenario('confirmed appointment and repeat',async({book,rows})=>{
  const first=await book()
  assert.equal(first.state,'confirmed')
  assert.deepEqual(await rows(),[{source:'whatsapp',status:'confirmed',price_cents:2000}])
  assert.deepEqual(await book(),{state:'duplicate',appointment_id:first.appointment_id,booking_actions:0})
  await assert.rejects(book({sender:'12025550174'}),/KEY_USED/)
})
scenario('concurrent duplicate',async({book,rows})=>{
  const result=await Promise.all([book(),book()])
  assert.equal(result[0].appointment_id,result[1].appointment_id)
  assert.equal(result[0].booking_actions+result[1].booking_actions,1)
  assert.equal((await rows()).length,1)
})
scenario('two clients compete for a single slot',async({book,rows})=>{
  const r=await Promise.allSettled([book(),book({requestId:randomUUID(),sender:'12025550174'})])
  assert.equal(r.filter(x=>x.status==='fulfilled').length,1)
  assert.match(r.find(x=>x.status==='rejected').reason.message,/UNAVAILABLE/)
  assert.equal((await rows()).length,1)
})
scenario('distinct times and preferred employee',async({pool,snapshot,staff,salonId,item})=>{
  assert.equal(new Set(snapshot.service.slots.map(s=>s.start)).size,3)
  const {service}=await offers(pool,salonId,item,Date.now(),staff[1])
  assert.equal(service.slots.length,3)
  assert.ok(service.slots.every(s=>s.employeeId===staff[1]))
})
scenario('no match for unknown number',async({book,rows})=>{
  await assert.rejects(book({sender:'12025550179'}),/CLIENT/)
  assert.equal((await rows()).length,0)
})
for(const [field,sql] of Object.entries({
  price:'UPDATE services SET price_cents=2001 WHERE salon_id=$1',
  duration:'UPDATE services SET default_duration_minutes=45 WHERE salon_id=$1',
  qualification:'DELETE FROM employee_services WHERE salon_id=$1',
  inactive:'UPDATE employees SET active=false WHERE salon_id=$1',
  client:'UPDATE clients SET active=false WHERE salon_id=$1',
  schedule:'DELETE FROM employee_working_hours WHERE employee_id IN(SELECT id FROM employees WHERE salon_id=$1)'
}))scenario('reject changed '+field,async({book,rows,salonId,query})=>{
  await query(sql,[salonId])
  await assert.rejects(book(),/CHANGED|CLIENT|UNAVAILABLE/)
  assert.equal((await rows()).length,0)
})
