import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {createPermissionRouter} from '../src/whatsapp/permissionRouter.js'

const body={purpose:'reminders',decision:'granted',language:'hr',evidence_ref:randomUUID(),
  request_id:randomUUID(),expected_revision:'1',expected_event:null}
async function request({user=1,role='owner',member=1,active=true,path='1',query='',post,
  mode='manual',env='test',rows=[],fail=false}={}) {
  const app=express(),calls=[]
  const queryDb=async(sql,values)=>{
    calls.push(values)
    if(fail)throw Error('SECRET_URL')
    return {rows}
  }
  app.use(express.json(),(req,res,next)=>{
    req.currentUser={id:user}
    req.currentSalon={id:1,active:true}
    req.currentMembership={userId:1,salonId:member,role,active}
    next()
  })
  app.use('/clients/:id/whatsapp-permissions',createPermissionRouter({query:queryDb},
    {APP_ENV:env,WHATSAPP_PERMISSION_WRITES:mode}))
  app.use((err,req,res,next)=>res.status(err.statusCode||500).json({code:err.code}))
  const server=app.listen(0,'127.0.0.1')
  await once(server,'listening')
  try {
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/clients/'+path+'/whatsapp-permissions'+query,
      post?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(post)}:{})
    const data=await r.json()
    assert.match(r.headers.get('cache-control'),/no-store/)
    assert.doesNotMatch(JSON.stringify(data),/SECRET_URL/)
    return {status:r.status,calls,data}
  }finally{server.closeAllConnections();server.close()}
}
for(const [label,opts,status] of [
  ['no user',{user:null},401],['employee',{role:'employee'},403],['wrong salon',{member:2},403],
  ['wrong user',{user:2},403],['inactive',{active:false},403],['invalid id',{path:'01'},400],
  ['overflow',{path:'9223372036854775808'},400],['override',{query:'?salon_id=2'},400],
  ['flag off',{post:body,mode:''},403],['production',{post:body,env:'production'},403],
  ['spoof actor',{post:{...body,actor_id:1}},400],['spoof source',{post:{...body,source:'client_action'}},400],
  ['invalid language',{post:{...body,language:null}},400],['missing proof',{post:{...body,evidence_ref:null}},400],
  ['reused request as proof',{post:{...body,evidence_ref:body.request_id}},400],
  ['invalid purpose',{post:{...body,purpose:'marketing'}},400],['employee write',{role:'employee',post:body},403]
])test('WA API rejects '+label,async()=>{
  const r=await request(opts)
  assert.equal(r.status,status)
  assert.deepEqual(r.calls,[])
})
test('unavailable storage is sanitized',async()=>assert.equal((await request({fail:true})).status,503))
test('unknown or other salon client',async()=>assert.equal((await request()).status,404))
for(const role of ['owner','admin'])test('WA API scoped read '+role,async()=>{
  const r=await request({role,path:'5',rows:[{revision:'1',active:true,has_phone:true,blocked:false}]})
  assert.equal(r.status,200)
  assert.deepEqual(r.calls,[['1','5']])
  assert.deepEqual(r.data.data.permissions.map(p=>p.permission_granted),[false,false])
})
