const fail = code => { throw Object.assign(new Error(code), { code }) }
const id = value => typeof value === 'string' && /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n

export function inspectionOptions(args, env = {}) {
  if (![6, 8].includes(args.length)) fail('WA_INSPECT_ARGUMENTS')
  const [mode, databaseFlag, database, salonFlag, salonId, check, limitFlag, limitValue] = args
  if (!['--dev', '--test', '--staging'].includes(mode) || databaseFlag !== '--database' || salonFlag !== '--salon' || check !== '--check' || !id(salonId)) fail('WA_INSPECT_ARGUMENTS')
  const limit = args.length === 6 ? 5 : Number(limitValue)
  if (args.length === 8 && (limitFlag !== '--limit' || !/^[1-9][0-9]?$/.test(limitValue) || limit > 20)) fail('WA_INSPECT_ARGUMENTS')
  let url
  try { url = new URL(env.DATABASE_URL) } catch { fail('WA_INSPECT_DATABASE_URL') }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.hash) fail('WA_INSPECT_DATABASE_URL')
  let actual
  try { actual = decodeURIComponent(url.pathname.slice(1)) } catch { fail('WA_INSPECT_DATABASE_URL') }
  if (actual !== database) fail('WA_INSPECT_DATABASE_NAME')
  if (mode === '--staging') {
    if (env.APP_ENV !== 'staging' || database !== 'zrihtan_staging') fail('WA_INSPECT_ENVIRONMENT')
  } else {
    if (env.APP_ENV === 'staging' || env.APP_ENV === 'production' || env.RENDER === 'true' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.search) fail('WA_INSPECT_ENVIRONMENT')
    if (mode === '--dev' && database !== 'salonai_dev') fail('WA_INSPECT_DATABASE_NAME')
    if (mode === '--test' && !(database === 'salonai_regression' || /(^|[_-])test([_-]|$)/i.test(database))) fail('WA_INSPECT_DATABASE_NAME')
  }
  const resourceId = value => typeof value === 'string' && /^[1-9][0-9]{4,24}$/.test(value) ? value : null
  return { database, salonId, limit, accountId: resourceId(env.WHATSAPP_MESSAGING_ACCOUNT_ID), phoneId: resourceId(env.WHATSAPP_PHONE_NUMBER_ID) }
}

// Every query runs inside one read-only, repeatable-read snapshot.
// The caller owns the connection. No payload, provider ID, phone or secret is selected.
export async function inspectInbox(db, options) {
  let transaction = false
  try {
    await db.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    transaction = true
    await db.query("SET LOCAL statement_timeout = '5000ms'")
    await db.query("SET LOCAL lock_timeout = '1000ms'")
    const identity = await db.query('SELECT current_database() AS database_name')
    if (identity.rows[0]?.database_name !== options.database) fail('WA_INSPECT_DATABASE_NAME')
    const salon = await db.query('SELECT id::text AS salon_id FROM salons WHERE id = $1', [options.salonId])
    if (salon.rows.length !== 1) fail('WA_INSPECT_SALON_NOT_FOUND')
    const bindings = await db.query(`SELECT id::text AS binding_id, salon_id::text AS salon_id, active,
      account_id = $2 AS account_matches_configuration,
      phone_id = $3 AS phone_matches_configuration
      FROM whatsapp_inbox_bindings WHERE salon_id = $1 ORDER BY id LIMIT 21`,
      [options.salonId, options.accountId, options.phoneId])
    const counts = await db.query(`SELECT count(*)::text AS total_events,
      count(*) FILTER (WHERE kind = 'message')::text AS message_events,
      count(*) FILTER (WHERE kind = 'status')::text AS status_events,
      count(*) FILTER (WHERE state = 'pending')::text AS pending_events,
      count(*) FILTER (WHERE received_at >= now() - interval '30 minutes')::text AS events_last_30_minutes,
      min(received_at) FILTER (WHERE state = 'pending') AS oldest_pending_at
      FROM whatsapp_inbox_events WHERE salon_id = $1`, [options.salonId])
    const recent = await db.query(`SELECT id::text AS event_id, salon_id::text AS salon_id,
      kind, state, received_at FROM whatsapp_inbox_events WHERE salon_id = $1
      ORDER BY received_at DESC, id DESC LIMIT $2`, [options.salonId, options.limit])
    await db.query('ROLLBACK')
    transaction = false
    return {
      ok: true, database_name: options.database, salon_id: options.salonId,
      resource_configuration_complete: Boolean(options.accountId && options.phoneId),
      bindings: bindings.rows.slice(0, 20).map(({binding_id, salon_id, active, account_matches_configuration, phone_matches_configuration}) => ({binding_id, salon_id, active, account_matches_configuration, phone_matches_configuration})),
      bindings_truncated: bindings.rows.length > 20,
      counts: counts.rows[0],
      recent_events: recent.rows.map(({event_id, salon_id, kind, state, received_at}) => ({event_id, salon_id, kind, state, received_at})),
      writes_performed: false, messages_sent: 0, processing_performed: false,
    }
  } finally {
    if (transaction) await db.query('ROLLBACK').catch(() => {})
  }
}

const publicErrors = new Set(['WA_INSPECT_ARGUMENTS', 'WA_INSPECT_DATABASE_URL', 'WA_INSPECT_DATABASE_NAME', 'WA_INSPECT_ENVIRONMENT', 'WA_INSPECT_SALON_NOT_FOUND'])
export async function runInboxInspection(args, env, createClient) {
  let db
  try {
    const options = inspectionOptions(args, env)
    db = await createClient()
    await db.connect()
    const report = await inspectInbox(db, options)
    return { exitCode: 0, report }
  } catch (error) {
    return { exitCode: 1, report: { ok: false, error: publicErrors.has(error?.code) ? error.code : 'WA_INSPECT_FAILED', writes_performed: false, messages_sent: 0, processing_performed: false } }
  } finally {
    if (db) await db.end().catch(() => {})
  }
}
