import {randomInt,randomUUID} from 'node:crypto'
import {inspectionOptions} from './inboxInspection.js'
import {controlRow,verifyEvent,confirmationCode} from './bookingControl.js'
import {requirePilot as guard} from './pilotScope.js'
import {limits} from './bookingConversation.js'
import {identityFlow} from './bookingIdentity.js'
import {preview} from './bookingLanguage.js'
import {catalog,offers} from './bookingCatalog.js'
import {commitBooking} from './bookingCommit.js'

// Synthetic inbox only. No transport, webhook registration or production entry point.
export function checkScope({database,salonId,bindingId,language='hr',limit=10},env=process.env){
  inspectionOptions(['--test','--database',database,'--salon',salonId,'--check'],env)
  if(typeof bindingId!=='string'||!/^[1-9]\d{0,17}$/.test(bindingId)||!['hr','en'].includes(language)||
     !Number.isInteger(limit)||limit<1||limit>20||env.WHATSAPP_DISPATCH_MODE==='pilot'||
     (env.WHATSAPP_WEBHOOK_MODE||'disabled')!=='disabled')throw Error('TEST_SCOPE')
}

export async function processTestInbox(db,options){
  checkScope(options)
  const results=[]
  for(let i=0;i<(options.limit??10);i++){
    await db.query('BEGIN')
    try{
      await db.query("SET LOCAL search_path=public,pg_temp; SET LOCAL lock_timeout='3s'; SET LOCAL statement_timeout='10s'")
      const result=await nextEvent(db,options,null)
      await db.query('COMMIT')
      if(!result)break
      results.push(result)
    }catch(error){
      await db.query('ROLLBACK').catch(()=>{})
      throw error
    }
  }
  return results
}

