import express from 'express'
import { persistWhatsAppEnvelope } from './inboxRuntime.js'
import { TextDecoder } from 'node:util'
import { readWhatsAppConfiguration, WEBHOOK_PATH } from './configuration.js'
import { equalToken, verifySignature, inspectEnvelope } from './verification.js'

// Exact-path middleware: must precede JSON parsing and the staging Clerk gate.
// Success is acknowledged only after durable transaction commit.
export function createWhatsAppWebhook({ env = process.env, persist = persistWhatsAppEnvelope } = {}) {
  const config = readWhatsAppConfiguration(env)
  const parseRaw = express.raw({ type: () => true, limit: 128 * 1024, inflate: false })
  const deny = (res, status, code) => res.status(status).json({ error: { code } })
  return function whatsappWebhook(req, res, next) {
    if (req.url.split('?')[0] !== WEBHOOK_PATH) return next()
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (config.mode === 'disabled') return deny(res, 404, 'WHATSAPP_DISABLED')
    if (req.method === 'GET') {
      // Temporary staging diagnostics: no tokens, URLs or payload values.
      if (env.APP_ENV === 'staging') {
        const diagnosticQuery = new URLSearchParams(
          req.url.includes('?') ? req.url.slice(req.url.indexOf('?') + 1) : ''
        )
        const expectedKeys = ['hub.mode', 'hub.verify_token', 'hub.challenge']
        const diagnosticChallenge = diagnosticQuery.get('hub.challenge') ?? ''
        const diagnosticReport = {
          event: 'WHATSAPP_VERIFY_DIAGNOSTIC',
          time: new Date().toISOString(),
          query_too_long: req.url.length > 4096,
          expected_parameters_once: expectedKeys.every(
            key => diagnosticQuery.getAll(key).length === 1
          ),
          unexpected_parameter_count: [...diagnosticQuery.keys()].filter(
            key => !expectedKeys.includes(key)
          ).length,
          mode_is_subscribe: diagnosticQuery.get('hub.mode') === 'subscribe',
          token_matches: equalToken(
            diagnosticQuery.get('hub.verify_token') ?? '', config.verifyToken
          ),
          challenge_length: diagnosticChallenge.length,
          challenge_is_digits: /^[0-9]{1,128}$/.test(diagnosticChallenge),
          challenge_is_signed_integer: /^-?[0-9]{1,128}$/.test(diagnosticChallenge)
        }
        res.once('finish', () => {
          console.info(JSON.stringify({
            ...diagnosticReport, status: res.statusCode
          }))
        })
      }

      if (req.url.length > 4096) return deny(res, 400, 'WHATSAPP_QUERY_INVALID')
      const query = new URLSearchParams(req.url.slice(req.url.indexOf('?') + 1))
      const keys = ['hub.mode', 'hub.verify_token', 'hub.challenge']
      if ([...query.keys()].some(key => !keys.includes(key)) || keys.some(key => query.getAll(key).length !== 1)) return deny(res, 400, 'WHATSAPP_QUERY_INVALID')
      if (query.get('hub.mode') !== 'subscribe' || !equalToken(query.get('hub.verify_token'), config.verifyToken)) return deny(res, 403, 'WHATSAPP_VERIFICATION_DENIED')
      const challenge = query.get('hub.challenge')
      if (!/^[0-9]{1,128}$/.test(challenge)) return deny(res, 400, 'WHATSAPP_QUERY_INVALID')
      return res.status(200).type('text/plain').send(challenge)
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST')
      return deny(res, 405, 'WHATSAPP_METHOD_DENIED')
    }
    if (req.url.includes('?')) return deny(res, 400, 'WHATSAPP_QUERY_INVALID')
    if (!/^application\/json(?:\s*;\s*charset=utf-8)?\s*$/i.test(req.headers['content-type'] ?? '') ||
        (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity')) return deny(res, 415, 'WHATSAPP_MEDIA_TYPE_INVALID')
    let signatureCount = 0
    for (let i = 0; i < req.rawHeaders.length; i += 2) if (req.rawHeaders[i].toLowerCase() === 'x-hub-signature-256') signatureCount++
    const signature = req.headers['x-hub-signature-256']
    if (signatureCount !== 1 || typeof signature !== 'string' || !/^sha256=[a-fA-F0-9]{64}$/.test(signature)) return deny(res, 401, 'WHATSAPP_SIGNATURE_INVALID')
    parseRaw(req, res, async error => {
      if (error) return deny(res, error.type === 'entity.too.large' ? 413 : 400, 'WHATSAPP_BODY_REJECTED')
      if (!verifySignature(req.body, signature, config.appSecret)) return deny(res, 401, 'WHATSAPP_SIGNATURE_INVALID')
      let payload
      try { payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(req.body)) }
      catch { return deny(res, 400, 'WHATSAPP_PAYLOAD_INVALID') }
      const report = inspectEnvelope(payload, config)
      if (!report.ok) return deny(res, report.code === 'WHATSAPP_RESOURCE_DENIED' ? 403 : 400, report.code)
      if (config.mode !== 'receive-only') return deny(res, 503, 'WHATSAPP_INBOX_NOT_READY')
      try {
        const result = await persist(payload, config)
        if (result?.durable !== true) throw new Error('WHATSAPP_INBOX_UNAVAILABLE')
        return res.status(200).json({ received: true })
      } catch {
        // Never leak provider payloads, SQL, phone numbers or credentials.
        return deny(res, 503, 'WHATSAPP_INBOX_UNAVAILABLE')
      }
    })
  }
}
