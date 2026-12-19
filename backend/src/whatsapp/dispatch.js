import {createHash} from 'node:crypto'
import {appointmentDraft} from './appointmentDraft.js'
import {eligibilityArgs,eligibilitySQL} from './outboxEligibility.js'
import {readWhatsAppConfiguration} from './configuration.js'

const requireSafe=ok=>{if(!ok)throw Error('WA_DISPATCH_DENIED')}
const digest=values=>createHash('sha256').update(JSON.stringify(values)).digest('hex')
export const templateFingerprint=(scope,draft)=>digest([scope.accountId,scope.phoneId,
  draft.name,draft.languageCode,draft.proposedCategory,draft.body])

export function classifyReply(status,body){
  const messages=body?.messages
  const id=messages?.[0]?.id
  if(Number.isInteger(status)&&status>=200&&status<300&&!body?.error&&
     Array.isArray(messages)&&messages.length===1&&typeof id==='string'&&
     /^wamid\.[A-Za-z0-9+/=_-]{1,506}$/.test(id))return {state:'accepted',id}
  if([400,401,403,404,422].includes(status)&&body?.error?.code&&!messages)return {state:'rejected'}
  return {state:'unknown'}
}

async function submit(fetcher,scope,item,token){
  const {name,languageCode,values}=item.draft
  const body={messaging_product:'whatsapp',recipient_type:'individual',to:item.to,type:'template',
    template:{name,language:{code:languageCode},components:[{type:'body',parameters:values.map(text=>({type:'text',text}))}]}}
  try{
    const response=await fetcher('https://graph.facebook.com/v27.0/'+scope.phoneId+'/messages',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
    return classifyReply(response.status,await response.json())
  }catch{return {state:'unknown'}}
}

const usage=`SELECT count(*) FILTER(WHERE reserved_at>statement_timestamp()-interval '24 hours')::int AS used_24h,
  COALESCE(sum(reserve_micros),0)::text AS reserved_30d_micros FROM wa_dispatch_attempts
  WHERE salon_id=$1 AND reserved_at>statement_timestamp()-interval '720 hours'`
export async function inspectDispatch(db,scope){
  const [salon]=eligibilityArgs(scope)
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  try{
    const {rows:[r]}=await db.query(`SELECT current_database() AS database_name,
      EXISTS(SELECT 1 FROM salons WHERE id=$1) AS salon_exists,
      EXISTS(SELECT 1 FROM wa_dispatch_policy WHERE salon_id=$1 AND enabled) AS policy_enabled,
      (SELECT count(*)::int FROM wa_template_approvals WHERE salon_id=$1 AND approved
        AND valid_until>statement_timestamp()) AS approval_records,
      (SELECT count(*)::int FROM wa_dispatch_attempts WHERE salon_id=$1) AS attempts,
      (SELECT count(*)::int FROM whatsapp_outbox o WHERE o.salon_id=$1 AND o.state='queued'
        AND o.scheduled_at<=now() AND NOT EXISTS(SELECT 1 FROM wa_dispatch_attempts d WHERE d.outbox_id=o.id))
        AS due_unattempted`,[salon])
    requireSafe(r.database_name===scope.database&&r.salon_exists)
    const totals=(await db.query(usage,[salon])).rows[0]
    const counts=await db.query('SELECT outcome,count(*)::int AS n FROM wa_dispatch_outcomes WHERE salon_id=$1 GROUP BY outcome',[salon])
    return {ok:true,...r,salon_id:salon,...totals,outcomes:Object.fromEntries(counts.rows.map(x=>[x.outcome,x.n])),
      pilot_requested:process.env.WHATSAPP_DISPATCH_MODE==='pilot',writes_performed:false,messages_sent:0,ai_calls:0}
  }finally{await db.query('ROLLBACK')}
}

async function candidate(db,scope,id){
  const draft=await appointmentDraft(db,scope,id)
  if(!draft)return null
  const fingerprint=templateFingerprint(scope,draft)
  const {rows:[row]}=await db.query(`WITH checked AS (`+eligibilitySQL+`)
    SELECT b.id AS binding_id,ltrim(btrim(c.phone_normalized),'+') AS dest,
      wa_recipient_key(c.salon_id,c.phone_normalized) AS recipient_key,p.reserve_micros,p.max_24h,p.budget_30d_micros
    FROM checked q JOIN whatsapp_outbox o ON q.id=o.id
    JOIN clients c ON c.id=o.client_id AND c.salon_id=o.salon_id
    JOIN whatsapp_inbox_bindings b ON b.id=o.binding_id AND b.salon_id=o.salon_id
    JOIN whatsapp_appointment_plans a ON a.salon_id=b.salon_id AND a.binding_id=b.id AND a.enabled
    JOIN wa_dispatch_policy p ON p.salon_id=b.salon_id AND p.binding_id=b.id AND p.enabled
    JOIN wa_template_approvals t ON t.salon_id=p.salon_id AND t.binding_id=b.id AND t.approved
      AND t.valid_until>clock_timestamp() AND t.template_name=$5 AND t.language_code=$6 AND t.fingerprint=$7
    WHERE q.reason='ready' AND NOT EXISTS (SELECT 1 FROM whatsapp_inbound_opt_outs WHERE salon_id=b.salon_id AND recipient_key IS NULL)
      AND NOT EXISTS (SELECT 1 FROM wa_notification_preferences f WHERE f.salon_id=o.salon_id
        AND NOT CASE o.kind WHEN 'confirmation' THEN f.confirmation WHEN 'change' THEN f.change
          WHEN 'cancellation' THEN f.cancellation WHEN 'reminder' THEN f.reminder ELSE false END)
      AND NOT EXISTS (SELECT 1 FROM whatsapp_outbox_simulations WHERE outbox_id=o.id)`,
      [...eligibilityArgs(scope),id,draft.name,draft.languageCode,fingerprint])
  return row?{...row,to:row.dest,draft,fingerprint}:null
}

// One durable reservation per outbox ID, including uncertain or rejected attempts.
// A new pg.Pool checkout is required so no caller transaction can wrap the HTTP request.
async function run(pool,scope,id,fetcher,token,testing){
  requireSafe(eligibilityArgs(scope).every(Boolean)&&typeof id==='string'&&/^[1-9][0-9]{0,18}$/.test(id))
  const db=await pool.connect()
  let broken=false,committed=false,started=false
  try{
    await db.query('BEGIN ISOLATION LEVEL READ COMMITTED')
    await db.query("SET LOCAL statement_timeout='5s'; SET LOCAL lock_timeout='2s'")
    const r=(await db.query('SELECT current_database() AS name,current_schema() AS schema,host(inet_server_addr()) AS host')).rows[0]
    requireSafe(r.name===scope.database)
    if(testing){
      requireSafe(['127.0.0.1','::1'].includes(r.host)&&/^wa_box_[a-f0-9]{32}$/.test(r.schema)&&
        (r.name==='salonai_regression'||/(^|[_-])test([_-]|$)/i.test(r.name)))
    }else requireSafe(r.schema==='public'&&r.name==='zrihtan_staging')
    await db.query('SET LOCAL search_path=pg_catalog,'+r.schema+',pg_temp')
    const stop=async reason=>{await db.query('ROLLBACK');return {state:reason,requests:0}}
    const lock=await db.query('SELECT salon_id FROM wa_dispatch_policy WHERE salon_id=$1 AND enabled FOR UPDATE',[scope.salonId])
    if(!lock.rowCount)return await stop('disabled')
    const parent=await db.query("SELECT id FROM whatsapp_outbox WHERE salon_id=$1 AND id=$2 AND state='queued' FOR UPDATE",[scope.salonId,id])
    if(!parent.rowCount)return await stop('blocked')
    if((await db.query('SELECT 1 FROM wa_dispatch_attempts WHERE outbox_id=$1',[id])).rowCount)return await stop('already_reserved')
    const item=await candidate(db,scope,id)
    if(!item||(!testing&&item.to!==scope.allowedNumber))return await stop('blocked')
    const spent=(await db.query(usage,[scope.salonId])).rows[0]
    if(spent.used_24h>=item.max_24h||BigInt(spent.reserved_30d_micros)+BigInt(item.reserve_micros)>BigInt(item.budget_30d_micros))
      return await stop('limit')
    await db.query(`INSERT INTO wa_dispatch_attempts(outbox_id,salon_id,binding_id,reserve_micros,fingerprint,recipient_key)
      VALUES($1,$2,$3,$4,$5,$6)`,[id,scope.salonId,item.binding_id,item.reserve_micros,item.fingerprint,item.recipient_key])
    await db.query('COMMIT')
    committed=true
    const final=await candidate(db,scope,id)
    let result={state:'blocked'}
    if(final&&final.fingerprint===item.fingerprint&&final.to===item.to&&final.reserve_micros===item.reserve_micros&&
       final.max_24h===item.max_24h&&final.budget_30d_micros===item.budget_30d_micros&&
       JSON.stringify(final.draft.values)===JSON.stringify(item.draft.values)&&
       (testing||process.env.WHATSAPP_DISPATCH_MODE==='pilot')){
      started=true
      result=await submit(fetcher,scope,final,token)
    }
    const done=await db.query(`UPDATE wa_dispatch_attempts SET state=$3,provider_id=$4,finished_at=clock_timestamp()
      WHERE outbox_id=$1 AND salon_id=$2 AND state='unknown' AND finished_at IS NULL`,[id,scope.salonId,result.state,result.id??null])
    requireSafe(done.rowCount===1)
    return {state:result.state,requests:started?1:0,delivery_confirmed:false}
  }catch{
    if(!committed)await db.query('ROLLBACK').catch(()=>{broken=true})
    throw Error(started?'WA_DISPATCH_UNKNOWN':'WA_DISPATCH_CHECK_REQUIRED')
  }finally{db.release(broken)}
}

// No network default in test mode. Only a synthetic local schema is accepted.
export async function testDispatch(pool,scope,id,stub){
  requireSafe(typeof stub==='function'&&process.env.RENDER!=='true'&&!['staging','production'].includes(process.env.APP_ENV))
  return run(pool,{...scope},id,stub,'TEST_ONLY',true)
}

// Internal only. No HTTP route, scheduler or CLI calls this function in W2.3.
export async function dispatchPilot(pool,id){
  const env=process.env
  requireSafe(env.WHATSAPP_DISPATCH_MODE==='pilot'&&env.APP_ENV==='staging'&&env.RENDER==='true'&&
    env.WHATSAPP_PILOT_SALON==='1'&&/^[1-9][0-9]{6,14}$/.test(env.WHATSAPP_PILOT_RECIPIENT??'')&&
    /^[A-Za-z0-9._~-]{30,4096}$/.test(env.WHATSAPP_PILOT_TOKEN??''))
  const c=readWhatsAppConfiguration(env)
  requireSafe(c.mode==='receive-only')
  const scope={salonId:'1',database:'zrihtan_staging',accountId:c.accountId,phoneId:c.phoneId,allowedNumber:env.WHATSAPP_PILOT_RECIPIENT}
  return run(pool,scope,id,globalThis.fetch,env.WHATSAPP_PILOT_TOKEN,false)
}
