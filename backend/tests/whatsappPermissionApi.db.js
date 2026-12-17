import {up as renewalUp} from '../migrations/1797638400000_whatsapp-purpose-renewal.js'
import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import express from 'express'
import pg from 'pg'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {createPermissionRouter} from '../src/whatsapp/permissionRouter.js'
import {up as permissions} from '../migrations/1797379200000_whatsapp-contact-permissions.js'
import {up as optOuts} from '../migrations/1797465600000_whatsapp-inbound-opt-outs.js'
import {up,down} from '../migrations/1797552000000_whatsapp-permission-audit.js'

const connectionString=process.env.DATABASE_URL
const name=decodeURIComponent(new URL(connectionString).pathname.slice(1))
inspectionOptions(['--test','--database',name,'--salon','1','--check'],process.env)
const admin=new pg.Pool({connectionString,max:1})
after(()=>admin.end())
function check(title,fn){
  test('WA permission HTTP + DB '+title,async()=>{
    const schema='wa_api_'+randomUUID().replaceAll('-','')
    assert.equal((await admin.query('SELECT current_database() name')).rows[0].name,name)
    await admin.query('CREATE SCHEMA '+schema)
    const db=new pg.Pool({connectionString,options:'-c search_path='+schema,max:4,statement_timeout:8000})
    let server
    try {
      assert.equal((await db.query('SELECT current_schema() s')).rows[0].s,schema)
      await db.query(`CREATE TABLE clients(id bigint PRIMARY KEY,salon_id bigint,phone_normalized text,active boolean);
        INSERT INTO clients VALUES(1,1,'385910000000',true),(2,2,null,true);
        CREATE TABLE users(id bigint PRIMARY KEY,active boolean);
        INSERT INTO users VALUES(7,true),(8,true);
        CREATE TABLE salons(id bigint PRIMARY KEY,active boolean);
        INSERT INTO salons VALUES(1,true);
        CREATE TABLE salon_memberships(user_id bigint,salon_id bigint,role text,active boolean);
        INSERT INTO salon_memberships VALUES(7,1,'owner',true),(8,1,'admin',true);
        CREATE TABLE whatsapp_inbox_events(id bigint PRIMARY KEY,binding_id bigint,salon_id bigint,kind text,payload jsonb,received_at timestamptz,UNIQUE(id,binding_id,salon_id))`)
      const pgm={sql:q=>db.query(q)}
      await permissions(pgm)
      await optOuts(pgm)
      await up(pgm)
      await renewalUp(pgm)
      const app=express()
      app.use(express.json(),(req,res,next)=>{
        const id=req.headers['x-fixture']==='admin'?8:7
        req.currentUser={id}
        req.currentSalon={id:1,active:true}
        req.currentMembership={userId:id,salonId:1,role:id===8?'admin':'owner',active:true}
        next()
      })
      app.use('/clients/:id/whatsapp-permissions',createPermissionRouter(db,{APP_ENV:'test',WHATSAPP_PERMISSION_WRITES:'manual'}))
      server=app.listen(0,'127.0.0.1')
      await once(server,'listening')
      const call=async(body,status=200,id=1,role='owner')=>{
        const r=await fetch('http://127.0.0.1:'+server.address().port+'/clients/'+id+'/whatsapp-permissions',{
          method:body?'POST':'GET',headers:{'Content-Type':'application/json','x-fixture':role},body:JSON.stringify(body)})
        const json=await r.json()
        if(Array.isArray(status))assert.ok(status.includes(r.status))
        else assert.equal(r.status,status,JSON.stringify(json))
        assert.doesNotMatch(JSON.stringify(json),/385910000000|evidence_ref|actor_id|request_id/)
        return json.data??json.error
      }
      const grant={purpose:'reminders',decision:'granted',language:'hr',evidence_ref:randomUUID(),
        request_id:randomUUID(),expected_revision:'1',expected_event:null}
      await fn(call,grant,db,pgm)
    }finally{
      server?.closeAllConnections()
      server?.close()
      await db.end()
      await admin.query('DROP SCHEMA '+schema+' CASCADE')
    }
  })
}
check('read and write tenant isolation',async(call,g)=>{
  await call(undefined,404,2)
  await call(g,404,2)
  assert.equal((await call()).history.length,0)
})
check('grant and withdraw with audit',async(call,g,db,pgm)=>{
  const a=await call(g,201)
  assert.equal(a.permission_granted,true)
  const r=await call()
  assert.deepEqual(r.permissions.map(p=>p.permission_granted),[false,true])
  await call({...g,decision:'withdrawn',language:null,expected_event:a.event_id,
    request_id:randomUUID(),evidence_ref:randomUUID()},201,1,'admin')
  assert.deepEqual((await call()).history.map(e=>e.actor_role),['admin','owner'])
  assert.equal((await call(g)).permission_granted,false)
  assert.deepEqual((await db.query('SELECT actor_id FROM whatsapp_permission_audit ORDER BY event_id')).rows.map(r=>r.actor_id),['7','8'])
  await assert.rejects(down(pgm),/WA_AUDIT_DOWN_DENIED/)
})
check('idempotent concurrent requests',async(call,g,db)=>{
  const pair=await Promise.all([call(g,[200,201]),call(g,[200,201])])
  assert.deepEqual(pair.map(r=>r.duplicate).sort(),[false,true])
  assert.equal((await db.query('SELECT count(*) n FROM whatsapp_permission_audit')).rows[0].n,'1')
})
check('reject changed actor or stale state',async(call,g)=>{
  await call(g,201)
  await call(g,409,1,'admin')
  await call({...g,expected_event:'1'},409)
  await call({...g,request_id:randomUUID()},409)
})
check('phone change invalidates previous grant',async(call,g,db)=>{
  await call(g,201)
  await db.query('UPDATE clients SET phone_normalized=NULL WHERE id=1')
  const r=await call()
  assert.equal(r.permissions[1].decision,'unknown')
  assert.equal(r.history.length,1)
  await call({...g,expected_revision:'2',request_id:randomUUID()},409)
})
check('inbound STOP overrides permission',async(call,g,db)=>{
  const a=await call(g,201)
  await db.query(`INSERT INTO whatsapp_inbox_events VALUES(1,1,1,'message',
    '{"type":"text","from":"385910000000","text":{"body":"STOP"}}',now())`)
  const r=await call()
  assert.equal(r.blocked_by_opt_out,true)
  assert.equal(r.permissions[1].permission_granted,false)
  assert.equal((await call({...g,expected_event:a.event_id,request_id:randomUUID()},409)).code,'WA_PERMISSION_OPTED_OUT')
})
check('membership rechecked at write',async(call,g,db)=>{
  await db.query('UPDATE salon_memberships SET active=false')
  await call(g,403)
})
check('audit failure rolls back ledger',async(call,g,db)=>{
  await db.query('DROP TABLE whatsapp_permission_audit')
  await call(g,503)
  assert.equal((await db.query('SELECT count(*) n FROM whatsapp_permission_events')).rows[0].n,'0')
})
check('bounded history retains both current decisions',async(call,g)=>{
  await call({...g,purpose:'appointment_updates'},201)
  let prev=null
  for(let i=0;i<21;i++){
    prev=(await call({...g,request_id:randomUUID(),evidence_ref:randomUUID(),expected_event:prev},201)).event_id
  }
  const r=await call()
  assert.equal(r.history.length,20)
  assert.equal(r.history_truncated,true)
  assert.deepEqual(r.permissions.map(p=>p.permission_granted),[true,true])
})
