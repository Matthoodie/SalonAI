import pg from 'pg'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {pilotScope,requirePilot} from '../src/whatsapp/pilotScope.js'
import {inspectPilot,pilot,sendPilot} from '../src/whatsapp/bookingPilot.js'

async function run(args){
  if(args.length===1&&args[0]==='--help'){
    console.log('Read-only: --dev|--test|--staging --database NAME --salon ID --check. Pilot requires separate staging activation.')
    return
  }
  const live=args[5]==='--pilot'
  requirePilot(args.length===6&&(args[5]==='--check'||(live&&args[0]==='--staging'&&args[4]==='1')))
  const scope=inspectionOptions([...args.slice(0,5),'--check'],process.env)
  const s=live?pilotScope(process.env):scope
  const db=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,statement_timeout:8000,lock_timeout:3000,options:'-c search_path=public,pg_temp'})
  db.on('error',()=>{process.exitCode=1})
  try{
    await db.connect()
    const report=live?await pilot(db,s,{mode:'--staging',announce:r=>console.log(JSON.stringify(r)),
      send:body=>sendPilot(fetch,s,process.env.W35_TOKEN,body)}):await inspectPilot(db,s)
    console.log(JSON.stringify(report,null,2))
  }finally{await db.end().catch(()=>{})}
}
run(process.argv.slice(2)).catch(()=>{console.error('W35_BLOCKED_OR_INTERRUPTED: --check');process.exitCode=1})
