import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { createDocumentCatalog, documentHash, DOCUMENT_IDS } from '../src/legal/documentCatalog.js'
import { loadDocumentCatalog } from '../src/legal/documentCatalogFiles.js'
const root = fileURLToPath(new URL('../../', import.meta.url))
const source = JSON.parse(fs.readFileSync(new URL('../src/legal/documentCatalog.json', import.meta.url), 'utf8'))
const texts = Object.fromEntries(source.documents.map(d => [d.path, fs.readFileSync(path.join(root, d.path), 'utf8')]))
const copy = value => JSON.parse(JSON.stringify(value))
const expect = (fn, code) => assert.throws(fn, error => error.code === code)
function synthetic() {
  const manifest = copy(source), bodies = {}
  for (const d of manifest.documents) {
    bodies[d.path] = `ID: ZRIHTAN-${d.id}\nLanguage: ${d.language}\nVersion: ${d.version}\nINTERNAL DRAFT\nSynthetic fixture only.\n`
    d.sha256 = documentHash(bodies[d.path])
  }
  return { manifest, bodies }
}
function change(mutator, code) {
  const { manifest, bodies } = synthetic(); mutator(manifest, bodies)
  expect(() => createDocumentCatalog(manifest, bodies), code)
}
test('actual 14 source documents match manifest and remain draft-only', () => {
  assert.deepEqual(loadDocumentCatalog(root).summary(), { document_count: 14, language_pairs: 7, draft_count: 14, acceptance_enabled: false })
})
test('LF and Windows CRLF hashes match without trimming content', () => {
  assert.equal(documentHash('A\nB\n'), documentHash('A\r\nB\r\n'))
  assert.notEqual(documentHash('A\n'), documentHash('A'))
  assert.notEqual(documentHash('A\n'), documentHash('A \n'))
})
for (const value of ['', '\uFEFFtext', 'text\rrest', 'text\0', 123]) test('reject malformed canonical text '+JSON.stringify(value), () => expect(() => documentHash(value), 'LEGAL_CONTENT_INVALID'))
const cases = [
 ['schema', m => m.schemaVersion = 2, 'LEGAL_MANIFEST_INVALID'],
 ['mode', m => m.mode = 'production', 'LEGAL_MANIFEST_INVALID'],
 ['unknown root field', m => m.acceptanceEnabled = true, 'LEGAL_MANIFEST_INVALID'],
 ['missing translation entry', m => m.documents.pop(), 'LEGAL_DOCUMENT_COUNT_INVALID'],
 ['duplicate language entry', m => m.documents[1] = copy(m.documents[0]), 'LEGAL_DUPLICATE_DOCUMENT'],
 ['unknown document', m => m.documents[0].id = 'OTHER', 'LEGAL_ID_OR_LANGUAGE_INVALID'],
 ['unsupported language', m => m.documents[0].language = 'de', 'LEGAL_ID_OR_LANGUAGE_INVALID'],
 ['invalid version', m => m.documents[0].version = 'latest', 'LEGAL_VERSION_INVALID'],
 ['path traversal', m => m.documents[0].path = '../../.env', 'LEGAL_PATH_INVALID'],
 ['absolute path', m => m.documents[0].path = '/tmp/private', 'LEGAL_PATH_INVALID'],
 ['approved status', m => m.documents[0].status = 'approved', 'LEGAL_RELEASE_NOT_SUPPORTED'],
 ['effective date', m => m.documents[0].effectiveAt = '2026-12-02', 'LEGAL_RELEASE_NOT_SUPPORTED'],
 ['review switch', m => m.documents[0].reviewStatus = 'approved', 'LEGAL_RELEASE_NOT_SUPPORTED'],
 ['extra entry field', m => m.documents[0].published = true, 'LEGAL_ENTRY_INVALID'],
 ['malformed hash', m => m.documents[0].sha256 = 'x', 'LEGAL_HASH_INVALID'],
 ['missing content', (m,b) => delete b[m.documents[0].path], 'LEGAL_CONTENT_MISSING'],
 ['modified content', (m,b) => b[m.documents[0].path] += 'changed', 'LEGAL_CONTENT_HASH_MISMATCH'],
 ['unexpected content', (m,b) => b['unlisted.md'] = 'x', 'LEGAL_UNEXPECTED_CONTENT'],
]
for (const [name, mutate, code] of cases) test('reject '+name, () => change(mutate, code))
test('content language mismatch rejected even after rehash', () => change((m,b) => {
 const d=m.documents[0];b[d.path]=b[d.path].replace('Language: hr','Language: en');d.sha256=documentHash(b[d.path])
},'LEGAL_METADATA_MISMATCH'))
test('missing draft marker rejected even after rehash', () => change((m,b) => {
 const d=m.documents[0];b[d.path]=b[d.path].replace('INTERNAL DRAFT','FINAL');d.sha256=documentHash(b[d.path])
},'LEGAL_DRAFT_MARKER_MISSING'))
test('translation versions must match', () => change((m,b) => {
 const d=m.documents[1];d.version='0.2';b[d.path]=b[d.path].replace('Version: 0.1','Version: 0.2');d.sha256=documentHash(b[d.path])
},'LEGAL_TRANSLATION_VERSION_MISMATCH'))
test('catalog takes immutable snapshots instead of retaining mutable entries', () => {
 const {manifest,bodies}=synthetic();const cat=createDocumentCatalog(manifest,bodies)
 manifest.documents[0].status='approved';bodies[manifest.documents[0].path]='replacement'
 assert.equal(cat.list()[0].status,'draft');assert.ok(Object.isFrozen(cat.list()));assert.ok(Object.isFrozen(cat.list()[0]));assert.ok(Object.isFrozen(cat))
})
test('every language of every actual draft is rejected for acceptance', () => {
 const cat=createDocumentCatalog(source,texts)
 for(const id of DOCUMENT_IDS) for(const lang of ['hr','en']) expect(()=>cat.requireAcceptableDocument(id,lang,'0.1'),'LEGAL_DRAFT_NOT_ACCEPTABLE')
})
test('unknown version and document cannot fall back to another one', () => {
 const cat=createDocumentCatalog(source,texts)
 expect(()=>cat.requireAcceptableDocument('TERMS','hr','0.2'),'LEGAL_VERSION_NOT_FOUND')
 expect(()=>cat.requireAcceptableDocument('TERMS','de','0.1'),'LEGAL_DOCUMENT_NOT_FOUND')
})
function fixture(t) {
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zrihtan-legal-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 for(const d of source.documents){const dest=path.join(dir,d.path);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,texts[d.path])}
 for(const rel of ['backend/src/legal/documentCatalog.json','backend/src/legal/documentCatalog.js','backend/src/legal/documentCatalogFiles.js','backend/scripts/legal-catalog-check.js']){
  const dest=path.join(dir,rel);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(root,rel),dest)
 }
 fs.writeFileSync(path.join(dir,'backend/package.json'),JSON.stringify({type:'module'}))
 return dir
}
test('file loader rejects missing document', t => {
 const dir=fixture(t);fs.unlinkSync(path.join(dir,source.documents[0].path));expect(()=>loadDocumentCatalog(dir),'LEGAL_FILE_MISSING')
})
test('file loader rejects invalid UTF-8 rather than replacing bytes', t => {
 const dir=fixture(t);fs.writeFileSync(path.join(dir,source.documents[0].path),Buffer.from([0xc3,0x28]));expect(()=>loadDocumentCatalog(dir),'LEGAL_FILE_READ_FAILED')
})
test('file loader rejects malformed manifest JSON', t => {
 const dir=fixture(t);fs.writeFileSync(path.join(dir,'backend/src/legal/documentCatalog.json'),'{bad');expect(()=>loadDocumentCatalog(dir),'LEGAL_MANIFEST_JSON_INVALID')
})
test('file loader rejects symlinked document directories', t => {
 const dir=fixture(t),original=path.join(dir,'docs/legal/drafts'),moved=path.join(dir,'draft-target')
 fs.renameSync(original,moved)
 try {fs.symlinkSync(moved,original,process.platform==='win32'?'junction':'dir')} catch(error) {
  if(['EPERM','EACCES','ENOTSUP'].includes(error.code)){t.skip('OS does not permit symlink/junction fixture');return}throw error
 }
 expect(()=>loadDocumentCatalog(dir),'LEGAL_SYMLINK_REJECTED')
})
test('CLI succeeds from an unrelated cwd without touching a deliberately invalid .env', t => {
 const dir=fixture(t);fs.writeFileSync(path.join(dir,'backend/.env'),'THIS IS NOT AN ENV FILE\n')
 const result=spawnSync(process.execPath,[path.join(dir,'backend/scripts/legal-catalog-check.js'),'--check'],{cwd:os.tmpdir(),encoding:'utf8'})
 assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(result.stdout).acceptance_enabled,false)
 assert.equal(fs.readFileSync(path.join(dir,'backend/.env'),'utf8'),'THIS IS NOT AN ENV FILE\n')
})
test('CLI unsupported flags never activate acceptance', () => {
 const cli=fileURLToPath(new URL('../scripts/legal-catalog-check.js',import.meta.url))
 for(const args of [[],['--publish'],['--check','--apply']]) {
  const r=spawnSync(process.execPath,[cli,...args],{encoding:'utf8'});assert.equal(r.status,2);assert.equal(JSON.parse(r.stderr).code,'LEGAL_ARGUMENTS_INVALID')
 }
})
test('CLI help is available without reading catalog files', t => {
 const dir=fixture(t);fs.unlinkSync(path.join(dir,'backend/src/legal/documentCatalog.json'))
 const r=spawnSync(process.execPath,[path.join(dir,'backend/scripts/legal-catalog-check.js'),'--help'],{encoding:'utf8'})
 assert.equal(r.status,0);assert.match(r.stdout,/Offline/)
})
