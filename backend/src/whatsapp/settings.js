import { Router } from 'express'
import { requireSalonRole } from '../middleware/roleMiddleware.js'

const flags = ['confirmation','change','cancellation','reminder']
const id = value => /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value)<=9223372036854775807n
export function validPreferences(body) {
  return Boolean(body && typeof body==='object' && !Array.isArray(body)
    && Object.keys(body).length===6 && flags.every(k=>Object.hasOwn(body,k)&&typeof body[k]==='boolean')
    && Number.isInteger(body.version) && body.version>=0 && body.version<2147483647
    && Number.isInteger(body.reminder_minutes) && body.reminder_minutes>=1 && body.reminder_minutes<=10080)
}

export async function readSettings(db,salon,env=process.env) {
  const {rows:[row]} = await db.query(`
    SELECT s.id::text AS salon_id,
      EXISTS(SELECT 1 FROM whatsapp_inbox_bindings WHERE salon_id=s.id AND active
        AND account_id=$2 AND phone_id=$3) AS binding_matches,
      COALESCE(p.enabled,false) AS planning_enabled, COALESCE(d.enabled,false) AS policy_enabled,
      d.max_24h, d.budget_30d_micros::text,
      (SELECT count(*)::int FROM wa_dispatch_attempts WHERE salon_id=s.id
          AND reserved_at>statement_timestamp()-interval '24 hours') AS used_24h,
      (SELECT COALESCE(sum(reserve_micros),0)::text FROM wa_dispatch_attempts
          WHERE salon_id=s.id AND reserved_at>statement_timestamp()-interval '720 hours') AS reserved_30d_micros,
      (SELECT json_agg(h ORDER BY h.reserved_at DESC) FROM (
        SELECT a.reserved_at,a.outcome,o.kind,o.language
        FROM wa_dispatch_outcomes a JOIN whatsapp_outbox o ON o.id=a.outbox_id AND o.salon_id=a.salon_id
        WHERE a.salon_id=s.id ORDER BY a.reserved_at DESC,a.outbox_id DESC LIMIT 20
      ) h) AS history,
      COALESCE(f.version,0) AS version,COALESCE(f.reminder_minutes,p.reminder_minutes,1440) AS reminder_minutes,
      COALESCE(f.confirmation,p.enabled,false) AS confirmation,COALESCE(f.change,p.enabled,false) AS change,
      COALESCE(f.cancellation,p.enabled,false) AS cancellation,COALESCE(f.reminder,p.enabled,false) AS reminder
    FROM salons s LEFT JOIN wa_notification_preferences f ON f.salon_id=s.id
      LEFT JOIN whatsapp_appointment_plans p ON p.salon_id=s.id
      LEFT JOIN wa_dispatch_policy d ON d.salon_id=s.id
    WHERE s.id=$1 AND s.active
  `,[salon,env.WHATSAPP_MESSAGING_ACCOUNT_ID||null,env.WHATSAPP_PHONE_NUMBER_ID||null])
  if(!row) throw Error('WA_SETTINGS_UNAVAILABLE')
  const {version,reminder_minutes,confirmation,change,cancellation,reminder,history,...rest}=row
  return {...rest,history:history??[],receiving_configured:row.binding_matches&&env.WHATSAPP_WEBHOOK_MODE==='receive-only',
    preferences:{version,reminder_minutes,confirmation,change,cancellation,reminder}}
}

export async function saveSettings(pool,salon,actor,b) {
  if(!validPreferences(b)||!id(salon)||!id(actor)) throw Error('WA_SETTINGS_INPUT')
  const db=await pool.connect()
  try {
    await db.query('BEGIN')
    await db.query("SET LOCAL lock_timeout='3s'")
    if(!(await db.query('SELECT id FROM salons WHERE id=$1 AND active FOR NO KEY UPDATE',[salon])).rowCount)
      throw Error('WA_SETTINGS_UNAVAILABLE')
    await db.query('SELECT salon_id FROM whatsapp_appointment_plans WHERE salon_id=$1 FOR UPDATE',[salon])
    const old=await readSettings(db,salon)
    if(old.preferences.version!==b.version) throw Error('WA_SETTINGS_STALE')
    await db.query(`INSERT INTO wa_notification_preferences
      (salon_id,confirmation,change,cancellation,reminder,reminder_minutes,updated_by,version)
      VALUES($1,$2,$3,$4,$5,$6,$7,1)
      ON CONFLICT(salon_id) DO UPDATE SET confirmation=$2,change=$3,cancellation=$4,reminder=$5,
        reminder_minutes=$6,updated_by=$7,updated_at=clock_timestamp(),version=wa_notification_preferences.version+1`,
      [salon,...flags.map(k=>b[k]),b.reminder_minutes,actor])
    const stop=flags.filter(k=>!b[k]||(k==='reminder'&&old.preferences.reminder_minutes!==b.reminder_minutes))
    await db.query(`UPDATE whatsapp_outbox o SET state='cancelled',cancel_reason='manual',cancelled_at=clock_timestamp()
      WHERE salon_id=$1 AND state='queued' AND kind=ANY($2::text[])
        AND NOT EXISTS(SELECT 1 FROM wa_dispatch_attempts WHERE outbox_id=o.id)`,[salon,stop])
    const result=await readSettings(db,salon)
    await db.query('COMMIT')
    return result
  } catch(error) {
    await db.query('ROLLBACK').catch(()=>{})
    throw error
  } finally { db.release() }
}

export function createSettingsRouter(pool) {
  const router=Router()
  router.use((req,res,next)=>{
    res.set('Cache-Control','private, no-store')
    const m=req.currentMembership, user=String(req.currentUser?.id), salon=String(req.currentSalon?.id)
    if(!id(user))return res.sendStatus(401)
    if(!id(salon)||req.currentSalon.active!==true||m?.active!==true||
       String(m.salonId)!==salon||String(m.userId)!==user)return res.sendStatus(403)
    if(Object.keys(req.query).length)return res.sendStatus(400)
    res.locals.scope={user,salon}
    next()
  })
  async function handle(req,res) {
    const {user,salon}=res.locals.scope
    const write=req.method==='PUT'
    if(write&&(!req.is('application/json')||!validPreferences(req.body)))return res.sendStatus(400)
    try {
      const data=write?await saveSettings(pool,salon,user,req.body):await readSettings(pool,salon)
      return res.json({data:{...data,can_edit:req.currentMembership.role==='owner'}})
    } catch(e) {
      if(e.message==='WA_SETTINGS_STALE')return res.status(409).json({error:{code:'WA_SETTINGS_STALE'}})
      return res.status(503).json({error:{code:'WA_SETTINGS_UNAVAILABLE'}})
    }
  }
  router.get('/',requireSalonRole('owner','admin'),handle)
  router.put('/',requireSalonRole('owner'),handle)
  return router
}
