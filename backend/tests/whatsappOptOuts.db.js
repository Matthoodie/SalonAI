import {up as renewalUp,down as renewalDown} from '../migrations/1797638400000_whatsapp-purpose-renewal.js'
import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {up as inbox} from '../migrations/1796601600000_create-whatsapp-inbox.js'
import {up as jobs} from '../migrations/1796860800000_create-whatsapp-processing-jobs.js'
import {up as permissions} from '../migrations/1797379200000_whatsapp-contact-permissions.js'
import {up,down} from '../migrations/1797465600000_whatsapp-inbound-opt-outs.js'
import {createWhatsAppInbox} from '../src/whatsapp/inboxRepository.js'
import {createContactPermissions} from '../src/whatsapp/contactPermissions.js'
import {inspectOptOuts} from '../src/whatsapp/optOuts.js'
import {config,payload,message,status} from './helpers/whatsappInboxFixtures.js'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
const u=new URL(process.env.DATABASE_URL||'invalid:'),database=decodeURIComponent(u.pathname.slice(1))
inspectionOptions(['--test','--database',database,'--salon','1','--check'],process.env)
const {default:pg}=await import('pg')
const pool=new pg.Pool({connectionString:u.toString(),max:8,connectionTimeoutMillis:5000,statement_timeout:10000})
after(()=>pool.end())
function check(label,fn,pre=false){
 test('opt out: '+label,async()=>{
  const db=await pool.connect(),schema='wa_out_'+randomUUID().replaceAll('-','')
  try{
   assert.equal((await db.query('SELECT current_database() name')).rows[0].name,database)
   await db.query('CREATE SCHEMA '+schema)
   await db.query('SET search_path TO '+schema)
   await db.query(`CREATE TABLE salons(id bigint PRIMARY KEY);INSERT INTO salons VALUES(1),(2);
    CREATE TABLE clients(id bigint PRIMARY KEY,salon_id bigint,phone_normalized text,active boolean DEFAULT true);
    INSERT INTO clients(id,salon_id,phone_normalized) VALUES(1,1,'+385910000000'),(2,1,'385910000000'),(3,2,'+385910000000')`)
   const pgm={sql:q=>db.query(q)}
   for(const step of [inbox,jobs,permissions])await step(pgm)
   if(!pre){await up(pgm);await renewalUp(pgm)}
   await db.query("INSERT INTO whatsapp_inbox_bindings(salon_id,account_id,phone_id,active) VALUES(1,'111111111','222222222',true)")
   const scoped={async connect(){const c=await pool.connect();try{await c.query('SET search_path TO '+schema);return c}catch(e){c.release();throw e}}}
   const save=createWhatsAppInbox({pool:scoped}),api=createContactPermissions(scoped)
   const send=(body,from='385910000000',id=randomUUID())=>save(payload([{...message(id),from,text:{body}}]),config)
   const grant=(clientId='1',purpose='reminders')=>({clientId,salonId:clientId==='3'?'2':'1',purpose,
     language:'hr',source:'signed_form',evidenceRef:randomUUID(),requestId:randomUUID(),decision:'granted',expectedEvent:null,expectedRevision:'1'})
   const inspect=()=>inspectOptOuts(db,{database,salonId:'1'})
   await fn({db,pgm,save,send,api,grant,inspect})
  }finally{try{await db.query('ROLLBACK');await db.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await db.query('RESET search_path')}finally{db.release()}}
 })
}
for(const command of ['STOP',' odjava ','UnSubscribe','\tstop\r\n'])check('command '+JSON.stringify(command),async({send,inspect})=>{
 await send(command);assert.equal((await inspect()).blocked_recipients,'1')
})
check('phrases, unrelated text, media and statuses do not trigger',async({send,save,inspect})=>{
 for(const b of ['stopala','ne želim stop','odjava termina','START','STOP!'])await send(b)
 await save(payload([{...message(),type:'image',text:{body:'STOP'}}]),config)
 await save(payload([status()],config,'statuses'),config)
 assert.equal((await inspect()).opt_out_events,'0')
})
check('shared number, both purposes and other salon',async({send,api,grant,inspect})=>{
 const grants=[grant(),grant('2'),grant('1','appointment_updates'),grant('3')]
 for(const g of grants)assert.equal((await api.record(g)).permission_granted,true)
 await send('STOP')
 for(const g of grants.slice(0,3)){
  const r=await api.inspect(g)
  assert.equal(r.permission_granted,false);assert.equal(r.blocked_by_opt_out,true);assert.equal(r.decision,'granted')
 }
 assert.equal((await api.inspect(grants[3])).permission_granted,true)
 assert.equal((await inspect()).matched_clients,'2')
})
check('unknown sender remains blocked on later registration',async({send,api,grant,db,inspect})=>{
 await send('ODJAVA','385920000000')
 assert.equal((await inspect()).matched_clients,'0')
 await db.query("INSERT INTO clients VALUES(4,1,'+385920000000',true)")
 await assert.rejects(api.record(grant('4')),{code:'WA_PERMISSION_OPTED_OUT'})
})
check('replay and distinct opt-outs',async({send,inspect})=>{
 await Promise.all([send('STOP','385910000000','same'),send('STOP','385910000000','same')])
 assert.equal((await inspect()).opt_out_events,'1')
 await send('STOP');const r=await inspect();assert.equal(r.opt_out_events,'2');assert.equal(r.blocked_recipients,'1')
})
check('invalid sender logged for review without guessing',async({send,inspect})=>{
 await send('STOP','not-a-number');const r=await inspect()
 assert.equal(r.unresolved_events,'1');assert.equal(r.blocked_recipients,'0')
})
check('migration includes historical STOP only',async({send,inspect,pgm})=>{
 await send('STOP');await send('ordinary');await up(pgm);assert.equal((await inspect()).opt_out_events,'1')
},true)
check('failure rolls back entire inbox write',async({send,db})=>{
 await db.query('ALTER TABLE whatsapp_inbound_opt_outs ADD CHECK(false)')
 await assert.rejects(send('STOP'))
 assert.equal((await db.query('SELECT count(*) n FROM whatsapp_inbox_events')).rows[0].n,'0')
})
check('no automatic restoration or disclosure',async({send,api,grant,inspect})=>{
 await send('STOP');await send('START')
 assert.equal((await api.inspect(grant())).blocked_by_opt_out,true)
 assert.ok(!JSON.stringify(await inspect()).includes('385910000000'))
})
check('empty down allowed, populated down denied',async({send,pgm})=>{
 await renewalDown(pgm);await down(pgm);await up(pgm);await send('STOP');await assert.rejects(down(pgm))
})
check('disabled trigger fails diagnostic',async({db,inspect})=>{
 await db.query('ALTER TABLE whatsapp_inbox_events DISABLE TRIGGER wa_inbound_opt_out')
 await assert.rejects(inspect(),/WA_OPT_OUT_TRIGGER/)
})
