import {commitBooking} from '../src/whatsapp/bookingCommit.js'
import pg from 'pg'
import {createInterface} from 'node:readline'
import {inspectionOptions} from '../src/whatsapp/inboxInspection.js'
import {catalog,readSnapshot,offers,bookingGroups,bookingSearch,displayService} from '../src/whatsapp/bookingCatalog.js'
import {createBookingConversation,limits} from '../src/whatsapp/bookingConversation.js'

const args=process.argv.slice(2)
async function run(){
  if(args.length===1&&args[0]==='--help'){
    console.log('--dev --database salonai_dev --salon ID --check|--catalog|--interactive|--employees|--book-dev [hr|en] [employeeId]')
    return
  }
  const [mode,dbFlag,database,salonFlag,salonId,action,language='hr',preferred=null]=args
  if(!['--dev','--test'].includes(mode)||!['--check','--catalog','--interactive','--employees','--book-dev'].includes(action)||
    !['hr','en'].includes(language)||![6,7,8].includes(args.length))throw Error()
  const writing=action==='--book-dev'
  if(preferred!==null&&!/^[1-9][0-9]{0,17}$/.test(preferred))throw Error()
  if(writing&&(mode!=='--dev'||salonId!=='1'||process.env.W33_CONFIRM!=='ONE_DEV_BOOKING'))throw Error()
  inspectionOptions([mode,dbFlag,database,salonFlag,salonId,'--check'],process.env)
  const db=new pg.Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,
    options:'-c search_path=public -c default_transaction_read_only=on'})
  const t=(hr,en)=>language==='hr'?hr:en
  const read=fn=>readSnapshot(db,database,fn)
  try{
    await db.connect()
    const {groups}=await read(()=>catalog(db,salonId))
    const all=groups.flatMap(g=>g.items)
    const menu=bookingGroups(groups)
    if(action==='--employees'){
      const rows=await read(async()=> (await db.query('SELECT id,name FROM employees WHERE salon_id=$1 AND active ORDER BY name,id',[salonId])).rows)
      for(const row of rows)console.log(row.id+' · '+row.name.replace(/[\p{C}\p{Zl}\p{Zp}]/gu,' '))
      return
    }
    const receipts=await read(async()=> (await db.query(`SELECT a.id,a.status FROM wa_booking_receipts r JOIN appointments a
      ON a.id=r.appointment_id AND a.salon_id=r.salon_id WHERE r.salon_id=$1 ORDER BY r.created_at DESC LIMIT 1`,[salonId])).rows)
    if(writing&&receipts.length)throw Error('KEY_USED')
    if(action==='--check'){
      const sample=all.find(s=>s.qualified)
      const found=sample?await read(()=>offers(db,salonId,sample)):null
      console.log(JSON.stringify({ok:true,database_name:database,salon_id:salonId,categories:groups.length,
        menu_categories:menu.length,ask_salon:all.filter(s=>!s.qualified).length,
        active_services:all.length,with_qualified_employee:all.filter(s=>s.qualified).length,
        last_booking:receipts[0]??null,sample_checked:Boolean(sample),sample_slots:found?.service.slots.length??0,
        writes_performed:false,booking_actions:0,messages_sent:0,ai_calls:0},null,2))
      return
    }
    const show=(items,offset=0)=>items.forEach((s,i)=>console.log('  '+(offset+i+1)+'. '+displayService(s,language)))
    if(action==='--catalog'){
      let offset=0
      for(const g of groups){
        console.log('\n'+g.category.toLocaleUpperCase('hr')+'  ('+g.items.length+')')
        show(g.items,offset)
        offset+=g.items.length
      }
      return
    }
    if(writing)console.log('DEV | DA = upis jednog termina i testnog klijenta ZRIHTAN W33 TEST')
    else console.log(t('PREGLED · bez rezerviranja · sljedećih 7 dana','PREVIEW · no bookings · next 7 days'))
    if(!all.length){console.log(t('Nema aktivnih usluga.','No active services.'));return}
    if(!menu.length){console.log(t('Za odabir usluge javite se salonu.','Please contact the salon.'));return}
    console.log(menu.map((g,i)=>'  K'+(i+1)+'  '+g.category+' ('+g.items.length+')').join('\n'))
    console.log(t('Upišite naziv, K1 za kategoriju ili #broj iz cjenika.','Enter service, K1 for category or #number from catalogue.'))
    let hits=[],offset=0,session,snapshot,last=Date.now(),misses=0,count=0,eventId=0
    const scope={salonId,bindingId:'1',contactKey:'0'.repeat(64)}
    const rl=createInterface({input:process.stdin,output:process.stdout})
    const handoff=t('Za nastavak se javite salonu.','Please contact the salon.')
    try{
      for await(const line of rl){
        const now=Date.now()
        if(now-last>=limits.idleMs||line.length>200)break
        last=now
        const q=line.trim().toLowerCase()
        if(['stop','odjava','unsubscribe'].includes(q))break
        if(['ne','no','odustani','prekini','cancel','quit'].includes(q)){console.log(t('Zahtjev je prekinut.','Request stopped.'));break}
        if(['salon','pomoć','pomoc','agent','human','help','osoba'].includes(q)){console.log(handoff);break}
        count++
        let input=line
        if(!session){
          let selected
          if(/^#\d+$/.test(line.trim()))selected=all[Number(line.trim().slice(1))-1]
          else if(/^[1-3]$/.test(q))selected=hits[offset+Number(q)-1]
          else if(['dalje','more','next'].includes(q)){
            if(offset+3<hits.length)offset+=3
            else hits=[]
          }else{
            offset=0
            const result=/^k\d+$/.test(q)?{items:menu[Number(q.slice(1))-1]?.items??[]}:bookingSearch(groups,line)
            hits=result.items
            if(result.askSalon){
              console.log(t('Za tu uslugu javite se izravno salonu.','Please contact the salon for that service.'))
              break
            }
            if(hits.length===1)selected=hits[0]
          }
          if(!selected){
            const invalid=!hits.length||/^#\d+$/.test(line.trim())||/^[1-3]$/.test(q)
            if(count>limits.replies-3||(invalid&&++misses>=limits.misses)){console.log(handoff);break}
            if(invalid){console.log(t('Upišite naziv usluge ili oznaku kategorije.','Enter a service or category code.'));continue}
            console.log('\n'+t('Odaberite uslugu','Choose a service')+' · '+(offset+1)+'–'+Math.min(offset+3,hits.length)+' / '+hits.length)
            hits.slice(offset,offset+3).forEach((item,i)=>{
              const description=displayService(item,language).slice(item.name.length+3)
              console.log('  '+(i+1)+'. '+item.name+'\n     '+description)
            })
            if(offset+3<hits.length)console.log(t('DALJE za još usluga ili upišite precizniji naziv.','MORE for other services or refine your search.'))
            continue
          }
          if(!selected.qualified){
            console.log(t('Za tu uslugu javite se izravno salonu.','Please contact the salon for that service.'))
            break
          }
          if(count>limits.replies-2){console.log(handoff);break}
          const {timezone,service}=await read(()=>offers(db,salonId,selected,Date.now(),preferred))
          snapshot={salonId,timezone,service,issued:Date.now()}
          if(!service.slots.length){console.log(t('Nema ponuđenih termina u idućih 7 dana. ','No times in the next 7 days. ')+handoff);break}
          session=createBookingConversation({...scope,language,timezone,services:[service],preselected:true,summary:displayService(service,language)})
          input='1'
        }
        const result=session({...scope,id:String(++eventId),kind:'message',payload:{type:'text',text:{body:input}}},Date.now())
        if(['slot','confirm'].includes(result.phase)&&
          (count>=limits.replies||(result.retry&&++misses>=limits.misses))){console.log(handoff);break}
        if(writing&&result.phase==='proposal'){
          if(!['da','yes'].includes(q))throw Error('INVALID')
          const report=await commitBooking(db,{mode,database,salonId},snapshot,result)
          console.log(JSON.stringify({...report,messages_sent:0,ai_calls:0}))
          break
        }
        if(result.reply)console.log('\n'+result.reply)
        if(!['slot','confirm'].includes(result.phase))break
      }
    }finally{rl.close()}
  }finally{await db.end().catch(()=>{})}
}
run().catch(error=>{
  const known=['KEY_USED','EXPIRED','SLOT','CHANGED','ACTIVE_POLICY','TEST_PHONE_IN_USE','CLIENT','UNAVAILABLE']
  console.error(known.includes(error.message)?error.message:'W33_CHECK_REQUIRED')
  process.exitCode=1
})
