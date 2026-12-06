import {legalAcceptanceError,legalId,validateAcceptanceBody} from './acceptanceValidation.js'
import {contentHash,validateReleaseIdentity} from './releaseValidation.js'
import * as repo from './acceptanceRepository.js'
const fail=(code,status=400)=>{throw legalAcceptanceError(code,status)}
export const publicReceipt=r=>({document_id:r.document_id,version:r.version,language:r.language,content_sha256:r.content_sha256,accepted_at:new Date(r.accepted_at).toISOString()})
export function explicitBody(body){
 if(!body||Object.getPrototypeOf(body)!==Object.prototype||Object.keys(body).sort().join(',')!=='accepted,content_sha256,document_id,language,request_id,version')fail('LEGAL_REQUEST_INVALID')
 const {content_sha256,...rest}=body
 if(typeof content_sha256!=='string'||!/^[a-f0-9]{64}$/.test(content_sha256))fail('LEGAL_CONTENT_HASH_INVALID')
 const doc=validateAcceptanceBody(rest);validateReleaseIdentity(doc.document_id,doc.version,doc.language)
 return {...doc,content_sha256}
}
async function current(db,id,language){
 return (await db.query(`SELECT r.version,r.content_sha256,r.content_text FROM legal_document_releases r
 WHERE r.document_id=$1 AND r.language=$2 AND r.status='approved' AND r.effective_at<=clock_timestamp() AND r.reviewed_at<=clock_timestamp()
 AND EXISTS(SELECT 1 FROM legal_document_releases p WHERE p.document_id=r.document_id AND p.version=r.version AND p.language<>r.language
 AND p.status='approved' AND p.effective_at=r.effective_at AND p.reviewed_at<=clock_timestamp())
 ORDER BY r.effective_at DESC,r.created_at DESC,r.version DESC LIMIT 1`,[id,language])).rows[0]??null
}
export function createExplicitAcceptanceService({dbPool,enabled=false}){
 if(typeof dbPool?.connect!=='function'||typeof enabled!=='boolean')throw Error('LEGAL_DEPENDENCIES_REQUIRED')
 async function transaction(userId,salonId,run){
  const uid=legalId(userId),sid=legalId(salonId),db=await dbPool.connect()
  try{
   await db.query('BEGIN')
   // Same lock as publication: current edition cannot change during acceptance.
   await db.query('SELECT pg_advisory_xact_lock(1796428800,1)')
   if(!await repo.lockAcceptanceOwner(db,uid,sid))fail('LEGAL_ACCEPTANCE_FORBIDDEN',403)
   const result=await run(db,uid,sid);await db.query('COMMIT');return result
  }catch(e){try{await db.query('ROLLBACK')}catch{};throw e}finally{db.release()}
 }
 return {
  async eligibility(userId,salonId,query){
   if(!enabled)return {enabled:false}
   if(!query||Object.keys(query).sort().join(',')!=='document_id,language,version')fail('LEGAL_QUERY_INVALID')
   validateReleaseIdentity(query.document_id,query.version,query.language)
   if(!['TERMS','DPA'].includes(query.document_id))fail('LEGAL_DOCUMENT_NOT_CONTRACT')
   return transaction(userId,salonId,async(db,uid,sid)=>{
    const r=await current(db,query.document_id,query.language)
    if(!r||r.version!==query.version)fail('LEGAL_RELEASE_UNAVAILABLE',409)
    if(contentHash(r.content_text)!==r.content_sha256)fail('LEGAL_RELEASE_INTEGRITY_FAILED',503)
    const previous=await repo.findAcceptedVersion(db,uid,sid,query)
    return {enabled:true,document_id:query.document_id,version:r.version,language:query.language,content_sha256:r.content_sha256,already_accepted:!!previous}
   })
  },
  async accept(userId,salonId,body){
   if(!enabled)fail('LEGAL_ACCEPTANCE_DISABLED',409)
   const doc=explicitBody(body)
   return transaction(userId,salonId,async(db,uid,sid)=>{
    const prior=await repo.findAcceptanceRequest(db,uid,sid,doc.request_id)
    if(prior){
     if(prior.document_id!==doc.document_id||prior.version!==doc.version||prior.language!==doc.language||prior.content_sha256!==doc.content_sha256)fail('LEGAL_REQUEST_CONFLICT',409)
     return {receipt:publicReceipt(prior),replayed:true}
    }
    const r=await current(db,doc.document_id,doc.language)
    if(!r||r.version!==doc.version||r.content_sha256!==doc.content_sha256)fail('LEGAL_RELEASE_UNAVAILABLE',409)
    if(contentHash(r.content_text)!==r.content_sha256)fail('LEGAL_RELEASE_INTEGRITY_FAILED',503)
    if(await repo.findAcceptedVersion(db,uid,sid,doc))fail('LEGAL_VERSION_ALREADY_ACCEPTED',409)
    const receipt=await repo.insertAcceptance(db,uid,sid,doc,r.content_sha256)
    return {receipt:publicReceipt(receipt),replayed:false}
   })
  }
 }
}
