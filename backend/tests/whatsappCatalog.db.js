import test from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import {randomUUID} from 'node:crypto'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {catalog,readSnapshot,offers} from '../src/whatsapp/bookingCatalog.js'

const connectionString=process.env.DATABASE_URL
const database=decodeURIComponent(new URL(connectionString).pathname.slice(1))
inspectionOptions(['--test','--database',database,'--salon','1','--check'],process.env)
const now=Date.parse('2027-01-18T07:00:00Z')
function scenario(title,fn){
  test('W3.2 '+title,async()=>{
    const db=new pg.Client({connectionString,statement_timeout:8000})
    const schema='wa_cat_'+randomUUID().replaceAll('-','')
    await db.connect()
    let created=false
    try{
      const identity=(await db.query('SELECT current_database() n,host(inet_server_addr()) ip')).rows[0]
      assert.equal(identity.n,database)
      assert.ok(['127.0.0.1','::1'].includes(identity.ip))
      await db.query('CREATE SCHEMA '+schema)
      created=true
      await db.query('SET search_path='+schema)
      await db.query(`CREATE TABLE salons(id bigint,name text,timezone text,active boolean);
        INSERT INTO salons VALUES(1,'Studio','Europe/Zagreb',true),(2,'Other','UTC',true);
        CREATE TABLE services(id bigint,salon_id bigint,name text,category text,active boolean,price_cents integer,default_duration_minutes integer);
        INSERT INTO services VALUES(1,1,'Pranje','Kosa',true,1500,60),(2,2,'Private','Secret',true,1,1),(3,1,'Old','Kosa',false,2,2);
        CREATE TABLE employees(id bigint,salon_id bigint,name text,active boolean);
        INSERT INTO employees VALUES(1,1,'Ana',true),(2,2,'Private',true),(3,1,'Inactive',false);
        CREATE TABLE employee_services(employee_id bigint,service_id bigint,salon_id bigint);
        INSERT INTO employee_services VALUES(1,1,1),(2,1,1),(3,1,1);
        CREATE TABLE employee_working_hours(employee_id bigint,day_of_week integer,start_time time,end_time time);
        INSERT INTO employee_working_hours VALUES(1,1,'09:00','13:00');
        CREATE TABLE employee_date_overrides(employee_id bigint,date date,enabled boolean,start_time time,end_time time);
        CREATE TABLE employee_time_off(id bigint,employee_id bigint,start_date date,end_date date,type text,note text);
        CREATE TABLE employee_blocked_times(id bigint,employee_id bigint,starts_at timestamptz,ends_at timestamptz,type text,reason text);
        CREATE TABLE appointments(id bigint,employee_id bigint,service_id bigint,starts_at timestamptz,ends_at timestamptz,status text)`)
      const read=f=>readSnapshot(db,database,f)
      const data=await read(()=>catalog(db,'1'))
      const item=data.groups[0].items[0]
      const times=async(time=now)=> (await read(()=>offers(db,'1',item,time))).service.slots.map(v=>new Date(v.start).toISOString().slice(11,16))
      await fn({db,read,data,times,item})
    }finally{
      try{if(created)await db.query('DROP SCHEMA '+schema+' CASCADE')}finally{await db.end()}
    }
  })
}
scenario('active catalogue and salon scope',async({data,item,read,db})=>{
  assert.equal(data.groups.length,1)
  assert.equal(data.groups[0].items.length,1)
  assert.deepEqual(item,{id:'1',name:'Pranje',category:'Kosa',minutes:60,price:1500,qualified:true})
  await assert.rejects(read(()=>offers(db,'2',item,now)))
})
scenario('Zagreb local opening and earliest three',async({times})=>assert.deepEqual(await times(),['08:00','08:30','09:00']))
scenario('duration must fit working hours',async({times})=>assert.deepEqual(await times(now+3.75*3600000),['11:00']))
scenario('absence',async({times,db})=>{
  await db.query("INSERT INTO employee_time_off VALUES(1,1,'2027-01-18','2027-01-18','test',null)")
  assert.deepEqual(await times(),[])
})
scenario('override',async({times,db})=>{
  await db.query("INSERT INTO employee_date_overrides VALUES(1,'2027-01-18',true,'11:00','12:00')")
  assert.deepEqual(await times(),['10:00'])
})
scenario('blocked time and bookings',async({times,db})=>{
  await db.query(`INSERT INTO employee_blocked_times VALUES(1,1,'2027-01-18 08:00+00','2027-01-18 09:00+00','test',null);
    INSERT INTO appointments VALUES(1,1,1,'2027-01-18 09:30+00','2027-01-18 10:30+00','confirmed')`)
  assert.deepEqual(await times(),['10:30','11:00'])
  await db.query("UPDATE appointments SET status='cancelled'")
  assert.deepEqual(await times(),['09:00','09:30','10:00'])
})
scenario('inactive and foreign employees excluded',async({times,db})=>{
  await db.query('DELETE FROM employee_services WHERE employee_id=1')
  assert.deepEqual(await times(),[])
})
scenario('changed price closes offer',async({times,db})=>{
  await db.query('UPDATE services SET price_cents=5000')
  await assert.rejects(times(),/WA_CATALOG_SCOPE/)
})
scenario('read only and rollback',async({read,db})=>{
  await assert.rejects(read(()=>db.query('DELETE FROM services')),{code:'25006'})
  assert.equal((await db.query('SELECT * FROM services')).rowCount,3)
})
