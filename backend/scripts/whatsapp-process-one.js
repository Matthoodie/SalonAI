import {runProcessingCommand} from '../src/whatsapp/processingCommand.js'
const args=process.argv.slice(2)
if(args.length===1 && args[0]==='--help') {
  console.log('Controlled classify-v1 processing; no Meta/AI calls, outbound messages or booking.\nUsage: node scripts/whatsapp-process-one.js --dev|--test|--staging --database NAME --salon ID --event ID --check|--process-one\nExplicit DATABASE_URL and configured WHATSAPP_MESSAGING_ACCOUNT_ID / WHATSAPP_PHONE_NUMBER_ID required.\n--check is read-only. --process-one requires WHATSAPP_PROCESSING_MODE=manual and migration 47.\nNo dotenv autoload. Default processing mode: disabled. One event per invocation. Lease: 120s; maximum 3 attempts.')
}else{
  const result=await runProcessingCommand(args,process.env,async()=>{
    const {default:pg}=await import('pg')
    return new pg.Pool({connectionString:process.env.DATABASE_URL,max:2,connectionTimeoutMillis:10000,statement_timeout:5000,options:'-c search_path=public'})
  })
  console.log(JSON.stringify(result.report,null,2));process.exitCode=result.exitCode
}
