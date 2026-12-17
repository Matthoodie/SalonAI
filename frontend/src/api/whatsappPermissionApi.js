import {salonFetch} from './salonApiContext.js'

const purposes=['appointment_updates','reminders']
const id=x=>typeof x==='string' && /^[1-9]\d{0,18}$/.test(x) && BigInt(x)<=9223372036854775807n
const uuid=x=>typeof x==='string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x)
function requireValid(value) {
  if(!value) throw new Error('WA_INVALID')
}
function decision(row,history=false) {
  requireValid(purposes.includes(row?.purpose))
  const unknown=row.decision==='unknown'
  if (unknown) requireValid(!history && row.event_id===null && row.recorded_at===null && row.language===null)
  else {
    requireValid(['granted','withdrawn'].includes(row.decision) && id(row.event_id))
    requireValid(['hr','en'].includes(row.language) || (row.language===null && row.decision==='withdrawn'))
    requireValid(typeof row.recorded_at==='string' && Number.isFinite(Date.parse(row.recorded_at)))
  }
  const {purpose,event_id,recorded_at,language,decision}=row
  return {purpose,event_id,recorded_at,language,decision}
}
export function readSummary(d,clientId) {
  requireValid(id(d?.client_id) && d.client_id===String(clientId) && id(d.revision))
  const {active,has_phone,blocked_by_opt_out,writes_enabled,history_truncated,revision}=d
  requireValid([active,has_phone,blocked_by_opt_out,writes_enabled,history_truncated].every(x=>typeof x==='boolean'))
  requireValid(Array.isArray(d.permissions) && d.permissions.length===2 && Array.isArray(d.history) && d.history.length<=20)
  const permissions=purposes.map(p=>{
    const row=d.permissions.find(x=>x?.purpose===p)
    const clean=decision(row)
    const blocked=Object.hasOwn(row,'blocked_by_opt_out')?row.blocked_by_opt_out:blocked_by_opt_out
    requireValid(typeof blocked==='boolean' && (!blocked || blocked_by_opt_out))
    requireValid(row.permission_granted===(active && has_phone && !blocked && row.decision==='granted'))
    if(Object.hasOwn(row,'blocked_by_opt_out'))clean.blocked_by_opt_out=blocked
    return {...clean,permission_granted:row.permission_granted}
  })
  const history=d.history.map(row=>{
    requireValid(id(row?.revision) && ['owner','admin',null].includes(row.actor_role))
    return {...decision(row,true),...(row.renewed===true?{renewed:true}:{}),revision:row.revision,actor_role:row.actor_role}
  })
  const renewal={}
  if(Object.hasOwn(d,'renewal_scope')){
    requireValid(writes_enabled && blocked_by_opt_out && typeof d.renewal_scope==='string' && /^[a-f0-9]{64}$/.test(d.renewal_scope))
    renewal.renewal_scope=d.renewal_scope
  }
  return {...renewal,client_id:d.client_id,active,has_phone,blocked_by_opt_out,writes_enabled,history_truncated,revision,permissions,history}
}
export function permissionApi(request=salonFetch) {
  function path(client) {
    requireValid(id(String(client)))
    return '/api/clients/'+client+'/whatsapp-permissions'
  }
  async function send(client,options,suffix='') {
    const response=await request(path(client)+suffix,options)
    if(!response.ok) throw Object.assign(new Error('WA_HTTP'),{status:response.status})
    return (await response.json()).data
  }
  return {
    async read(client,signal) {
      return readSummary(await send(client,{method:'GET',signal}),client)
    },
    async record(snapshot,purpose,language,reference,requestId,signal,renew=false) {
      const current=readSummary(snapshot,snapshot.client_id)
      const row=current.permissions.find(p=>p.purpose===purpose)
      requireValid(current.writes_enabled && row && uuid(reference) && uuid(requestId) && requestId!==reference)
      requireValid(typeof renew==='boolean')
      if(renew)requireValid(current.renewal_scope && row.blocked_by_opt_out===true)
      const grant=renew||row.decision!=='granted'
      requireValid(!grant || (current.active && current.has_phone && (renew || !current.blocked_by_opt_out)))
      requireValid(['hr','en'].includes(language))
      const body={purpose,decision:grant?'granted':'withdrawn',language,evidence_ref:reference,
        request_id:requestId,expected_revision:current.revision,expected_event:row.event_id}
      if(renew)Object.assign(body,{renewal_scope:current.renewal_scope,confirmed_new_form:true})
      const saved=await send(current.client_id,{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)},renew?'/renew':'')
      requireValid(saved?.decision===body.decision && saved.revision===body.expected_revision && id(saved.event_id))
    }
  }
}
