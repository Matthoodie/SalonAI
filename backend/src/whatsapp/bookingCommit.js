import {phoneParts,verifyConfirmation} from './bookingControl.js'
import {fullName} from './bookingIdentity.js'
import {createHash} from 'node:crypto'
import {inspectionOptions} from './inboxInspection.js'
import {insertWhatsAppVisit} from '../services/appointmentService.js'
import {getAvailabilityDayContext} from '../services/availabilityService.js'
import {zonedDateTimeToUtc} from '../utils/timezone.js'

const check=(ok,message='INVALID')=>{if(!ok)throw Error(message)}
const validId=s=>typeof s==='string'&&/^[1-9]\d*$/.test(s)&&Number.isSafeInteger(Number(s))
const demoKey='fc50da8d-4c6b-431f-88ce-dbe1ef39c060'
const demoName='ZRIHTAN W33 TEST'
const clean=s=>String(s).replace(/[\p{C}\p{Zl}\p{Zp}]/gu,' ').replace(/\s+/gu,' ').trim()

export function confirmOffer(snapshot,result,now){
  check(snapshot&&result?.phase==='proposal'&&result.proposal)
  const {service,timezone,salonId,issued}=snapshot
  const p=result.proposal
  check(validId(salonId)&&salonId===p.salonId&&validId(p.serviceId)&&p.serviceId===service.id&&validId(p.employeeId))
  check(Number.isSafeInteger(issued)&&Number.isSafeInteger(now)&&now>=issued&&now-issued<900000,'EXPIRED')
  const slot=service.slots.find(s=>s.employeeId===p.employeeId&&new Date(s.start).toISOString()===p.startsAt)
  check(slot&&slot.start>now&&slot.start%60000===0,'SLOT')
  check(typeof timezone==='string'&&typeof service.name==='string'&&Number.isSafeInteger(service.price)&&service.price>=0&&Number.isSafeInteger(service.minutes)&&service.minutes>0)
  return {salonId,timezone,serviceId:service.id,employeeId:slot.employeeId,employee:slot.employee,
    name:service.name,price:service.price,minutes:service.minutes,start:slot.start}
}

