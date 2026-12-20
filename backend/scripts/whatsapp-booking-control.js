import pg from 'pg'
import {setTimeout as wait} from 'node:timers/promises'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {identity,requirePilot as guard} from '../src/whatsapp/pilotScope.js'
import {beginControl,retryControl,stagingScope,controlRow} from '../src/whatsapp/bookingControl.js'
import {controlledStep} from '../src/whatsapp/bookingSessions.js'
import {sendPilot} from '../src/whatsapp/bookingPilot.js'

const args=process.argv.slice(2)
let db
try{
  guard(args.length===6)
  const action=args[5]
  const {database,salonId}=inspectionOptions([...args.slice(0,5),'--check'],process.env)
  guard(action==='--check'||(args[0]==='--staging'&&salonId==='1'&&['--start','--retry-once','--resume','--stop'].includes(action)))
  db=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,
    statement_timeout:10000,lock_timeout:3000,options:'-c search_path=public,pg_temp'})
  await db.connect()
  guard((await db.query('SELECT current_database() n')).rows[0].n===database)
  if(action==='--check'){
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const row=(await db.query(`SELECT
      (SELECT count(*)::int FROM pgmigrations) migrations,
      EXISTS(SELECT FROM pg_trigger WHERE tgrelid='public.clients'::regclass
        AND tgname='wa_number_lock' AND tgenabled IN ('O','A')) number_lock,
      EXISTS(SELECT FROM wa_booking_controls WHERE salon_id=$1 AND enabled AND expires_at>clock_timestamp()) armed,
      (SELECT count(*)::int FROM wa_booking_controls WHERE salon_id=$1) runs,
      count(*)::int replies,count(*) FILTER(WHERE booked)::int bookings,
      count(*) FILTER(WHERE state='accepted')::int accepted,
      count(*) FILTER(WHERE state='unknown')::int uncertain,
      count(*) FILTER(WHERE state='rejected')::int rejected,
      count(*) FILTER(WHERE EXISTS(SELECT FROM whatsapp_inbox_events e
        WHERE e.binding_id=r.binding_id AND e.salon_id=r.salon_id AND e.kind='status'
        AND e.provider_id=r.provider_id AND e.payload->>'status' IN ('delivered','read')))::int delivered,
      count(*) FILTER(WHERE EXISTS(SELECT FROM whatsapp_inbox_events e
        WHERE e.binding_id=r.binding_id AND e.salon_id=r.salon_id AND e.kind='status'
        AND e.provider_id=r.provider_id AND e.payload->>'status'='failed'))::int failed
      FROM wa_booking_replies r WHERE salon_id=$1`,[salonId])).rows[0]
    guard((await db.query('SELECT FROM salons WHERE id=$1 AND active',[salonId])).rowCount===1)
    await db.query('ROLLBACK')
    guard(row.migrations>=61&&row.number_lock)
    console.log(JSON.stringify({ok:true,database_name:database,salon_id:salonId,...row,
      writes_performed:false,messages_sent:0,booking_actions:0,ai_calls:0},null,2))
  }else if(action==='--stop'){
    guard(process.env.W43_CONFIRM==='STOP_CONTROLLED_BOOKING'&&process.env.RENDER==='true')
    await db.query('UPDATE wa_booking_controls SET enabled=false WHERE salon_id=$1 AND enabled',[salonId])
    console.log('W43_STOPPED')
  }else{
    const s=stagingScope()
    const {binding,client}=await identity(db,s)
    Object.assign(s,{bindingId:binding,clientId:client})
    if(action==='--start'||action==='--retry-once'){
      const start=action==='--start'?await beginControl(db,s):await retryControl(db,s)
      console.log(JSON.stringify({start,minutes:10,send_text:start+' Šišanje'}))
    }
    else{
      const c=await controlRow(db,s)
      guard(c)
      console.log(JSON.stringify({resuming:true,expires_at:c.expires_at}))
    }
    for(let i=0;i<305;i++){
      const result=await controlledStep(db,s,body=>sendPilot(fetch,s,process.env.W43_TOKEN,body))
      if(result.state!=='waiting')console.log(JSON.stringify(result))
      if(['unknown','blocked','rejected'].includes(result.state))throw Error()
      if(result.finished||['closed','off'].includes(result.state))break
      await wait(2000)
    }
  }
}catch{
  console.error('W43_BLOCKED_OR_INTERRUPTED: --check')
  process.exitCode=1
}finally{await db?.end().catch(()=>{})}
