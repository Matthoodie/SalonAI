import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {inspectDelivery,liveScope,postTestReply,reserveAndReply} from '../src/whatsapp/testDelivery.js'
import pg from 'pg'
const args=process.argv.slice(2)
let db
try{
  if(args.length===1&&args[0]==='--help'){
    console.log('Read-only: --dev|--test|--staging --database NAME --salon ID --check. Separate staging-only one-shot test requires explicit confirmation.')
  }else{
    const live=args.length===6&&args[5]==='--reply-once'
    if(args.length!==6||(!live&&args[5]!=='--check'))throw Error()
    const scope=inspectionOptions([...args.slice(0,5),'--check'],process.env)
    let target,token
    if(live){
      if(args[0]!=='--staging'||scope.salonId!=='1'||!process.env.RENDER_SERVICE_ID)throw Error()
      token=process.env.W16_TOKEN
      target=liveScope(process.env,process.env.W16_RECIPIENT,token)
    }
    db=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,
      statement_timeout:5000,lock_timeout:2000,options:'-c search_path=public,pg_temp'})
    await db.connect()
    const report=await inspectDelivery(db,scope)
    if(!live)console.log(JSON.stringify(report,null,2))
    else{
      if(!report.binding_matches||report.slot_used||report.outbox_total!==0)throw Error()
      const result=await reserveAndReply(db,target,()=>postTestReply(fetch,target,token))
      console.log(JSON.stringify(result))
      if(result.state!=='accepted')process.exitCode=1
    }
  }
}catch{
  console.error('WA_TEST_DELIVERY_CHECK_REQUIRED: inspect with --check before any further action')
  process.exitCode=1
}finally{if(db)await db.end().catch(()=>{})}
