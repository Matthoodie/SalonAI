import {useEffect,useRef,useState} from 'react'
import {legalText} from './legalText.js'
import {legalAcceptanceApi} from '../../api/legalAcceptanceApi.js'
const texts={hr:{check:'Pročitao/la sam dokument i izričito prihvaćam navedenu verziju za ovaj salon.',button:'Prihvati ovu verziju',sending:'Spremanje prihvata…',done:'Prihvat je spremljen.',already:'Ovu ste verziju već prihvatili.',error:'Prihvat nije potvrđen. Možete ponoviti pokušaj; ponavljanje neće stvoriti dvostruki zapis.',unavailable:'Prihvat trenutačno nije dostupan. Vratite se na popis i ponovno otvorite dokument.',checking:'Provjera mogućnosti prihvata…'},en:{check:'I have read this document and explicitly accept this version for this salon.',button:'Accept this version',sending:'Saving acceptance…',done:'Acceptance saved.',already:'You have already accepted this version.',error:'Acceptance was not confirmed. You can retry; retrying will not create a duplicate record.',unavailable:'Acceptance is currently unavailable. Return to the list and reopen the document.',checking:'Checking acceptance availability…'}}
export default function LegalAcceptance({document,salonId,language,api=legalAcceptanceApi}){
 const t=texts[language]||texts.hr
 const [state,setState]=useState('loading'),[checked,setChecked]=useState(false),[acceptedAt,setAcceptedAt]=useState(null)
 const alive=useRef(false),controller=useRef(null),requestId=useRef(null),busy=useRef(false)
 useEffect(()=>{
  alive.current=true;const scope=new AbortController();controller.current=scope;setState('loading');setChecked(false);setAcceptedAt(null);requestId.current=null;busy.current=false
  api.eligibility(document,salonId,controller.current.signal).then(r=>{if(alive.current&&controller.current===scope)setState(!r.enabled?'disabled':r.already_accepted?'already':'ready')}).catch(()=>{if(alive.current&&controller.current===scope)setState('unavailable')})
  return()=>{alive.current=false;scope.abort()}
 },[document,salonId,api])
 async function submit(e){
  e.preventDefault();if(!checked||busy.current||!['ready','error'].includes(state))return
  const scope=controller.current;busy.current=true;setState('sending')
  try{
   requestId.current??=globalThis.crypto.randomUUID()
   const result=await api.accept(document,salonId,requestId.current,true,controller.current.signal)
   if(alive.current&&controller.current===scope){setAcceptedAt(result.accepted_at);setState('done')}
  }catch(error){if(alive.current&&controller.current===scope)setState(error.code==='LEGAL_VERSION_ALREADY_ACCEPTED'?'already':['LEGAL_RELEASE_UNAVAILABLE','LEGAL_ACCEPTANCE_DISABLED','LEGAL_ACCEPTANCE_FORBIDDEN'].includes(error.code)?'unavailable':'error')}
  finally{if(controller.current===scope)busy.current=false}
 }
 if(state==='disabled')return null
 if(state==='loading')return <p role="status">{t.checking}</p>
 if(state==='unavailable')return <p role="alert">{t.unavailable}</p>
 if(state==='already')return <p role="status">{t.already}</p>
 if(state==='done')return <p role="status">{t.done} <time dateTime={acceptedAt}>{new Date(acceptedAt).toLocaleString(language==='en'?'en-GB':'hr-HR')}</time></p>
 return <form className="legal-acceptance" onSubmit={submit}>
  <p>{legalText(language).titles[document.id]} · {document.version} · {language.toUpperCase()}</p>
  <label><input type="checkbox" checked={checked} disabled={state==='sending'} onChange={e=>setChecked(e.target.checked)}/><span>{t.check}</span></label>
  {state==='error'&&<p role="alert">{t.error}</p>}
  <button type="submit" disabled={!checked||state==='sending'}>{state==='sending'?t.sending:t.button}</button>
 </form>
}
