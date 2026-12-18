export async function inspectPlan(db,{database,salonId}){
  if(typeof salonId!=='string'||!/^[1-9][0-9]{0,18}$/.test(salonId)||BigInt(salonId)>9223372036854775807n)
    throw Error('WA_PLAN_SCOPE')
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  try{
    const {rows:[row]}=await db.query(`SELECT current_database() AS database_name,
      EXISTS(SELECT 1 FROM salons WHERE id=$1) AS salon_exists,
      EXISTS(SELECT 1 FROM whatsapp_appointment_plans WHERE salon_id=$1 AND enabled) AS planning_enabled,
      (SELECT reminder_minutes FROM whatsapp_appointment_plans WHERE salon_id=$1) AS reminder_minutes,
      EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='appointments'::regclass
        AND tgname='wa_appointment_plan' AND tgenabled IN ('O','A')) AS trigger_enabled,
      EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='whatsapp_appointment_plans'::regclass
        AND tgname='wa_plan_disabled' AND tgenabled IN ('O','A')) AS disable_trigger_enabled,
      count(*) FILTER(WHERE kind='confirmation' AND state='queued')::int AS confirmations,
      count(*) FILTER(WHERE kind='change' AND state='queued')::int AS changes,
      count(*) FILTER(WHERE kind='cancellation' AND state='queued')::int AS cancellations,
      count(*) FILTER(WHERE kind='reminder' AND state='queued')::int AS reminders,
      count(*) FILTER(WHERE state='cancelled')::int AS superseded_or_cancelled
      FROM whatsapp_outbox WHERE salon_id=$1`,[salonId])
    if(row.database_name!==database||!row.salon_exists||!row.trigger_enabled||!row.disable_trigger_enabled)
      throw Error('WA_PLAN_SCOPE')
    return {ok:true,...row,salon_id:salonId,writes_performed:false,messages_sent:0,ai_calls:0}
  }finally{await db.query('ROLLBACK')}
}
