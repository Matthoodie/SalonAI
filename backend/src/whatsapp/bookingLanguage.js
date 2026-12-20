import {fold,lookup,displayService} from './bookingCatalog.js'
import {limits} from './bookingConversation.js'

const weekdays=['nedjelja nedjelju sunday ned','ponedjeljak monday pon','utorak tuesday uto','srijeda srijedu wednesday sri','cetvrtak thursday cet','petak friday pet','subota subotu saturday sub']
const relative=['danas today','sutra tomorrow','prekosutra']
const skip=new Set(('bok pozdrav dobar dan jutro vecer imate li ima je jel mozete mogu moze htio htjela bih zelim se naruciti narucit rezervirati narudzba narucim za na termin termina slobodno slobodnog slobodan slobodnih slobodna slobodne nesto koji kada prvi iduci najraniji trebam molim vas me mi zanima koliko kosta cijena cijene traje trajanje u od i hi i hello could can you do have any availability available free time appointment slots slot book like would please for an a the how much is does cost price long take on at').split(' '))
const forms={sisanja:'sisanje',feniranja:'feniranje',bojanja:'bojanje',pranja:'pranje',muskog:'musko',zenskog:'zensko',izrast:'izrasta',duge:'duga',kratke:'kratka',dugu:'duga',kratku:'kratka',kosu:'kosa',mens:'musko',womens:'zensko'}
const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
const dayAt=(start,n)=>new Date(start+n*86400000).toISOString().slice(0,10)
export function understand(text,employees,timezone,now){
  if(typeof text!=='string'||text.length>200||/[\p{C}]/u.test(text))return {end:true}
  let q=fold(text.replace(/(\d{1,2})[:.](\d{2})(?!\d)/g,'$1m$2')).replace(/\bblow dry\b/g,'blowdry')
  q=q.replace(/^(?:dobar dan |pozdrav |bok )?(?:zeljela bih|zelio bih|htjela bih|htio bih|mogu li|molim vas) (?:se )?(?:naruciti|narucit|rezervirati|dogovoriti) (?:se )?(?:termin )?(?:za |na )?/,'')
    .replace(/^(?:i would like to|i d like to|could i|can i) (?:book|schedule) (?:an appointment for |a )?/,'')
  if(/^(stop|odjava|unsubscribe|odustani|ne|no|cancel|quit|prekini)$/.test(q))return {end:true}
  if(/^(pomoc|help|salon|agent|osoba|human)$/.test(q))return {help:true}
  if(/^(dalje|more|later|another time|(?:moze )?(?:neki )?(?:drugi termin|kasnije))$/.test(q))return {more:true}
  if(/^(?:moze |imate li nesto )?(ranije|earlier)$/.test(q))return {earlier:true}
  if(/^(?:moze )?(?:bilo tko|bilo koji zaposlenik|svejedno|anyone|any employee)$/.test(q))return {any:true}
  if(/^(?:moze )?(?:bilo kada|any time|anytime)$/.test(q))return {anytime:true}
  const out={price:/\b(kosta|cijena|cijene|traje|trajanje|price|cost|much|long)\b/.test(q)}
  const base=Date.parse(new Intl.DateTimeFormat('sv-SE',{timeZone:timezone}).format(now)+'T00:00:00Z')
  const rest=[]
  const tokens=q.split(' ')
  for(let i=0;i<tokens.length;i++){
    const w=tokens[i],next=tokens[i+1]
    let d=relative.findIndex(day=>day.split(' ').includes(w))
    const wd=weekdays.findIndex(day=>day.split(' ').includes(w))
    if(wd>=0)d=(wd-new Date(base).getUTCDay()+7)%7
    if(d>=0){
      if(out.date)return {invalid:true}
      out.date=dayAt(base,d)
      continue
    }
    if(['kod','with'].includes(w)){
      if(!next||out.employee)return {invalid:true}
      const hits=employees.filter(e=>{
        const first=fold(e.name).split(' ')[0]
        const genitive=first.endsWith('a')?first.slice(0,-1)+'e':first.replace(/o$/,'')+'a'
        return first===next||genitive===next
      })
      const full=hits.filter(e=>tokens[i+2]&&fold(e.name).split(' ').slice(1).join(' ')===tokens[i+2])
      if((full.length||hits.length)!==1)return {staffError:true}
      out.employee=(full[0]??hits[0]).id
      i+=full.length?2:1
      continue
    }
    if(/^\d{1,2}(?:h|m\d{2}h?)$/.test(w)){
      const [h,m='0']=w.replace(/h$/,'').split('m')
      if(out.from||+h>23||+m>59)return {invalid:true}
      out.from=out.to=clock(+h*60+Number(m))
      continue
    }
    const periods={ujutro:[0,719],popodne:[720,1079],navecer:[1080,1439],morning:[0,719],afternoon:[720,1079],evening:[1080,1439]}
    if(Object.hasOwn(periods,w)){
      if(out.from)return {invalid:true}
      const [a,b]=periods[w]
      out.from=clock(a)
      out.to=clock(b)
      continue
    }
    if(['poslije','nakon','iza','prije','od','do','u','after','before','at','from'].includes(w)&&/^\d/.test(next??'')){
      const match=/^(\d{1,2})(?:m(\d{2}))?h?$/.exec(next)
      if(!match||out.from||+match[1]>23||+match[2]>59)return {invalid:true}
      const m=+match[1]*60+Number(match[2]??0)
      const lo=['poslije','nakon','iza','after'].includes(w)?m+1:['prije','before','do'].includes(w)?0:m
      const hi=['prije','before'].includes(w)?m-1:w==='do'||w==='u'||w==='at'?m:1439
      if(lo>hi)return {invalid:true}
      out.from=clock(lo)
      out.to=clock(hi)
      i++
      if(['sat','sati','h'].includes(tokens[i+1]))i++
      continue
    }
    if(!skip.has(w))rest.push(Object.hasOwn(forms,w)?forms[w]:w)
  }
  out.term=rest.join(' ').replace(/\b(duga|kratka) kose\b/g,'$1 kosa')
  return out
}

