import LegalAcceptance from './LegalAcceptance.jsx'
import {useEffect,useId,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {useLanguage} from '../Language/LanguageProvider'
import {legalDocumentApi} from '../../api/legalDocumentApi.js'
import {legalText} from './legalText.js'
import './LegalDocuments.css'

export function LegalDocumentReader({document,language,api=legalDocumentApi,onBack,salonId,owner}){
 const t=legalText(language),heading=useRef(null)
 const [content,setContent]=useState(null),[error,setError]=useState(false)
 useEffect(()=>{
  const controller=new AbortController();let active=true
  setContent(null);setError(false);heading.current?.focus()
  api.read(document,language,controller.signal).then(result=>{if(active)setContent(result)}).catch(()=>{if(active)setError(true)})
  return()=>{active=false;controller.abort()}
 },[document,language,api])
 return <section className="legal-reader"><button type="button" onClick={onBack}>{t.back}</button><h3 ref={heading} tabIndex={-1}>{t.titles[document.id]}</h3>
  {error?<p role="alert">{t.readError}</p>:!content?<p role="status">{t.loading}</p>:<>
   <p>{t.publishedVersion} {content.version} · {language.toUpperCase()}</p>
   <p>{t.effective}: <time dateTime={content.effective_at}>{new Date(content.effective_at).toLocaleString(language==='en'?'en-GB':'hr-HR')}</time></p>
   {!content.is_current&&<p className="legal-notice">{t.historical}</p>}
   <div className="legal-document-text">{content.content_text}</div>
   {owner&&salonId&&content.is_current&&['TERMS','DPA'].includes(content.id)&&<LegalAcceptance key={`${content.id}:${content.version}:${language}:${salonId}`} document={content} salonId={salonId} language={language}/>}
  </>}
 </section>
}
export function LegalDocumentContent({language,salonId,owner,api=legalDocumentApi}){
 const t=legalText(language)
 const [selected,setSelected]=useState(null);const opener=useRef(null),container=useRef(null)
 const [attempt,setAttempt]=useState(0)
 const [documents,setDocuments]=useState(null),[error,setError]=useState(false)
 const [receipts,setReceipts]=useState(null),[historyError,setHistoryError]=useState(false)
 useEffect(()=>{if(!selected&&documents&&opener.current){const button=container.current?.querySelector(`[data-legal-id="${opener.current}"]`);if(button){button.focus();opener.current=null}}},[selected,documents])
 useEffect(()=>{
  const controller=new AbortController();let active=true
  setDocuments(null);setError(false);setReceipts(null);setHistoryError(false)
  api.documents(language,controller.signal).then(result=>{if(active)setDocuments(result.documents)}).catch(()=>{if(active)setError(true)})
  if(owner&&salonId)api.receipts(salonId,controller.signal).then(result=>{if(active)setReceipts(result)}).catch(()=>{if(active)setHistoryError(true)})
  return()=>{active=false;controller.abort()}
 },[language,salonId,owner,attempt,api])
 return <div className="legal-content" ref={container}>
  <p className="legal-notice">{documents?.some(d=>d.available)?t.readingNotice:t.notice}</p>
  {selected?<LegalDocumentReader key={`${selected.id}:${selected.version}:${language}`} document={selected} language={language} api={api} salonId={salonId} owner={owner} onBack={()=>{setDocuments(null);setSelected(null);setAttempt(n=>n+1)}}/>:<>
  {error?<div role="alert"><p>{t.error}</p><button type="button" onClick={()=>setAttempt(n=>n+1)}>{t.retry}</button></div>:!documents?<p role="status">{t.loading}</p>:<ul className="legal-documents">{documents.map(d=><li key={d.id}><div><strong>{t.titles[d.id]}</strong><small>{d.available?t.publishedVersion:t.version} {d.version}</small></div><span className="legal-badge">{d.available?t.published:t.draft}</span>{d.available&&<button type="button" data-legal-id={d.id} aria-label={`${t.read}: ${t.titles[d.id]}`} onClick={()=>{opener.current=d.id;setSelected(d)}}>{t.read}</button>}</li>)}</ul>}
  {owner&&salonId&&<section className="legal-history"><h3>{t.history}</h3>{historyError?<div role="alert"><p>{t.historyError}</p><button type="button" onClick={()=>setAttempt(n=>n+1)}>{t.retry}</button></div>:receipts===null?<p role="status">{t.loading}</p>:receipts.length===0?<p>{t.empty}</p>:<><ul>{receipts.map((r,i)=><li key={i}>{t.titles[r.document_id]} — {r.version} ({r.language.toUpperCase()}) · <time dateTime={r.accepted_at}>{new Date(r.accepted_at).toLocaleString(language==='en'?'en-GB':'hr-HR')}</time></li>)}</ul><p>{t.limit}</p></>}</section>}
 </>}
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
