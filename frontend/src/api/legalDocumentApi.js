import {authenticatedFetch} from './authenticatedFetch.js'
const ids=['PROVIDER','PRIVACY','TERMS','DPA','SUBPROCESSORS','COOKIES','SUBSCRIPTION']
const validHash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const validDate=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))
const invalid=()=>{throw new Error('LEGAL_RESPONSE_INVALID')}
export function validateDocumentStatus(body,language){
 if(body?.acceptance_enabled!==false||body.language!==language||!Array.isArray(body.documents)||body.documents.length!==7)invalid()
 if(new Set(body.documents.map(d=>d.id)).size!==7)invalid()

 for(const d of body.documents){
  if(!ids.includes(d.id)||typeof d.version!=='string'||d.version.length>30||!/^\d+\.\d+(?:\.\d+)?$/.test(d.version))invalid()
  if(d.status==='draft'){if(d.available!==false)invalid()}
  else if(d.status==='approved'){if(d.available!==true||!validDate(d.effective_at)||!validHash(d.content_sha256))invalid()}
  else invalid()
 }
 return {documents:body.documents.map(d=>d.status==='draft'?{id:d.id,version:d.version,status:d.status,available:false}:{id:d.id,version:d.version,status:d.status,available:true,effective_at:d.effective_at,content_sha256:d.content_sha256}),language,acceptance_enabled:false}
}

export function validateReadableDocument(body,expected,language){
 if(!body||body.id!==expected.id||body.version!==expected.version||body.language!==language||body.status!=='approved'||body.acceptance_enabled!==false||body.content_format!=='plain_text'||!validHash(body.content_sha256)||body.content_sha256!==expected.content_sha256||!validDate(body.effective_at)||typeof body.is_current!=='boolean'||typeof body.content_text!=='string'||!body.content_text.trim()||body.content_text.length>200000)invalid()
 return {id:body.id,version:body.version,language:body.language,content_text:body.content_text,content_sha256:body.content_sha256,effective_at:body.effective_at,is_current:body.is_current}
}
export function validateReceipts(body){
 if(!Array.isArray(body?.receipts)||body.receipts.length>100||body.limit!==100)invalid()
 for(const r of body.receipts)if(!['TERMS','DPA'].includes(r.document_id)||typeof r.version!=='string'||!/^\d+\.\d+(?:\.\d+)?$/.test(r.version)||!['hr','en'].includes(r.language)||typeof r.accepted_at!=='string'||!Number.isFinite(Date.parse(r.accepted_at)))invalid()
 return body.receipts.map(({document_id,version,language,accepted_at})=>({document_id,version,language,accepted_at}))
}
export function createLegalDocumentApi(request=authenticatedFetch){
 async function get(url,options){
  const response=await request(url,options)
  if(!response.ok)throw Object.assign(new Error('LEGAL_REQUEST_FAILED'),{status:response.status})
  return response.json()
 }
 return {
  async documents(language,signal){
   if(!['hr','en'].includes(language))throw Error('LEGAL_LANGUAGE_INVALID')
   return validateDocumentStatus(await get('/api/legal/documents?language='+language,{signal}),language)
  },

  async read(document,language,signal){
   if(!ids.includes(document?.id)||document.available!==true||document.status!=='approved'||typeof document.version!=='string'||document.version.length>30||!/^\d+\.\d+(?:\.\d+)?$/.test(document.version)||!validHash(document.content_sha256)||!['hr','en'].includes(language))throw Error('LEGAL_RELEASE_ID_INVALID')
   const result=await get('/api/legal/documents/'+document.id+'/'+encodeURIComponent(document.version)+'?language='+language,{signal})
   return validateReadableDocument(result,document,language)
  },
  async receipts(salonId,signal){
   if(!/^[1-9][0-9]{0,18}$/.test(String(salonId)))throw Error('LEGAL_SALON_REQUIRED')
   return validateReceipts(await get('/api/legal/receipts',{signal,headers:{'x-salon-id':String(salonId)}}))
  }
 }
}
export const legalDocumentApi=createLegalDocumentApi()