// One caller-owned session. Suggestions never authorize a booking.
export function preview({groups,employees,timezone,language,find,now=Date.now,pilot=null,durable=false,resume=null,identity=null}){
  const t=(hr,en)=>language==='en'?en:hr
  const fmt=new Intl.DateTimeFormat(language==='en'?'en-GB':'hr-HR',{timeZone:timezone,dateStyle:'short',timeStyle:'short'})
  const handoff=t('Za nastavak se javite salonu.','Please contact the salon.')
  let pendingPrice=false,last=now(),turns=0,misses=0,done=false,items=[],selected,slots=[],chosen,filter={}
  let issued,details
  if(durable&&resume){
    ({pendingPrice,last,turns,misses,items,selected,slots,chosen,filter,issued,details}=structuredClone(resume))
  }
  const prompt=pilot?.controlled?
    t('Potvrđujete termin? Napišite DA ili NE.',
      'Confirm? Reply to this message with YES or enter YES '+pilot.code+'. To cancel enter NO.'):
    durable?t('Potvrđujete testnu rezervaciju? DA '+pilot.code+' / NE','Confirm test booking? YES '+pilot.code+' / NO'):pilot?'Potvrđujete testnu rezervaciju? DA '+pilot.code+' / NE':t('Potvrda pregleda? DA / NE','Confirm preview? YES / NO')
  function reply(message,finish=false){
    done=finish||turns>=limits.replies
    const result={done,message:done&&!finish?handoff:message}
    if(durable&&!done)result.snapshot=structuredClone({
      awaitingConfirmation:Boolean(chosen&&(!identity||details)),
      pendingPrice,last,turns,misses,items:items.slice(0,limits.options),selected,slots,chosen,filter,issued,details
    })
    return result
  }
  function miss(message){
    if(++misses>=limits.misses)return reply(handoff,true)
    return reply(message)
  }
  function unavailable(){
    const person=employees.find(e=>e.id===filter.employee)
    const name=String(person?.name??'').replace(/[\p{C}\p{Zl}\p{Zp}]/gu,' ').slice(0,100)
    const title=selected.name+(name?' · '+name:'')
    const unassigned=person?.services?.every(id=>id!==selected.id)
    const reason=unassigned?t('Usluga nije dodijeljena tom zaposleniku.','Service not assigned to this employee.'):
      (filter.from||filter.date||filter.after||filter.before)?t('Nema termina za taj odabir.','No matching times.'):
      t('Nema termina u idućih 7 dana.','No times in the next 7 days.')
    const suggestions=[]
    if(person)suggestions.push(t('BILO TKO za drugog zaposlenika','ANYONE for another employee'))
    if(!unassigned&&(filter.from||filter.date||filter.after||filter.before))suggestions.push(t('BILO KADA za širu pretragu','ANYTIME to broaden the search'))
    return reply(title+'\n'+reason+'\n'+(suggestions.join(' · ')||handoff),!suggestions.length)
  }
  const label=s=>fmt.format(s.start)+' · '+s.employee
  const list=()=>items.slice(0,3).map((s,i)=>(i+1)+'. '+displayService(s,language)).join('\n')
  return async text=>{
    if(done)return {done:true,message:''}
    const time=now()
    if(time-last>=limits.idleMs||time<last)return reply(handoff,true)
    last=time
    turns++
    const q=understand(text,employees,timezone,time)
    if(q.end)return reply(t('Prekinuto.','Stopped.'),true)
    if(q.help)return reply(handoff,true)
    if(chosen&&identity&&!details){
      if(turns>=limits.replies||time-issued>=limits.idleMs)return reply(handoff,true)
      details=await identity.resolve(text)
      if(!details)return miss(identity.prompt)
      const who=details.type==='pet'?t('Ljubimac','Pet')+' · '+details.name:
        details.name?t('Novi klijent','New client')+' · '+details.name:t('Za osobu','Personal appointment')
      return reply(displayService(selected,language)+'\n'+label(chosen)+'\n'+who+'\n'+prompt)
    }
    if(chosen&&pilot){
      if(text.trim().toUpperCase()!==(durable&&language==='en'?'YES ':'DA ')+pilot.code)return miss(pilot.controlled&&language==='hr' ?
        'Za sigurnu potvrdu upišite DA '+pilot.code+'. Za odustajanje napišite NE.' : prompt)
      done=true
      return {done:true,confirmation:{issued,service:{...selected,slots:[chosen]},timezone,...(details?{details}:{})}}
    }
    if(chosen){
      if(!/^(da|yes)$/i.test(text.trim()))return miss(prompt)
      return reply(t('Pregled završen. Termin nije rezerviran.','Preview complete. No booking made.'),true)
    }
    if(q.staffError){pendingPrice=false;slots=[];items=[];selected=null;filter={};return miss(t('Provjerite ime zaposlenika i dodajte prezime.','Check the employee name and include the surname.'))}
    if(q.invalid)return miss(t('Navedite jedan dan i vrijeme.','Specify one day and time.'))
    const n=/^[123]$/.test(text.trim())?Number(text.trim())-1:-1
    if(n>=0&&slots.length){
      if(!slots[n])return miss(t('Odaberite ponuđeni broj.','Choose a listed number.'))
      if(pilot&&turns>=limits.replies)return reply(handoff,true)
      if(identity&&turns+2>limits.replies)return reply(handoff,true)
      chosen=slots[n]
      if(identity)return reply(identity.prompt)
      return reply(displayService(selected,language)+'\n'+label(chosen)+'\n'+prompt)
    }
    if(q.any||q.anytime){
      if(!selected)return miss(t('Koju uslugu želite?','Which service?'))
      if(q.any)filter={date:filter.date,from:filter.from,to:filter.to}
      else filter={employee:filter.employee}
    }else if(n>=0){
      if(selected||!items[n])return miss(t('Odaberite ponuđeni broj.','Choose a listed number.'))
      selected=items[n]
    }else if(q.more||q.earlier){
      if(!slots.length&&selected)return unavailable()
      if(!slots.length)return miss(t('Navedite uslugu i vrijeme.','Specify a service and time.'))
      if(q.more)filter.after=slots.at(-1).start
      else {filter={date:filter.date,employee:filter.employee,before:slots[0].start}}
    }else{
      if(q.term){
        q.price ||= pendingPrice
        pendingPrice=false
        const hits=lookup(groups,q.term)
        const exact=hits.filter(s=>fold(s.name)===q.term)
        if(!hits.length)return miss(t('Upišite naziv usluge iz cjenika.','Enter a service from the price list.'))
        const matches=exact.length?exact:hits
        items=q.price?matches:matches.filter(s=>s.qualified)
        if(!items.length)return reply(handoff,true)
        const keep=selected&&items.some(s=>s.id===selected.id)&&(q.date||q.from||q.employee)
        selected=keep?selected:items.length===1?items[0]:null
        slots=[]
        delete filter.before
        delete filter.after
      }else if(!q.date&&!q.from&&!q.employee&&!q.price)return miss(t('Koju uslugu želite?','Which service?'))
      if(q.date||q.from||q.employee){
        delete filter.after
        delete filter.before
        slots=[]
      }
      if(q.date)filter.date=q.date
      if(q.from)Object.assign(filter,{from:q.from,to:q.to})
      if(q.employee)filter.employee=q.employee
      if(q.price&&items.length)return reply((selected?displayService(selected,language):list())+(items.length>3?t('\nPrva tri rezultata.','\nFirst three results.'):'') ,true)
      if(!selected&&items.length)return reply(t('Odaberite uslugu','Choose a service')+'\n'+list()+(items.length>3?t('\nIli precizirajte naziv.','\nOr refine the name.'):''))
      if(!selected){pendingPrice=q.price;return reply(t('Koju uslugu želite?','Which service?'))}
    }
    issued=time
    slots=(await find(selected,time,{...filter})).slice(0,3)
    if(!slots.length)return unavailable()
    return reply(displayService(selected,language)+'\n'+slots.map((s,i)=>(i+1)+'. '+label(s)).join('\n'))
  }
}
