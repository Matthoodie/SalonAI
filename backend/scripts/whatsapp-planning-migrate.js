import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {verifyStagingMigrationFiles,compareMigrationHistory} from '../src/hosting/stagingMigrations.js'
async function main(){
 const a=process.argv.slice(2)
 if(a.length===1&&a[0]==='--help'){console.log('Local WhatsApp appointment planning migration: --test|--dev --check|--apply --database NAME. Requires explicit DATABASE_URL, local database, exact 54/55 migration history. No seeds, down, publication or receipts.');return}
 if(a.length!==4||!['--test','--dev'].includes(a[0])||!['--check','--apply'].includes(a[1])||a[2]!=='--database')throw Error('LOCAL_MIGRATION_ARGUMENTS_INVALID')
 const u=new URL(process.env.DATABASE_URL||'invalid:'),name=decodeURIComponent(u.pathname.slice(1))
 if(!['postgres:','postgresql:'].includes(u.protocol)||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||u.search||u.hash||name!==a[3]||process.env.RENDER==='true'||['staging','production'].includes(process.env.APP_ENV))throw Error('LOCAL_DATABASE_REQUIRED')
 if(a[0]==='--dev'?name!=='salonai_dev':!(name==='salonai_regression'||/(^|[_-])test([_-]|$)/i.test(name)))throw Error('LOCAL_DATABASE_NAME_INVALID')
 const dir=fileURLToPath(new URL('../migrations/',import.meta.url)),manifest=JSON.parse(fs.readFileSync(new URL('../src/hosting/stagingMigrationManifest.json',import.meta.url),'utf8'))
 const expected=verifyStagingMigrationFiles(dir,manifest)
 if(expected.length!==55||expected.at(-1)!=='1797984000000_whatsapp-appointment-planning')throw Error('LOCAL_MIGRATION_MANIFEST_INVALID')
 const {default:pg}=await import('pg'),db=new pg.Client({connectionString:u.toString(),connectionTimeoutMillis:5000,statement_timeout:30000})
 await db.connect();let locked=false
 try{
  const identity=(await db.query('SELECT current_database() name')).rows[0]
  if(identity.name!==name)throw Error('LOCAL_DATABASE_IDENTITY_INVALID')
  if(a[1]==='--apply'){
   locked=(await db.query('SELECT pg_try_advisory_lock(7241865325823964) locked')).rows[0].locked
   if(!locked)throw Error('LOCAL_MIGRATION_BUSY')
  }
  const history=async()=> (await db.query('SELECT name FROM public.pgmigrations ORDER BY run_on,id')).rows.map(r=>r.name)
  const before=await history(),pending=compareMigrationHistory(expected,before)
  if(![54,55].includes(before.length))throw Error('LOCAL_BASELINE_54_REQUIRED')
  const counts=async()=> (await db.query('SELECT (SELECT count(*)::int FROM public.legal_document_releases) releases,(SELECT count(*)::int FROM public.legal_acceptance_receipts) receipts,(SELECT count(*)::text FROM public.whatsapp_inbox_events) inbox_events,(SELECT count(*)::text FROM public.whatsapp_inbox_bindings) inbox_bindings')).rows[0]
  const previousCounts=await counts()
  if(a[1]==='--check'){console.log(JSON.stringify({ok:true,database_name:name,applied_before:before.length,pending,...previousCounts,writes_performed:false},null,2));return}
  if(pending.length){
   const {runner}=await import('node-pg-migrate')
   await runner({dbClient:db,dir,direction:'up',migrationsTable:'pgmigrations',migrationsSchema:'public',schema:'public',checkOrder:true,singleTransaction:true,noLock:false,advisoryLockMode:'fail',verbose:false,logger:{info(){},warn(){},error(){},debug(){}}})
  }
  const after=await history(),afterCounts=await counts()
  if(compareMigrationHistory(expected,after).length||JSON.stringify(previousCounts)!==JSON.stringify(afterCounts))throw Error('LOCAL_MIGRATION_POSTCHECK_FAILED')
  console.log(JSON.stringify({ok:true,database_name:name,applied_before:before.length,applied_after:after.length,migrated_count:pending.length,...afterCounts},null,2))
 }finally{if(locked)await db.query('SELECT pg_advisory_unlock(7241865325823964)').catch(()=>{});await db.end()}
}
main().catch(e=>{console.error(JSON.stringify({ok:false,code:/^(LOCAL|STAGING)_[A-Z_]+$/.test(e.message)?e.message:'LOCAL_MIGRATION_FAILED'}));process.exitCode=1})
