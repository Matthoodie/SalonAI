export function legalAcceptanceError(code,statusCode=400) {
  return Object.assign(new Error(code),{code,statusCode})
}
const fail=code=>{throw legalAcceptanceError(code)}
export function legalId(value) {
  const id=typeof value==='number' && Number.isSafeInteger(value)?String(value):value
  if(typeof id!=='string'||! /^[1-9][0-9]{0,18}$/.test(id)||BigInt(id)>9223372036854775807n) fail('LEGAL_ID_INVALID')
  return id
}
export function validateAcceptanceBody(body) {
  if(!body||Object.getPrototypeOf(body)!==Object.prototype||Object.keys(body).sort().join(',')!==
    'accepted,document_id,language,request_id,version') fail('LEGAL_REQUEST_INVALID')
  if(body.accepted!==true) fail('LEGAL_EXPLICIT_ACCEPTANCE_REQUIRED')
  if(!['TERMS','DPA'].includes(body.document_id)) fail('LEGAL_DOCUMENT_NOT_CONTRACT')
  if(!['hr','en'].includes(body.language)) fail('LEGAL_LANGUAGE_INVALID')
  if(typeof body.version!=='string'||body.version.length>30||!/^\d+\.\d+(?:\.\d+)?$/.test(body.version)) fail('LEGAL_VERSION_INVALID')
  if(typeof body.request_id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.request_id)) fail('LEGAL_REQUEST_ID_INVALID')
  return Object.freeze({...body,request_id:body.request_id.toLowerCase()})
}
