import fs from 'node:fs'
import path from 'node:path'
import { TextDecoder } from 'node:util'
import { DOCUMENT_IDS, createDocumentCatalog } from './documentCatalog.js'

const fail = code => { const error = new Error(code); error.code = code; throw error }
function read(root, relative, maxBytes) {
  let current = root
  for (const segment of relative.split('/')) {
    current = path.join(current, segment)
    let stat
    try { stat = fs.lstatSync(current) } catch { fail('LEGAL_FILE_MISSING') }
    if (stat.isSymbolicLink()) fail('LEGAL_SYMLINK_REJECTED')
  }
  const stat = fs.statSync(current)
  if (!stat.isFile() || stat.size > maxBytes) fail('LEGAL_FILE_INVALID')
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(fs.readFileSync(current)) }
  catch { fail('LEGAL_FILE_READ_FAILED') }
}
export function loadDocumentCatalog(repositoryRoot) {
  let root
  try { root = fs.realpathSync(repositoryRoot) } catch { fail('LEGAL_ROOT_INVALID') }
  const raw = read(root, 'backend/src/legal/documentCatalog.json', 100000)
  let manifest
  try { manifest = JSON.parse(raw) } catch { fail('LEGAL_MANIFEST_JSON_INVALID') }
  const texts = {}
  // Read only a fixed set of paths, never a path obtained from the manifest.
  for (const id of DOCUMENT_IDS) for (const language of ['hr', 'en']) {
    const relative = `docs/legal/drafts/${id}.${language}.md`
    texts[relative] = read(root, relative, 200000)
  }
  return createDocumentCatalog(manifest, texts)
}
