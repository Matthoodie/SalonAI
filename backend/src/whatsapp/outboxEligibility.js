// Fixed SQL fragment shared by diagnostics and the final simulation UPDATE.
// $1 salon, $2 messaging account, $3 phone resource, $4 optional outbox ID.
export const eligibilitySQL=`
  SELECT o.id,CASE
    WHEN o.state IS DISTINCT FROM 'queued' THEN 'cancelled'
    WHEN s.active IS NOT TRUE THEN 'salon_inactive'
    WHEN b.active IS NOT TRUE OR b.account_id IS DISTINCT FROM $2::text
      OR b.phone_id IS DISTINCT FROM $3::text THEN 'binding_mismatch'
    WHEN c.active IS NOT TRUE OR wa_recipient_key(c.salon_id,c.phone_normalized) IS NULL
      THEN 'contact_unavailable'
    WHEN COALESCE(v.revision,1)<>o.contact_revision THEN 'contact_changed'
    WHEN a.id IS NULL OR a.client_id IS DISTINCT FROM o.client_id
      OR a.updated_at IS DISTINCT FROM o.appointment_version THEN 'appointment_changed'
    WHEN (o.kind='cancellation' AND a.status IS DISTINCT FROM 'cancelled')
      OR (o.kind<>'cancellation' AND a.status IS DISTINCT FROM 'confirmed') THEN 'wrong_status'
    WHEN a.starts_at IS NULL OR NOT isfinite(a.starts_at) OR a.starts_at<=statement_timestamp()
      OR o.scheduled_at>=a.starts_at THEN 'expired'
    WHEN p.id IS DISTINCT FROM o.permission_event_id OR p.decision IS DISTINCT FROM 'granted'
      OR p.language IS DISTINCT FROM o.language THEN 'permission_changed'
    WHEN p.renewal_scope IS DISTINCT FROM wa_stop_scope(c.salon_id,c.phone_normalized) THEN 'opt_out'
    WHEN o.scheduled_at>statement_timestamp() THEN 'not_due'
    ELSE 'ready'
  END AS reason
  FROM whatsapp_outbox o
  LEFT JOIN salons s ON s.id=o.salon_id
  LEFT JOIN whatsapp_inbox_bindings b ON b.id=o.binding_id AND b.salon_id=o.salon_id
  LEFT JOIN clients c ON c.id=o.client_id AND c.salon_id=o.salon_id
  LEFT JOIN whatsapp_contact_versions v ON v.client_id=o.client_id AND v.salon_id=o.salon_id
  LEFT JOIN appointments a ON a.id=o.appointment_id AND a.salon_id=o.salon_id
  LEFT JOIN LATERAL (
    SELECT e.id,e.decision,e.language,e.renewal_scope FROM whatsapp_permission_events e
    WHERE e.salon_id=o.salon_id AND e.client_id=o.client_id AND e.revision=o.contact_revision
      AND e.purpose=o.purpose ORDER BY e.id DESC LIMIT 1
  ) p ON true
  WHERE o.salon_id=$1 AND ($4::bigint IS NULL OR o.id=$4)`

const resource=x=>typeof x==='string' && /^[1-9][0-9]{4,24}$/.test(x)
export function eligibilityArgs(scope){
  if(typeof scope?.salonId!=='string'||!/^[1-9][0-9]{0,18}$/.test(scope.salonId)
    ||BigInt(scope.salonId)>9223372036854775807n)throw Error('WA_ELIGIBILITY_INPUT')
  return [scope.salonId,resource(scope.accountId)?scope.accountId:null,resource(scope.phoneId)?scope.phoneId:null]
}

// Use a dedicated idle connection. Only aggregate counts leave the inspection.
export async function inspectEligibility(db,scope){
  const args=eligibilityArgs(scope)
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  try{
    const {rows:[r]}=await db.query('SELECT current_database() AS name, EXISTS(SELECT 1 FROM salons WHERE id=$1) AS found',[args[0]])
    if(r.name!==scope.database||!r.found)throw Error('WA_ELIGIBILITY_SCOPE')
    const {rows}=await db.query(`WITH checked AS (`+eligibilitySQL+`)
      SELECT CASE WHEN checked.reason='ready' AND j.outbox_id IS NOT NULL THEN 'simulation_exists'
        ELSE checked.reason END AS reason,count(*)::text AS n
      FROM checked LEFT JOIN whatsapp_outbox_simulations j ON j.outbox_id=checked.id
      GROUP BY 1 ORDER BY 1`,[...args,null])
    return {ok:true,database_name:r.name,salon_id:args[0],resources_configured:args.every(Boolean),
      total:rows.reduce((n,x)=>n+BigInt(x.n),0n).toString(),
      ready_for_simulation:rows.find(x=>x.reason==='ready')?.n??'0',
      reasons:Object.fromEntries(rows.map(x=>[x.reason,x.n])),
      delivery_authorized:false,writes_performed:false,messages_sent:0,booking_actions:0}
  }finally{await db.query('ROLLBACK')}
}
