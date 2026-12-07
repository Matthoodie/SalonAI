export const WEBHOOK_PATH = '/api/webhooks/whatsapp'

export function inspectWhatsAppConfiguration(env = {}) {
  const mode = env.WHATSAPP_WEBHOOK_MODE ?? 'disabled'
  const errors = []
  if (!['disabled', 'verify-only', 'receive-only'].includes(mode)) errors.push('WHATSAPP_MODE_INVALID')
  const active = ['verify-only', 'receive-only'].includes(mode)
  if (active) {
    if (!['development', 'test', 'staging'].includes(env.APP_ENV)) errors.push('WHATSAPP_ENVIRONMENT_DENIED')
    if (typeof env.WHATSAPP_APP_SECRET !== 'string' || !/^[a-fA-F0-9]{32}$/.test(env.WHATSAPP_APP_SECRET ?? '')) errors.push('WHATSAPP_APP_SECRET_INVALID')
    if (typeof env.WHATSAPP_VERIFY_TOKEN !== 'string' || !/^[A-Za-z0-9_-]{32,128}$/.test(env.WHATSAPP_VERIFY_TOKEN ?? '')) errors.push('WHATSAPP_VERIFY_TOKEN_INVALID')
    if (typeof env.WHATSAPP_MESSAGING_ACCOUNT_ID !== 'string' || !/^[1-9][0-9]{4,24}$/.test(env.WHATSAPP_MESSAGING_ACCOUNT_ID ?? '')) errors.push('WHATSAPP_ACCOUNT_ID_INVALID')
    if (typeof env.WHATSAPP_PHONE_NUMBER_ID !== 'string' || !/^[1-9][0-9]{4,24}$/.test(env.WHATSAPP_PHONE_NUMBER_ID ?? '')) errors.push('WHATSAPP_PHONE_ID_INVALID')
  }
  return {
    ok: errors.length === 0, errors,
    summary: {
      mode: ['disabled', 'verify-only', 'receive-only'].includes(mode) ? mode : 'invalid',
      webhook_path: WEBHOOK_PATH,
      verification_enabled: active && errors.length === 0,
      durable_receiving_enabled: mode === 'receive-only' && errors.length === 0, sending_enabled: false,
      network_requests: 0, database_writes: 0,
    },
  }
}

export function readWhatsAppConfiguration(env = {}) {
  const report = inspectWhatsAppConfiguration(env)
  if (!report.ok) throw new Error('WHATSAPP_CONFIGURATION_INVALID')
  return Object.freeze({
    mode: report.summary.mode,
    ...(report.summary.verification_enabled ? {
      appSecret: env.WHATSAPP_APP_SECRET,
      verifyToken: env.WHATSAPP_VERIFY_TOKEN,
      accountId: env.WHATSAPP_MESSAGING_ACCOUNT_ID,
      phoneId: env.WHATSAPP_PHONE_NUMBER_ID,
    } : {}),
  })
}
