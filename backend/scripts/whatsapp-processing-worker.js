import {runWorker} from '../src/whatsapp/processingWorker.js'
const args=process.argv.slice(2)
if(args.length===1 && args[0]==='--help'){
  console.log('Usage: --test|--dev|--staging --database NAME --salon ID --check|--run --limit 1..10 [--cycles 1..20]\nCheck is read-only. Run requires WHATSAPP_PROCESSING_MODE=batch, matching APP_ENV and resource IDs. Default one cycle. Delay between cycles 15 s. Classification only.')
}else{
  const result=await runWorker(args,process.env,async()=>{
    const {default:pg}=await import('pg')
    return new pg.Pool({connectionString:process.env.DATABASE_URL,max:2,connectionTimeoutMillis:5000,
      statement_timeout:5000,options:'-c search_path=public'})
  })
  console.log(JSON.stringify(result,null,2))
  process.exitCode=result.ok?0:1
}
