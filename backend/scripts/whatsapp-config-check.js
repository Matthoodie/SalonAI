import { inspectWhatsAppConfiguration } from '../src/whatsapp/configuration.js'

const args = process.argv.slice(2)
if (args.length === 1 && args[0] === '--help') {
  console.log('W1.2 offline configuration check: node scripts/whatsapp-config-check.js --check-env')
  console.log('Reads current process only. Does not load dotenv, start a server, connect to a database or send messages.')
  console.log('WHATSAPP_WEBHOOK_MODE: disabled (default), verify-only or receive-only.')
  console.log('verify-only/receive-only require APP_ENV=development|test|staging, WHATSAPP_APP_SECRET (32 hex), WHATSAPP_VERIFY_TOKEN (32-128 URL-safe characters), WHATSAPP_MESSAGING_ACCOUNT_ID and WHATSAPP_PHONE_NUMBER_ID (decimal strings).')
  console.log('Access tokens are not required for webhook verification. receive-only acknowledges POST only after a committed inbox transaction and an active salon binding.')
} else if (args.length === 1 && args[0] === '--check-env') {
  const report = inspectWhatsAppConfiguration(process.env)
  console.log(JSON.stringify(report, null, 2))
  process.exitCode = report.ok ? 0 : 1
} else {
  console.error('Use --help or --check-env')
  process.exitCode = 1
}
