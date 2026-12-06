import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

export function equalToken(candidate, expected) {
  if (typeof candidate !== 'string' || typeof expected !== 'string') return false
  if (candidate.length > 128) return false
  const digest = value => createHash('sha256').update(value, 'utf8').digest()
  return timingSafeEqual(digest(candidate), digest(expected))
}

export function verifySignature(body, signature, appSecret) {
  if (!Buffer.isBuffer(body) || typeof signature !== 'string' ||
      !/^sha256=[a-fA-F0-9]{64}$/.test(signature) || typeof appSecret !== 'string') return false
  const expected = createHmac('sha256', appSecret).update(body).digest()
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'))
}

// Validate the WHOLE batch before returning. Nothing is persisted or processed here.
export function inspectEnvelope(payload, { accountId, phoneId }) {
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  const list = value => Array.isArray(value) && value.length > 0 && value.length <= 100
  const text = value => typeof value === 'string' && value.length > 0 && value.length <= 512
  const reject = code => ({ ok: false, code })
  if (!object(payload) || payload.object !== 'whatsapp_business_account' || !list(payload.entry)) return reject('WHATSAPP_PAYLOAD_INVALID')
  let messages = 0, statuses = 0, changes = 0
  for (const entry of payload.entry) {
    if (!object(entry) || !list(entry.changes)) return reject('WHATSAPP_PAYLOAD_INVALID')
    if (entry.id !== accountId) return reject('WHATSAPP_RESOURCE_DENIED')
    for (const change of entry.changes) {
      if (++changes > 100) return reject('WHATSAPP_PAYLOAD_INVALID')
      if (!object(change) || change.field !== 'messages' || !object(change.value)) return reject('WHATSAPP_PAYLOAD_INVALID')
      const value = change.value
      if (value.messaging_product !== 'whatsapp' || !object(value.metadata)) return reject('WHATSAPP_PAYLOAD_INVALID')
      if (value.metadata.phone_number_id !== phoneId) return reject('WHATSAPP_RESOURCE_DENIED')
      if (value.messages === undefined && value.statuses === undefined) return reject('WHATSAPP_PAYLOAD_INVALID')
      for (const key of ['messages', 'statuses']) {
        if (value[key] === undefined) continue
        if (!list(value[key])) return reject('WHATSAPP_PAYLOAD_INVALID')
        for (const item of value[key]) {
          if (!object(item) || !text(item.id) || !/^[0-9]{1,16}$/.test(item.timestamp ?? '') || typeof item.timestamp !== 'string') return reject('WHATSAPP_PAYLOAD_INVALID')
          if (key === 'messages') {
            if (!text(item.from) || !text(item.type)) return reject('WHATSAPP_PAYLOAD_INVALID')
            if (item.type === 'text' && (!object(item.text) || typeof item.text.body !== 'string' || item.text.body.length > 16384)) return reject('WHATSAPP_PAYLOAD_INVALID')
            messages++
          } else {
            if (!text(item.recipient_id) || !['sent', 'delivered', 'read', 'failed', 'deleted'].includes(item.status)) return reject('WHATSAPP_PAYLOAD_INVALID')
            statuses++
          }
          if (messages + statuses > 100) return reject('WHATSAPP_PAYLOAD_INVALID')
        }
      }
    }
  }
  return { ok: true, messages, statuses }
}
