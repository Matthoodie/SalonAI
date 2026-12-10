import {runInboxInspection} from '../src/whatsapp/inboxInspection.js'

const args = process.argv.slice(2)
if (args.length === 1 && args[0] === '--help') {
  console.log('Read-only inbox inspection. No migrations, message sending or processing.\nUsage: node scripts/whatsapp-inbox-inspect.js --dev|--test|--staging --database NAME --salon ID --check [--limit 1..20]\nDATABASE_URL must be supplied explicitly, for example by --env-file=.env. No dotenv autoload.\nStaging requires APP_ENV=staging and database zrihtan_staging. Local modes require a localhost database.')
} else {
  const result = await runInboxInspection(args, process.env, async () => {
    const {default: pg} = await import('pg')
    return new pg.Client({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 10000,
      statement_timeout: 5000,
      options: '-c search_path=public -c default_transaction_read_only=on',
    })
  })
  console.log(JSON.stringify(result.report, null, 2))
  process.exitCode = result.exitCode
}
