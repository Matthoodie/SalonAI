import {permissionApi} from '../../frontend/src/api/whatsappPermissionApi.js'
import {createSalonApiContext} from '../../frontend/src/api/salonApiContext.js'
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
import {up} from '../migrations/1797552000000_whatsapp-permission-audit.js'

const connectionString=process.env.DATABASE_URL
const name=decodeURIComponent(new URL(connectionString).pathname.slice(1))
inspectionOptions(['--test','--database',name,'--salon','1','--check'],process.env)
assert.equal(process.env.WHATSAPP_PERMISSION_WRITES==='manual',false,'Use a test shell without manual writes')
const admin=new pg.Pool({connectionString,max:1})
after(()=>admin.end())
function check(title,fn){
  test('W1.4C3A '+title,async()=>{
    const schema='wa_flow_'+randomUUID().replaceAll('-','')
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
      // The test actor is fixed by the fixture, never taken from an HTTP header.
      const env={APP_ENV:'test'}
      let role='owner'
      const app=express()
      app.use(express.json(),(req,res,next)=>{
        const id=role==='admin'?8:7
        req.currentUser={id}
        req.currentSalon={id:1,active:true}
        req.currentMembership={userId:id,salonId:1,role,active:true}
        next()
      })
      app.use('/api/clients/:id/whatsapp-permissions',createPermissionRouter(db,env))
      app.use((err,req,res,next)=>res.status(err.statusCode||500).json({error:{code:'DENIED'}}))
      server=app.listen(0,'127.0.0.1')
      await once(server,'listening')
      const origin='http://127.0.0.1:'+server.address().port
      const statuses=[]
      const context=createSalonApiContext({fetchImpl:async(path,options)=>{
        assert.match(path,/^\/api\/clients\/[12]\/whatsapp-permissions$/)
        assert.equal(options.headers.get('x-salon-id'),'1')
        const r=await fetch(origin+path,{...options,redirect:'error'})
        assert.match(r.headers.get('cache-control'),/no-store/)
        statuses.push(r.status)
        return r
      }})
      context.setSalon(1)
      const api=permissionApi(context.request)
      const read=()=>api.read('1')
      const save=(snapshot,purpose='reminders',proof=randomUUID(),key=randomUUID())=>
        api.record(snapshot,purpose,'hr',proof,key)
      const audit=async()=> (await db.query(`SELECT e.decision,e.purpose,e.revision,e.source,
        a.actor_role,a.actor_id FROM whatsapp_permission_events e
        LEFT JOIN whatsapp_permission_audit a ON a.event_id=e.id ORDER BY e.id`)).rows
      await fn({read,save,audit,api,db,statuses,
        setRole:r=>{role=r},enable:()=>{env.WHATSAPP_PERMISSION_WRITES='manual'},
        disable:()=>{delete env.WHATSAPP_PERMISSION_WRITES}})
    } finally {
      server?.closeAllConnections()
      if(server?.listening)await new Promise(resolve=>server.close(resolve))
      await db.end()
      await admin.query('DROP SCHEMA '+schema+' CASCADE')
      assert.equal((await admin.query('SELECT to_regnamespace($1) ns',[schema])).rows[0].ns,null)
    }
  })
}
const updates='appointment_updates'
const flags=s=>s.permissions.map(p=>p.permission_granted)
check('default read-only, simulated write flag rejected by server',async({read,save,audit,statuses})=>{
  const s=await read()
  assert.equal(s.writes_enabled,false)
  await assert.rejects(save(s),/WA_INVALID/)
  await assert.rejects(save({...s,writes_enabled:true}),{status:403})
  assert.deepEqual(statuses,[200,403])
  assert.deepEqual(await audit(),[])
})
check('owner and admin, separate purposes, withdrawal, return to read-only',async({enable,disable,read,save,audit,setRole})=>{
  enable()
  const s=await read()
  assert.deepEqual(flags(s),[false,false])
  await save(s,updates)
  assert.deepEqual(flags(await read()),[true,false])
  await save(await read())
  assert.deepEqual(flags(await read()),[true,true])
  setRole('admin')
  await save(await read(),updates)
  assert.deepEqual(flags(await read()),[false,true])
  await save(await read())
  disable()
  const end=await read()
  assert.equal(end.writes_enabled,false)
  assert.deepEqual(flags(end),[false,false])
  const rows=await audit()
  assert.deepEqual(rows.map(x=>x.actor_id),['7','7','8','8'])
  assert.deepEqual(rows.map(x=>x.decision),['granted','granted','withdrawn','withdrawn'])
  assert.deepEqual(end.history.map(x=>x.actor_role),['admin','admin','owner','owner'])
  assert.ok(rows.every(x=>x.source==='signed_form'))
  assert.doesNotMatch(JSON.stringify(end),/actor_id|evidence_ref|request_id|385910000000/)
})
check('same request twice, one event and audit',async({read,save,enable,audit,statuses})=>{
  enable()
  const args=[await read(),updates,randomUUID(),randomUUID()]
  await save(...args)
  await save(...args)
  assert.deepEqual(statuses,[200,201,200])
  assert.equal((await audit()).length,1)
  await assert.rejects(save(args[0],updates,randomUUID(),args[3]),{status:409})
})
check('two separate submissions against stale snapshot',async({read,save,enable,audit})=>{
  enable()
  const s=await read()
  const pair=await Promise.allSettled([save(s),save(s)])
  assert.equal(pair.filter(x=>x.status==='fulfilled').length,1)
  assert.equal(pair.find(x=>x.status==='rejected').reason.status,409)
  assert.equal((await audit()).length,1)
})
check('old phone restored does not restore permission',async({read,save,enable,db})=>{
  enable()
  await save(await read())
  const old=await read()
  for(const phone of ['385920000000','385910000000'])
    await db.query('UPDATE clients SET phone_normalized=$1 WHERE id=1',[phone])
  const next=await read()
  assert.equal(next.revision,'3')
  assert.deepEqual(flags(next),[false,false])
  assert.equal(next.history[0].revision,'1')
  await assert.rejects(save(old),{status:409})
})
check('archived and reactivated client starts without permissions',async({read,save,enable,db})=>{
  enable()
  await save(await read(),updates)
  await db.query('UPDATE clients SET active=false WHERE id=1')
  const s=await read()
  assert.equal(s.active,false)
  await assert.rejects(save(s),/WA_INVALID/)
  await db.query('UPDATE clients SET active=true WHERE id=1')
  assert.deepEqual(flags(await read()),[false,false])
})
check('employee and cross-salon access denied',async({read,save,enable,setRole,api,audit})=>{
  enable()
  const s=await read()
  await assert.rejects(api.read(2),{status:404})
  await assert.rejects(save({...s,client_id:'2'}),{status:404})
  setRole('employee')
  await assert.rejects(read(),{status:403})
  await assert.rejects(save(s),{status:403})
  assert.deepEqual(await audit(),[])
})
check('synthetic STOP blocks both purposes and START cannot unblock',async({read,save,enable,db,audit})=>{
  enable()
  await save(await read())
  const s=await read()
  for(const [id,body] of [[1,'STOP'],[2,'START']]){
    await db.query('INSERT INTO whatsapp_inbox_events VALUES($1,1,1,$2,$3,now())',
      [id,'message',{type:'text',from:'385910000000',text:{body}}])
    const now=await read()
    assert.equal(now.blocked_by_opt_out,true)
    assert.deepEqual(flags(now),[false,false])
    await assert.rejects(save(now,updates),/WA_INVALID/)
  }
  await assert.rejects(save(s,updates),{status:409})
  assert.equal((await audit()).length,1)
})
