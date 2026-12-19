// W3.1: one isolated conversation over a trusted, bounded snapshot.
// A proposal is never a reservation. The caller must recheck availability.
export const limits=Object.freeze({replies:6,misses:2,idleMs:900000,options:3})
const validId=x=>typeof x==='string'&&/^[1-9][0-9]{0,17}$/.test(x)
const clean=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=160&&!/[\p{C}\p{Zl}\p{Zp}]/u.test(x)
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d').trim().replace(/ +/g,' ')
const requireInput=ok=>{if(!ok)throw Error('WA_BOOKING_INPUT')}
const instant=x=>Number.isSafeInteger(x)&&x>=0&&x<8640000000000000
const unique=a=>new Set(a).size===a.length
const stop=/^[ \t\r\n]*(stop|odjava|unsubscribe)[ \t\r\n]*$/i

export function createBookingConversation({salonId,bindingId,contactKey,language,timezone,services,preselected=false,summary}){
  requireInput(validId(salonId)&&validId(bindingId)&&typeof contactKey==='string'&&/^[a-f0-9]{64}$/.test(contactKey))
  requireInput(['hr','en'].includes(language)&&typeof timezone==='string'&&timezone.length<=80)
  requireInput(!preselected||(services?.length===1&&typeof summary==='string'&&summary.length<=240&&!/[\p{C}\p{Zl}\p{Zp}]/u.test(summary)))
  const t=(hr,en)=>language==='hr'?hr:en
  const fmt=new Intl.DateTimeFormat(t('hr-HR','en-GB'),{timeZone:timezone,day:'2-digit',month:'2-digit',year:'numeric',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  requireInput(Array.isArray(services)&&services.length<=limits.options)
  const catalog=services.map(s=>{
    requireInput(s&&validId(s.id)&&clean(s.name)&&Array.isArray(s.slots)&&s.slots.length<=100)
    const slots=s.slots.map(v=>{
      requireInput(v&&validId(v.employeeId)&&clean(v.employee)&&instant(v.start)&&v.start%60000===0)
      return {employeeId:v.employeeId,employee:v.employee,start:v.start}
    }).sort((a,b)=>a.start-b.start)
    requireInput(unique(slots.map(v=>v.employeeId+'/'+v.start)))
    return {id:s.id,name:s.name,slots}
  })
  requireInput(unique(catalog.map(s=>s.id))&&unique(catalog.map(s=>normalize(s.name))))
  const seen=new Set()
  let phase=preselected?'service':'start',last=null,replies=0,misses=0,service,choices,slot
  const silent=reason=>({phase,reason,reply:null})
  const handoff=t('Za nastavak se javite salonu. Termin nije rezerviran.',
    'Please contact the salon to continue. No appointment was booked.')
  function answer(next,reply,proposal){
    if(replies>=limits.replies-1&&['service','slot','confirm'].includes(next)){
      next='handoff'
      reply=handoff
    }
    phase=next
    replies++
    return {phase,reply,...(proposal?{proposal}:{})}
  }
  const transfer=()=>answer('handoff',handoff)
  const label=v=>{
    const time=fmt.format(v.start)
    const ambiguous=[-3600000,3600000].some(offset=>fmt.format(v.start+offset)===time)
    const suffix=ambiguous?' '+new Intl.DateTimeFormat('en-GB',{timeZone:timezone,timeZoneName:'shortOffset'})
      .formatToParts(v.start).find(p=>p.type==='timeZoneName').value:''
    return time+suffix+' · '+v.employee
  }
  const menu=(a,f)=>a.map((v,i)=>(i+1)+'. '+f(v)).join('\n')
  function miss(){
    if(++misses>=limits.misses)return transfer()
    return {...answer(phase,phase==='confirm'?t('Odgovorite DA ili NE.','Reply YES or NO.'):
      phase==='start'?t('Za novi termin napišite TERMIN.','Type BOOK to request an appointment.'):
      t('Odaberite broj s popisa.','Choose a number from the list.')),retry:true}
  }
  return function receive(event,now){
    requireInput(event&&event.salonId===salonId&&event.bindingId===bindingId&&event.contactKey===contactKey&&
      validId(event.id)&&instant(now))
    if(event.kind!=='message')return silent('ignored')
    if(seen.has(event.id))return silent('duplicate')
    const body=event.payload?.type==='text'?event.payload.text?.body:null
    if(typeof body==='string'&&stop.test(body)){
      phase='stopped'
      return silent('opt_out')
    }
    if(!['start','service','slot','confirm'].includes(phase))return silent('closed')
    requireInput(last===null||now>=last)
    if(last!==null&&now-last>=limits.idleMs){
      phase='expired'
      return silent('timeout')
    }
    seen.add(event.id)
    last=now
    if(typeof body!=='string'||body.length>200)return transfer()
    const input=normalize(body)
    if(['odustani','prekini','cancel','quit','ne','no'].includes(input))
      return answer('cancelled',t('Zahtjev je prekinut. Termin nije rezerviran.','Request stopped. No appointment was booked.'))
    if(['salon','osoba','pomoc','agent','human','help'].includes(input))return transfer()
    const number=/^[1-3]$/.test(input)?Number(input)-1:-1
    if(phase==='start'||phase==='service'){
      service=phase==='service'&&number>=0?catalog[number]:catalog.find(s=>normalize(s.name)===input)
      if(!service){
        if(phase!=='start'||!['termin','rezervacija','zelim termin','zelim rezervirati termin','book','appointment','book an appointment'].includes(input))return miss()
        if(!catalog.length)return transfer()
        return answer('service',t('Odaberite uslugu','Choose a service')+'\n'+menu(catalog,s=>s.name))
      }
      choices=service.slots.filter(v=>v.start>now).slice(0,limits.options)
      if(!choices.length)return transfer()
      return answer('slot',(preselected?summary+'\n'+t('Odaberite termin','Choose a time'):t('Odaberite termin','Choose a time')+' · '+service.name)+'\n'+menu(choices,label))
    }
    if(phase==='slot'){
      slot=choices[number]
      if(!slot)return miss()
      if(slot.start<=now)return transfer()
      return answer('confirm',(preselected?summary+'\n':service.name+' · ')+label(slot)+'\n'+t('Potvrđujete zahtjev? DA / NE','Confirm request? YES / NO'))
    }
    if(!['da','yes'].includes(input))return miss()
    if(slot.start<=now)return transfer()
    return answer('proposal',t('Zahtjev je spreman za provjeru. Termin još nije rezerviran.',
      'Request ready for review. No appointment has been booked.'),
      {salonId,bindingId,serviceId:service.id,employeeId:slot.employeeId,startsAt:new Date(slot.start).toISOString()})
  }
}
