import {setTimeout as delay} from 'node:timers/promises'
import {inspectionOptions} from './inboxInspection.js'
import {createProcessingRepository,validateProcessingScope} from './processingRepository.js'
import {processOneInboxEvent} from './processingService.js'

function requireCondition(condition,code) {
  if (!condition) throw Object.assign(new Error(code),{code})
}
export function workerOptions(args,env) {
  const [mode,dbFlag,database,salonFlag,salonId,action,limitFlag,limit,cyclesFlag,cycles]=args
  requireCondition([8,10].includes(args.length) && ['--check','--run'].includes(action) &&
    limitFlag==='--limit' && /^(?:[1-9]|10)$/.test(limit) &&
    (args.length===8 || (action==='--run' && cyclesFlag==='--cycles' && /^(?:[1-9]|1[0-9]|20)$/.test(cycles))),
    'WORKER_ARGUMENTS')
  const options=inspectionOptions([mode,dbFlag,database,salonFlag,salonId,'--check'],env)
  validateProcessingScope({...options,eventId:'1'})
  requireCondition(env.APP_ENV===({'--test':'test','--dev':'development','--staging':'staging'})[mode],
    'WORKER_ENVIRONMENT')
  if(action==='--run')requireCondition(env.WHATSAPP_PROCESSING_MODE==='batch','WORKER_DISABLED')
  return {...options,limit:Number(limit),run:action==='--run',cycles:Number(cycles??1)}
}

// Select metadata only. The repository checks the active binding and locks each
// job again at claim time, including when a competing process won the race.
export async function inspectQueue(pool,o) {
  const db=await pool.connect()
  let open=false
  try {
    await db.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    open=true
    await db.query("SET LOCAL statement_timeout='5s'")
    await db.query("SET LOCAL lock_timeout='2s'")
    const identity=await db.query('SELECT current_database() AS name')
    requireCondition(identity.rows[0].name===o.database,'WORKER_DATABASE')
    const binding=await db.query(`SELECT b.id FROM whatsapp_inbox_bindings b
      WHERE b.salon_id=$1 AND b.account_id=$2 AND b.phone_id=$3 AND b.active=true`,
      [o.salonId,o.accountId,o.phoneId])
    requireCondition(binding.rowCount===1,'WORKER_BINDING')
    const params=[o.salonId,binding.rows[0].id]
    const base=` FROM whatsapp_inbox_events e LEFT JOIN whatsapp_processing_jobs j
      ON j.event_id=e.id AND j.binding_id=e.binding_id AND j.salon_id=e.salon_id AND j.stage='classify-v1'
      WHERE e.salon_id=$1 AND e.binding_id=$2`
    const eligible=`(j.id IS NULL OR j.state='ready' OR (j.state='retry' AND j.next_attempt_at<=now())
      OR (j.state='processing' AND j.lease_until<=now()))`
    const counts=(await db.query(`SELECT count(*)::text AS total,
      count(*) FILTER(WHERE ${eligible})::text AS eligible,
      count(*) FILTER(WHERE j.state='done')::text AS done,
      count(*) FILTER(WHERE j.state='failed')::text AS failed,
      count(*) FILTER(WHERE j.state='retry' AND j.next_attempt_at>now())::text AS waiting,
      count(*) FILTER(WHERE j.state='processing' AND j.lease_until>now())::text AS busy,
      count(*) FILTER(WHERE j.state='processing' AND j.lease_until<=now())::text AS expired`+base,params)).rows[0]
    const ids=(await db.query('SELECT e.id AS event_id'+base+' AND '+eligible+
      ' ORDER BY e.received_at,e.id LIMIT $3',[...params,o.limit])).rows.map(r=>r.event_id)
    await db.query('ROLLBACK')
    open=false
    return {counts,ids}
  }finally{
    if(open)await db.query('ROLLBACK').catch(()=>{})
    db.release()
  }
}

export async function runWorker(args,env,createPool,wait=delay) {
  let pool,started=false
  const results=[]
  try {
    const o=workerOptions(args,env)
    pool=await createPool()
    const repo=createProcessingRepository(pool)
    for(let i=0;i<o.cycles;i++){
      if(i)await wait(15000)
      const before=await inspectQueue(pool,o)
      if(!o.run)return {ok:true,database:o.database,salon_id:o.salonId,counts:before.counts,
        selected_ids:before.ids,writes_performed:false,messages_sent:0,booking_actions:0}
      const cycle={cycle:i+1,selected:before.ids.length,items:[]}
      results.push(cycle)
      for(const eventId of before.ids){
        started=true
        const result=await processOneInboxEvent(repo,{...o,eventId})
        cycle.items.push({event_id:eventId,claimed:result.claimed,reason:result.reason,
          state:result.job.state,attempts:result.job.attempts,outcome:result.job.outcome})
      }
    }
    const after=await inspectQueue(pool,o)
    return {ok:true,database:o.database,salon_id:o.salonId,cycles:results,counts:after.counts,
      messages_sent:0,booking_actions:0}
  }catch(e){
    const safe=['WORKER_ARGUMENTS','WORKER_ENVIRONMENT','WORKER_DISABLED','WORKER_DATABASE',
      'WORKER_BINDING','WA_PROCESS_SCOPE_INVALID','WA_PROCESS_EVENT_DENIED','WA_PROCESS_LEASE_LOST',
      'WA_INSPECT_DATABASE_URL','WA_INSPECT_DATABASE_NAME','WA_INSPECT_ARGUMENTS','WA_INSPECT_ENVIRONMENT']
    return {ok:false,error:safe.includes(e?.code)?e.code:'WORKER_FAILED',
      database_writes_possible:started,cycles:results,messages_sent:0,booking_actions:0}
  }finally{if(pool)await pool.end().catch(()=>{})}
}
