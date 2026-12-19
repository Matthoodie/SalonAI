import {createHash,randomInt,randomUUID} from 'node:crypto'
import {identity,requirePilot as guard} from './pilotScope.js'
import {readWhatsAppConfiguration} from './configuration.js'
import {inspectionOptions} from './inboxInspection.js'

export function phoneParts(raw){
  if(typeof raw!=='string'||!/^\+?[1-9]\d{6,14}$/.test(raw))throw Error('PHONE')
  const digits=raw.replace(/^\+/,'')
  const prefix=['385','386','387','381','382','1'].find(p=>digits.startsWith(p))
  if(!prefix)throw Error('PHONE')
  const local=digits.slice(prefix.length)
  if(!(prefix==='1'?/^[2-9]\d{9}$/:/^[1-9]\d{6,8}$/).test(local))throw Error('PHONE')
  return {digits,country:'+'+prefix,local}
}

// The public CLI has no generic send path. Staging is pinned to the prior test contact.
export function stagingScope(env=process.env){
  const cfg=readWhatsAppConfiguration(env)
  const {digits:sender}=phoneParts(env.W43_RECIPIENT)
  guard(env.APP_ENV==='staging'&&env.RENDER==='true'&&env.RENDER_SERVICE_ID&&
    cfg.mode==='receive-only'&&env.W43_CONFIRM==='ONE_CONTROLLED_BOOKING'&&
    !env.W35_CONFIRM&&!env.W16_CONFIRM&&env.WHATSAPP_DISPATCH_MODE!=='pilot'&&
    /^385[1-9]\d{7,8}$/.test(sender)&&/^[A-Za-z0-9._~-]{30,4096}$/.test(env.W43_TOKEN??'')&&
    createHash('sha256').update(cfg.accountId+':'+cfg.phoneId).digest('hex')===
      '4fb9f2c2a1e0d5f07e0c5b5060f58fc25ad567cae175807c024a635a0568b194')
  return {mode:'--staging',database:'zrihtan_staging',salonId:'1',sender,accountId:cfg.accountId,phoneId:cfg.phoneId}
}
export async function verifyControl(db,s){
  if(s.mode==='--staging'){
    const env=stagingScope()
    guard(Object.keys(env).every(k=>s[k]===env[k]))
  }else{
    guard(s.mode==='--test'&&/^120255501\d\d$/.test(s.sender))
    guard(['127.0.0.1','::1'].includes((await db.query('SELECT host(inet_server_addr()) ip')).rows[0].ip))
  }
  inspectionOptions([s.mode,'--database',s.database,'--salon',s.salonId,'--check'],process.env)
  const match=await identity(db,s)
  guard(match.binding===s.bindingId&&match.client===s.clientId)
}
export async function beginControl(db,s){
  await verifyControl(db,s)
  const result=await db.query(`INSERT INTO wa_booking_controls
    (salon_id,binding_id,client_id,run_id,contact_key,after_event,challenge,enabled)
    SELECT $1,$2,$3,$4,wa_recipient_key($1,$5),
      coalesce((SELECT max(id) FROM whatsapp_inbox_events WHERE binding_id=$2),0),$6,true
    WHERE NOT EXISTS(SELECT FROM wa_sessions WHERE salon_id=$1 AND binding_id=$2
      AND state='open' AND contact_key=wa_recipient_key($1,$5))
    ON CONFLICT (salon_id) DO UPDATE SET
      run_id=excluded.run_id,challenge=excluded.challenge,started_at=excluded.started_at,
      expires_at=excluded.expires_at,after_event=excluded.after_event,enabled=true
    WHERE wa_booking_controls.expires_at<=clock_timestamp()
      AND wa_booking_controls.binding_id=excluded.binding_id
      AND wa_booking_controls.client_id=excluded.client_id
      AND wa_booking_controls.contact_key=excluded.contact_key
      AND NOT EXISTS(SELECT FROM wa_booking_replies r WHERE r.run_id=wa_booking_controls.run_id)
    RETURNING challenge`,
    [s.salonId,s.bindingId,s.clientId,randomUUID(),s.sender,String(randomInt(100000,1000000))])
  guard(result.rowCount===1)
  return 'W43 '+result.rows[0].challenge
}
export async function controlRow(db,s){
  await verifyControl(db,s)
  return (await db.query(`SELECT c.* FROM wa_booking_controls c WHERE salon_id=$1 AND binding_id=$2
    AND client_id=$3 AND contact_key=wa_recipient_key($1,$4) AND enabled AND expires_at>clock_timestamp()
    FOR UPDATE`,[s.salonId,s.bindingId,s.clientId,s.sender])).rows[0]
}
export async function verifyEvent(db,s,id,runId){
  const c=await controlRow(db,s)
  guard(c?.run_id===runId)
  const row=(await db.query(`SELECT e.payload FROM whatsapp_inbox_events e
    WHERE e.binding_id=$1 AND e.salon_id=$2 AND e.id=$3 AND e.id>$4 AND e.kind='message'
    AND e.payload->>'from'=$5 AND e.payload->>'type'='text'
    AND e.received_at BETWEEN greatest($6::timestamptz,clock_timestamp()-interval '2 minutes') AND clock_timestamp()
    AND e.provider_timestamp::numeric BETWEEN greatest(floor(extract(epoch from $6::timestamptz)),
      extract(epoch FROM clock_timestamp())-120) AND extract(epoch FROM clock_timestamp())
    AND NOT EXISTS(SELECT FROM whatsapp_inbox_events n WHERE n.binding_id=$1 AND n.kind='message'
      AND n.payload->>'from'=$5 AND n.id>e.id)`,[s.bindingId,s.salonId,id,c.after_event,s.sender,c.started_at])).rows[0]
  guard(row)
  return row.payload
}
export async function verifyConfirmation(db,s,ctx){
  const p=await verifyEvent(db,s,ctx.eventId,ctx.requestId)
  const last=(await db.query(`SELECT r.provider_id,a.snapshot FROM wa_booking_replies r
    JOIN wa_sessions a ON a.id=r.run_id WHERE r.run_id=$1 AND r.state='accepted'
    AND a.state='open' AND a.expires_at>clock_timestamp() ORDER BY r.turn DESC LIMIT 1`,[ctx.requestId])).rows[0]
  const text=p.text.body.trim().toUpperCase()
  guard(last?.snapshot?.conversation?.chosen&&last.snapshot.clientId===s.clientId&&
    ctx.sender===s.sender&&ctx.clientId===s.clientId&&ctx.salonId===s.salonId&&
    (text==='DA '+last.snapshot.code||(text==='DA'&&p.context?.id===last.provider_id)))
}
