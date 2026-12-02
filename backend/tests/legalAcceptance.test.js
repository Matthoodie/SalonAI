import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {legalId,validateAcceptanceBody} from '../src/legal/acceptanceValidation.js'
import {createLegalAcceptanceService} from '../src/legal/acceptanceService.js'
import {loadDocumentCatalog} from '../src/legal/documentCatalogFiles.js'
const body=(changes={})=>({request_id:randomUUID(),document_id:'TERMS',language:'hr',version:'1.0',accepted:true,...changes})
for(const id of ['1','9223372036854775807',1,Number.MAX_SAFE_INTEGER])test('valid ID '+id,()=>assert.equal(legalId(id),String(id)))
for(const id of [0,-1,'0','01','1e2','1.1','9223372036854775808',Number.MAX_SAFE_INTEGER+1,null,{},' 1'])test('invalid ID '+JSON.stringify(id),()=>assert.throws(()=>legalId(id),/LEGAL_ID_INVALID/))
test('validated body is frozen snapshot',()=>{const b=body();const v=validateAcceptanceBody(b);b.language='en';assert.equal(v.language,'hr');assert.ok(Object.isFrozen(v))})
for(const extra of [{user_id:'2'},{salon_id:'2'},{accepted_at:'2000-01-01'},{sha256:'fake'},{role:'owner'}])test('reject client authority '+Object.keys(extra)[0],()=>assert.throws(()=>validateAcceptanceBody(body(extra)),/LEGAL_REQUEST_INVALID/))
for(const change of [{accepted:false},{accepted:'true'},{document_id:'PRIVACY'},{language:'de'},{version:'latest'},{request_id:'not-uuid'}])test('reject payload '+JSON.stringify(change),()=>assert.throws(()=>validateAcceptanceBody(body(change))))
function fixture({owner=true,previous=null,existing=null,release={content_sha256:'a'.repeat(64)},throwsAt=null}={}){
 const calls=[];let connects=0,released=0
 const db={async query(sql){calls.push(sql);if(throwsAt===sql)throw Error('synthetic failure');return {rows:[]}},release(){released++}}
 const repo={async lockAcceptanceOwner(){calls.push('owner');return owner},async findAcceptanceRequest(){calls.push('request');return previous},async findAcceptedVersion(){calls.push('version');return existing},async findEffectiveRelease(){calls.push('release');return release},async insertAcceptance(){calls.push('insert');if(throwsAt==='insert')throw Error('synthetic failure');return {id:'1'}},async listOwnAcceptances(db,u,s){calls.push(['list',u,s]);return []}}
 const catalog={requireAcceptableDocument:(id,language,version)=>({id,language,version,status:'approved',reviewStatus:'approved',sha256:'a'.repeat(64)})}
 const pool={async connect(){connects++;return db}}
 return {calls,pool,repo,catalog,get connects(){return connects},get released(){return released},service:createLegalAcceptanceService({dbPool:pool,catalog,repo})}
}
test('accept uses transaction and releases client',async()=>{const f=fixture();assert.equal((await f.service.accept(1,2,body())).replayed,false);assert.deepEqual(f.calls,['BEGIN','owner','request','version','release','insert','COMMIT']);assert.equal(f.released,1)})
test('denied owner rolls back before reading receipts',async()=>{const f=fixture({owner:false});await assert.rejects(f.service.accept(1,2,body()),{code:'LEGAL_ACCEPTANCE_FORBIDDEN'});assert.deepEqual(f.calls,['BEGIN','owner','ROLLBACK']);assert.equal(f.released,1)})
for(const throwsAt of ['insert','COMMIT'])test('failure rolls back '+throwsAt,async()=>{const f=fixture({throwsAt});await assert.rejects(f.service.accept(1,2,body()));assert.equal(f.calls.at(-1),'ROLLBACK');assert.equal(f.released,1)})
test('missing release rolls back',async()=>{const f=fixture({release:null});await assert.rejects(f.service.accept(1,2,body()),{code:'LEGAL_RELEASE_UNAVAILABLE'});assert.ok(!f.calls.includes('insert'))})
test('version collision does not insert',async()=>{const f=fixture({existing:{id:'1'}});await assert.rejects(f.service.accept(1,2,body()),{code:'LEGAL_VERSION_ALREADY_ACCEPTED'});assert.ok(!f.calls.includes('insert'))})
test('list supplies both actor and salon scope',async()=>{const f=fixture();await f.service.listOwn(1,2);assert.deepEqual(f.calls,['BEGIN','owner',['list','1','2'],'COMMIT'])})
test('default dependencies never create pool or enable acceptance',()=>assert.throws(()=>createLegalAcceptanceService(),/LEGAL_DEPENDENCIES_REQUIRED/))
test('unapproved injected entry rejected before connect',async()=>{const f=fixture();const s=createLegalAcceptanceService({dbPool:f.pool,catalog:{requireAcceptableDocument:()=>({status:'draft'})}});await assert.rejects(s.accept(1,2,body()),{code:'LEGAL_RELEASE_UNAVAILABLE'});assert.equal(f.connects,0)})
test('actual draft catalog blocks TERMS and DPA before database access',async()=>{
 const root=fileURLToPath(new URL('../../',import.meta.url))
 const catalog=loadDocumentCatalog(root)
 const f=fixture();const s=createLegalAcceptanceService({dbPool:f.pool,catalog})
 for(const document_id of ['TERMS','DPA'])for(const language of ['hr','en'])await assert.rejects(s.accept(1,1,body({document_id,language,version:'0.1'})),{code:'LEGAL_DRAFT_NOT_ACCEPTABLE'})
 assert.equal(f.connects,0)
})
