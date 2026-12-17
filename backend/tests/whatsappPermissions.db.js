import {up as renewalUp,down as renewalDown} from '../migrations/1797638400000_whatsapp-purpose-renewal.js'
import {up as optUp} from '../migrations/1797465600000_whatsapp-inbound-opt-outs.js'
import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {createContactPermissions} from '../src/whatsapp/contactPermissions.js'
import {up,down} from '../migrations/1797379200000_whatsapp-contact-permissions.js'
const url=new URL(process.env.DATABASE_URL||'invalid:'),name=decodeURIComponent(url.pathname.slice(1))
inspectionOptions(['--test','--database',name,'--salon','1','--check'],process.env)
const {default:pg}=await import('pg')
const pool=new pg.Pool({connectionString:url.toString(),max:6,connectionTimeoutMillis:5000,statement_timeout:10000})
after(()=>pool.end())
async function fixture(fn){
 const db=await pool.connect(),schema='wa_consent_'+randomUUID().replaceAll('-','')
 try{
  assert.equal((await db.query('SELECT current_database() name')).rows[0].name,name)
  await db.query('CREATE SCHEMA '+schema)
  await db.query('SET search_path TO '+schema)
  await db.query(`CREATE TABLE clients(id bigint PRIMARY KEY,salon_id bigint NOT NULL,phone_normalized text,active boolean NOT NULL);
    INSERT INTO clients VALUES(1,1,'385910000000',true),(2,2,'385910000000',true),(3,1,null,true),(4,1,'385920000000',false)`)
  await up({sql:q=>db.query(q)})
  await db.query('CREATE TABLE whatsapp_inbox_events(id bigint PRIMARY KEY,binding_id bigint,salon_id bigint,kind text,payload jsonb,received_at timestamptz,UNIQUE(id,binding_id,salon_id))')
  await optUp({sql:q=>db.query(q)})
  await renewalUp({sql:q=>db.query(q)})
  const api=createContactPermissions({async connect(){
   const c=await pool.connect()
   try{await c.query('SET search_path TO '+schema);return c}catch(e){c.release();throw e}
  }})
  const a={salonId:'1',clientId:'1',purpose:'appointment_updates',decision:'granted',language:'en',
    source:'client_action',expectedRevision:'1',expectedEvent:null,evidenceRef:randomUUID(),requestId:randomUUID()}
  await fn(api,a,db)
 }finally{
  try{await db.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await db.query('RESET search_path')}finally{db.release()}
 }
}
const check=(label,fn)=>test('permissions DB: '+label,()=>fixture(fn))
check('unknown by default, inspection does not write',async(api,a,db)=>{
 const r=await api.inspect(a);assert.equal(r.decision,'unknown');assert.equal(r.permission_granted,false)
 assert.equal((await db.query('SELECT count(*) n FROM whatsapp_contact_versions')).rows[0].n,'0')
})
check('purposes and salons independent',async(api,a)=>{
 await api.record(a)
 assert.equal((await api.inspect(a)).language,'en')
 assert.equal((await api.inspect({...a,purpose:'reminders'})).permission_granted,false)
 assert.equal((await api.inspect({...a,salonId:'2',clientId:'2'})).permission_granted,false)
 await assert.rejects(api.record({...a,salonId:'2'}),{code:'WA_PERMISSION_CLIENT'})
})
check('duplicate after withdrawal cannot reactivate permission',async(api,a,db)=>{
 const granted=await api.record(a)
 await api.record({...a,expectedEvent:granted.event_id,decision:'withdrawn',requestId:randomUUID(),evidenceRef:randomUUID(),language:null})
 const replay=await api.record(a)
 assert.equal(replay.duplicate,true);assert.equal(replay.permission_granted,false)
 assert.equal((await db.query('SELECT count(*) n FROM whatsapp_permission_events')).rows[0].n,'2')
})
check('conflicting request ID refused',async(api,a)=>{
 await api.record(a);await assert.rejects(api.record({...a,language:'hr'}),{code:'WA_PERMISSION_CONFLICT'})
})
check('parallel duplicates produce one event',async(api,a)=>{
 const results=await Promise.all(Array.from({length:4},()=>api.record(a)))
 assert.equal(results.filter(x=>!x.duplicate).length,1)
})
check('concurrent different decisions require re-read',async(api,a)=>{
 const results=await Promise.allSettled([api.record(a),api.record({...a,decision:'withdrawn',requestId:randomUUID()})])
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
 assert.equal(results.find(x=>x.status==='rejected').reason.code,'WA_PERMISSION_STALE')
})
check('no phone or inactive client rejects grant',async(api,a)=>{
 for(const clientId of ['3','4'])await assert.rejects(api.record({...a,clientId}),{code:'WA_PERMISSION_UNAVAILABLE'})
})
check('old grant stays invalid after phone changed and restored',async(api,a,db)=>{
 await api.record(a)
 await db.query("UPDATE clients SET phone_normalized='other' WHERE id=1")
 await db.query("UPDATE clients SET phone_normalized='385910000000' WHERE id=1")
 assert.equal((await api.inspect(a)).permission_granted,false)
 assert.equal((await api.record(a)).decision,'unknown')
 assert.equal((await api.record({...a,requestId:randomUUID(),expectedRevision:'3',evidenceRef:randomUUID()})).permission_granted,true)
})
check('change before first decision invalidates old request',async(api,a,db)=>{
 await db.query("UPDATE clients SET phone_normalized='new' WHERE id=1")
 await assert.rejects(api.record(a),{code:'WA_PERMISSION_STALE'})
})
check('same phone update retains permission, reactivation does not',async(api,a,db)=>{
 await api.record(a);await db.query('UPDATE clients SET phone_normalized=phone_normalized WHERE id=1')
 assert.equal((await api.inspect(a)).permission_granted,true)
 await db.query('UPDATE clients SET active=false WHERE id=1');await db.query('UPDATE clients SET active=true WHERE id=1')
 assert.equal((await api.inspect(a)).permission_granted,false)
})
check('scope enforced by foreign key',async(api,a,db)=>{
 await api.record(a);await assert.rejects(db.query('UPDATE whatsapp_permission_events SET salon_id=2'),{code:'23503'})
})
check('failed insert rolls back version',async(api,a,db)=>{
 await db.query("ALTER TABLE whatsapp_permission_events ADD CHECK(decision='withdrawn')")
 await assert.rejects(api.record(a),{code:'WA_PERMISSION_DB'})
 assert.equal((await db.query('SELECT count(*) n FROM whatsapp_contact_versions')).rows[0].n,'0')
})
check('down allowed only before use',async(api,a,db)=>{
 const pgm={sql:q=>db.query(q)}
 await renewalDown(pgm);await down(pgm);await up(pgm);await renewalUp(pgm);await api.record(a);await assert.rejects(down(pgm))
})
