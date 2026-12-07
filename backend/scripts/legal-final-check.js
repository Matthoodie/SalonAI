import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {loadDocumentCatalog} from '../src/legal/documentCatalogFiles.js'
import {verifyStagingMigrationFiles} from '../src/hosting/stagingMigrations.js'
const args=process.argv.slice(2)
try{
 if(args.length===1&&args[0]==='--help'){
  console.log('L2 offline final check: --check. Verifies 14 internal drafts, migration hashes (including the 45-migration L2 baseline) and the disabled acceptance flag in the current process only. Does not read .env, connect to a database, publish documents or authorize a public launch.')
 }else{
  if(args.length!==1||args[0]!=='--check')throw Error('LEGAL_FINAL_ARGUMENTS_INVALID')
  if(process.env.LEGAL_ACCEPTANCE_ENABLED==='true')throw Error('LEGAL_FINAL_ACCEPTANCE_MUST_REMAIN_DISABLED')
  const root=fileURLToPath(new URL('../../',import.meta.url))
  const catalog=loadDocumentCatalog(root).summary()
  const manifest=JSON.parse(readFileSync(new URL('../src/hosting/stagingMigrationManifest.json',import.meta.url),'utf8'))
  const migrations=verifyStagingMigrationFiles(fileURLToPath(new URL('../migrations/',import.meta.url)),manifest)
  if(migrations.length<45||migrations[44]!=='1796428800000_expand-legal-document-releases')throw Error('LEGAL_FINAL_MIGRATION_BASELINE_INVALID')
  console.log(JSON.stringify({ok:true,scope:'offline-files-and-current-process',...catalog,migration_files:migrations.length,activation_flag_enabled:false,database_checked:false,network_requests:0,database_writes:0,public_launch_approved:false},null,2))
 }
}catch(e){console.error(JSON.stringify({ok:false,code:/^(LEGAL|STAGING)_[A-Z_]+$/.test(e.code??e.message??'')?(e.code??e.message):'LEGAL_FINAL_CHECK_FAILED'}));process.exitCode=1}
