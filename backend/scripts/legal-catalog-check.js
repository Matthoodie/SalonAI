import { fileURLToPath } from 'node:url'
import { loadDocumentCatalog } from '../src/legal/documentCatalogFiles.js'
const args = process.argv.slice(2)
if (args.length === 1 && args[0] === '--help') {
  console.log('Offline legal document catalog check. Usage: node scripts/legal-catalog-check.js --check\nReads repository drafts only. No environment files, network, database, acceptance or deployment.')
} else if (args.length !== 1 || args[0] !== '--check') {
  console.error(JSON.stringify({ ok: false, code: 'LEGAL_ARGUMENTS_INVALID' }))
  process.exitCode = 2
} else {
  try {
    const root = fileURLToPath(new URL('../../', import.meta.url))
    const catalog = loadDocumentCatalog(root)
    console.log(JSON.stringify({ ok: true, ...catalog.summary(), network_requests: 0, database_writes: 0 }, null, 2))
  } catch (error) {
    console.error(JSON.stringify({ ok: false, code: error.code?.startsWith('LEGAL_') ? error.code : 'LEGAL_CHECK_FAILED' }))
    process.exitCode = 1
  }
}
