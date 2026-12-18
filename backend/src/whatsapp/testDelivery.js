import {createHash} from 'node:crypto'
import {readWhatsAppConfiguration} from './configuration.js'
const testPair='4fb9f2c2a1e0d5f07e0c5b5060f58fc25ad567cae175807c024a635a0568b194'
const fail=()=>{throw Error('WA_TEST_DELIVERY_DENIED')}
const digits=x=>typeof x==='string'&&/^[1-9][0-9]{6,14}$/.test(x)
const fixedReply='ZRIHTAN W1.6 – testni odgovor. Veza radi. Nije kreiran termin.'
const requestText='ZRIHTAN W16 TEST'

export function liveScope(env,recipient,token){
  const c=readWhatsAppConfiguration(env)
  if(env.APP_ENV!=='staging'||env.RENDER!=='true'||c.mode!=='receive-only'||
    env.W16_CONFIRM!=='ONE_TEST_REPLY'||!digits(recipient)||
    typeof token!=='string'||!/^[A-Za-z0-9._~-]{30,4096}$/.test(token)||
    createHash('sha256').update(c.accountId+':'+c.phoneId).digest('hex')!==testPair)fail()
  return {database:'zrihtan_staging',salonId:'1',accountId:c.accountId,phoneId:c.phoneId,recipient}
}

// A response without a single valid message ID is never evidence of acceptance.
export async function postTestReply(fetcher,scope,token){
  const unknown={state:'unknown'}
  try{
    if(!digits(scope.recipient)||!/^[1-9][0-9]{4,24}$/.test(scope.phoneId))return unknown
    const response=await fetcher('https://graph.facebook.com/v27.0/'+scope.phoneId+'/messages',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({messaging_product:'whatsapp',recipient_type:'individual',
        to:scope.recipient,type:'text',text:{preview_url:false,body:fixedReply}})
    })
    const http=response.status
    const data=await response.json()
    if([400,401,403,404,422].includes(http)&&data?.error?.code&&!data.messages)return {state:'rejected',http}
    const id=data?.messages?.[0]?.id
    if(http>=200&&http<300&&!data.error&&Array.isArray(data.messages)&&data.messages.length===1&&
      typeof id==='string'&&/^wamid\.[A-Za-z0-9+/=_-]{1,506}$/.test(id))return {state:'accepted',http,id}
    return unknown
  }catch{return unknown}
}

const eligible=`SELECT e.id,e.binding_id FROM whatsapp_inbox_events e
  JOIN whatsapp_inbox_bindings b ON b.id=e.binding_id AND b.salon_id=e.salon_id AND b.active
  JOIN salons s ON s.id=e.salon_id AND s.active
  WHERE e.salon_id=$1 AND b.account_id=$2 AND b.phone_id=$3 AND e.kind='message'
    AND e.payload->>'type'='text' AND e.payload->>'from'=$4 AND e.payload#>>'{text,body}'=$5
    AND e.received_at BETWEEN statement_timestamp()-interval '10 minutes' AND statement_timestamp()
    AND e.provider_timestamp::numeric BETWEEN extract(epoch FROM statement_timestamp())-600
      AND extract(epoch FROM statement_timestamp())
    AND wa_recipient_key(e.salon_id,$4) IS NOT NULL AND wa_stop_scope(e.salon_id,$4) IS NULL
    AND NOT EXISTS (SELECT 1 FROM whatsapp_inbound_opt_outs WHERE salon_id=e.salon_id AND recipient_key IS NULL)
    AND NOT EXISTS (SELECT 1 FROM whatsapp_inbox_events n WHERE n.salon_id=e.salon_id AND n.kind='message'
      AND n.binding_id=e.binding_id AND n.payload->>'from'=$4 AND n.id>e.id)`

// Private CLI connection in autocommit. The reservation must be durable before transport.
export async function reserveAndReply(db,scope,transport){
  if(scope.salonId!=='1'||!digits(scope.recipient))fail()
  const args=[scope.salonId,scope.accountId,scope.phoneId,scope.recipient,requestText]
  const {rows:[slot]}=await db.query(`INSERT INTO whatsapp_test_delivery(salon_id,event_id,binding_id)
    SELECT $1::bigint,q.id,q.binding_id FROM (`+eligible+`) q WHERE current_database()=$6
    ORDER BY q.id DESC LIMIT 1 ON CONFLICT(slot) DO NOTHING RETURNING event_id`,[...args,scope.database])
  if(!slot)return {state:'blocked_or_already_reserved',requests:0}
  const final=await db.query(eligible+' AND e.id=$6',[...args,slot.event_id])
  let outcome={state:'blocked'}
  if(final.rowCount===1){
    try{outcome=await transport()}catch{outcome={state:'unknown'}}
  }
  const done=await db.query(`UPDATE whatsapp_test_delivery SET state=$2,provider_id=$3,http_status=$4,
    finished_at=clock_timestamp() WHERE event_id=$1 AND state='unknown' AND finished_at IS NULL`,
    [slot.event_id,outcome.state,outcome.id??null,outcome.http??null])
  if(done.rowCount!==1)fail()
  return {state:outcome.state,requests:final.rowCount===1?1:0,delivery_confirmed:false}
}

export async function inspectDelivery(db,scope){
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  try{
    const {rows:[r]}=await db.query(`SELECT current_database() AS database_name,
      EXISTS(SELECT 1 FROM salons WHERE id=$1) AS salon_exists,
      EXISTS(SELECT 1 FROM whatsapp_inbox_bindings WHERE salon_id=$1 AND active AND account_id=$2 AND phone_id=$3) AS binding_matches,
      EXISTS(SELECT 1 FROM whatsapp_test_delivery) AS slot_used,
      (SELECT state FROM whatsapp_test_delivery WHERE salon_id=$1) AS attempt_state,
      (SELECT count(*)::int FROM whatsapp_outbox WHERE salon_id=$1) AS outbox_total`,
      [scope.salonId,scope.accountId,scope.phoneId])
    if(r.database_name!==scope.database||!r.salon_exists)fail()
    const {rows}=await db.query(`SELECT DISTINCT e.payload->>'status' AS status
      FROM whatsapp_test_delivery t JOIN whatsapp_inbox_events e
        ON e.binding_id=t.binding_id AND e.salon_id=t.salon_id AND e.provider_id=t.provider_id
      WHERE t.salon_id=$1 AND e.kind='status' AND e.payload->>'status' IN ('sent','delivered','read','failed')
      ORDER BY 1`,[scope.salonId])
    return {ok:true,...r,statuses:rows.map(x=>x.status),automatic_sending:false,
      writes_performed:false,messages_sent:0,booking_actions:0}
  }finally{await db.query('ROLLBACK')}
}
