import {eligibilityArgs,eligibilitySQL} from './outboxEligibility.js'
import {renderAppointmentDraft} from './appointmentTemplates.js'

// Internal projection only. Never log the result or reuse it as a delivery decision.
export async function appointmentDraft(db,scope,outboxId){
  const args=eligibilityArgs(scope)
  if(typeof outboxId!=='string'||!/^[1-9][0-9]{0,18}$/.test(outboxId)||BigInt(outboxId)>9223372036854775807n||
    !args.every(Boolean)||!scope.database)throw Error('WA_DRAFT_SCOPE')
  const {rows:[r]}=await db.query(`WITH checked AS (`+eligibilitySQL+`)
    SELECT o.kind,o.language,s.name AS salon,s.timezone,a.starts_at AS "startsAt",e.name AS employee,
      ARRAY(SELECT ai.service_name FROM appointment_items ai
        WHERE ai.appointment_id=a.id AND ai.salon_id=a.salon_id AND ai.employee_id=a.employee_id
        ORDER BY ai.position) AS services
    FROM checked q JOIN whatsapp_outbox o ON q.id=o.id
    JOIN whatsapp_appointment_plans plan ON plan.salon_id=o.salon_id AND plan.binding_id=o.binding_id AND plan.enabled
    JOIN salons s ON s.id=o.salon_id
    JOIN appointments a ON a.id=o.appointment_id AND a.salon_id=s.id
    JOIN employees e ON e.id=a.employee_id AND e.salon_id=s.id
    WHERE current_database()=$5 AND q.reason IN ('ready','not_due')
      AND NOT EXISTS (SELECT 1 FROM whatsapp_inbound_opt_outs WHERE salon_id=s.id AND recipient_key IS NULL)`,
    [...args,outboxId,scope.database])
  return r?renderAppointmentDraft(r):null
}
