const visible=`r.status='approved' AND r.effective_at<=CURRENT_TIMESTAMP AND r.reviewed_at<=CURRENT_TIMESTAMP
 AND EXISTS(SELECT 1 FROM legal_document_releases p WHERE p.document_id=r.document_id AND p.version=r.version
 AND p.language<>r.language AND p.status='approved' AND p.effective_at=r.effective_at AND p.reviewed_at<=CURRENT_TIMESTAMP)`
export async function listCurrentReleases(db,language){
 return (await db.query(`SELECT DISTINCT ON(r.document_id) r.document_id,r.version,r.language,r.content_sha256,r.effective_at
 FROM legal_document_releases r WHERE r.language=$1 AND ${visible}
 ORDER BY r.document_id,r.effective_at DESC,r.created_at DESC,r.version DESC`,[language])).rows
}
export async function findReadableRelease(db,id,version,language){
 return (await db.query(`SELECT r.document_id,r.version,r.language,r.content_text,r.content_sha256,r.effective_at,
 r.version=(SELECT c.version FROM legal_document_releases c WHERE c.document_id=r.document_id AND c.language=r.language
 AND c.status='approved' AND c.effective_at<=CURRENT_TIMESTAMP AND c.reviewed_at<=CURRENT_TIMESTAMP
 AND EXISTS(SELECT 1 FROM legal_document_releases p WHERE p.document_id=c.document_id AND p.version=c.version
 AND p.language<>c.language AND p.status='approved' AND p.effective_at=c.effective_at AND p.reviewed_at<=CURRENT_TIMESTAMP)
 ORDER BY c.effective_at DESC,c.created_at DESC,c.version DESC LIMIT 1) AS is_current
 FROM legal_document_releases r WHERE r.document_id=$1 AND r.version=$2 AND r.language=$3 AND ${visible}`,[id,version,language])).rows[0]??null
}
