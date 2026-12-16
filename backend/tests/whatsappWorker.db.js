import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {up as inboxUp} from '../migrations/1796601600000_create-whatsapp-inbox.js'
import {up} from '../migrations/1796860800000_create-whatsapp-processing-jobs.js'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {createProcessingRepository} from '../src/whatsapp/processingRepository.js'
import {runWorker} from '../src/whatsapp/processingWorker.js'
const u=new URL(process.env.DATABASE_URL||'invalid:'),database=decodeURIComponent(u.pathname.slice(1))
inspectionOptions(['--test','--database',database,'--salon','1','--check'],process.env)
const {default:pg}=await import('pg');const pool=new pg.Pool({connectionString:u.toString(),max:12,connectionTimeoutMillis:5000,statement_timeout:10000});after(()=>pool.end())
async function fixture(run) {
 const db=await pool.connect(),schema='wa_batch_'+randomUUID().replaceAll('-','')
 try{
  assert.equal((await db.query('SELECT current_database() name')).rows[0].name,database)
  await db.query(`CREATE SCHEMA "${schema}"`);await db.query(`SET search_path TO "${schema}"`)
  await db.query('CREATE TABLE salons(id bigint PRIMARY KEY);INSERT INTO salons VALUES(1),(2)')
  await inboxUp({sql:s=>db.query(s)});await up({sql:s=>db.query(s)})
  await db.query("INSERT INTO whatsapp_inbox_bindings(salon_id,account_id,phone_id,active) VALUES(1,'111111111','222222222',true),(2,'333333333','444444444',true)")
  await db.query(`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
   VALUES(1,1,repeat('a',64),repeat('b',64),'message','PRIVATE','1504902988','{"type":"text","text":{"body":"PRIVATE"}}'),
   (2,2,repeat('c',64),repeat('d',64),'status','OTHER_PRIVATE','1504902988','{"status":"delivered"}')`)
  const scoped={async connect(){const c=await pool.connect();try{await c.query(`SET search_path TO "${schema}"`);return c}catch(e){c.release();throw e}}}
  const repo=createProcessingRepository(scoped),s={salonId:'1',eventId:'1',accountId:'111111111',phoneId:'222222222'}
  const expire=()=>db.query("UPDATE whatsapp_processing_jobs SET lease_until=clock_timestamp()-interval '1 second' WHERE event_id=1")
  const ready=()=>db.query("UPDATE whatsapp_processing_jobs SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE event_id=1")
  await run({db,repo,s,expire,ready,scoped})
 }finally{try{await db.query('ROLLBACK');await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await db.query('RESET search_path')}finally{db.release()}}
}
function worker(f,action='--run',limit=1,cycles=1,wait) {
 const args=['--test','--database',database,'--salon','1',action,'--limit',String(limit)]
 if(cycles!==1)args.push('--cycles',String(cycles))
 return runWorker(args,{APP_ENV:'test',DATABASE_URL:u.toString(),WHATSAPP_PROCESSING_MODE:'batch',
  WHATSAPP_MESSAGING_ACCOUNT_ID:f.s.accountId,WHATSAPP_PHONE_NUMBER_ID:f.s.phoneId},
  async()=>({...f.scoped,end:async()=>{}}),wait)
}
test('batch DB: preview does not create job or leak content',()=>fixture(async f=>{
 const r=await worker(f,'--check')
 assert.deepEqual(r.selected_ids,['1']);assert.equal(await f.repo.inspect(f.s),null)
 assert.ok(!JSON.stringify(r).includes('PRIVATE'));assert.equal(r.writes_performed,false)
}))
test('batch DB: done skipped even though inbox still pending',()=>fixture(async f=>{
 const before=(await f.db.query('SELECT * FROM whatsapp_inbox_events ORDER BY id')).rows
 const a=await worker(f);assert.equal(a.cycles[0].items[0].outcome,'text_ready')
 const b=await worker(f);assert.equal(b.cycles[0].selected,0);assert.equal(b.counts.done,'1')
 assert.equal((await f.repo.inspect(f.s)).attempts,1)
 assert.deepEqual((await f.db.query('SELECT * FROM whatsapp_inbox_events ORDER BY id')).rows,before)
}))
test('batch DB: concurrent runs produce only one successful claim',()=>fixture(async f=>{
 const all=await Promise.all([worker(f),worker(f),worker(f)])
 assert.ok(all.every(x=>x.ok));assert.equal(all.flatMap(x=>x.cycles[0].items).filter(i=>i.claimed).length,1)
}))
test('batch DB: active lease skipped and expired lease recovered',()=>fixture(async f=>{
 const old=await f.repo.claim(f.s)
 const a=await worker(f);assert.equal(a.counts.busy,'1');assert.equal(a.cycles[0].selected,0)
 await f.expire();const b=await worker(f);assert.equal(b.cycles[0].items[0].attempts,2)
 await assert.rejects(f.repo.finish(f.s,old.token,'text_ready'),{code:'WA_PROCESS_LEASE_LOST'})
}))
test('batch DB: retry only once due',()=>fixture(async f=>{
 const a=await f.repo.claim(f.s);await f.repo.finish(f.s,a.token,null)
 const b=await worker(f);assert.equal(b.counts.waiting,'1');assert.equal(b.cycles[0].selected,0)
 await f.ready();assert.equal((await worker(f)).counts.done,'1')
}))
test('batch DB: terminal failure remains visible without extra attempts',()=>fixture(async f=>{
 for(let n=0;n<3;n++){await f.repo.claim(f.s);await f.expire()}
 const a=await worker(f);assert.equal(a.counts.failed,'1')
 assert.equal((await worker(f)).cycles[0].selected,0);assert.equal((await f.repo.inspect(f.s)).attempts,3)
}))
test('batch DB: inactive binding stops run',()=>fixture(async f=>{
 await f.db.query('UPDATE whatsapp_inbox_bindings SET active=false')
 const r=await worker(f);assert.equal(r.error,'WORKER_BINDING');assert.equal(r.database_writes_possible,false)
}))
test('batch DB: cycles respect limit, delay and salon isolation',()=>fixture(async f=>{
 await f.db.query(`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
 VALUES(1,1,repeat('e',64),repeat('f',64),'status','third','1504902988','{}')`)
 const delays=[];const r=await worker(f,'--run',1,3,async ms=>delays.push(ms))
 assert.deepEqual(delays,[15000,15000]);assert.deepEqual(r.cycles.map(c=>c.selected),[1,1,0])
 assert.equal(r.counts.total,'2');assert.equal(r.counts.done,'2')
 assert.equal((await f.db.query('SELECT count(*) n FROM whatsapp_processing_jobs WHERE salon_id=2')).rows[0].n,'0')
}))
