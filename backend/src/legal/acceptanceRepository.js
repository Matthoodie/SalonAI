// Internal repository; caller owns a single connected transaction. No default pool.
export async function lockAcceptanceOwner(db,userId,salonId) {
  const user=(await db.query('SELECT active FROM users WHERE id=$1 FOR UPDATE',[userId])).rows[0]
  if(user?.active!==true)return false
  const salon=(await db.query('SELECT active FROM salons WHERE id=$1 FOR SHARE',[salonId])).rows[0]
  if(salon?.active!==true)return false
  const membership=(await db.query('SELECT active,role FROM salon_memberships WHERE user_id=$1 AND salon_id=$2 FOR SHARE',[userId,salonId])).rows[0]
  return membership?.active===true && membership.role==='owner'
}
const columns='id,actor_user_id,salon_id,request_id,document_id,version,language,content_sha256,actor_role,method,accepted_at'
export async function findAcceptanceRequest(db,userId,salonId,requestId) {
  return (await db.query(`SELECT ${columns} FROM legal_acceptance_receipts WHERE actor_user_id=$1 AND salon_id=$2 AND request_id=$3`,[userId,salonId,requestId])).rows[0]??null
}
export async function findAcceptedVersion(db,userId,salonId,doc) {
  return (await db.query(`SELECT ${columns} FROM legal_acceptance_receipts WHERE actor_user_id=$1 AND salon_id=$2 AND document_id=$3 AND version=$4`,[userId,salonId,doc.document_id,doc.version])).rows[0]??null
}
export async function findEffectiveRelease(db,doc) {
  return (await db.query(`SELECT r.content_sha256 FROM legal_document_releases r
    JOIN legal_document_releases other ON other.document_id=r.document_id AND other.version=r.version AND other.language<>r.language
    WHERE r.document_id=$1 AND r.version=$2 AND r.language=$3 AND r.status='approved' AND other.status='approved'
      AND r.effective_at<=clock_timestamp() AND other.effective_at<=clock_timestamp() AND r.effective_at=other.effective_at`,[doc.document_id,doc.version,doc.language])).rows[0]??null
}
export async function insertAcceptance(db,userId,salonId,doc,hash) {
  return (await db.query(`INSERT INTO legal_acceptance_receipts
    (actor_user_id,salon_id,request_id,document_id,version,language,content_sha256,actor_role,method)
    VALUES($1,$2,$3,$4,$5,$6,$7,'owner','explicit_checkbox') RETURNING ${columns}`,
    [userId,salonId,doc.request_id,doc.document_id,doc.version,doc.language,hash])).rows[0]
}
export async function listOwnAcceptances(db,userId,salonId) {
  return (await db.query(`SELECT ${columns} FROM legal_acceptance_receipts WHERE actor_user_id=$1 AND salon_id=$2 ORDER BY id DESC LIMIT 100`,[userId,salonId])).rows
}
