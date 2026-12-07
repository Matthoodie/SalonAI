import { createHash } from 'node:crypto'
import { inspectEnvelope } from './verification.js'

const fail = code => { throw Object.assign(new Error(code), { code }) }
const hash = value => createHash('sha256').update(value).digest('hex')
// Object-key order does not change event identity/content. Arrays retain provider order.
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']'
  if (value !== null && typeof value === 'object') return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}'
  return JSON.stringify(value)
}
export function inboxRecords(payload, config) {
  if (!config || [config.accountId, config.phoneId].some(id => typeof id !== 'string' || !/^[1-9][0-9]{4,24}$/.test(id))) fail('WHATSAPP_RESOURCE_DENIED')
  // Re-serialize to detach caller references and enforce the same upper size bound as HTTP.
  let encoded
  try { encoded = JSON.stringify(payload) } catch { fail('WHATSAPP_PAYLOAD_INVALID') }
  if (typeof encoded !== 'string' || Buffer.byteLength(encoded) > 128 * 1024) fail('WHATSAPP_PAYLOAD_INVALID')
  payload = JSON.parse(encoded)
  const report = inspectEnvelope(payload, config)
  if (!report.ok) fail(report.code)
  const unique = new Map()
  for (const entry of payload.entry) for (const change of entry.changes) {
    for (const [field, kind] of [['messages', 'message'], ['statuses', 'status']]) {
      for (const item of change.value[field] ?? []) {
        delete item.internal_1p_only_data // Provider-internal metadata is not application data.
        const identity = kind === 'message' ? [kind, item.id] : [kind, item.id, item.status, item.timestamp]
        const key = hash(JSON.stringify(identity))
        const content = canonical(item)
        const row = { key, hash: hash(content), kind, id: item.id, timestamp: item.timestamp, payload: content }
        if (unique.has(key) && unique.get(key).hash !== row.hash) fail('WHATSAPP_INBOX_CONFLICT')
        unique.set(key, row)
      }
    }
  }
  // Consistent lock order for overlapping batches avoids insert-order deadlocks.
  return [...unique.values()].sort((a, b) => a.key.localeCompare(b.key))
}

// Internal persistence API. Only the signed/validated HTTP path may call this in runtime.
export function createWhatsAppInbox({ pool }) {
  return async function persist(payload, config) {
    const records = inboxRecords(payload, config)
    let db, transaction = false
    try {
      db = await pool.connect()
      await db.query('BEGIN')
      transaction = true
      await db.query("SET LOCAL statement_timeout = '5000ms'")
      await db.query("SET LOCAL lock_timeout = '3000ms'")
      const bindings = await db.query(`SELECT id, salon_id FROM whatsapp_inbox_bindings
        WHERE account_id=$1 AND phone_id=$2 AND active=true FOR SHARE`, [config.accountId, config.phoneId])
      if (bindings.rows.length !== 1) fail('WHATSAPP_INBOX_BINDING_REQUIRED')
      const binding = bindings.rows[0]
      let inserted = 0
      for (const row of records) {
        const result = await db.query(`INSERT INTO whatsapp_inbox_events
          (binding_id,salon_id,event_key,content_sha256,kind,provider_id,provider_timestamp,payload)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)
          ON CONFLICT (binding_id,event_key) DO NOTHING RETURNING id`,
        [binding.id,binding.salon_id,row.key,row.hash,row.kind,row.id,row.timestamp,row.payload])
        if (result.rowCount === 1) inserted++
        else {
          const existing = await db.query('SELECT content_sha256 FROM whatsapp_inbox_events WHERE binding_id=$1 AND event_key=$2', [binding.id,row.key])
          if (existing.rows.length !== 1 || existing.rows[0].content_sha256 !== row.hash) fail('WHATSAPP_INBOX_CONFLICT')
        }
      }
      await db.query('COMMIT')
      transaction = false
      return { durable: true, inserted, duplicates: records.length - inserted }
    } catch (error) {
      if (transaction) await db.query('ROLLBACK').catch(() => {})
      const allowed = ['WHATSAPP_INBOX_CONFLICT', 'WHATSAPP_INBOX_BINDING_REQUIRED']
      fail(allowed.includes(error.code) ? error.code : 'WHATSAPP_INBOX_UNAVAILABLE')
    } finally { if (db) db.release() }
  }
}
