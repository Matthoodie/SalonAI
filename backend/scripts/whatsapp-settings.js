import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {readSettings} from '../src/whatsapp/settings.js'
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
    if((await db.query('SELECT current_database() n')).rows[0].n!==o.database)throw Error()
    const {history,...summary}=await readSettings(db,o.salonId)
    console.log(JSON.stringify({ok:true,database_name:o.database,...summary,history_count:history.length,
      writes_performed:false,messages_sent:0,ai_calls:0},null,2))
  }catch{
    console.error('WA_SETTINGS_CHECK_FAILED')
    process.exitCode=1
  }finally{if(db)await db.end().catch(()=>{})}
}
