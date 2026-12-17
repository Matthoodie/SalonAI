import {useEffect,useRef,useState} from 'react'
import {permissionApi} from '../../api/whatsappPermissionApi.js'
import {permissionText} from './permissionText.js'
import './WhatsAppPermissions.css'

const api=permissionApi()

export default function WhatsAppPermissions({clientId,language,onBusy}) {
  const t=permissionText(language)
  const [version,reload]=useState(0)
  const [data,setData]=useState(null)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [expanded,toggle]=useState(false)
  const [editing,edit]=useState(null)
  const [saving,setSaving]=useState(false)
  const pending=useRef(null)
  const current=data?.client_id===String(clientId)?data:null
  useEffect(()=>{
    const controller=new AbortController()
    api.read(clientId,controller.signal).then(result=>{
      if(!controller.signal.aborted)setData(result)
    }).catch(e=>{
      if(!controller.signal.aborted)setError([401,403].includes(e.status)?'denied':'error')
    })
    return ()=>{controller.abort();pending.current?.abort()}
  },[clientId,version])
  useEffect(()=>()=>onBusy(false),[onBusy])
  function refresh(message='') {
    edit(null)
    setData(null)
    setNotice(message)
    setError('')
    reload(n=>n+1)
  }
  async function submit(event) {
    event.preventDefault()
    if(pending.current||!current||!editing)return
    const form=new FormData(event.currentTarget)
    if(form.get('confirm')!=='on')return
    const reference=String(form.get('reference')).trim().toLowerCase()
    if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(reference)){
      setNotice('invalid')
      return
    }
    const controller=new AbortController()
    pending.current=controller
    setSaving(true)
    onBusy(true)
    try{
      await api.record(current,editing.purpose,form.get('language'),reference,crypto.randomUUID(),controller.signal,editing.renew===true)
      if(!controller.signal.aborted)refresh('saved')
    }catch(e){
      if(!controller.signal.aborted)refresh(e.status===409?'conflict':'uncertain')
    }finally{
      pending.current=null
      if(!controller.signal.aborted){setSaving(false);onBusy(false)}
    }
  }
  const date=value=>new Intl.DateTimeFormat(language==='en'?'en-GB':'hr-HR',
    {dateStyle:'medium',timeStyle:'short'}).format(new Date(value))
  return <section className="wa-permissions" aria-label={t.title}>
    <div className="wa-heading">
      <h3>{t.title}</h3>
      {current&&!current.writes_enabled&&<span>{t.read}</span>}
      <button type="button" disabled={!!editing||(!current&&!error)} onClick={()=>refresh()}>{t.refresh}</button>
    </div>
    {notice&&<p role="status">{t[notice]}</p>}
    {error?<p role="alert">{t[error]}</p>:!current?<p role="status">{t.loading}</p>:<>
      {current.blocked_by_opt_out&&current.permissions.some(p=>p.blocked_by_opt_out!==false)&&
        <p className="wa-block">{current.permissions.some(p=>p.permission_granted)?t.partial:t.blocked}</p>}
      {!current.active&&<p>{t.inactive}</p>}
      {!current.has_phone&&<p>{t.missing}</p>}
      <div className="wa-options">
        {current.permissions.map(row=>{
          const granted=row.decision==='granted'
          const canRenew=current.renewal_scope&&row.blocked_by_opt_out&&current.active&&current.has_phone
          const canEdit=granted||(current.has_phone&&current.active&&!current.blocked_by_opt_out)
          return <div key={row.purpose}>
            <strong>{t[row.purpose]}</strong>
            <span className={row.permission_granted?'wa-yes':row.decision==='withdrawn'?'wa-no':''}>
              {granted&&!row.permission_granted?t.disabled:t[row.decision]}
            </span>
            {canRenew&&!editing&&<button type="button" onClick={()=>{edit({...row,renew:true});setNotice('')}}>{t.renew}</button>}
            {current.writes_enabled&&canEdit&&!editing&&
              <button type="button" onClick={()=>{edit(row);setNotice('')}}>{granted?t.withdraw:t.grant}</button>}
          </div>
        })}
      </div>
      {editing&&<form onSubmit={submit}>
        <strong>{editing.renew?t.renew:editing.decision==='granted'?t.withdraw:t.grant} · {t[editing.purpose]}</strong>
        <p>{t.test}</p>
        <label>{t.lang}<select name="language" required disabled={saving} defaultValue={language==='en'?'en':'hr'}>
          <option value="hr">Hrvatski</option><option value="en">English</option>
        </select></label>
        <label>{t.evidence}<input name="reference" required autoComplete="off" disabled={saving} maxLength={36}/></label>
        <label><input type="checkbox" name="confirm" required disabled={saving}/> {editing.renew?t.reconfirm:t.confirm}</label>
        <div className="wa-heading">
          <button type="submit" disabled={saving}>{saving?t.saving:t.save}</button>
          <button type="button" disabled={saving} onClick={()=>{edit(null);setNotice('')}}>{t.cancel}</button>
        </div>
      </form>}
      <button className="wa-history" type="button" aria-expanded={expanded} onClick={()=>toggle(x=>!x)}>
        {t.history} <span aria-hidden="true">{expanded?'−':'+'}</span>
      </button>
      {expanded&&<div>
        {!current.history.length&&<p>{t.empty}</p>}
        {current.history_truncated&&<p>{t.limited}</p>}
        {current.history.map(row=><div key={row.event_id} className="wa-entry">
          <strong>{t[row.purpose]} · {t[row.decision]}{row.renewed?' · '+t.renewed:''}</strong>
          <div>{date(row.recorded_at)} · {t[row.actor_role??'legacy']}
            {row.revision!==current.revision?' · '+t.earlier:''}</div>
        </div>)}
      </div>}
    </>}
  </section>
}
