import { createWhatsAppInbox } from './inboxRepository.js'
export async function persistWhatsAppEnvelope(payload, config) {
  const { default: pool } = await import('../database/pool.js')
  return createWhatsAppInbox({ pool })(payload, config)
}
