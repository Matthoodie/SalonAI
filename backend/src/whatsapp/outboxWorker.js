import {eligibilityArgs,eligibilitySQL} from './outboxEligibility.js'
import {randomUUID} from 'node:crypto'

const id=x=>typeof x==='string' && /^[1-9][0-9]{0,18}$/.test(x) && BigInt(x)<=9223372036854775807n
const requireValid=x=>{if(!x)throw Error('WA_SIM_INVALID')}
const outcomes=['success','transient','permanent']
const eligible=`o.state='queued' AND o.scheduled_at<=now() AND (
  j.outbox_id IS NULL OR (j.state='retry' AND j.next_attempt_at<=now())
  OR (j.state='processing' AND j.lease_until<=now()))`

export async function inspectSimulation(db,{database,salonId}){
  requireValid(id(salonId)&&database)
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  try{
    const {rows:[row]}=await db.query(`SELECT current_database() AS database_name,
      EXISTS(SELECT 1 FROM salons WHERE id=$1) AS salon_exists,
      count(*) AS total,count(*) FILTER(WHERE ${eligible}) AS eligible,
      count(*) FILTER(WHERE j.state='processing') AS processing,
      count(*) FILTER(WHERE j.state='processing' AND j.lease_until<=now()) AS expired,
      count(*) FILTER(WHERE j.state='retry') AS retry,
      count(*) FILTER(WHERE j.state='simulated') AS simulated,
      count(*) FILTER(WHERE j.state='failed') AS failed,
      count(*) FILTER(WHERE j.state='cancelled') AS cancelled
      FROM whatsapp_outbox o LEFT JOIN whatsapp_outbox_simulations j ON j.outbox_id=o.id
      WHERE o.salon_id=$1`,[salonId])
    requireValid(row.database_name===database&&row.salon_exists)
    return {ok:true,...row,salon_id:salonId,writes_performed:false,messages_sent:0,booking_actions:0}
  }finally{await db.query('ROLLBACK')}
}

// Each transaction owns a fresh pool checkout. Only synthetic local test schemas are writable.
async function transaction(pool,scope,fn){
  requireValid(id(scope.salonId)&&process.env.RENDER!=='true'&&
    !['production','staging'].includes(process.env.APP_ENV)&&
    scope.mode==='simulate'&&scope.environment==='test')
  const db=await pool.connect()
  let broken=false
  try{
    await db.query('BEGIN ISOLATION LEVEL READ COMMITTED')
    await db.query("SET LOCAL statement_timeout='5s'; SET LOCAL lock_timeout='2s'")
    const {rows:[r]}=await db.query(`SELECT current_database() AS name,current_schema() AS schema,
      host(inet_server_addr()) IN ('127.0.0.1','::1') AS local`)
    requireValid(r.local && r.name===scope.database && (r.name==='salonai_regression'||/(^|[_-])test([_-]|$)/i.test(r.name))
      && /^wa_box_[a-f0-9]{32}$/.test(r.schema))
    await db.query('SET LOCAL search_path=pg_catalog,'+r.schema+',pg_temp')
    const result=await fn(db)
    await db.query('COMMIT')
    return result
  }catch{
    await db.query('ROLLBACK').catch(()=>{broken=true})
    throw Error('WA_SIM_TRANSACTION')
  }finally{db.release(broken)}
}

export async function claimSimulation(pool,scope){
  return transaction(pool,scope,async db=>{
    const {rows:[item]}=await db.query(`SELECT o.id::text AS id FROM whatsapp_outbox o
      LEFT JOIN whatsapp_outbox_simulations j ON j.outbox_id=o.id
      WHERE o.salon_id=$1 AND ${eligible}
      ORDER BY o.scheduled_at,o.id LIMIT 1 FOR UPDATE OF o SKIP LOCKED`,[scope.salonId])
    if(!item)return null
    // Recheck the side table after taking the parent lock, using a fresh snapshot.
    const {rows:[job]}=await db.query(`SELECT attempts,state='processing' AND lease_until<=clock_timestamp() AS expired,
      state='retry' AND next_attempt_at<=clock_timestamp() AS ready
      FROM whatsapp_outbox_simulations WHERE outbox_id=$1 FOR UPDATE`,[item.id])
    if(job&&!job.expired&&!job.ready)return null
    if(job?.attempts===3){
      await db.query(`UPDATE whatsapp_outbox_simulations SET state='failed',finished_at=clock_timestamp(),
        last_error='expired',lease_until=NULL,lease_token=NULL WHERE outbox_id=$1`,[item.id])
      return {id:item.id,state:'failed'}
    }
    const token=randomUUID()
    await db.query(`INSERT INTO whatsapp_outbox_simulations(outbox_id,state,attempts,lease_token,lease_until)
      VALUES($1,'processing',1,$2,clock_timestamp()+interval '60 seconds')
      ON CONFLICT(outbox_id) DO UPDATE SET state='processing',attempts=whatsapp_outbox_simulations.attempts+1,
        lease_token=excluded.lease_token,lease_until=excluded.lease_until,last_error=NULL,next_attempt_at=NULL`,[item.id,token])
    return {id:item.id,token,attempts:(job?.attempts??0)+1,state:'processing'}
  })
}

export async function finishSimulation(pool,scope,claim,outcome){
  requireValid(id(claim?.id)&&typeof claim.token==='string'&&/^[a-f0-9-]{36}$/.test(claim.token)&&outcomes.includes(outcome))
  return transaction(pool,scope,async db=>{
    const args=[claim.id,scope.salonId]
    const lock=await db.query("SELECT id FROM whatsapp_outbox WHERE id=$1 AND salon_id=$2 AND state='queued' FOR UPDATE",args)
    if(!lock.rowCount)return 'stale'
    const {rows:[row]}=await db.query(`WITH checked AS (`+eligibilitySQL+`), decision AS (
      SELECT id,CASE WHEN reason='ready' THEN $6::text ELSE 'permanent' END AS result FROM checked
    )
    UPDATE whatsapp_outbox_simulations j SET
      state=CASE WHEN result='success' THEN 'simulated' WHEN result='transient' AND attempts<3 THEN 'retry' ELSE 'failed' END,
      last_error=NULLIF(result,'success'),lease_token=NULL,lease_until=NULL,
      next_attempt_at=CASE WHEN result='transient' AND attempts<3 THEN clock_timestamp()+attempts*interval '15 seconds' END,
      finished_at=CASE WHEN result<>'transient' OR attempts=3 THEN clock_timestamp() END
      FROM decision d WHERE j.outbox_id=d.id AND j.state='processing'
        AND j.lease_token=$5 AND j.lease_until>clock_timestamp()
      RETURNING j.state`,[...eligibilityArgs(scope),claim.id,claim.token,outcome])
    return row?.state??'stale'
  })
}

export async function simulateBatch(pool,scope,limit,outcome){
  requireValid(Number.isInteger(limit)&&limit>=1&&limit<=10&&outcomes.includes(outcome))
  const states=[]
  for(let i=0;i<limit;i++){
    const claim=await claimSimulation(pool,scope)
    if(!claim)break
    states.push(claim.state==='failed'?'failed':await finishSimulation(pool,scope,claim,outcome))
  }
  return {states,messages_sent:0,booking_actions:0}
}
