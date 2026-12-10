import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {up} from '../migrations/1796601600000_create-whatsapp-inbox.js'
import {inspectInbox,inspectionOptions} from '../src/whatsapp/inboxInspection.js'
const url=new URL(process.env.DATABASE_URL || 'invalid:')
const database=decodeURIComponent(url.pathname.slice(1))
inspectionOptions(['--test','--database',database,'--salon','1','--check'],process.env)
const {default:pg}=await import('pg')
const pool=new pg.Pool({connectionString:url.toString(),connectionTimeoutMillis:5000,statement_timeout:10000})
after(()=>pool.end())
async function fixture(run) {
  const db=await pool.connect(),schema='wa_inspect_'+randomUUID().replaceAll('-','')
  try {
    assert.equal((await db.query('SELECT current_database() name')).rows[0].name,database)
    await db.query(`CREATE SCHEMA "${schema}"`)
    await db.query(`SET search_path TO "${schema}"`)
    await db.query('CREATE TABLE salons(id bigint PRIMARY KEY);INSERT INTO salons VALUES(1),(2)')
    await up({sql:s=>db.query(s)})
    await db.query("INSERT INTO whatsapp_inbox_bindings(salon_id,account_id,phone_id,active) VALUES(1,'111111111','222222222',true),(2,'333333333','444444444',false)")
    await db.query(`INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
      VALUES(1,1,repeat('a',64),repeat('b',64),'message','PRIVATE_PROVIDER','1504902988','{"text":{"body":"PRIVATE_CONTENT"}}'),
      (2,2,repeat('c',64),repeat('d',64),'status','OTHER_PRIVATE_PROVIDER','1504902988','{"recipient_id":"PRIVATE_PHONE"}')`)
    const options={database,salonId:'1',limit:5,accountId:'111111111',phoneId:'222222222'}
    await run(db,options)
  } finally {
    try {await db.query('ROLLBACK');await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await db.query('RESET search_path')} finally {db.release()}
  }
}
test('inspection DB: counts and bindings isolated to salon',()=>fixture(async(db,o)=>{
  const r=await inspectInbox(db,o)
  assert.equal(r.counts.total_events,'1');assert.equal(r.counts.message_events,'1');assert.equal(r.counts.status_events,'0')
  assert.equal(r.bindings.length,1);assert.equal(r.bindings[0].account_matches_configuration,true)
  assert.equal(r.recent_events[0].salon_id,'1')
  assert.equal(JSON.stringify(r).includes('PRIVATE'),false)
}))
test('inspection DB: complete source rows remain unchanged',()=>fixture(async(db,o)=>{
  const before=(await db.query('SELECT * FROM whatsapp_inbox_events ORDER BY id')).rows
  await inspectInbox(db,o);await inspectInbox(db,o)
  assert.deepEqual((await db.query('SELECT * FROM whatsapp_inbox_events ORDER BY id')).rows,before)
}))
test('inspection DB: unknown salon and wrong database fail',()=>fixture(async(db,o)=>{
  await assert.rejects(inspectInbox(db,{...o,salonId:'999'}),{code:'WA_INSPECT_SALON_NOT_FOUND'})
  await assert.rejects(inspectInbox(db,{...o,database:'wrong'}),{code:'WA_INSPECT_DATABASE_NAME'})
  assert.equal((await db.query('SELECT 1 AS n')).rows[0].n,1)
}))
test('inspection DB: PostgreSQL rejects injected writes inside inspection transaction',()=>fixture(async(db,o)=>{
  const wrapped={query:async(sql,params)=>{
    if(sql.includes('FROM salons'))await db.query('DELETE FROM whatsapp_inbox_events')
    return db.query(sql,params)
  }}
  await assert.rejects(inspectInbox(wrapped,o),{code:'25006'})
  assert.equal((await db.query('SELECT count(*)::int AS n FROM whatsapp_inbox_events')).rows[0].n,2)
}))
test('inspection DB: bounded recent rows with exact aggregate counts',()=>fixture(async(db,o)=>{
  await db.query("INSERT INTO whatsapp_inbox_events(binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload) VALUES(1,1,repeat('e',64),repeat('f',64),'message','second','1504902988','{}')")
  const r=await inspectInbox(db,{...o,limit:1})
  assert.equal(r.recent_events.length,1);assert.equal(r.counts.total_events,'2')
}))
test('inspection DB: missing resource configuration reports null matches',()=>fixture(async(db,o)=>{
  const r=await inspectInbox(db,{...o,accountId:null,phoneId:null})
  assert.equal(r.resource_configuration_complete,false)
  assert.equal(r.bindings[0].account_matches_configuration,null)
}))
