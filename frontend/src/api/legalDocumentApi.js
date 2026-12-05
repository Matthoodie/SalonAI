import {authenticatedFetch} from './authenticatedFetch.js'
const ids=['PROVIDER','PRIVACY','TERMS','DPA','SUBPROCESSORS','COOKIES','SUBSCRIPTION']
const invalid=()=>{throw new Error('LEGAL_RESPONSE_INVALID')}
export function validateDocumentStatus(body,language){
 if(body?.acceptance_enabled!==false||body.language!==language||!Array.isArray(body.documents)||body.documents.length!==7)invalid()
 if(new Set(body.documents.map(d=>d.id)).size!==7)invalid()
 for(const d of body.documents)if(!ids.includes(d.id)||d.status!=='draft'||d.available!==false||typeof d.version!=='string'||!/^\d+\.\d+(?:\.\d+)?$/.test(d.version))invalid()
 return {documents:body.documents.map(({id,version,status,available})=>({id,version,status,available})),language,acceptance_enabled:false}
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
  async receipts(salonId,signal){
   if(!/^[1-9][0-9]{0,18}$/.test(String(salonId)))throw Error('LEGAL_SALON_REQUIRED')
   return validateReceipts(await get('/api/legal/receipts',{signal,headers:{'x-salon-id':String(salonId)}}))
  }
 }
}
export const legalDocumentApi=createLegalDocumentApi()
