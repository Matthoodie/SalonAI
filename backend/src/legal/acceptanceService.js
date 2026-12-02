import {legalAcceptanceError,legalId,validateAcceptanceBody} from './acceptanceValidation.js'
import * as repository from './acceptanceRepository.js'
const fail=(code,status)=>{throw legalAcceptanceError(code,status)}
// No route or default singleton: trusted server code must supply pool and verified catalog.
// userId comes from req.currentUser.id, NEVER from a request body. Membership is rechecked in DB.
export function createLegalAcceptanceService({dbPool,catalog,repo=repository}={}) {
  if(typeof dbPool?.connect!=='function'||typeof catalog?.requireAcceptableDocument!=='function') fail('LEGAL_DEPENDENCIES_REQUIRED',500)
  async function transaction(userId,salonId,run) {
    const db=await dbPool.connect()
    try {
      await db.query('BEGIN')
      if(!await repo.lockAcceptanceOwner(db,userId,salonId)) fail('LEGAL_ACCEPTANCE_FORBIDDEN',403)
      const result=await run(db)
      await db.query('COMMIT')
      return result
    }catch(error){try{await db.query('ROLLBACK')}catch{};throw error}
    finally{db.release()}
  }
  return Object.freeze({
    async accept(userId,salonId,body) {
      const uid=legalId(userId),sid=legalId(salonId),doc=validateAcceptanceBody(body)
      // Current draft-only catalog always throws here, before any database connection.
      const entry=catalog.requireAcceptableDocument(doc.document_id,doc.language,doc.version)
      if(!entry||entry.status!=='approved'||entry.reviewStatus!=='approved'||entry.id!==doc.document_id||entry.version!==doc.version||entry.language!==doc.language||
        typeof entry.sha256!=='string'||!/^[a-f0-9]{64}$/.test(entry.sha256)) fail('LEGAL_RELEASE_UNAVAILABLE',409)
      const hash=entry.sha256
      return transaction(uid,sid,async db=>{
        const previous=await repo.findAcceptanceRequest(db,uid,sid,doc.request_id)
        if(previous){
          if(previous.document_id!==doc.document_id||previous.version!==doc.version||previous.language!==doc.language||previous.content_sha256!==hash) fail('LEGAL_REQUEST_CONFLICT',409)
          return {receipt:previous,replayed:true}
        }
        // A second key or language cannot silently replace the first acceptance of a version.
        if(await repo.findAcceptedVersion(db,uid,sid,doc)) fail('LEGAL_VERSION_ALREADY_ACCEPTED',409)
        const release=await repo.findEffectiveRelease(db,doc)
        if(!release||release.content_sha256!==hash) fail('LEGAL_RELEASE_UNAVAILABLE',409)
        return {receipt:await repo.insertAcceptance(db,uid,sid,doc,hash),replayed:false}
      })
    },
    async listOwn(userId,salonId){
      const uid=legalId(userId),sid=legalId(salonId)
      return transaction(uid,sid,db=>repo.listOwnAcceptances(db,uid,sid))
    },
  })
}
