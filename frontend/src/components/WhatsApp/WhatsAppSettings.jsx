import {useEffect,useState} from 'react'
import {settingsRequest,kinds,outcomes} from '../../api/whatsappSettings.js'
import './WhatsAppSettings.css'

export default function WhatsAppSettings({salonId,timezone,language}){
  const [reload,setReload]=useState(0)
  const [data,setData]=useState(null)
  const [draft,setDraft]=useState(null)
  const [state,setState]=useState('loading')
  const t=(hr,en)=>language==='en'?en:hr
  const labels=t(['Potvrda termina','Promjena termina','Otkazivanje termina','Podsjetnik'],
    ['Confirmation','Rescheduling','Cancellation','Reminder'])
  const statuses=t(['Prihvaćeno','Poslano','Dostavljeno','Pročitano','Neuspješno','Nepoznato','Blokirano','Odbijeno'],
    ['Accepted','Sent','Delivered','Read','Failed','Unknown','Blocked','Rejected'])
  const locale=t('hr-HR','en-GB')
  const amount=v=>v==null?'—':(Number(v)/1000000).toLocaleString(locale,{style:'currency',currency:'EUR',maximumFractionDigits:6})
  useEffect(()=>{
    const c=new AbortController()
    settingsRequest(salonId,c.signal).then(result=>{
      if(!c.signal.aborted){setData(result);setDraft(result.preferences);setState('ready')}
    }).catch(()=>{if(!c.signal.aborted)setState('error')})
    return ()=>c.abort()
  },[salonId,reload])
  async function save(e){
    e.preventDefault()
    if(!data.can_edit||state!=='dirty')return
    setState('saving')
    try{
      const result=await settingsRequest(salonId,undefined,draft)
      setData(result);setDraft(result.preferences);setState('saved')
    }catch(error){setState(error.message==='stale'?'stale':'error')}
  }
  function update(key,value){setDraft({...draft,[key]:value});setState('dirty')}
  const on=v=>v?t('Uključeno','On'):t('Isključeno','Off')
  return <section className="wa-settings" aria-labelledby="wa-title">
    <h2 id="wa-title">{t('WhatsApp obavijesti','WhatsApp notifications')}</h2>
    {state==='loading'?<p role="status">{t('Učitavanje…','Loading…')}</p>:
      ['error','stale'].includes(state)?<>
        <p role="alert">{state==='stale'?t('Postavke su izmijenjene u drugom prozoru.','Settings changed in another window.'):
          t('Nije moguće potvrditi stanje postavki.','Settings could not be verified.')}</p>
        <button type="button" onClick={()=>{setState('loading');setReload(reload+1)}}>{t('Učitaj ponovno','Reload')}</button>
      </>:data&&<>
      <div className="wa-metrics">
        <div>{t('Prijam poruka','Inbound messages')}<strong>{data.receiving_configured?t('Konfiguriran','Configured'):t('Nije konfiguriran','Not configured')}</strong></div>
        <div>{t('Planiranje','Scheduling')}<strong>{on(data.planning_enabled)}</strong></div>
        <div>{t('Pravilo slanja','Dispatch policy')}<strong>{on(data.policy_enabled)}</strong></div>
      </div>
      <p>{t('Spremanje izbora ne uključuje planiranje ni slanje. Jezik poruke ovisi o dopuštenju klijenta za pojedinu svrhu.',
        'Saving preferences does not enable scheduling or delivery. Language follows the client’s permission for each purpose.')}</p>
      <form onSubmit={save}>
        <fieldset disabled={!data.can_edit||state==='saving'}>
          <legend>{t('Vrste obavijesti','Notification types')}</legend>
          <div className="wa-options">{kinds.map((k,i)=><label key={k}>
            <input type="checkbox" checked={draft[k]} onChange={e=>update(k,e.target.checked)}/>{labels[i]}
          </label>)}</div>
          {draft.reminder&&<label>{t('Minuta prije termina (1 – 10 080)','Minutes before appointment (1 – 10,080)')}
            <input type="number" min="1" max="10080" step="1" required value={draft.reminder_minutes}
              onChange={e=>update('reminder_minutes',e.target.value===''?'':Number(e.target.value))}/>
          </label>}
        </fieldset>
        {data.can_edit?<>
          <p>{t('Isključivanjem vrste otkazujete obavijesti te vrste koje još čekaju slanje. Promjena vremena uklanja stare podsjetnike na čekanju. Novi raspored vrijedi za buduće unose i izmjene termina.',
            'Turning off a type cancels its pending notifications. Changing the lead time removes pending reminders. New timing applies to future appointment entries and edits.')}</p>
          <button type="submit" disabled={state!=='dirty'}>{state==='saving'?t('Spremanje…','Saving…'):t('Spremi izbor','Save preferences')}</button>
          {state==='saved'&&<span role="status"> {t('Spremljeno','Saved')}</span>}
        </>:<p>{t('Samo vlasnik može uređivati ove postavke.','Only the owner can edit these settings.')}</p>}
      </form>
      <h3>{t('Ograničenja i rezervirani iznos','Limits and reservations')}</h3>
      <div className="wa-metrics">
        <div>{t('Pokušaji u 24 sata / limit','Attempts in 24 hours / limit')}<strong>{data.used_24h} / {data.max_24h??'—'}</strong></div>
        <div>{t('Rezervirano u 30 dana / limit','Reserved in 30 days / limit')}<strong>{amount(data.reserved_30d_micros)} / {amount(data.budget_30d_micros)}</strong></div>
      </div>
      <p>{t('Rezervirani iznos može se razlikovati od stvarne naplate. Crtica označava da limit nije postavljen.',
        'Reservations can differ from actual charges. A dash means no limit is configured.')}</p>
      <details><summary>{t('Zadnjih 20 pokušaja slanja','Last 20 delivery attempts')}</summary>
        {!data.history.length?<p>{t('Još nema pokušaja slanja obavijesti o terminima.','No appointment notifications attempted yet.')}</p>:
          <ul>{data.history.map((h,i)=><li key={i}>{new Date(h.reserved_at).toLocaleString(locale,{timeZone:timezone||'Europe/Zagreb'})} · {labels[kinds.indexOf(h.kind)]} · {h.language.toUpperCase()} · <b>{statuses[outcomes.indexOf(h.outcome)]}</b></li>)}</ul>}
      </details>
    </>}
  </section>
}
