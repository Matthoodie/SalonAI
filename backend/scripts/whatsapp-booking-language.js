import pg from 'pg'
import {createInterface} from 'node:readline'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {catalog,offers,readSnapshot} from '../src/whatsapp/bookingCatalog.js'
import {preview} from '../src/whatsapp/bookingLanguage.js'

async function run(args){
  const [mode,flag,database,sflag,salonId,action,language='hr']=args
  if(!['--dev','--test'].includes(mode)||!['--check','--interactive'].includes(action)||
    !['hr','en'].includes(language)||![6,7].includes(args.length))throw Error()
  inspectionOptions([mode,flag,database,sflag,salonId,'--check'],process.env)
  const db=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,
    options:'-c search_path=public -c default_transaction_read_only=on'})
  const read=fn=>readSnapshot(db,database,fn)
  try{
    await db.connect()
    const {groups,timezone,employees}=await read(async()=>({...await catalog(db,salonId),
      employees:(await db.query(`SELECT e.id::text,e.name,ARRAY(SELECT q.service_id::text FROM employee_services q
          WHERE q.employee_id=e.id AND q.salon_id=e.salon_id) AS services
          FROM employees e WHERE e.salon_id=$1 AND e.active`,[salonId])).rows}))
    const find=(item,time,filter)=>read(async()=>{
      const result=await offers(db,salonId,item,time,filter.employee??null,filter)
      if(result.timezone!==timezone)throw Error()
      return result.service.slots
    })
    if(action==='--check'){
      const sample=groups.flatMap(g=>g.items).find(s=>s.qualified)
      const slots=sample?await find(sample,Date.now(),{from:'15:01'}):[]
      console.log(JSON.stringify({ok:true,database_name:database,salon_id:salonId,categories:groups.length,
        employees:employees.length,sample_checked:!!sample,after_15_slots:slots.length,
        writes_performed:false,booking_actions:0,messages_sent:0,ai_calls:0},null,2))
      return
    }
    console.log(language==='hr'?'PREGLED · bez rezerviranja · danas i idućih šest dana':'PREVIEW · no booking · today and next six days')
    const ask=preview({groups,timezone,employees,language,find})
    const rl=createInterface({input:process.stdin,output:process.stdout})
    try{
      for await(const line of rl){
        const answer=await ask(line)
        console.log(answer.message)
        if(answer.done)break
      }
    }finally{rl.close()}
  }finally{await db.end().catch(()=>{})}
}
run(process.argv.slice(2)).catch(()=>{console.error('W34_LOCAL_PREVIEW_FAILED');process.exitCode=1})
