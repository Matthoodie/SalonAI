import {inspectionOptions} from './inboxInspection.js'
import {validateProcessingScope,createProcessingRepository} from './processingRepository.js'
import {processOneInboxEvent} from './processingService.js'
export function processingOptions(args,env) {
  const fail=()=>{throw Object.assign(Error('WA_PROCESS_ARGUMENTS'),{code:'WA_PROCESS_ARGUMENTS'})}
  if(args.length!==8 || args[5]!=='--event' || !['--check','--process-one'].includes(args[7]))fail()
  const base=inspectionOptions([...args.slice(0,5),'--check'],env)
  const scope={salonId:base.salonId,eventId:args[6],accountId:base.accountId,phoneId:base.phoneId}
  validateProcessingScope(scope)
  const mode=env.WHATSAPP_PROCESSING_MODE ?? 'disabled'
  if(!['disabled','manual'].includes(mode))fail()
  if(args[7]==='--process-one' && mode!=='manual')throw Object.assign(Error('WA_PROCESS_DISABLED'),{code:'WA_PROCESS_DISABLED'})
  return {database:base.database,scope,write:args[7]==='--process-one'}
}
const allowed=new Set(['WA_PROCESS_ARGUMENTS','WA_PROCESS_DISABLED','WA_PROCESS_SCOPE_INVALID','WA_PROCESS_EVENT_DENIED','WA_PROCESS_LEASE_LOST','WA_PROCESS_OUTCOME_INVALID','WA_PROCESS_DATABASE_FAILED','WA_PROCESS_IDENTITY','WA_INSPECT_ARGUMENTS','WA_INSPECT_DATABASE_URL','WA_INSPECT_DATABASE_NAME','WA_INSPECT_ENVIRONMENT'])
export async function runProcessingCommand(args,env,createPool) {
  let pool,write=false
  try {
    const options=processingOptions(args,env);write=options.write
    pool=await createPool()
    if((await pool.query('SELECT current_database() AS name')).rows[0]?.name!==options.database)throw Object.assign(Error('WA_PROCESS_IDENTITY'),{code:'WA_PROCESS_IDENTITY'})
    const repository=createProcessingRepository(pool)
    const result=write?await processOneInboxEvent(repository,options.scope):{job:await repository.inspect(options.scope),processing_performed:false,writes_performed:false}
    return {exitCode:0,report:{ok:true,database_name:options.database,...result,messages_sent:0,booking_actions:0}}
  }catch(e){return {exitCode:1,report:{ok:false,error:allowed.has(e?.code)?e.code:'WA_PROCESS_FAILED',database_writes_possible:write,messages_sent:0,booking_actions:0}}}
  finally{if(pool)await pool.end().catch(()=>{})}
}
