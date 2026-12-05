import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import express from 'express'
import {releaseBundle} from './helpers/legalReleaseFixtures.js'
import {parseReviewedBundle,contentHash,validateReleaseIdentity} from '../src/legal/releaseValidation.js'
import {publishReviewedBundle,createReleaseReader} from '../src/legal/releaseService.js'
import {createDocumentRouter} from '../src/legal/documentRouter.js'
const text=b=>JSON.stringify(b)
test('seven bilingual pairs validate without publication',()=>{const b=releaseBundle({ids:['PROVIDER','PRIVACY','TERMS','DPA','SUBPROCESSORS','COOKIES','SUBSCRIPTION']});const r=parseReviewedBundle(text(b));assert.equal(r.bundle.documents.length,14);assert.equal(r.digest,contentHash(text(b)))})
const invalid=[
 b=>b.provider.registered_name='TBD', b=>b.provider.country='US', b=>delete b.provider.registration_id,
 b=>b.approval.status='draft', b=>b.approval.reviewed_at='2999-01-01T00:00:00.000Z',b=>b.approval.review_reference='',
 b=>b.documents.pop(),b=>b.documents[1].language='hr',b=>b.documents[1].version='2.0',b=>b.documents[1].effective_at='2022-01-01T00:00:00.000Z',
 b=>b.documents[0].content_sha256='0'.repeat(64),b=>b.documents[0].content_format='html',b=>b.documents[0].version='01.0',
 b=>b.documents[0].effective_at='2021-02-31T00:00:00.000Z',b=>b.documents[0].effective_at='2019-01-01T00:00:00.000Z',
 b=>b.documents[0].content_text='INTERNI NACRT',b=>b.documents[0].content_text='x\ry',b=>b.extra='unknown'
]
for(const change of invalid)test('reject invalid bundle '+change.toString(),()=>{const b=releaseBundle();change(b);assert.throws(()=>parseReviewedBundle(text(b)))})
test('BOM, malformed JSON and oversize inputs fail',()=>{for(const s of ['\ufeff{}','{',' '.repeat(4000001)])assert.throws(()=>parseReviewedBundle(s))})
test('future effective date is valid but does not publish',()=>assert.equal(parseReviewedBundle(text(releaseBundle({effective:'2999-01-01T00:00:00.000Z'}))).bundle.documents.length,2))
test('wrong confirmation digest never opens database',async()=>{let calls=0;await assert.rejects(publishReviewedBundle({connect(){calls++}},text(releaseBundle()),'0'.repeat(64)),{code:'LEGAL_BUNDLE_CONFIRMATION_REQUIRED'});assert.equal(calls,0)})
test('invalid document identity never reaches query',async()=>{let calls=0;const r=createReleaseReader({db:{query(){calls++}},status:()=>({})});await assert.rejects(r.read('../secret','1.0','hr'),{code:'LEGAL_RELEASE_ID_INVALID'});assert.equal(calls,0)})
test('wrong archived content hash fails closed',async()=>{const r=createReleaseReader({db:{query:async()=>({rows:[{content_text:'changed',content_sha256:'0'.repeat(64)}]})},status:()=>({})});await assert.rejects(r.read('TERMS','1.0','hr'),{code:'LEGAL_RELEASE_INTEGRITY_FAILED'})})
test('publication failure rolls back and releases client',async()=>{
 const calls=[];const db={query:async sql=>{calls.push(sql);if(sql==='BEGIN')return {};throw Error('private')},release(){calls.push('release')}}
 const s=text(releaseBundle());await assert.rejects(publishReviewedBundle({connect:async()=>db},s,contentHash(s)));assert.ok(calls.includes('ROLLBACK'));assert.equal(calls.at(-1),'release')
})
test('HTTP reader awaits result, requires authentication, disables acceptance',async t=>{
 let reads=0;const app=express();app.use('/api/legal',createDocumentRouter({authenticate:(req,res,next)=>req.get('Authorization')==='Bearer test'?next():res.status(401).end(),resolveSalon:(req,res,next)=>next(),status:async()=>({acceptance_enabled:false}),listOwn:async()=>[],readDocument:async(id,version,language)=>{validateReleaseIdentity(id,version,language);reads++;return {id,version,language,acceptance_enabled:false}}}))
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>{server.close(r);server.closeAllConnections()}));const url=`http://127.0.0.1:${server.address().port}/api/legal`
 assert.equal((await fetch(url+'/documents/TERMS/1.0')).status,401);assert.equal(reads,0)
 const headers={Authorization:'Bearer test'};const r=await fetch(url+'/documents/TERMS/1.0?language=en',{headers});assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal((await r.json()).language,'en')
 assert.equal((await fetch(url+'/documents/TERMS/1.0?actor_user_id=5',{headers})).status,400)
 assert.equal((await fetch(url+'/receipts',{method:'POST',headers})).status,409)
})
test('CLI offline check succeeds without database env; unsupported publication target fails',t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'legal-cli-test-'));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));const file=path.join(tmp,'bundle.json');const s=text(releaseBundle());fs.writeFileSync(file,s)
 const cli=fileURLToPath(new URL('../scripts/legal-release.js',import.meta.url));const env={...process.env,DATABASE_URL:'postgres://invalid:invalid@127.0.0.1:1/wrong',APP_ENV:'production'}
 const result=spawnSync(process.execPath,[cli,'--check','--bundle',file],{env,encoding:'utf8'});assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(result.stdout).database_writes,0)
 const refused=spawnSync(process.execPath,[cli,'--publish','--bundle',file,'--sha256',contentHash(s),'--database','wrong'],{env,encoding:'utf8'});assert.equal(refused.status,1);assert.match(refused.stderr,/LEGAL_DATABASE_TARGET_INVALID/);assert.doesNotMatch(refused.stderr,/postgres:\/\//)
})
