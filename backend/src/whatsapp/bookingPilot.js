import {randomUUID,randomInt} from 'node:crypto'
import {setTimeout as pause} from 'node:timers/promises'
import {preview} from './bookingLanguage.js'
import {catalog,offers} from './bookingCatalog.js'
import {commitBooking} from './bookingCommit.js'
import {inspectionOptions} from './inboxInspection.js'
import {pilotScope,checkTurn,identity,requirePilot} from './pilotScope.js'

export async function inspectPilot(db,s){
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  try{
    const {rows:[r]}=await db.query(`SELECT current_database() database_name,
      EXISTS(SELECT 1 FROM salons WHERE active AND id=$1) salon_active,
      (SELECT count(*)::int FROM public.pgmigrations) migrations,
      (SELECT count(*)::int FROM wa_booking_pilot_turns WHERE salon_id=$1) turns,
      (SELECT count(*)::int FROM wa_booking_pilot_turns WHERE salon_id=$1 AND state='accepted') accepted,
      (SELECT count(*)::int FROM wa_booking_pilot_turns WHERE salon_id=$1 AND state='unknown') uncertain,
      (SELECT count(*)::int FROM wa_booking_receipts r WHERE salon_id=$1 AND EXISTS(
         SELECT 1 FROM wa_booking_pilot_turns p WHERE p.salon_id=r.salon_id AND p.run_id=r.request_id)) pilot_bookings,
      (SELECT count(*)::int FROM services v WHERE v.salon_id=$1 AND v.active AND EXISTS(
        SELECT 1 FROM employee_services q JOIN employees e ON e.id=q.employee_id AND e.salon_id=q.salon_id AND e.active
        WHERE q.service_id=v.id AND q.salon_id=v.salon_id)) qualified_services,
      (SELECT count(*)::int FROM clients c JOIN whatsapp_test_delivery d ON d.salon_id=c.salon_id AND d.state='accepted'
       JOIN whatsapp_inbox_events i ON i.id=d.event_id
       WHERE c.salon_id=$1 AND c.active AND ltrim(btrim(c.phone_normalized),'+')=i.payload->>'from') prior_test_client_matches`,[s.salonId])
    requirePilot(r.database_name===s.database&&r.salon_active)
    const {groups}=await catalog(db,s.salonId)
    const sample=groups.flatMap(g=>g.items).find(item=>item.qualified)
    const available=sample?(await offers(db,s.salonId,sample)).service.slots.length:0
    return {ok:true,...r,sample_slots:available,automatic_sending:false,writes_performed:false,booking_actions:0,messages_sent:0,ai_calls:0}
  }finally{await db.query('ROLLBACK')}
}

export async function sendPilot(fetcher,s,token,body){
  requirePilot(typeof body==='string'&&body.length>0&&body.length<=1500&&/^[1-9]\d{4,24}$/.test(s.phoneId))
  try{
    const r=await fetcher('https://graph.facebook.com/v27.0/'+s.phoneId+'/messages',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({messaging_product:'whatsapp',recipient_type:'individual',to:s.sender,type:'text',text:{preview_url:false,body}})
    })
    const data=await r.json()
    const id=data?.messages?.[0]?.id
    if(r.ok&&!data.error&&Array.isArray(data.messages)&&data.messages.length===1&&typeof id==='string'&&/^wamid\.[A-Za-z0-9+/=_-]{1,506}$/.test(id))return {state:'accepted',id}
    if([400,401,403,404,422].includes(r.status)&&data?.error?.code&&!data.messages)return {state:'rejected'}
  }catch{}
  return {state:'unknown'}
}

