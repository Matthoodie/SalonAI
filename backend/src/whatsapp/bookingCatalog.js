import {getAvailabilityDayContext} from '../services/availabilityService.js'
import {zonedDateTimeToUtc} from '../utils/timezone.js'

const collator=new Intl.Collator('hr',{numeric:true,sensitivity:'base'})
export const fold=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d')
  .replace(/[^a-z0-9\p{L}]+/gu,' ').trim()
const aliases=new Map([
  ['farbanje','bojanje'],['farbanja','bojanje'],['bojenje','bojanje'],['coloring','bojanje'],
  ['colouring','bojanje'],['wash','pranje'],['haircut','sisanje'],['blowdry','feniranje']
])
const words=s=>fold(s).split(' ').map(w=>aliases.get(w)??w)
const clean=s=>String(s??'').replace(/[\p{C}\p{Zl}\p{Zp}]/gu,' ').replace(/\s+/gu,' ').trim()
const requireSafe=ok=>{if(!ok)throw Error('WA_CATALOG_SCOPE')}
const id=s=>typeof s==='string'&&/^[1-9]\d{0,17}$/.test(s)
export function groupCatalog(rows){
  const groups=new Map()
  for(const row of rows){
    const category=clean(row.category)||'Ostalo'
    const name=clean(row.name)
    const price=Number(row.price_cents),minutes=Number(row.default_duration_minutes)
    requireSafe(id(row.id)&&name&&name.length<=160&&row.price_cents!=null&&Number.isSafeInteger(price)&&price>=0&&Number.isSafeInteger(minutes)&&minutes>0)
    const key=category.toLocaleLowerCase('hr')
    if(!groups.has(key))groups.set(key,{category,items:[]})
    groups.get(key).items.push({id:row.id,name,category,price,minutes,qualified:row.qualified===true})
  }
  const sorted=[...groups.values()].sort((a,b)=>collator.compare(a.category,b.category))
  for(const group of sorted)group.items.sort((a,b)=>collator.compare(a.name,b.name)||a.minutes-b.minutes||a.price-b.price||collator.compare(a.id,b.id))
  return sorted
}
export function lookup(groups,query){
  const term=fold(query)
  if(!term)return []
  const parts=words(query)
  return groups.flatMap(g=>g.items).map(item=>{
    const names=words(item.name),all=names.concat(words(item.category))
    const score=fold(item.name)===term?0:names.join(' ')===parts.join(' ')?1:
      parts.every(p=>names.some(w=>w.startsWith(p)))?2:
      parts.every(p=>all.some(w=>w.startsWith(p)))?3:4
    return {item,score}
  }).filter(x=>x.score<4).sort((a,b)=>a.score-b.score).map(x=>x.item)
}
export function displayService(item,language='hr'){
  const eur=new Intl.NumberFormat(language==='hr'?'hr-HR':'en-IE',{style:'currency',currency:'EUR'}).format(item.price/100)
  const time=[item.minutes>=60?Math.floor(item.minutes/60)+' h':'',item.minutes%60?item.minutes%60+' min':''].filter(Boolean).join(' ')
  return item.name+' · '+time+' · '+eur+(item.qualified?'':language==='hr'?' · upit salonu':' · ask salon')
}

export async function readSnapshot(db,database,fn){
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  try{
    await db.query("SET LOCAL statement_timeout='5s'")
    const r=(await db.query("SELECT current_database() AS name,current_setting('transaction_read_only') ro,host(inet_server_addr()) ip")).rows[0]
    requireSafe(r.name===database&&r.ro==='on'&&['127.0.0.1','::1'].includes(r.ip))
    return await fn()
  }finally{await db.query('ROLLBACK')}
}

export async function catalog(db,salonId){
  requireSafe(id(salonId))
  const salon=(await db.query('SELECT timezone FROM salons WHERE id=$1 AND active',[salonId])).rows[0]
  requireSafe(salon?.timezone)
  const rows=(await db.query(`SELECT s.id::text,s.name,s.category,s.price_cents,s.default_duration_minutes,
    EXISTS(SELECT 1 FROM employee_services q JOIN employees e ON e.id=q.employee_id AND e.salon_id=q.salon_id
      WHERE q.salon_id=s.salon_id AND q.service_id=s.id AND e.active) AS qualified
    FROM services s WHERE s.salon_id=$1 AND s.active`,[salonId])).rows
  return {timezone:salon.timezone,groups:groupCatalog(rows)}
}

export async function offers(db,salonId,selected,now=Date.now(),preferred=null,window={}){
  const {timezone,groups}=await catalog(db,salonId)
  const item=groups.flatMap(g=>g.items).find(s=>s.id===selected.id)
  requireSafe(item&&item.name===selected.name&&item.price===selected.price&&item.minutes===selected.minutes)
  const employees=(await db.query(`SELECT e.id::text FROM employee_services q
    JOIN employees e ON e.id=q.employee_id AND e.salon_id=q.salon_id
    WHERE q.salon_id=$1 AND q.service_id=$2 AND e.active ORDER BY e.id`,[salonId,item.id])).rows
  if(preferred!==null)requireSafe(id(preferred))
  const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  const startDay=Date.parse(fmt.format(now).slice(0,10)+'T00:00:00Z')
  const slots=[]
  for(let day=0;employees.length&&day<7&&new Set(slots.map(s=>s.start)).size<3;day++){
    const date=new Date(startDay+day*86400000).toISOString().slice(0,10)
    if(window.date!=null&&date!==window.date)continue
    for(const {id:employeeId} of employees){
      if(preferred!==null&&preferred!==employeeId)continue
      const {data}=await getAvailabilityDayContext({employeeId,serviceId:item.id,date,slotIntervalMinutes:30},db)
      requireSafe(data&&String(data.employee.salon_id)===salonId&&String(data.salon.id)===salonId&&data.salon.timezone===timezone)
      for(const time of data.availableSlots){
        if((window.from!=null&&time<window.from)||(window.to!=null&&time>window.to))continue
        const start=zonedDateTimeToUtc({date,time,timeZone:timezone}).getTime()
        if(start<=now||start<=window.after||start>=window.before||fmt.format(start)!==date+' '+time)continue
        const employee=clean(data.employee.name)
        if(employee&&employee.length<=160)slots.push({start,employee,employeeId})
      }
    }
  }
  slots.sort((a,b)=>a.start-b.start||collator.compare(a.employee,b.employee))
  return {timezone,service:{...item,slots:slots.filter((s,i)=>!i||slots[i-1].start!==s.start).slice(0,3)}}
}

// Only the conversation uses this projection. Keep the full catalogue and its numbering.
export function bookingGroups(groups){
  return groups.map(g=>({...g,items:g.items.filter(s=>s.qualified)})).filter(g=>g.items.length)
}
export function bookingSearch(groups,query){
  const hits=lookup(groups,query)
  const exact=hits.filter(s=>fold(s.name)===fold(query))
  // Never substitute a similar service when the requested one has no qualified staff.
  const source=exact.length?exact:hits
  const items=source.filter(s=>s.qualified)
  return {items,askSalon:source.length>0&&items.length===0}
}
