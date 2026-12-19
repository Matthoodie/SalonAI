import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import {once} from 'node:events'
import {validPreferences,createSettingsRouter} from '../src/whatsapp/settings.js'
const valid={version:0,confirmation:true,change:false,reminder:true,cancellation:false,reminder_minutes:1440}
for(const minutes of [1,60,1440,10080]) test('settings allow '+minutes,()=>{
  assert.equal(validPreferences({...valid,reminder_minutes:minutes}),true)
})
for(const patch of [{version:-1},{version:1.5},{change:0},{reminder:'false'},{cancellation:null},
  {confirmation:1},{reminder_minutes:0},{reminder_minutes:10081},{reminder_minutes:1.2},
  {salon_id:2},{policy_enabled:true},{language:'en'},{planning_enabled:true},{pilot_requested:true}])
  test('settings reject '+JSON.stringify(patch),()=>assert.equal(validPreferences({...valid,...patch}),false))
for(const [role,method,status] of [['admin','PUT',403],['employee','GET',403],['employee','PUT',403],
  ['admin','GET',200],['owner','GET',200],['owner','PUT',400],['inactive','GET',403],['missing','GET',401]]){
  test('settings scope '+role+' '+method,async()=>{
    const app=express()
    app.use(express.json(),(req,res,next)=>{
      req.currentUser=role==='missing'?null:{id:4}
      req.currentSalon={id:1,active:true}
      req.currentMembership={role,userId:4,salonId:1,active:role!=='inactive'}
      next()
    },createSettingsRouter({query:async()=>({rows:[{salon_id:'1'}]})}))
    app.use((err,req,res,next)=>res.sendStatus(err.statusCode||500))
    const server=app.listen(0,'127.0.0.1')
    try{
      await once(server,'listening')
      const r=await fetch('http://127.0.0.1:'+server.address().port+'/',{method})
      assert.equal(r.status,status)
      assert.equal(r.headers.get('cache-control'),'private, no-store')
      if(status===200)assert.equal((await r.json()).data.can_edit,role==='owner')
    }finally{server.close()}
  })
}
