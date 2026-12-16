import {randomUUID} from 'node:crypto'
const error = code => Object.assign(new Error(code),{code})
const internalId = x => typeof x==='string' && /^[1-9][0-9]{0,18}$/.test(x) && BigInt(x)<=9223372036854775807n
export function validateProcessingScope(scope) {
  if(!scope || !internalId(scope.salonId) || !internalId(scope.eventId) || typeof scope.accountId!=='string' || typeof scope.phoneId!=='string' || !/^[1-9][0-9]{4,24}$/.test(scope.accountId??'') || !/^[1-9][0-9]{4,24}$/.test(scope.phoneId??''))throw error('WA_PROCESS_SCOPE_INVALID')
}
const safeJob = row => row ? {job_id:row.id,event_id:row.event_id,salon_id:row.salon_id,stage:row.stage,state:row.state,attempts:row.attempts,outcome:row.outcome,last_error:row.last_error,lease_until:row.lease_until,next_attempt_at:row.next_attempt_at,finished_at:row.finished_at} : null
const scopedEvent = `SELECT e.id,e.binding_id,e.salon_id,e.kind,e.payload
 FROM whatsapp_inbox_events e JOIN whatsapp_inbox_bindings b ON b.id=e.binding_id AND b.salon_id=e.salon_id
 WHERE e.id=$1 AND e.salon_id=$2 AND b.account_id=$3 AND b.phone_id=$4 AND b.active=true`
const values = s => [s.eventId,s.salonId,s.accountId,s.phoneId]
export function createProcessingRepository(pool) {
  async function transaction(readOnly,fn) {
    let db,begun=false
    try {
      db=await pool.connect()
      await db.query(readOnly?'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY':'BEGIN')
      begun=true
      await db.query("SET LOCAL statement_timeout='5000ms'")
      await db.query("SET LOCAL lock_timeout='2000ms'")
      const result=await fn(db)
      await db.query(readOnly?'ROLLBACK':'COMMIT');begun=false
      return result
    }catch(e){
      if(begun)await db.query('ROLLBACK').catch(()=>{})
      throw error(['WA_PROCESS_SCOPE_INVALID','WA_PROCESS_EVENT_DENIED','WA_PROCESS_LEASE_LOST','WA_PROCESS_OUTCOME_INVALID'].includes(e?.code)?e.code:'WA_PROCESS_DATABASE_FAILED')
    }finally{db?.release()}
  }
  async function event(db,s,lock) {
    const r=await db.query(scopedEvent+(lock?' FOR SHARE OF b':''),values(s))
    if(r.rows.length!==1)throw error('WA_PROCESS_EVENT_DENIED')
    return r.rows[0]
  }
  return {
    async inspect(s) {
      validateProcessingScope(s)
      return transaction(true,async db=>{
        // Scope check deliberately selects no message content for inspection.
        const r=await db.query(scopedEvent.replace('e.kind,e.payload','e.kind'),values(s))
        if(r.rows.length!==1)throw error('WA_PROCESS_EVENT_DENIED')
        return safeJob((await db.query("SELECT * FROM whatsapp_processing_jobs WHERE event_id=$1 AND salon_id=$2 AND stage='classify-v1'",[s.eventId,s.salonId])).rows[0])
      })
    },
    async claim(s) {
      validateProcessingScope(s)
      return transaction(false,async db=>{
        const source=await event(db,s,true)
        await db.query('INSERT INTO whatsapp_processing_jobs(event_id,binding_id,salon_id) VALUES($1,$2,$3) ON CONFLICT(event_id,stage) DO NOTHING',[source.id,source.binding_id,source.salon_id])
        const row=(await db.query(`SELECT *,lease_until>clock_timestamp() AS lease_valid,next_attempt_at>clock_timestamp() AS waiting
          FROM whatsapp_processing_jobs WHERE event_id=$1 AND salon_id=$2 AND stage='classify-v1' FOR UPDATE`,[s.eventId,s.salonId])).rows[0]
        if(['done','failed'].includes(row.state))return {claimed:false,reason:row.state,job:safeJob(row)}
        if(row.state==='processing' && row.lease_valid)return {claimed:false,reason:'busy',job:safeJob(row)}
        if(row.state==='retry' && row.waiting)return {claimed:false,reason:'retry_wait',job:safeJob(row)}
        if(row.attempts>=3){
          const failed=(await db.query("UPDATE whatsapp_processing_jobs SET state='failed',lease_token=NULL,lease_until=NULL,last_error='lease_expired',finished_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=$1 RETURNING *",[row.id])).rows[0]
          return {claimed:false,reason:'failed',job:safeJob(failed)}
        }
        const token=randomUUID()
        const claimed=(await db.query(`UPDATE whatsapp_processing_jobs SET state='processing',attempts=attempts+1,
          lease_token=$2,lease_until=clock_timestamp()+interval '120 seconds',
          last_error=CASE WHEN state='processing' THEN 'lease_expired' ELSE last_error END,
          updated_at=clock_timestamp() WHERE id=$1 RETURNING *`,[row.id,token])).rows[0]
        return {claimed:true,token,job:safeJob(claimed),source:{kind:source.kind,payload:source.payload}}
      })
    },
    async finish(s,token,outcome) {
      validateProcessingScope(s)
      if(!['text_ready','status_recorded','manual_review',null].includes(outcome) || !/^[a-f0-9-]{36}$/.test(token??''))throw error('WA_PROCESS_OUTCOME_INVALID')
      return transaction(false,async db=>{
        await event(db,s,true)
        const row=(await db.query(`SELECT *,lease_until>clock_timestamp() AS lease_valid FROM whatsapp_processing_jobs
          WHERE event_id=$1 AND salon_id=$2 AND stage='classify-v1' FOR UPDATE`,[s.eventId,s.salonId])).rows[0]
        if(!row || row.state!=='processing' || row.lease_token!==token || !row.lease_valid)throw error('WA_PROCESS_LEASE_LOST')
        const result=await db.query(`UPDATE whatsapp_processing_jobs SET
          state=CASE WHEN $3::text IS NOT NULL THEN 'done' WHEN attempts>=3 THEN 'failed' ELSE 'retry' END,
          outcome=$3,last_error=CASE WHEN $3::text IS NULL THEN 'worker_failed' ELSE last_error END,
          finished_at=CASE WHEN $3::text IS NOT NULL OR attempts>=3 THEN clock_timestamp() ELSE NULL END,
          next_attempt_at=clock_timestamp()+attempts*interval '60 seconds',
          lease_token=NULL,lease_until=NULL,updated_at=clock_timestamp()
          WHERE id=$1 AND lease_token=$2 AND lease_until>clock_timestamp() RETURNING *`,[row.id,token,outcome])
        if(result.rows.length!==1)throw error('WA_PROCESS_LEASE_LOST')
        return safeJob(result.rows[0])
      })
    },
  }
}