// One dedicated connection per run. A failed or interrupted run never resumes.
export async function pilot(db,s,{mode,send,announce,wait=()=>pause(2000)}){
  requirePilot(mode==='--test'||mode==='--staging')
  inspectionOptions([mode,'--database',s.database,'--salon',s.salonId,'--check'],process.env)
  if(mode==='--staging')s=pilotScope(process.env)
  const {binding,client}=await identity(db,s)
  const previous=await inspectPilot(db,s)
  requirePilot(previous.turns===0&&previous.qualified_services>0&&(previous.migrations===59||(mode==='--test'&&[60,61,62].includes(previous.migrations))))
  const {timezone,groups}=await catalog(db,s.salonId)
  const employees=(await db.query(`SELECT e.id::text,e.name,ARRAY(SELECT q.service_id::text FROM employee_services q
    WHERE q.employee_id=e.id AND q.salon_id=e.salon_id) AS services FROM employees e WHERE e.salon_id=$1 AND e.active`,[s.salonId])).rows
  const pin=()=>String(randomInt(100000,1000000))
  const requestId=randomUUID(),start='W35 '+pin(),code=pin()
  const ask=preview({groups,employees,timezone,language:'hr',pilot:{code},find:async(item,now,filter)=>{
    const data=await offers(db,s.salonId,item,now,filter.employee??null,filter)
    requirePilot(data.timezone===timezone)
    return data.service.slots
  }})
  const cursor=async()=> (await db.query(`SELECT coalesce(max(id),0)::text id FROM whatsapp_inbox_events WHERE binding_id=$1 AND kind='message' AND payload->>'from'=$2`,[binding,s.sender])).rows[0].id
  let last=await cursor(),turn=0,stamp=0
  const deadline=Date.now()+600000
  announce({start,minutes:10})
  while(Date.now()<deadline&&turn<6){
    await wait()
    if(Date.now()>=deadline)break
    const {rows}=await db.query(`SELECT id::text,payload->>'type' kind,payload#>>'{text,body}' body,
        provider_timestamp::numeric ts FROM whatsapp_inbox_events
      WHERE binding_id=$1 AND salon_id=$2 AND kind='message' AND payload->>'from'=$3 AND id>$4
      ORDER BY whatsapp_inbox_events.id LIMIT 2`,[binding,s.salonId,s.sender,last])
    if(!rows.length)continue
    requirePilot(rows.length===1)
    const e=rows[0]
    last=e.id
    requirePilot(e.kind==='text'&&typeof e.body==='string'&&e.body.length<=200&&Number(e.ts)>=stamp)
    stamp=Number(e.ts)
    const text=e.body.trim()
    if(/^(stop|odjava|unsubscribe)$/i.test(text))return {state:'stopped'}
    if(!turn&&!text.startsWith(start+' '))continue
    const input=turn?text:text.slice(start.length).trim()
    requirePilot(input.length>0)
    turn++
    const ctx={...s,mode,bindingId:binding,clientId:client,eventId:last,requestId,turn,code}
    await db.query(`INSERT INTO wa_booking_pilot_turns(salon_id,binding_id,event_id,turn,run_id)
      VALUES($1,$2,$3,$4,$5)`,[s.salonId,binding,last,turn,requestId])
    await checkTurn(db,s,ctx)
    const answer=await ask(input)
    let message=answer.message,booking
    if(answer.confirmation){
      ctx.confirming=true
      const snapshot={...answer.confirmation,salonId:s.salonId}
      const slot=snapshot.service.slots[0]
      await checkTurn(db,s,ctx)
      requirePilot(Date.now()<deadline)
      booking=await commitBooking(db,ctx,snapshot,{phase:'proposal',proposal:{
        salonId:s.salonId,serviceId:snapshot.service.id,employeeId:slot.employeeId,startsAt:new Date(slot.start).toISOString()
      }})
      requirePilot(booking.state==='confirmed')
      message='Testni termin je potvrđen u staging kalendaru.'
    }
    await checkTurn(db,s,ctx)
    requirePilot(Date.now()<deadline)
    const result=await send(message)
    const updated=await db.query(`UPDATE wa_booking_pilot_turns SET state=$2,provider_id=$3 WHERE event_id=$1 AND state='unknown'`,[last,result.state,result.id??null])
    requirePilot(updated.rowCount===1&&result.state==='accepted')
    announce({turn,accepted:true,booking_actions:booking?.booking_actions??0})
    if(answer.done)return {state:booking?'confirmed':'finished',turns:turn,booking_actions:booking?.booking_actions??0}
  }
  return {state:'timeout',turns:turn}
}
