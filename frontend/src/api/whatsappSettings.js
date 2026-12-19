import {salonFetch} from './salonApiContext.js'
export const kinds=['confirmation','change','cancellation','reminder']
export const outcomes=['accepted','sent','delivered','read','failed','unknown','blocked','rejected']
const valid=p=>p&&Number.isInteger(p.version)&&p.version>=0&&kinds.every(k=>typeof p[k]==='boolean')
  &&Number.isInteger(p.reminder_minutes)&&p.reminder_minutes>=1&&p.reminder_minutes<=10080

export async function settingsRequest(salonId,signal,draft,request=salonFetch){
  if(!/^[1-9][0-9]*$/.test(String(salonId)))throw Error('scope')
  const options={signal}
  if(draft){
    if(!valid(draft)||Object.keys(draft).length!==6)throw Error('input')
    Object.assign(options,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)})
  }
  const r=await request('/api/salon-setup/whatsapp',options)
  if(!r.ok)throw Error(r.status===409?'stale':'unavailable')
  const {data}=await r.json()
  if(data?.salon_id!==String(salonId)||!valid(data.preferences)||
     ['can_edit','receiving_configured','planning_enabled','policy_enabled'].some(k=>typeof data[k]!=='boolean')||
     !Array.isArray(data.history)||data.history.length>20||
     data.history.some(h=>!kinds.includes(h.kind)||!outcomes.includes(h.outcome)||
       !['hr','en'].includes(h.language)||!Number.isFinite(Date.parse(h.reserved_at)))||
     (draft&&data.preferences.version!==draft.version+1))throw Error('invalid')
  return data
}
