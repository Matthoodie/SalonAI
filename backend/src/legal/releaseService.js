import {contentHash,releaseError,validateReleaseIdentity,parseReviewedBundle} from './releaseValidation.js'
import * as repo from './releaseRepository.js'
const iso=v=>new Date(v).toISOString()
export function createReleaseReader({db,status}){
 return {
  async documents(language){
   const fallback=status(language)
   const releases=await repo.listCurrentReleases(db,language)
   const byId=new Map(releases.map(r=>[r.document_id,r]))
   return {...fallback,documents:fallback.documents.map(d=>{
    const r=byId.get(d.id);return r?{id:d.id,version:r.version,status:'approved',available:true,effective_at:iso(r.effective_at),content_sha256:r.content_sha256}:d
   })}
  },
  async read(id,version,language){
   validateReleaseIdentity(id,version,language)
   const r=await repo.findReadableRelease(db,id,version,language)
   if(!r)throw releaseError('LEGAL_RELEASE_NOT_FOUND',404)
   if(contentHash(r.content_text)!==r.content_sha256)throw releaseError('LEGAL_RELEASE_INTEGRITY_FAILED',503)
   return {id:r.document_id,version:r.version,language:r.language,status:'approved',content_format:'plain_text',content_text:r.content_text,
    content_sha256:r.content_sha256,effective_at:iso(r.effective_at),is_current:r.is_current,acceptance_enabled:false}
  }
 }
}
// Explicit operator publication only. No HTTP write endpoint and no automatic publication on startup.
export async function publishReviewedBundle(pool,source,expectedDigest){
 const {bundle:b,digest}=parseReviewedBundle(source)
 if(digest!==expectedDigest)throw releaseError('LEGAL_BUNDLE_CONFIRMATION_REQUIRED')
 const db=await pool.connect()
 try{
  await db.query('BEGIN')
  await db.query("SELECT pg_advisory_xact_lock(1796428800,1)")
  const now=(await db.query('SELECT CURRENT_TIMESTAMP AS now')).rows[0].now
  if(Date.parse(b.approval.reviewed_at)>new Date(now).getTime())throw releaseError('LEGAL_REVIEW_IN_FUTURE')
  const old=await db.query('SELECT bundle_sha256 FROM legal_release_publications WHERE bundle_sha256=$1',[digest])
  if(old.rowCount){await db.query('COMMIT');return {replayed:true,inserted_count:0,bundle_sha256:digest}}
  // Refuse existing versions, timestamp collisions and backdated/new lower versions.
  for(const d of b.documents){
   const rows=(await db.query('SELECT version,effective_at FROM legal_document_releases WHERE document_id=$1 AND language=$2',[d.id,d.language])).rows
   const tuple=v=>v.split('.').map(BigInt).concat([0n]).slice(0,3)
   const newer=(a,z)=>{a=tuple(a);z=tuple(z);for(let i=0;i<3;i++){if(a[i]>z[i])return true;if(a[i]<z[i])return false}return false}
   if(rows.some(r=>!newer(d.version,r.version)||Date.parse(d.effective_at)<=new Date(r.effective_at).getTime()))throw releaseError('LEGAL_PUBLICATION_CONFLICT',409)
  }
  for(const d of b.documents)await db.query(`INSERT INTO legal_document_releases
   (document_id,version,language,content_text,content_sha256,status,reviewed_at,effective_at)
   VALUES($1,$2,$3,$4,$5,'approved',$6,$7)`,[d.id,d.version,d.language,d.content_text,d.content_sha256,b.approval.reviewed_at,d.effective_at])
  const summary=b.documents.map(({id,version,language,content_sha256})=>({id,version,language,content_sha256}))
  await db.query('INSERT INTO legal_release_publications(bundle_sha256,review_reference,provider_name,release_summary) VALUES($1,$2,$3,$4::jsonb)',[digest,b.approval.review_reference,b.provider.registered_name,JSON.stringify(summary)])
  await db.query('COMMIT');return {replayed:false,inserted_count:b.documents.length,bundle_sha256:digest}
 }catch(e){try{await db.query('ROLLBACK')}catch{};throw e}finally{db.release()}
}
