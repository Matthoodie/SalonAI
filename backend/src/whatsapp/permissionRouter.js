import {Router} from 'express'
import {requireSalonRole} from '../middleware/roleMiddleware.js'
import {createContactPermissions} from './contactPermissions.js'

const purposes = ['appointment_updates','reminders']
const isId = x => typeof x === 'string' && /^[1-9]\d{0,18}$/.test(x) && BigInt(x)<=9223372036854775807n
const statuses = new Map([
  ['WA_PERMISSION_SCOPE',400],['WA_PERMISSION_INPUT',400],['WA_PERMISSION_CLIENT',404],
  ['WA_PERMISSION_STALE',409],['WA_PERMISSION_CONFLICT',409],['WA_PERMISSION_OPTED_OUT',409],
  ['WA_PERMISSION_UNAVAILABLE',409],['WA_PERMISSION_FORBIDDEN',403]
])
function reject(res,status,code) {
  return res.status(status).json({error:{code}})
}

// One statement gives the two purposes and the recent history the same snapshot.
export async function permissionSummary(pool,salonId,clientId,allowRenewal=false) {
  const result = await pool.query(`
    SELECT c.active, wa_recipient_key(c.salon_id,c.phone_normalized) IS NOT NULL AS has_phone,
      COALESCE(v.revision,1)::text AS revision,
      wa_stop_scope(c.salon_id,c.phone_normalized) AS stop_scope,
      (SELECT jsonb_agg(x ORDER BY x.seq DESC) FROM (
        SELECT DISTINCT ON (e.purpose) e.id AS seq,e.id::text AS event_id,e.purpose,
          e.decision,e.language,e.recorded_at,e.renewal_scope
        FROM whatsapp_permission_events e
        WHERE e.salon_id=c.salon_id AND e.client_id=c.id AND e.revision=COALESCE(v.revision,1)
        ORDER BY e.purpose,e.id DESC
      ) x) AS latest,
      (SELECT jsonb_agg(x ORDER BY x.seq DESC) FROM (
        SELECT e.id AS seq,e.id::text AS event_id,e.revision::text,e.purpose,e.decision,
          e.language,e.recorded_at,e.source,a.actor_role,e.renewal_scope IS NOT NULL AS renewed
        FROM whatsapp_permission_events e LEFT JOIN whatsapp_permission_audit a ON a.event_id=e.id
        WHERE e.salon_id=c.salon_id AND e.client_id=c.id ORDER BY e.id DESC LIMIT 21
      ) x) AS recent
    FROM clients c LEFT JOIN whatsapp_contact_versions v ON v.client_id=c.id AND v.salon_id=c.salon_id
    WHERE c.salon_id=$1 AND c.id=$2
  `,[salonId,clientId])
  const row = result.rows[0]
  if (!row) return null
  return {
    ...(allowRenewal && row.stop_scope ? {renewal_scope:row.stop_scope}:{}),
    client_id:clientId, revision:row.revision, active:row.active, has_phone:row.has_phone,
    blocked_by_opt_out:row.stop_scope!=null,
    permissions:purposes.map(purpose=>{
      const last = row.latest?.find(x=>x.purpose===purpose)
      const blocked=row.stop_scope!=null && last?.renewal_scope!==row.stop_scope
      return {purpose,blocked_by_opt_out:blocked,event_id:last?.event_id??null,decision:last?.decision??'unknown',
        language:last?.language??null,recorded_at:last?.recorded_at??null,
        permission_granted:row.active && row.has_phone && !blocked && last?.decision==='granted'}
    }),
    history:(row.recent??[]).slice(0,20).map(({seq,...entry})=>entry),
    history_truncated:(row.recent??[]).length>20
  }
}

export function createPermissionRouter(pool, env=process.env) {
  const router = Router({mergeParams:true})
  const permissions = createContactPermissions(pool)
  const enabled = () => ['development','dev','test','staging'].includes(env.APP_ENV)
    && env.WHATSAPP_PERMISSION_WRITES==='manual'
  // The new operation is restricted to the isolated local TEST harness.
  const allowRenewal=req=>enabled() && env.APP_ENV==='test' && env.RENDER!=='true'
    && env.WHATSAPP_RENEWAL_MODE==='synthetic' && req.currentMembership.role==='owner'
  router.use((req,res,next)=>{
    res.set('Cache-Control','private, no-store')
    const m=req.currentMembership
    const user=String(req.currentUser?.id), salon=String(req.currentSalon?.id)
    if (!isId(user)) return reject(res,401,'AUTH_REQUIRED')
    if (!isId(salon)||m?.active!==true||req.currentSalon.active!==true||
        String(m.userId)!==user||String(m.salonId)!==salon) return reject(res,403,'WA_PERMISSION_FORBIDDEN')
    if (!isId(req.params.id)||Object.keys(req.query).length) return reject(res,400,'WA_PERMISSION_SCOPE')
    res.locals.waScope={salonId:salon,clientId:req.params.id}
    next()
  },requireSalonRole('owner','admin'))

  router.get('/',async(req,res)=>{
    try {
      const {salonId,clientId}=res.locals.waScope
      const summary=await permissionSummary(pool,salonId,clientId,allowRenewal(req))
      if (!summary) return reject(res,404,'WA_PERMISSION_CLIENT')
      return res.json({data:{...summary,writes_enabled:enabled()}})
    } catch { return reject(res,503,'WA_PERMISSION_DB') }
  })

  function handler(renewing) {
    return async(req,res)=>{
    if(renewing && !allowRenewal(req))return reject(res,403,'WA_PERMISSION_FORBIDDEN')
    if (!enabled()) return reject(res,403,'WA_PERMISSION_WRITES_DISABLED')
    if (!req.is('application/json')) return reject(res,415,'WA_PERMISSION_JSON_REQUIRED')
    const b=req.body
    const keys=['purpose','decision','language','evidence_ref','request_id','expected_revision','expected_event']
    if(renewing)keys.push('renewal_scope','confirmed_new_form')
    if(renewing && (b?.confirmed_new_form!==true || b?.decision!=='granted'))return reject(res,400,'WA_PERMISSION_INPUT')
    if (!b||Array.isArray(b)||Object.keys(b).length!==keys.length||keys.some(k=>!Object.hasOwn(b,k))
      ||b.evidence_ref===b.request_id) return reject(res,400,'WA_PERMISSION_INPUT')
    try {
      const operation=renewing?permissions.renew:permissions.recordAudited
      const data=await operation({
        ...res.locals.waScope,purpose:b.purpose,decision:b.decision,language:b.language,
        source:'signed_form',evidenceRef:b.evidence_ref,requestId:b.request_id,
        expectedRevision:b.expected_revision,expectedEvent:b.expected_event
      },{id:String(req.currentUser.id),role:req.currentMembership.role},b.renewal_scope)
      return res.status(data.duplicate?200:201).json({data})
    } catch (error) {
      const status=statuses.get(error?.code)
      return reject(res,status??503,status?error.code:'WA_PERMISSION_DB')
    }
    }
  }
  router.post('/',handler(false))
  router.post('/renew',handler(true))
  return router
}
