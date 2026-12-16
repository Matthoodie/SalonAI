import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {up as inboxUp} from '../migrations/1796601600000_create-whatsapp-inbox.js'
import {up,down} from '../migrations/1796860800000_create-whatsapp-processing-jobs.js'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {createProcessingRepository} from '../src/whatsapp/processingRepository.js'
import {processOneInboxEvent} from '../src/whatsapp/processingService.js'
const u=new URL(process.env.DATABASE_URL||'invalid:'),database=decodeURIComponent(u.pathname.slice(1))
inspectionOptions(['--test','--database',database,'--salon','1','--check'],process.env)
const {default:pg}=await import('pg');const pool=new pg.Pool({connectionString:u.toString(),max:12,connectionTimeoutMillis:5000,statement_timeout:10000});after(()=>pool.end())
async function fixture(run) {
 const db=await pool.connect(),schema='wa_processing_'+randomUUID().replaceAll('-','')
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
test('processing DB: read-only check creates no job',()=>fixture(async({db,repo,s})=>{
 assert.equal(await repo.inspect(s),null);assert.equal((await db.query('SELECT count(*)::int n FROM whatsapp_processing_jobs')).rows[0].n,0)
}))
test('processing DB: eight concurrent claims have one winner',()=>fixture(async({repo,s})=>{
 const claims=await Promise.all(Array.from({length:8},()=>repo.claim(s)))
 assert.equal(claims.filter(x=>x.claimed).length,1);assert.equal((await repo.inspect(s)).attempts,1)
}))
test('processing DB: expiry recovers with new token and fences old worker',()=>fixture(async({repo,s,expire})=>{
 const a=await repo.claim(s);await expire();const b=await repo.claim(s)
 assert.equal(b.claimed,true);assert.notEqual(a.token,b.token);assert.equal(b.job.attempts,2)
 await assert.rejects(repo.finish(s,a.token,'text_ready'),{code:'WA_PROCESS_LEASE_LOST'})
 assert.equal((await repo.finish(s,b.token,'text_ready')).state,'done')
}))
test('processing DB: expired worker cannot finish before recovery',()=>fixture(async({repo,s,expire})=>{
 const a=await repo.claim(s);await expire();await assert.rejects(repo.finish(s,a.token,'text_ready'),{code:'WA_PROCESS_LEASE_LOST'})
}))
test('processing DB: simultaneous expired claims create one replacement',()=>fixture(async({repo,s,expire})=>{
 await repo.claim(s);await expire();const r=await Promise.all(Array.from({length:6},()=>repo.claim(s)))
 assert.equal(r.filter(x=>x.claimed).length,1);assert.equal((await repo.inspect(s)).attempts,2)
}))
test('processing DB: repeated crash reaches bounded terminal failure',()=>fixture(async({repo,s,expire})=>{
 for(let i=1;i<=3;i++){const c=await repo.claim(s);assert.equal(c.job.attempts,i);await expire()}
 const r=await repo.claim(s);assert.equal(r.claimed,false);assert.equal(r.job.state,'failed');assert.equal(r.job.last_error,'lease_expired')
 assert.equal((await repo.claim(s)).job.attempts,3)
}))
test('processing DB: known failure backs off then third failure is terminal',()=>fixture(async({repo,s,ready})=>{
 for(let i=1;i<=3;i++){
  const c=await repo.claim(s),j=await repo.finish(s,c.token,null)
  assert.equal(j.state,i===3?'failed':'retry')
  if(i<3){assert.equal((await repo.claim(s)).reason,'retry_wait');await ready()}
 }
 assert.equal((await repo.claim(s)).reason,'failed')
}))
test('processing DB: success and repeat invocation preserve source and job',()=>fixture(async({db,repo,s})=>{
 const source=(await db.query('SELECT * FROM whatsapp_inbox_events ORDER BY id')).rows
 const r=await processOneInboxEvent(repo,s);assert.equal(r.job.outcome,'text_ready');assert.equal(r.job.state,'done')
 const before=(await db.query('SELECT * FROM whatsapp_processing_jobs')).rows
 assert.equal((await processOneInboxEvent(repo,s)).reason,'done')
 assert.deepEqual((await db.query('SELECT * FROM whatsapp_processing_jobs')).rows,before)
 assert.deepEqual((await db.query('SELECT * FROM whatsapp_inbox_events ORDER BY id')).rows,source)
}))
test('processing DB: wrong salon or account cannot create jobs',()=>fixture(async({db,repo,s})=>{
 for(const change of [{salonId:'2'},{accountId:'999999999'},{phoneId:'999999999'},{eventId:'999'}])await assert.rejects(repo.claim({...s,...change}),{code:'WA_PROCESS_EVENT_DENIED'})
 assert.equal((await db.query('SELECT count(*)::int n FROM whatsapp_processing_jobs')).rows[0].n,0)
}))
test('processing DB: inactive binding blocks claim and completion',()=>fixture(async({db,repo,s})=>{
 const a=await repo.claim(s);await db.query('UPDATE whatsapp_inbox_bindings SET active=false WHERE id=1')
 await assert.rejects(repo.claim(s),{code:'WA_PROCESS_EVENT_DENIED'})
 await assert.rejects(repo.finish(s,a.token,'text_ready'),{code:'WA_PROCESS_EVENT_DENIED'})
}))
test('processing DB: other salon independent and status classified',()=>fixture(async({repo,s})=>{
 await repo.claim(s)
 const r=await processOneInboxEvent(repo,{eventId:'2',salonId:'2',accountId:'333333333',phoneId:'444444444'})
 assert.equal(r.job.outcome,'status_recorded');assert.equal(r.job.salon_id,'2')
}))
test('processing DB: unsupported media becomes manual review without downloads',()=>fixture(async({db,repo,s})=>{
 await db.query("UPDATE whatsapp_inbox_events SET payload='{\"type\":\"image\"}' WHERE id=1")
 assert.equal((await processOneInboxEvent(repo,s)).job.outcome,'manual_review')
}))
test('processing DB: classifier exception produces sanitized retry',()=>fixture(async({repo,s})=>{
 const r=await processOneInboxEvent(repo,s,()=>{throw Error('PRIVATE_TOKEN')})
 assert.equal(r.job.state,'retry');assert.equal(r.job.last_error,'worker_failed');assert.equal(JSON.stringify(r).includes('PRIVATE'),false)
}))
test('processing DB: transaction SQL failure rolls back new job',()=>fixture(async({db,repo,s})=>{
 await db.query("ALTER TABLE whatsapp_processing_jobs ADD CONSTRAINT fixture_reject CHECK(state<>'processing')")
 await assert.rejects(repo.claim(s),{code:'WA_PROCESS_DATABASE_FAILED'})
 assert.equal((await db.query('SELECT count(*)::int n FROM whatsapp_processing_jobs')).rows[0].n,0)
}))
test('processing DB: database foreign key rejects cross-salon job',()=>fixture(async({db})=>{
 await assert.rejects(db.query('INSERT INTO whatsapp_processing_jobs(event_id,binding_id,salon_id) VALUES(1,1,2)'),{code:'23503'})
}))
test('processing DB: down refuses populated jobs',()=>fixture(async({db,repo,s})=>{
 await repo.claim(s);await assert.rejects(down({sql:q=>db.query(q)}))
 assert.equal((await db.query('SELECT count(*)::int n FROM whatsapp_processing_jobs')).rows[0].n,1)
}))
test('processing DB: empty job migration reversible without losing inbox',()=>fixture(async({db})=>{
 await down({sql:q=>db.query(q)});await up({sql:q=>db.query(q)})
 assert.equal((await db.query('SELECT count(*)::int n FROM whatsapp_inbox_events')).rows[0].n,2)
}))
