const id = value => typeof value==='string' && /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value)<=9223372036854775807n
const uuid = value => typeof value==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)
const fail = code => {throw Object.assign(new Error(code),{code})}
const scopeKeys=['salonId','clientId','purpose']
function scope(input) {
  if(!id(input?.salonId)||!id(input?.clientId)||!['appointment_updates','reminders'].includes(input.purpose))fail('WA_PERMISSION_SCOPE')
}
export function validatePermission(input) {
  scope(input)
  const keys=[...scopeKeys,'decision','source','language','evidenceRef','requestId','expectedRevision','expectedEvent']
  if(Object.keys(input).some(k=>!keys.includes(k)) ||
    !['granted','withdrawn'].includes(input.decision) ||
    !['signed_form','client_action','inbound_opt_out'].includes(input.source) ||
    !uuid(input.requestId)||!uuid(input.evidenceRef)||
    !id(input.expectedRevision)||!(input.expectedEvent===null||id(input.expectedEvent))||
    !['hr','en',null].includes(input.language) ||
    (input.decision==='granted' && (!input.language||input.source==='inbound_opt_out')))fail('WA_PERMISSION_INPUT')
}
export function createContactPermissions(pool) {
  async function execute(input,write,actor=null) {
    if(write) validatePermission(input)
    else scope(input)
    const {salonId,clientId,purpose}=input
    let db,open=false
    try {
      db=await pool.connect()
      await db.query(write?'BEGIN':'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
      open=true
      await db.query("SET LOCAL statement_timeout='5s'")
      await db.query("SET LOCAL lock_timeout='2s'")
      if(actor){
        if(!id(actor.id)||!['owner','admin'].includes(actor.role))fail('WA_PERMISSION_FORBIDDEN')
        const membership=await db.query(`SELECT 1 FROM salon_memberships m
          JOIN users u ON u.id=m.user_id JOIN salons s ON s.id=m.salon_id
          WHERE m.user_id=$1 AND m.salon_id=$2 AND m.role=$3
            AND m.active AND u.active AND s.active FOR SHARE OF m,u,s`,
          [actor.id,salonId,actor.role])
        if(!membership.rowCount)fail('WA_PERMISSION_FORBIDDEN')
      }
      const client=(await db.query(`SELECT active, wa_recipient_key(salon_id,phone_normalized) IS NOT NULL AS has_phone,
        EXISTS(SELECT 1 FROM whatsapp_inbound_opt_outs o WHERE o.salon_id=clients.salon_id
          AND o.recipient_key=wa_recipient_key(clients.salon_id,clients.phone_normalized)) AS blocked
        FROM clients WHERE salon_id=$1 AND id=$2`+(write?' FOR UPDATE':''),[salonId,clientId])).rows[0]
      if(!client)fail('WA_PERMISSION_CLIENT')
      const revision=(await db.query('SELECT revision::text FROM whatsapp_contact_versions WHERE salon_id=$1 AND client_id=$2',[salonId,clientId])).rows[0]?.revision??'1'
      const current=(await db.query(`SELECT id::text AS event_id, decision,language,source,recorded_at
        FROM whatsapp_permission_events WHERE salon_id=$1 AND client_id=$2 AND revision=$3 AND purpose=$4
        ORDER BY whatsapp_permission_events.id DESC LIMIT 1`,[salonId,clientId,revision,purpose])).rows[0]
      const report=row=>({revision,event_id:row?.event_id??null,decision:row?.decision??'unknown',
        language:row?.language??null,source:row?.source??null,recorded_at:row?.recorded_at??null,
        blocked_by_opt_out:client.blocked,permission_granted:!client.blocked && client.active && client.has_phone && row?.decision==='granted'})
      if(!write){
        await db.query('ROLLBACK');open=false
        return report(current)
      }
      const prior=(await db.query(`SELECT id::text AS event_id, purpose,decision,language,source,evidence_ref,revision::text
        FROM whatsapp_permission_events WHERE salon_id=$1 AND client_id=$2 AND request_id=$3`,
        [salonId,clientId,input.requestId])).rows[0]
      if(prior){
        if(actor){
          const audit=await db.query(`SELECT 1 FROM whatsapp_permission_audit
            WHERE event_id=$1 AND actor_id=$2 AND expected_event IS NOT DISTINCT FROM $3::bigint`,
            [prior.event_id,actor.id,input.expectedEvent])
          if(!audit.rowCount)fail('WA_PERMISSION_CONFLICT')
        }
        if(prior.revision!==input.expectedRevision||prior.purpose!==purpose||prior.decision!==input.decision||
          prior.language!==input.language||prior.source!==input.source||prior.evidence_ref!==input.evidenceRef)fail('WA_PERMISSION_CONFLICT')
        await db.query('ROLLBACK');open=false
        return {...report(current),duplicate:true}
      }
      if(input.expectedRevision!==revision||input.expectedEvent!==(current?.event_id??null))fail('WA_PERMISSION_STALE')
      if(input.decision==='granted'&&client.blocked)fail('WA_PERMISSION_OPTED_OUT')
      if(input.decision==='granted'&&(!client.active||!client.has_phone))fail('WA_PERMISSION_UNAVAILABLE')
      await db.query('INSERT INTO whatsapp_contact_versions(salon_id,client_id) VALUES($1,$2) ON CONFLICT(client_id) DO NOTHING',[salonId,clientId])
      const row=(await db.query(`INSERT INTO whatsapp_permission_events
        (salon_id,client_id,revision,purpose,decision,language,source,evidence_ref,request_id)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
        RETURNING id::text AS event_id,decision,language,source,recorded_at`,
        [salonId,clientId,revision,purpose,input.decision,input.language,input.source,input.evidenceRef,input.requestId])).rows[0]
      if(actor)await db.query(`INSERT INTO whatsapp_permission_audit
        (event_id,actor_id,actor_role,expected_event) VALUES($1,$2,$3,$4)`,
        [row.event_id,actor.id,actor.role,input.expectedEvent])
      await db.query('COMMIT');open=false
      return {...report(row),duplicate:false}
    }catch(e){
      if(open)await db.query('ROLLBACK').catch(()=>{})
      fail(['WA_PERMISSION_FORBIDDEN','WA_PERMISSION_OPTED_OUT','WA_PERMISSION_CLIENT','WA_PERMISSION_CONFLICT','WA_PERMISSION_STALE','WA_PERMISSION_UNAVAILABLE'].includes(e?.code)?e.code:'WA_PERMISSION_DB')
    }finally{db?.release()}
  }
  return {inspect:input=>execute({...input},false),record:input=>execute({...input},true),
    recordAudited:(input,actor)=>execute({...input},true,{...actor})}
}
