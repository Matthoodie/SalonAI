import express from 'express'
import {createHmac} from 'node:crypto'
import {createWhatsAppWebhook} from '../src/whatsapp/webhook.js'
import {env} from './helpers/whatsappInboxFixtures.js'
import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {up,down} from '../migrations/1796601600000_create-whatsapp-inbox.js'
import {createWhatsAppInbox,inboxRecords} from '../src/whatsapp/inboxRepository.js'
import {config,payload,message,status} from './helpers/whatsappInboxFixtures.js'
const u=new URL(process.env.DATABASE_URL||'invalid:'),name=decodeURIComponent(u.pathname.slice(1))
if(!['postgres:','postgresql:'].includes(u.protocol)||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||u.search||u.hash||!(name==='salonai_regression'||/(^|[_-])test([_-]|$)/i.test(name)))throw Error('WHATSAPP_TEST_LOCAL_DATABASE_REQUIRED')
const {default:pg}=await import('pg');const pool=new pg.Pool({connectionString:u.toString(),max:8,connectionTimeoutMillis:3000,statement_timeout:15000});after(()=>pool.end());assert.equal((await pool.query('SELECT current_database() name')).rows[0].name,name)
async function fixture(run){
 const schema='wa_test_'+randomUUID().replaceAll('-',''),db=await pool.connect()
 try{
  await db.query(`CREATE SCHEMA "${schema}"`);await db.query(`SET search_path TO "${schema}"`)
  await db.query('CREATE TABLE salons(id bigint PRIMARY KEY);INSERT INTO salons VALUES(1),(2)')
  await up({sql:s=>db.query(s)})
  const scoped={async connect(){const c=await pool.connect();try{await c.query(`SET search_path TO "${schema}"`);return c}catch(e){c.release();throw e}}}
  const save=createWhatsAppInbox({pool:scoped})
  const bind=async(salon=1,cfg=config,active=true)=>db.query('INSERT INTO whatsapp_inbox_bindings(salon_id,account_id,phone_id,active) VALUES($1,$2,$3,$4) RETURNING id',[salon,cfg.accountId,cfg.phoneId,active])
  const count=async()=>Number((await db.query('SELECT count(*) n FROM whatsapp_inbox_events')).rows[0].n)
  await run({db,save,bind,count,schema,scoped})
 }finally{try{await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await db.query('RESET search_path')}finally{db.release()}}
}
test('migration empty and reversible before binding',()=>fixture(async f=>{assert.equal(await f.count(),0);await down({sql:s=>f.db.query(s)});await up({sql:s=>f.db.query(s)});assert.equal(await f.count(),0)}))
test('missing binding refuses all writes',()=>fixture(async f=>{await assert.rejects(f.save(payload(),config),{code:'WHATSAPP_INBOX_BINDING_REQUIRED'});assert.equal(await f.count(),0)}))
test('inactive binding refuses all writes',()=>fixture(async f=>{await f.bind(1,config,false);await assert.rejects(f.save(payload(),config),{code:'WHATSAPP_INBOX_BINDING_REQUIRED'});assert.equal(await f.count(),0)}))
test('valid event persists and survives new repository instance',()=>fixture(async f=>{await f.bind();assert.deepEqual(await f.save(payload(),config),{durable:true,inserted:1,duplicates:0});const row=(await f.db.query('SELECT * FROM whatsapp_inbox_events')).rows[0];assert.equal(row.salon_id,'1');assert.equal(row.state,'pending');assert.equal(row.payload.text.body,message().text.body);assert.ok(row.received_at);const save=createWhatsAppInbox({pool:f.scoped});assert.deepEqual(await save(payload(),config),{durable:true,inserted:0,duplicates:1});assert.equal(await f.count(),1)}))
test('sequential retry keeps original id and received time',()=>fixture(async f=>{await f.bind();await f.save(payload(),config);const a=(await f.db.query('SELECT id,received_at FROM whatsapp_inbox_events')).rows;await f.save(payload(),config);assert.deepEqual((await f.db.query('SELECT id,received_at FROM whatsapp_inbox_events')).rows,a)}))
test('eight concurrent deliveries insert exactly once',()=>fixture(async f=>{await f.bind();const results=await Promise.all(Array.from({length:8},()=>f.save(payload(),config)));assert.equal(results.reduce((n,r)=>n+r.inserted,0),1);assert.equal(await f.count(),1)}))
test('opposite overlapping batch order persists each once',()=>fixture(async f=>{await f.bind();const a=message('a'),b=message('b');await Promise.all([f.save(payload([a,b]),config),f.save(payload([b,a]),config)]);assert.equal(await f.count(),2)}))
test('in-batch duplicate creates one row',()=>fixture(async f=>{await f.bind();await f.save(payload([message(),message()]),config);assert.equal(await f.count(),1)}))
test('changed repeated ID rejected and stored content unchanged',()=>fixture(async f=>{await f.bind();await f.save(payload(),config);const b=message();b.text.body='changed';await assert.rejects(f.save(payload([b]),config),{code:'WHATSAPP_INBOX_CONFLICT'});assert.equal((await f.db.query('SELECT payload FROM whatsapp_inbox_events')).rows[0].payload.text.body,message().text.body)}))
test('conflict rolls back new records in same batch',()=>fixture(async f=>{await f.bind();await f.save(payload(),config);const b=message();b.text.body='changed';await assert.rejects(f.save(payload([message('new'),b]),config),{code:'WHATSAPP_INBOX_CONFLICT'});assert.equal(await f.count(),1)}))
test('SQL failure mid-batch rolls back the complete transaction',()=>fixture(async f=>{await f.bind();const items=[message('first'),message('second')];const last=inboxRecords(payload(items),config).at(-1).id;await f.db.query(`ALTER TABLE whatsapp_inbox_events ADD CONSTRAINT test_reject CHECK(provider_id <> '${last}')`);await assert.rejects(f.save(payload(items),config),{code:'WHATSAPP_INBOX_UNAVAILABLE'});assert.equal(await f.count(),0)}))
test('foreign account batch rejected before writes',()=>fixture(async f=>{await f.bind();const p=payload();p.entry.push(payload([message()],{...config,accountId:'999999999'}).entry[0]);await assert.rejects(f.save(p,config),{code:'WHATSAPP_RESOURCE_DENIED'});assert.equal(await f.count(),0)}))
test('different salon bindings isolate identical provider IDs',()=>fixture(async f=>{const other={accountId:'333333333',phoneId:'444444444'};await f.bind();await f.bind(2,other);await f.save(payload(),config);await f.save(payload([message()],other),other);assert.deepEqual((await f.db.query('SELECT salon_id FROM whatsapp_inbox_events ORDER BY salon_id')).rows.map(r=>r.salon_id),['1','2'])}))
test('resource pair cannot bind to a second salon',()=>fixture(async f=>{await f.bind();await assert.rejects(f.bind(2));assert.equal((await f.db.query('SELECT count(*) n FROM whatsapp_inbox_bindings')).rows[0].n,'1')}))
test('SQL prevents event binding/salon mismatch',()=>fixture(async f=>{await f.bind();await f.save(payload(),config);await assert.rejects(f.db.query('UPDATE whatsapp_inbox_events SET salon_id=2'));assert.equal((await f.db.query('SELECT salon_id FROM whatsapp_inbox_events')).rows[0].salon_id,'1')}))
test('status transitions persist separately and replay safely',()=>fixture(async f=>{await f.bind();const p=payload([status('sent'),status('delivered'),status('read')],config,'statuses');assert.equal((await f.save(p,config)).inserted,3);assert.equal((await f.save(p,config)).duplicates,3);assert.equal(await f.count(),3)}))
test('binding disable blocks future delivery',()=>fixture(async f=>{await f.bind();await f.save(payload(),config);await f.db.query('UPDATE whatsapp_inbox_bindings SET active=false');await assert.rejects(f.save(payload([message('new')]),config),{code:'WHATSAPP_INBOX_BINDING_REQUIRED'});assert.equal(await f.count(),1)}))
test('populated tables cannot be dropped by down',()=>fixture(async f=>{await f.bind();await f.save(payload(),config);await assert.rejects(down({sql:s=>f.db.query(s)}));assert.equal(await f.count(),1)}))
test('missing salon cannot be bound',()=>fixture(async f=>{await assert.rejects(f.bind(999));assert.equal(await f.count(),0)}))

test('signed HTTP delivery is committed, replayed and fails closed on disabled binding',()=>fixture(async f=>{
 await f.bind();const app=express();app.use(createWhatsAppWebhook({env,persist:f.save}));
 const server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s))});
 const post=async p=>{const body=JSON.stringify(p);const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/webhooks/whatsapp',{method:'POST',headers:{'Content-Type':'application/json','X-Hub-Signature-256':'sha256='+createHmac('sha256',env.WHATSAPP_APP_SECRET).update(body).digest('hex')},body});await r.text();return r.status};
 try{assert.equal(await post(payload()),200);assert.equal(await f.count(),1);assert.equal(await post(payload()),200);assert.equal(await f.count(),1);await f.db.query('UPDATE whatsapp_inbox_bindings SET active=false');assert.equal(await post(payload([message('new')])),503);assert.equal(await f.count(),1)}
 finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
}))
