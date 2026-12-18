// Pass the transaction's pg.Client so the appointment and intent commit together.
// No HTTP entry point, timer, credentials, message body or delivery transport.
const id=x=>typeof x==='string' && /^[1-9]\d{0,18}$/.test(x) && BigInt(x)<=9223372036854775807n
const fail=code=>{throw Object.assign(new Error(code),{code})}
const exact=(obj,keys)=>obj && Object.keys(obj).length===keys.length && keys.every(k=>Object.hasOwn(obj,k))
const kinds=['confirmation','change','cancellation','reminder']
const reasons=['manual','superseded','appointment_cancelled','permission_changed']
export function validateOutbox(input) {
  if(!exact(input,['salonId','bindingId','appointmentId','clientId','kind','scheduledAt']) ||
     ![input.salonId,input.bindingId,input.appointmentId,input.clientId].every(id) ||
     !kinds.includes(input.kind) || typeof input.scheduledAt!=='string' ||
     !/^[1-9]\d{3}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(input.scheduledAt) ||
     !Number.isFinite(Date.parse(input.scheduledAt)) ||
     new Date(input.scheduledAt).toISOString()!==input.scheduledAt)fail('WA_OUTBOX_INPUT')
}
function translate(e){
  if(e.code==='23505')fail('WA_OUTBOX_CONFLICT')
  if(e.code==='P0001' && e.message==='WA_OUTBOX_INELIGIBLE')fail(e.message)
  fail('WA_OUTBOX_DB')
}
export async function enqueueOutbox(db,input){
  validateOutbox(input)
  const {salonId,bindingId,appointmentId,clientId,kind,scheduledAt}=input
  const purpose=kind==='reminder'?'reminders':'appointment_updates'
  let result
  try{
    result=await db.query(`
      INSERT INTO whatsapp_outbox(salon_id,binding_id,appointment_id,client_id,
        appointment_version,contact_revision,permission_event_id,kind,language,scheduled_at)
      SELECT a.salon_id,$2,a.id,c.id,a.updated_at,e.revision,e.id,$5,e.language,$6
      FROM appointments a
      JOIN clients c ON c.salon_id=a.salon_id AND c.id=a.client_id
      LEFT JOIN whatsapp_contact_versions v ON v.client_id=c.id AND v.salon_id=c.salon_id
      JOIN LATERAL (
        SELECT p.id,p.revision,p.language FROM whatsapp_permission_events p
        WHERE p.salon_id=c.salon_id AND p.client_id=c.id AND p.purpose=$7
          AND p.revision=COALESCE(v.revision,1) ORDER BY p.id DESC LIMIT 1
      ) e ON true
      WHERE a.salon_id=$1 AND a.id=$3 AND a.client_id=$4
      ON CONFLICT (salon_id,appointment_id,kind,appointment_version) DO NOTHING
      RETURNING id::text,state`,[salonId,bindingId,appointmentId,clientId,kind,scheduledAt,purpose])
  }catch(e){translate(e)}
  if(result.rowCount)return {...result.rows[0],duplicate:false}
  let prior
  try{
    prior=(await db.query(`SELECT o.id::text,o.state,
        (o.binding_id=$2 AND o.client_id=$4 AND o.scheduled_at=$6::timestamptz) AS same
      FROM whatsapp_outbox o JOIN appointments a ON a.id=o.appointment_id
        AND a.salon_id=o.salon_id AND a.updated_at=o.appointment_version AND a.client_id=o.client_id
      WHERE o.salon_id=$1 AND o.appointment_id=$3 AND o.kind=$5 AND a.client_id=$4`,
      [salonId,bindingId,appointmentId,clientId,kind,scheduledAt])).rows[0]
  }catch(e){translate(e)}
  if(!prior)fail('WA_OUTBOX_INELIGIBLE')
  if(!prior.same)fail('WA_OUTBOX_CONFLICT')
  return {id:prior.id,state:prior.state,duplicate:true}
}
export async function cancelOutbox(db,input){
  if(!exact(input,['salonId','outboxId','reason'])||!id(input.salonId)||!id(input.outboxId)||
    !reasons.includes(input.reason))fail('WA_OUTBOX_INPUT')
  try{
    const r=await db.query(`UPDATE whatsapp_outbox SET state='cancelled',
      cancelled_at=clock_timestamp(),cancel_reason=$3
      WHERE salon_id=$1 AND id=$2 AND state='queued'`,[input.salonId,input.outboxId,input.reason])
    return {cancelled:r.rowCount===1}
  }catch(e){translate(e)}
}
export async function inspectOutbox(db,{salonId,database}){
  if(!id(salonId)||!database)fail('WA_OUTBOX_INPUT')
  try{
    await db.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const {rows:[row]}=await db.query(`SELECT current_database() AS database_name,
      EXISTS(SELECT 1 FROM salons WHERE id=$1) AS salon_exists,
      count(*)::text AS total,count(*) FILTER(WHERE state='queued')::text AS queued,
      count(*) FILTER(WHERE state='queued' AND scheduled_at<=now())::text AS due,
      count(*) FILTER(WHERE state='cancelled')::text AS cancelled
      FROM whatsapp_outbox WHERE salon_id=$1`,[salonId])
    if(row.database_name!==database||!row.salon_exists)fail('WA_OUTBOX_SCOPE')
    return {ok:true,...row,salon_id:salonId,writes_performed:false,messages_sent:0}
  }finally{await db.query('ROLLBACK')}
}