async function nextEvent(db,{database,salonId,bindingId,language='hr',simulateUnknown=false},control){
  const one=async(sql,args)=>(await db.query(sql,args)).rows[0]
  const scope=[salonId,bindingId]
  const local=await one('SELECT current_database() AS name, host(inet_server_addr()) AS ip')
  if(local.name!==database||(!control?.live&&!['127.0.0.1','::1'].includes(local.ip)))throw Error('TEST_IDENTITY')
  // Serialize selection, session update and booking for this binding.
  if(!await one(`SELECT b.id FROM whatsapp_inbox_bindings b JOIN salons s ON s.id=b.salon_id
      WHERE b.salon_id=$1 AND b.id=$2 AND b.active AND s.active FOR UPDATE OF b`,scope))throw Error('INACTIVE')
  await db.query(`UPDATE wa_sessions SET state='expired',snapshot=NULL
    WHERE salon_id=$1 AND binding_id=$2 AND state='open' AND expires_at<=clock_timestamp()`,scope)
  const event=await one(`SELECT e.id,e.payload,e.provider_timestamp,
    wa_recipient_key(e.salon_id,e.payload->>'from') AS key,
    floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms
    FROM whatsapp_inbox_events e WHERE e.salon_id=$1 AND e.binding_id=$2 AND e.kind='message'
    AND (($3::bigint IS NULL AND e.payload->>'from' ~ '^120255501[0-9]{2}$') OR e.id=$3)
    AND NOT EXISTS(SELECT FROM wa_session_events h WHERE h.event_id=e.id)
    ORDER BY e.id LIMIT 1`,[...scope,control?.eventId??null])
  if(!event)return null
  const sender=event.payload.from,text=control?.text??event.payload.text?.body
  const now=Number(event.ms),stamp=Number(event.provider_timestamp)
  const contact=[...scope,event.key]
  const record=async(outcome,id=null,message='',booked=false)=>{
    if(control&&outcome==='simulated')outcome='controlled'
    await db.query(`INSERT INTO wa_session_events(salon_id,binding_id,contact_key,event_id,
      session_id,provider_time,outcome) VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [...contact,event.id,id,Number.isSafeInteger(stamp)&&stamp>0&&stamp<=now/1000?stamp:null,outcome])
    return {outcome,message,booking_actions:Number(booked),messages_sent:0,ai_calls:0}
  }
  const session=await one(`SELECT * FROM wa_sessions WHERE salon_id=$1 AND binding_id=$2
    AND contact_key=$3 AND state='open' FOR UPDATE`,contact)
  if(control)guard(control.turn===1?!session:session?.id===control.runId)
  const stop=async()=>{
    if(session)await db.query("UPDATE wa_sessions SET state='closed',snapshot=NULL WHERE id=$1",[session.id])
    return record('silent',session?.id)
  }
  if(await one(`SELECT 1 WHERE wa_stop_scope($1::bigint,$2::text) IS NOT NULL OR EXISTS(
    SELECT FROM whatsapp_inbound_opt_outs WHERE salon_id=$1 AND recipient_key IS NULL)`,[salonId,sender]))return stop()
  if(!Number.isSafeInteger(stamp)||stamp>now/1000||now-stamp*1000>=limits.idleMs||
    await one(`SELECT 1 FROM wa_session_events WHERE salon_id=$1 AND binding_id=$2 AND contact_key=$3
      AND (event_id>$4 OR provider_time>$5 OR outcome='uncertain')`,[...contact,event.id,stamp]))return record('silent')
  if(event.payload.type!=='text'||typeof text!=='string'||!text.trim()||text.length>200)return stop()
  if(/^(stop|ne|no|prekid|odustani)$/i.test(text.trim()))return stop()
  if(!session&&/^(?:\d+|(?:da|yes)(?:\s+.*)?)$/i.test(text.trim()))return record('silent')
  const clients=(await db.query(`SELECT id::text,active FROM clients WHERE salon_id=$1
    AND ltrim(btrim(phone_normalized),'+')=$2 FOR SHARE`,[salonId,sender])).rows
  const saved=session?.snapshot
  const lang=saved?.language??language
  const handoff=async()=>{
    if(session)await db.query("UPDATE wa_sessions SET state='closed',snapshot=NULL WHERE id=$1",[session.id])
    return record('simulated',session?.id,lang==='en'?'Please contact the salon.':'Javite se salonu.')
  }
  if(clients.length>1||clients[0]?.active===false)return handoff()
  const clientId=clients[0]?.id??null
  if(control)guard(clientId===control.scope.clientId)
  const business=(await one('SELECT business_type FROM salon_setup WHERE salon_id=$1 FOR SHARE',[salonId]))?.business_type??null
  if(saved&&(saved.clientId!==clientId||saved.business!==business))return handoff()
  if(!clientId&&business==='grooming')return handoff()
  const identity=await identityFlow(db,salonId,clientId,business,lang)
  const {timezone,groups}=await catalog(db,salonId)
  if(saved&&saved.timezone!==timezone)return stop()
  const employees=(await db.query(`SELECT e.id::text,e.name,ARRAY(SELECT q.service_id::text FROM employee_services q
    WHERE q.employee_id=e.id AND q.salon_id=e.salon_id) AS services FROM employees e WHERE e.salon_id=$1 AND e.active`,[salonId])).rows
  const id=control?.runId??session?.id??randomUUID(),code=saved?.code??String(randomInt(100000,1000000))
  const ask=preview({identity,groups,employees,timezone,language:lang,now:()=>now,pilot:{code,controlled:Boolean(control)},
    durable:true,resume:saved?.conversation,find:async(item,time,filter)=>{
      const data=await offers(db,salonId,item,time,filter.employee??null,filter)
      if(data.timezone!==timezone)throw Error('ZONE_CHANGED')
      return data.service.slots
    }})
  let result
  try{result=await ask(text)}catch(error){
    if(error.message==='WA_CATALOG_SCOPE')return stop()
    throw error
  }
  let state=result.done?'closed':'open',message=result.message
  let booked=false
  if(result.confirmation){
    const snapshot={...result.confirmation,salonId},slot=snapshot.service.slots[0]
    await db.query('SAVEPOINT booking')
    try{
      await commitBooking(db,{mode:control?.scope.mode??'--test',control:control?.scope,eventId:event.id,database,salonId,sender,clientId,business,requestId:id,inTransaction:true},
        snapshot,{phase:'proposal',proposal:{salonId,serviceId:snapshot.service.id,
          employeeId:slot.employeeId,startsAt:new Date(slot.start).toISOString()}})
      state='confirmed'
      booked=true
      message=control?'Termin je potvrđen. Vidimo se!':lang==='en'?'Test booking confirmed.':'Testna rezervacija potvrđena.'
    }catch(error){
      if(!['23P01','23505','PET_INACTIVE','PET_NOT_FOUND','PET_BUSINESS_DISABLED','APPOINTMENT_PET_REQUIRED'].includes(error.code)&&!['CHANGED','EXPIRED','SLOT','UNAVAILABLE','CLIENT','ACTIVE_POLICY'].includes(error.message))throw error
      await db.query('ROLLBACK TO SAVEPOINT booking')
      message=lang==='en'?'Not booked. Contact the salon.':'Termin nije rezerviran. Javite se salonu.'
    }
  }
  if(simulateUnknown&&!booked)state='uncertain'
  const snapshot=state==='open'?{clientId,business,timezone,language:lang,code,conversation:result.snapshot}:null
  await db.query(`INSERT INTO wa_sessions(salon_id,binding_id,contact_key,id,state,snapshot,turns,expires_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT(id) DO UPDATE SET state=excluded.state,snapshot=excluded.snapshot,
      turns=excluded.turns,expires_at=excluded.expires_at`,
    [...contact,id,state,snapshot,(session?.turns??0)+1,new Date(now+limits.idleMs)])
  return record(simulateUnknown?'uncertain':'simulated',id,simulateUnknown?'':message,booked)
}

// Finite polling for synthetic fixtures, including messages arriving after startup.
export async function watchTestInbox(db,options,{cycles=5,signal}={}){
  checkScope(options)
  if(!Number.isInteger(cycles)||cycles<1||cycles>30)throw Error('CYCLE_LIMIT')
  const {setTimeout:pause}=await import('node:timers/promises')
  let events=0,bookings=0
  for(let n=0;n<cycles&&!signal?.aborted;n++){
    if(n)await pause(250,undefined,{signal}).catch(error=>{if(!signal?.aborted)throw error})
    if(signal?.aborted)break
    const rows=await processTestInbox(db,options)
    events+=rows.length
    bookings+=rows.reduce((sum,row)=>sum+row.booking_actions,0)
    if(rows.some(row=>row.outcome==='uncertain'))break
  }
  return {events,bookings,messages_sent:0,ai_calls:0}
}

// One transaction per incoming event. Reserve an unknown outcome before any transport.
async function reserve(db,s){
  const c=await controlRow(db,s)
  if(!c)return {state:'off'}
  const prior=(await db.query(`SELECT * FROM wa_booking_replies WHERE run_id=$1 ORDER BY turn DESC`,[c.run_id])).rows
  const last=prior[0]
  if(prior.some(r=>r.state!=='accepted'||r.terminal||r.booked)||prior.length>=6)return {state:'blocked'}
  const rows=(await db.query(`SELECT e.id,e.payload FROM whatsapp_inbox_events e
    WHERE e.binding_id=$1 AND e.salon_id=$2 AND e.kind='message' AND e.payload->>'from'=$3
    AND e.id>$4 AND e.received_at>=$5 AND NOT EXISTS(SELECT FROM wa_session_events h WHERE h.event_id=e.id)
    ORDER BY e.id LIMIT 2`,[s.bindingId,s.salonId,s.sender,last?.event_id??c.after_event,c.started_at])).rows
  if(!rows.length)return {state:'waiting'}
  guard(rows.length===1)
  const eventId=rows[0].id
  const p=await verifyEvent(db,s,eventId,c.run_id)
  guard(typeof p.text?.body==='string'&&p.text.body.length<=200)
  let text=p.text.body.trim()
  const turn=prior.length+1
  if(!last){
    const start='W43 '+c.challenge+' '
    guard(text.startsWith(start)&&text.slice(start.length).trim())
    text=text.slice(start.length).trim()
  }else{
    const active=(await db.query(`SELECT snapshot FROM wa_sessions WHERE id=$1 AND state='open'
      AND expires_at>clock_timestamp()`,[c.run_id])).rows[0]
    guard(active)
    if(p.context?.id)guard(p.context.id===last.provider_id)
    if(/^da$/i.test(text)&&active.snapshot.conversation.chosen){
      const code=await confirmationCode(db,s,eventId,c.run_id,p)
      if(code)text='DA '+code
    }
  }
  const r=await nextEvent(db,s,{scope:s,eventId,runId:c.run_id,turn,text,live:s.mode==='--staging'})
  if(!r?.message){
    await db.query('UPDATE wa_booking_controls SET enabled=false WHERE run_id=$1',[c.run_id])
    return {state:'closed'}
  }
  guard(r.message.length<=1500)
  const open=(await db.query("SELECT 1 FROM wa_sessions WHERE id=$1 AND state='open'",[c.run_id])).rowCount
  const terminal=!open||turn===6
  await db.query(`INSERT INTO wa_booking_replies(event_id,run_id,binding_id,salon_id,turn,booked,terminal)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,[eventId,c.run_id,s.bindingId,s.salonId,turn,Boolean(r.booking_actions),terminal])
  return {state:'reserved',eventId,runId:c.run_id,turn,terminal,body:r.message,booking_actions:r.booking_actions}
}

export async function controlledStep(db,s,deliver){
  guard(typeof deliver==='function')
  let pending
  try{
    await db.query('BEGIN')
    pending=await reserve(db,s)
    await db.query('COMMIT')
  }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error}
  if(pending.state!=='reserved')return pending
  const {eventId,runId,turn,terminal,booking_actions}=pending
  await verifyEvent(db,s,eventId,runId)
  const result=await deliver(pending.body)
  guard(['accepted','unknown','rejected'].includes(result?.state))
  const accepted=result.state==='accepted'
  if(accepted)guard(/^wamid\.[A-Za-z0-9+/=_-]{1,506}$/.test(result.id))
  const finished=terminal||!accepted
  try{
    await db.query('BEGIN')
    const update=await db.query(`UPDATE wa_booking_replies SET state=$2,provider_id=$3,
      accepted_at=CASE WHEN $3::text IS NOT NULL THEN clock_timestamp() END
      WHERE event_id=$1 AND state='unknown'`,[eventId,result.state,accepted?result.id:null])
    guard(update.rowCount===1)
    if(finished)await db.query('UPDATE wa_booking_controls SET enabled=false WHERE run_id=$1',[runId])
    await db.query('COMMIT')
  }catch(error){await db.query('ROLLBACK').catch(()=>{});throw error}
  return {state:result.state,turn,finished,booking_actions}
}
