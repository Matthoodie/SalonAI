import {useEffect,useId,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {useLanguage} from '../Language/LanguageProvider'
import {legalDocumentApi} from '../../api/legalDocumentApi.js'
import {legalText} from './legalText.js'
import './LegalDocuments.css'
export function LegalDocumentContent({language,salonId,owner,api=legalDocumentApi}){
 const t=legalText(language)
 const [attempt,setAttempt]=useState(0)
 const [documents,setDocuments]=useState(null),[error,setError]=useState(false)
 const [receipts,setReceipts]=useState(null),[historyError,setHistoryError]=useState(false)
 useEffect(()=>{
  const controller=new AbortController();let active=true
  setDocuments(null);setError(false);setReceipts(null);setHistoryError(false)
  api.documents(language,controller.signal).then(result=>{if(active)setDocuments(result.documents)}).catch(()=>{if(active)setError(true)})
  if(owner&&salonId)api.receipts(salonId,controller.signal).then(result=>{if(active)setReceipts(result)}).catch(()=>{if(active)setHistoryError(true)})
  return()=>{active=false;controller.abort()}
 },[language,salonId,owner,attempt,api])
 return <div className="legal-content">
  <p className="legal-notice">{t.notice}</p>
  {error?<div role="alert"><p>{t.error}</p><button type="button" onClick={()=>setAttempt(n=>n+1)}>{t.retry}</button></div>:!documents?<p role="status">{t.loading}</p>:<ul className="legal-documents">{documents.map(d=><li key={d.id}><div><strong>{t.titles[d.id]}</strong><small>{t.version} {d.version}</small></div><span className="legal-badge">{t.draft}</span></li>)}</ul>}
  {owner&&salonId&&<section className="legal-history"><h3>{t.history}</h3>{historyError?<div role="alert"><p>{t.historyError}</p><button type="button" onClick={()=>setAttempt(n=>n+1)}>{t.retry}</button></div>:receipts===null?<p role="status">{t.loading}</p>:receipts.length===0?<p>{t.empty}</p>:<><ul>{receipts.map((r,i)=><li key={i}>{t.titles[r.document_id]} — {r.version} ({r.language.toUpperCase()}) · <time dateTime={r.accepted_at}>{new Date(r.accepted_at).toLocaleString(language==='en'?'en-GB':'hr-HR')}</time></li>)}</ul><p>{t.limit}</p></>}</section>}
 </div>
}
function AccountDocuments({user,salon,role}){
 const {language}=useLanguage();const t=legalText(language)
 const [open,setOpen]=useState(false);const dialog=useRef(null),trigger=useRef(null);const title=useId()
 useEffect(()=>{if(open&&!dialog.current.open)dialog.current.showModal()},[open])
 const theme=()=>trigger.current?.closest('[data-theme]')?.getAttribute('data-theme')||'light'
 const [appearance,setAppearance]=useState('light')
 return <><button ref={trigger} type="button" className="legal-launch" aria-haspopup="dialog" onClick={()=>{setAppearance(theme());setOpen(true)}}>{t.title}</button>
 {createPortal(<dialog className="legal-dialog" data-theme={appearance} ref={dialog} aria-labelledby={title} onClose={()=>{setOpen(false);trigger.current?.focus()}}><header><h2 id={title}>{t.title}</h2><button type="button" autoFocus onClick={()=>dialog.current.close()}>{t.close}</button></header>{open&&<LegalDocumentContent key={`${user.id}:${salon?.id??'account'}:${language}`} language={language} salonId={salon?.id} owner={role==='owner'}/>}</dialog>,document.body)}</>
}
export default function LegalDocuments(props){return props.user?.id?<AccountDocuments key={`${props.user.id}:${props.salon?.id??'account'}`} {...props}/>:null}
