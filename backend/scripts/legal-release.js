import fs from 'node:fs'
import {parseReviewedBundle,releaseError} from '../src/legal/releaseValidation.js'
import {publishReviewedBundle} from '../src/legal/releaseService.js'
import {inspectStagingConfiguration} from '../src/utils/stagingConfiguration.js'
async function main(){
 const args=process.argv.slice(2)
 if(args.length===1&&args[0]==='--help'){
  console.log('Legal editions: --check --bundle FILE (offline); --publish --bundle FILE --sha256 HASH --database NAME (explicit operator publication). No document or receipt is created by --check. No dotenv or migrations.');return
 }
 const mode=args[0],expected=mode==='--check'?['--bundle']:mode==='--publish'?['--bundle','--sha256','--database']:null
 if(!expected||args.length!==1+expected.length*2)throw releaseError('LEGAL_ARGUMENTS_INVALID')
 const values={};for(let i=1;i<args.length;i+=2){if(!expected.includes(args[i])||values[args[i]]!==undefined)throw releaseError('LEGAL_ARGUMENTS_INVALID');values[args[i]]=args[i+1]}
 const stat=fs.lstatSync(values['--bundle']);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>4000000)throw releaseError('LEGAL_BUNDLE_INVALID')
 const source=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(fs.readFileSync(values['--bundle']))
 const {bundle,digest}=parseReviewedBundle(source)
 if(mode==='--check'){console.log(JSON.stringify({ok:true,document_count:bundle.documents.length,bundle_sha256:digest,database_writes:0,network_requests:0},null,2));return}
 if(values['--sha256']!==digest)throw releaseError('LEGAL_BUNDLE_CONFIRMATION_REQUIRED')
 const url=new URL(process.env.DATABASE_URL||'invalid:'),name=decodeURIComponent(url.pathname.slice(1))
 if(!['postgres:','postgresql:'].includes(url.protocol)||name!==values['--database'])throw releaseError('LEGAL_DATABASE_TARGET_INVALID')
 if(process.env.APP_ENV==='staging'){
  if(!inspectStagingConfiguration(process.env).ok||process.env.RENDER!=='true'||name!=='zrihtan_staging'||!/^dpg-[a-z0-9-]+$/.test(url.hostname))throw releaseError('LEGAL_DATABASE_TARGET_INVALID')
 }else if(process.env.APP_ENV!=='development'||name!=='salonai_dev'||!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||url.search||url.hash)throw releaseError('LEGAL_DATABASE_TARGET_INVALID')
 const {default:pg}=await import('pg');const pool=new pg.Pool({connectionString:url.toString(),max:1,connectionTimeoutMillis:5000,statement_timeout:15000})
 try{
  if((await pool.query('SELECT current_database() name')).rows[0].name!==name)throw releaseError('LEGAL_DATABASE_TARGET_INVALID')
  const result=await publishReviewedBundle(pool,source,digest);console.log(JSON.stringify({ok:true,database_name:name,...result,acceptance_enabled:false},null,2))
 }finally{await pool.end()}
}
main().catch(e=>{console.error(JSON.stringify({ok:false,code:/^LEGAL_[A-Z_]+$/.test(e.code??'')?e.code:'LEGAL_PUBLICATION_FAILED'}));process.exitCode=1})
