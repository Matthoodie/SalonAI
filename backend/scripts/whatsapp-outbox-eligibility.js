import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {inspectEligibility} from '../src/whatsapp/outboxEligibility.js'
const args=process.argv.slice(2)
if(args.length===1 && args[0]==='--help'){
  console.log('Read-only: --test|--dev|--staging --database NAME --salon ID --check')
}else{
  let db
  try{
    if(args.length!==6)throw Error()
    const o=inspectionOptions(args,process.env)
    const {default:pg}=await import('pg')
    db=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,
      statement_timeout:5000,options:'-c search_path=public -c default_transaction_read_only=on'})
    await db.connect()
    console.log(JSON.stringify(await inspectEligibility(db,o),null,2))
  }catch{
    console.error('WA_ELIGIBILITY_CHECK_FAILED')
    process.exitCode=1
  }finally{if(db)await db.end().catch(()=>{})}
}
