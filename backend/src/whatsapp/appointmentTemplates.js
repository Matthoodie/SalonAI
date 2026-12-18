const texts={
  confirmation:{
    hr:'Potvrđujemo vaš termin u salonu {{1}} za {{2}} u {{3}}. Usluge – {{4}}. Termin vodi {{5}}. Vidimo se!',
    en:'Your appointment at {{1}} is confirmed for {{2}} at {{3}}. Services – {{4}}. Your appointment is with {{5}}. See you then!'
  },
  change:{
    hr:'Vaš termin u salonu {{1}} je izmijenjen. Aktualni termin je {{2}} u {{3}}. Usluge – {{4}}. Termin vodi {{5}}.',
    en:'Your appointment at {{1}} has changed. It is now scheduled for {{2}} at {{3}}. Services – {{4}}. Your appointment is with {{5}}.'
  },
  cancellation:{
    hr:'Otkazan je vaš termin u salonu {{1}} za {{2}} u {{3}}. Za novi termin javite se salonu.',
    en:'Your appointment at {{1}} on {{2}} at {{3}} has been cancelled. Please contact the salon to book a new appointment.'
  },
  reminder:{
    hr:'Podsjećamo vas na termin u salonu {{1}} za {{2}} u {{3}}. Usluge – {{4}}. Termin vodi {{5}}. Vidimo se!',
    en:'A reminder about your appointment at {{1}} on {{2}} at {{3}}. Services – {{4}}. Your appointment is with {{5}}. See you then!'
  }
}
const codes={hr:'hr',en:'en_US'}
function valid(ok){if(!ok)throw Error('WA_TEMPLATE_INVALID')}
function clean(s){
  valid(typeof s==='string' && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}{}]/u.test(s))
  const value=s.normalize('NFC').trim().replace(/ +/g,' ')
  valid(value.length>0&&value.length<=150)
  return value
}
function localTime(startsAt,zone,language){
  valid(typeof zone==='string'&&/^(UTC|[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+)$/.test(zone))
  valid(startsAt instanceof Date && Number.isFinite(startsAt.getTime()))
  let parts
  try{
    parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{
      timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',
      minute:'2-digit',hourCycle:'h23',timeZoneName:'longOffset'
    }).formatToParts(startsAt).map(p=>[p.type,p.value]))
  }catch{throw Error('WA_TEMPLATE_TIMEZONE')}
  const {day,month,year,hour,minute,timeZoneName}=parts
  const date=language==='hr'?day+'.'+month+'.'+year+'.':
    day+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(month)-1]+' '+year
  const time=hour+':'+minute+' ('+timeZoneName.replace('GMT','UTC')+')'
  return [date,time]
}
export function renderAppointmentDraft({kind,language,salon,timezone,startsAt,services,employee}){
  valid(typeof kind==='string'&&Object.hasOwn(texts,kind)&&typeof language==='string'&&Object.hasOwn(codes,language))
  const values=[clean(salon),...localTime(startsAt,timezone,language)]
  if(kind!=='cancellation'){
    valid(Array.isArray(services)&&services.length>=1&&services.length<=20)
    const names=Array.from(services,clean).join(', ')
    valid(names.length<=500)
    values.push(names,clean(employee))
  }
  const body=texts[kind][language]
  const preview=body.replace(/\{\{(\d+)\}\}/g,(_,n)=>values[Number(n)-1])
  valid(preview.length<=1024)
  return {kind,language,name:'zrihtan_'+kind+'_v1',languageCode:codes[language],
    proposedCategory:'UTILITY',body,values,preview,draft:true,delivery_authorized:false}
}
export function templateExamples(){
  return Object.keys(texts).flatMap(kind=>Object.keys(codes).map(language=>renderAppointmentDraft({
    kind,language,salon:'Studio Mia',timezone:'Europe/Zagreb',startsAt:new Date('2027-01-22T14:00:00Z'),
    services:language==='hr'?['Šišanje','Feniranje']:['Haircut','Blow-dry'],employee:'Ana'
  })))
}
