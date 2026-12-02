import { createHash } from 'node:crypto'

export const DOCUMENT_IDS = Object.freeze(['PROVIDER', 'PRIVACY', 'DPA', 'SUBPROCESSORS', 'TERMS', 'COOKIES', 'SUBSCRIPTION'])
const LANGUAGES = Object.freeze(['hr', 'en'])
const ENTRY_KEYS = ['id', 'language', 'version', 'path', 'sha256', 'status', 'effectiveAt', 'reviewStatus'].sort()
const fail = code => { const error = new Error(code); error.code = code; throw error }
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype
const keysMatch = (value, keys) => plain(value) && Object.keys(value).sort().join('|') === [...keys].sort().join('|')

// A checkout may change LF to CRLF. No whitespace trimming or BOM removal is allowed.
export function canonicalDocumentText(text) {
  if (typeof text !== 'string' || text.length === 0 || text.length > 200000 || text.includes('\0') || text.startsWith('\uFEFF')) fail('LEGAL_CONTENT_INVALID')
  const canonical = text.replace(/\r\n/g, '\n')
  if (canonical.includes('\r')) fail('LEGAL_CONTENT_INVALID')
  return canonical
}
export function documentHash(text) {
  return createHash('sha256').update(canonicalDocumentText(text), 'utf8').digest('hex')
}

// Phase 1 deliberately supports drafts only. Changing a status cannot activate acceptance.
// A later reviewed implementation must introduce approved releases and authentication.
export function createDocumentCatalog(manifest, texts) {
  if (!keysMatch(manifest, ['schemaVersion', 'mode', 'documents']) || manifest.schemaVersion !== 1 || manifest.mode !== 'internal-draft') fail('LEGAL_MANIFEST_INVALID')
  if (!Array.isArray(manifest.documents) || manifest.documents.length !== DOCUMENT_IDS.length * LANGUAGES.length) fail('LEGAL_DOCUMENT_COUNT_INVALID')
  if (!plain(texts)) fail('LEGAL_CONTENT_MAP_INVALID')
  const entries = [], seen = new Set(), paths = new Set(), pairs = new Map()
  for (const entry of manifest.documents) {
    if (!keysMatch(entry, ENTRY_KEYS)) fail('LEGAL_ENTRY_INVALID')
    if (!DOCUMENT_IDS.includes(entry.id) || !LANGUAGES.includes(entry.language)) fail('LEGAL_ID_OR_LANGUAGE_INVALID')
    if (typeof entry.version !== 'string' || !/^\d+\.\d+(?:\.\d+)?$/.test(entry.version)) fail('LEGAL_VERSION_INVALID')
    const key = `${entry.id}:${entry.language}`
    if (seen.has(key)) fail('LEGAL_DUPLICATE_DOCUMENT')
    seen.add(key)
    if (entry.path !== `docs/legal/drafts/${entry.id}.${entry.language}.md`) fail('LEGAL_PATH_INVALID')
    paths.add(entry.path)
    if (entry.status !== 'draft' || entry.effectiveAt !== null || entry.reviewStatus !== 'pending') fail('LEGAL_RELEASE_NOT_SUPPORTED')
    if (typeof entry.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(entry.sha256)) fail('LEGAL_HASH_INVALID')
    if (!Object.hasOwn(texts, entry.path)) fail('LEGAL_CONTENT_MISSING')
    const text = canonicalDocumentText(texts[entry.path])
    if (documentHash(text) !== entry.sha256) fail('LEGAL_CONTENT_HASH_MISMATCH')
    if (!text.includes(`ID: ZRIHTAN-${entry.id}`) ||
        !(text.includes(`Jezik: ${entry.language}`) || text.includes(`Language: ${entry.language}`)) ||
        !(text.includes(`Verzija: ${entry.version}`) || text.includes(`Version: ${entry.version}`))) fail('LEGAL_METADATA_MISMATCH')
    if (!text.includes('INTERNI NACRT') && !text.includes('INTERNAL DRAFT')) fail('LEGAL_DRAFT_MARKER_MISSING')
    if (pairs.has(entry.id) && pairs.get(entry.id) !== entry.version) fail('LEGAL_TRANSLATION_VERSION_MISMATCH')
    pairs.set(entry.id, entry.version)
    entries.push(Object.freeze({ ...entry }))
  }
  for (const id of DOCUMENT_IDS) for (const lang of LANGUAGES) if (!seen.has(`${id}:${lang}`)) fail('LEGAL_TRANSLATION_MISSING')
  if (Object.keys(texts).length !== paths.size || Object.keys(texts).some(path => !paths.has(path))) fail('LEGAL_UNEXPECTED_CONTENT')
  const snapshot = Object.freeze(entries)
  return Object.freeze({
    list: () => snapshot,
    summary: () => Object.freeze({ document_count: snapshot.length, language_pairs: pairs.size, draft_count: snapshot.length, acceptance_enabled: false }),
    requireAcceptableDocument: (id, language, version) => {
      const entry = snapshot.find(item => item.id === id && item.language === language)
      if (!entry) fail('LEGAL_DOCUMENT_NOT_FOUND')
      if (entry.version !== version) fail('LEGAL_VERSION_NOT_FOUND')
      fail('LEGAL_DRAFT_NOT_ACCEPTABLE')
    },
  })
}
