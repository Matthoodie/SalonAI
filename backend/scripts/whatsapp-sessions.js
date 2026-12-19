import pg from 'pg'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'

const args=process.argv.slice(2)
let db
try{
  if(args.length!==6)throw Error()
  const {database,salonId}=inspectionOptions(args,process.env)
  db=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,statement_timeout:8000})
  await db.connect()
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  const row=(await db.query(`SELECT current_database() database_name,
    (SELECT count(*)::int FROM public.pgmigrations) migrations,
    (SELECT count(*)::int FROM public.wa_sessions WHERE salon_id=$1) sessions,
    (SELECT count(*)::int FROM public.wa_session_events WHERE salon_id=$1) events,
    (SELECT count(*)::int FROM public.wa_session_events WHERE salon_id=$1 AND outcome='uncertain') uncertain
    FROM public.salons WHERE id=$1 AND active`,[salonId])).rows[0]
  await db.query('ROLLBACK')
  if(row?.database_name!==database||row.migrations<60)throw Error()
  console.log(JSON.stringify({ok:true,...row,salon_id:salonId,automatic_sending:false,
    writes_performed:false,booking_actions:0,messages_sent:0,ai_calls:0},null,2))
}catch{
  console.error('W41_INSPECTION_FAILED')
  process.exitCode=1
}finally{await db?.end().catch(()=>{})}
