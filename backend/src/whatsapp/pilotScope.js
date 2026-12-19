import {createHash} from 'node:crypto'
import {readWhatsAppConfiguration} from './configuration.js'
const pair='4fb9f2c2a1e0d5f07e0c5b5060f58fc25ad567cae175807c024a635a0568b194'
export function requirePilot(ok){
  if(!ok)throw Error('PILOT_BLOCKED')
}
export function pilotScope(env){
  const cfg=readWhatsAppConfiguration(env)
  const sender=env.W35_RECIPIENT
  requirePilot(env.APP_ENV==='staging'&&env.RENDER==='true'&&env.RENDER_SERVICE_ID&&
    cfg.mode==='receive-only'&&env.W35_CONFIRM==='ONE_STAGING_BOOKING'&&
    env.WHATSAPP_DISPATCH_MODE!=='pilot'&&/^385[1-9]\d{7,8}$/.test(sender??'')&&
    /^[A-Za-z0-9._~-]{30,4096}$/.test(env.W35_TOKEN??'')&&
    createHash('sha256').update(cfg.accountId+':'+cfg.phoneId).digest('hex')===pair)
  return {salonId:'1',database:'zrihtan_staging',sender,accountId:cfg.accountId,phoneId:cfg.phoneId}
}
export async function identity(db,s){
  const {rows}=await db.query(`SELECT b.id::text binding,c.id::text client
    FROM whatsapp_inbox_bindings b JOIN salons a ON a.id=b.salon_id AND a.active
    JOIN clients c ON c.salon_id=b.salon_id AND c.active AND ltrim(btrim(c.phone_normalized),'+')=$4
    JOIN whatsapp_test_delivery d ON d.binding_id=b.id AND d.salon_id=b.salon_id AND d.state='accepted'
    JOIN whatsapp_inbox_events e ON e.id=d.event_id AND e.payload->>'from'=$4
    WHERE b.active AND b.salon_id=$1 AND b.account_id=$2 AND b.phone_id=$3
      AND current_database()=$5 AND current_schema()='public'
      AND NOT EXISTS(SELECT 1 FROM clients x WHERE x.salon_id=b.salon_id
        AND x.id<>c.id AND ltrim(btrim(x.phone_normalized),'+')=$4)
      AND wa_recipient_key(b.salon_id,$4) IS NOT NULL AND wa_stop_scope(b.salon_id,$4) IS NULL
      AND NOT EXISTS(SELECT 1 FROM whatsapp_inbound_opt_outs WHERE salon_id=$1 AND recipient_key IS NULL)
      AND NOT EXISTS(SELECT 1 FROM whatsapp_appointment_plans WHERE salon_id=$1 AND enabled)
      AND NOT EXISTS(SELECT 1 FROM wa_dispatch_policy WHERE salon_id=$1 AND enabled)
      AND NOT EXISTS(SELECT 1 FROM whatsapp_outbox WHERE salon_id=$1)`,
    [s.salonId,s.accountId,s.phoneId,s.sender,s.database])
  requirePilot(rows.length===1)
  return rows[0]
}
export async function checkTurn(db,s,c){
  const {binding,client}=await identity(db,s)
  requirePilot(c.clientId===client&&binding===c.bindingId)
  const result=await db.query(`SELECT e.payload#>>'{text,body}' body FROM wa_booking_pilot_turns t
    JOIN whatsapp_inbox_events e ON e.id=t.event_id
    WHERE t.salon_id=$1 AND t.binding_id=$2 AND t.event_id=$3 AND t.run_id=$4 AND t.state='unknown'
    AND e.kind='message' AND e.payload->>'type'='text' AND e.payload->>'from'=$5
    AND e.received_at BETWEEN clock_timestamp()-interval '2 minutes' AND clock_timestamp()
    AND e.provider_timestamp::numeric BETWEEN extract(epoch FROM clock_timestamp())-120 AND extract(epoch FROM clock_timestamp())
    AND NOT EXISTS(SELECT 1 FROM whatsapp_inbox_events n WHERE n.binding_id=t.binding_id AND n.kind='message'
      AND n.payload->>'from'=$5 AND n.id>t.event_id)`,[s.salonId,binding,c.eventId,c.requestId,s.sender])
  requirePilot(result.rowCount===1)
  if(c.confirming)requirePilot(c.turn>=3&&/^\d{6}$/.test(c.code)&&result.rows[0].body.trim().toUpperCase()==='DA '+c.code)
}
