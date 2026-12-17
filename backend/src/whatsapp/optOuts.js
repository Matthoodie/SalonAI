// Aggregate evidence only. No raw senders, keys or bodies leave the database.
export async function inspectOptOuts(db,{database,salonId}){
  await db.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
  try{
    const identity=await db.query('SELECT current_database() AS name FROM salons WHERE id=$1',[salonId])
    if(identity.rows[0]?.name!==database)throw Error('WA_OPT_OUT_SCOPE')
    const r=await db.query(`SELECT count(*)::text AS opt_out_events,
      count(DISTINCT recipient_key)::text AS blocked_recipients,
      count(*) FILTER(WHERE recipient_key IS NULL)::text AS unresolved_events,
      (SELECT count(*)::text FROM clients c WHERE c.salon_id=$1 AND EXISTS(
         SELECT 1 FROM whatsapp_inbound_opt_outs o WHERE o.salon_id=c.salon_id
           AND o.recipient_key=wa_recipient_key(c.salon_id,c.phone_normalized))) AS matched_clients,
      EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='whatsapp_inbox_events'::regclass
        AND tgname='wa_inbound_opt_out' AND tgenabled IN ('O','A') AND NOT tgisinternal) AS trigger_enabled
      FROM whatsapp_inbound_opt_outs WHERE salon_id=$1`,[salonId])
    if(!r.rows[0].trigger_enabled)throw Error('WA_OPT_OUT_TRIGGER')
    return {ok:true,database_name:database,salon_id:salonId,...r.rows[0],writes_performed:false,messages_sent:0}
  }finally{await db.query('ROLLBACK')}
}