import {pilotScope,checkTurn} from './pilotScope.js'
// Local or explicitly armed staging pilot. Never accept scope, snapshot or sender from an HTTP request.
export async function commitBooking(db,context,snapshot,result){
  const {mode,database,salonId}=context
  const live=mode==='--staging'
  const controlled=live&&context.control?.mode==='--staging'&&context.inTransaction===true
  if(context.control)await verifyConfirmation(db,context.control,context)
  const scope=controlled?null:live?pilotScope(process.env):(mode==='--test'&&context.confirming?context:null)
  check(['--dev','--test'].includes(mode)||controlled||(live&&context.confirming===true&&scope.salonId===salonId&&context.sender===scope.sender))
  inspectionOptions([mode,'--database',database,'--salon',salonId,'--check'],process.env)
  const dev=mode==='--dev'
  if(dev)check(salonId==='1'&&process.env.W33_CONFIRM==='ONE_DEV_BOOKING'&&
    (process.env.WHATSAPP_WEBHOOK_MODE||'disabled')==='disabled'&&process.env.WHATSAPP_DISPATCH_MODE!=='pilot')
  const requestId=dev?demoKey:context.requestId
  check(typeof requestId==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(requestId))
  const sender=dev?'12025550173':context.sender
  check(typeof sender==='string'&&/^[1-9]\d{6,14}$/.test(sender))
  check(snapshot.salonId===salonId)
  const nested=controlled||mode==='--test'&&context.inTransaction===true
  if(!nested)await db.query('BEGIN READ WRITE')
  try{
    await db.query("SET LOCAL lock_timeout='3s'; SET LOCAL statement_timeout='8s'")
    const r=(await db.query('SELECT current_database() n,current_schema() s,host(inet_server_addr()) ip')).rows[0]
    check(r.n===database&&r.s==='public'&&(live||['127.0.0.1','::1'].includes(r.ip)))
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[salonId+'/'+requestId])
    const clock=async()=>Number((await db.query('SELECT floor(extract(epoch from clock_timestamp())*1000)::bigint n')).rows[0].n)
    const v=confirmOffer(snapshot,result,await clock())
    const details=nested?snapshot.details:null
    const hash=createHash('sha256').update(JSON.stringify(details?[v,sender,context.clientId,details]:[v,sender])).digest('hex')
    const old=(await db.query('SELECT appointment_id,fingerprint FROM wa_booking_receipts WHERE salon_id=$1 AND request_id=$2',[salonId,requestId])).rows[0]
    if(old){
      check(old.fingerprint===hash,'KEY_USED')
      if(!nested)await db.query('ROLLBACK')
      return {state:'duplicate',appointment_id:old.appointment_id,booking_actions:0}
    }
    const salon=(await db.query('SELECT timezone FROM salons WHERE id=$1 AND active FOR SHARE',[salonId])).rows[0]
    check(salon?.timezone===v.timezone,'CHANGED')
    check(!(await db.query(`SELECT 1 FROM whatsapp_appointment_plans WHERE salon_id=$1 AND enabled
      UNION ALL SELECT 1 FROM wa_dispatch_policy WHERE salon_id=$1 AND enabled`,[salonId])).rowCount,'ACTIVE_POLICY')
    const emp=(await db.query('SELECT name FROM employees WHERE salon_id=$1 AND id=$2 AND active FOR UPDATE',[salonId,v.employeeId])).rows[0]
    check(emp&&clean(emp.name)===v.employee,'CHANGED')
    const srv=(await db.query(`SELECT s.name,s.price_cents,s.default_duration_minutes FROM services s
      JOIN employee_services q ON q.service_id=s.id AND q.salon_id=s.salon_id
      WHERE s.salon_id=$1 AND s.id=$2 AND q.employee_id=$3 AND s.active FOR SHARE OF s,q`,[salonId,v.serviceId,v.employeeId])).rows[0]
    check(srv&&clean(srv.name)===v.name&&Number(srv.price_cents)===v.price&&Number(srv.default_duration_minutes)===v.minutes,'CHANGED')
    const date=new Intl.DateTimeFormat('sv-SE',{timeZone:v.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(v.start)
    const {data}=await getAvailabilityDayContext({employeeId:v.employeeId,serviceId:v.serviceId,date},db)
    check(data?.availableSlots.some(time=>zonedDateTimeToUtc({date,time,timeZone:v.timezone}).getTime()===v.start),'UNAVAILABLE')
    if(nested){
      const setup=(await db.query('SELECT business_type FROM salon_setup WHERE salon_id=$1 FOR SHARE',[salonId])).rows[0]
      check((setup?.business_type??null)===context.business,'CHANGED')
      check(context.business!=='grooming'||details?.type==='pet','CLIENT')
      if(context.clientId===null){
        check(/^120255501[0-9]{2}$/.test(sender)&&details?.type==='person'&&details.name&&fullName(details.name)===details.name,'CLIENT')
        await db.query("SELECT pg_advisory_xact_lock(hashtextextended('wa-client/'||$1::text||'/'||$2::text,0))",[salonId,sender])
      }
    }
    const clients=(await db.query(`SELECT id,active,name FROM clients WHERE salon_id=$1
      AND ltrim(btrim(phone_normalized),'+')=$2 FOR UPDATE`,[salonId,sender])).rows
    if(nested&&context.clientId===null){
      check(clients.length===0,'CLIENT')
      const phone=phoneParts(sender)
      clients.push((await db.query(`INSERT INTO clients(salon_id,name,phone_country_code,phone_number,phone_normalized)
        VALUES($1,$2,$3,$4,$5) RETURNING id,active`,[salonId,details.name,phone.country,phone.local,'+'+phone.digits])).rows[0])
    }
    if(dev){
      check(clients.length===0,'TEST_PHONE_IN_USE')
      clients.push((await db.query(`INSERT INTO clients(salon_id,name,phone_country_code,phone_number,phone_normalized)
        VALUES($1,$2,'+1','2025550173','+12025550173') RETURNING id,active`,[salonId,demoName])).rows[0])
    }
    check(clients.length===1&&clients[0].active&&validId(String(clients[0].id)),'CLIENT')
    if(nested&&context.clientId!==null)check(String(clients[0].id)===context.clientId,'CLIENT')
    if(details?.type==='pet'){
      check(['grooming','mixed'].includes(context.business)&&validId(details.id),'CLIENT')
      const pet=(await db.query(`SELECT name,revision FROM client_pets
        WHERE id=$1 AND salon_id=$2 AND client_id=$3 AND active FOR SHARE`,[details.id,salonId,clients[0].id])).rows[0]
      check(pet&&pet.name===details.name&&pet.revision===details.revision,'CHANGED')
    }
    if(scope){
      check(context.clientId===String(clients[0].id))
      await checkTurn(db,scope,context)
    }
    const booked=await insertWhatsAppVisit({salon_id:salonId,employee_id:v.employeeId,service_id:v.serviceId,
      client_id:clients[0].id,starts_at:new Date(v.start).toISOString(),recipient_type:details?.type??'person',pet_id:details?.type==='pet'?details.id:null},db)
    check(booked.data?.source==='whatsapp'&&booked.data.status==='confirmed','UNAVAILABLE')
    confirmOffer(snapshot,result,await clock())
    await db.query(`INSERT INTO wa_booking_receipts(salon_id,request_id,fingerprint,appointment_id)
      VALUES($1,$2,$3,$4)`,[salonId,requestId,hash,booked.data.id])
    if(scope)await checkTurn(db,scope,context)
    if(context.control)await verifyConfirmation(db,context.control,context)
    if(!nested)await db.query('COMMIT')
    return {state:'confirmed',appointment_id:booked.data.id,booking_actions:1}
  }catch(e){if(!nested)await db.query('ROLLBACK').catch(()=>{});throw e}
}
