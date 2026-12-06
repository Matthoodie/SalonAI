import {authenticatedFetch} from './authenticatedFetch.js'
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const fail=()=>{throw Error('LEGAL_RESPONSE_INVALID')}
const validDocument=d=>d&&['TERMS','DPA'].includes(d.id)&&typeof d.version==='string'&&/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:\.(0|[1-9][0-9]*))?$/.test(d.version)&&d.version.length<=30&&['hr','en'].includes(d.language)&&hash(d.content_sha256)
export function createLegalAcceptanceApi(request=authenticatedFetch){
 async function send(url,options){
  const r=await request(url,options)
  if(!r.ok){const known=['LEGAL_VERSION_ALREADY_ACCEPTED','LEGAL_RELEASE_UNAVAILABLE','LEGAL_ACCEPTANCE_DISABLED','LEGAL_ACCEPTANCE_FORBIDDEN'];let b;try{b=await r.json()}catch{};throw Object.assign(Error('LEGAL_REQUEST_FAILED'),{status:r.status,code:known.includes(b?.error?.code)?b.error.code:'LEGAL_REQUEST_FAILED'})}
  return r.json()
 }
 const headers=salonId=>{
  if(!/^[1-9][0-9]{0,18}$/.test(String(salonId)))throw Error('LEGAL_SALON_REQUIRED')
  return {'x-salon-id':String(salonId)}
 }
 return {
  async eligibility(document,salonId,signal){
   if(!validDocument(document))throw Error('LEGAL_RELEASE_ID_INVALID')
   const q=new URLSearchParams({document_id:document.id,version:document.version,language:document.language})
   const b=await send('/api/legal/acceptance-status?'+q,{signal,headers:headers(salonId)})
   if(b?.enabled===false)return {enabled:false}
   if(b?.enabled!==true||b.document_id!==document.id||b.version!==document.version||b.language!==document.language||b.content_sha256!==document.content_sha256||typeof b.already_accepted!=='boolean')fail()
   return {enabled:true,already_accepted:b.already_accepted}
  },
  async accept(document,salonId,requestId,accepted,signal){
   if(!validDocument(document)||accepted!==true||typeof requestId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(requestId))throw Error('LEGAL_REQUEST_INVALID')
   const b=await send('/api/legal/receipts',{method:'POST',signal,headers:{...headers(salonId),'Content-Type':'application/json'},body:JSON.stringify({document_id:document.id,version:document.version,language:document.language,content_sha256:document.content_sha256,request_id:requestId,accepted:true})})
   const r=b?.receipt
   if(typeof b?.replayed!=='boolean'||!r||r.document_id!==document.id||r.version!==document.version||r.language!==document.language||r.content_sha256!==document.content_sha256||typeof r.accepted_at!=='string'||!Number.isFinite(Date.parse(r.accepted_at)))fail()
   return {accepted_at:r.accepted_at,replayed:b.replayed}
  }
 }
}
export const legalAcceptanceApi=createLegalAcceptanceApi()
