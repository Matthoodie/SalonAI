import assert from 'node:assert/strict'
import {randomUUID,createHash} from 'node:crypto'
import {up,down} from '../../migrations/1796256000000_create-legal-acceptance-ledger.js'
import {createLegalAcceptanceService} from '../../src/legal/acceptanceService.js'

export const body=(changes={})=>({request_id:randomUUID(),document_id:'TERMS',version:'1.0',language:'hr',accepted:true,...changes})
export const content=(id,lang)=>`Synthetic fixture only: ${id} ${lang}. No real contract.`
const hash=text=>createHash('sha256').update(text).digest('hex')
// Approved catalog is TEST ONLY. Real application catalog still contains drafts exclusively.
const fakeCatalog={requireAcceptableDocument:(id,language,version)=>({id,language,version,status:'approved',reviewStatus:'approved',sha256:hash(content(id,language))})}
export async function withLegalFixture(pool,run) {
  const schema='legal_test_'+randomUUID().replaceAll('-','')
  const db=await pool.connect();let created=false
  try {
    await db.query(`CREATE SCHEMA "${schema}"`);created=true
    await db.query(`SET search_path TO "${schema}"`)
    // Minimal fixtures mirror relevant columns/types of existing core/auth migrations.
    await db.query(`CREATE TABLE users(id bigserial PRIMARY KEY,active boolean NOT NULL DEFAULT true);
      CREATE TABLE salons(id bigserial PRIMARY KEY,active boolean NOT NULL DEFAULT true);
      CREATE TABLE salon_memberships(id bigserial PRIMARY KEY,user_id bigint NOT NULL REFERENCES users(id),
      salon_id bigint NOT NULL REFERENCES salons(id),role varchar(20) NOT NULL CHECK(role IN ('owner','admin','employee')),
      active boolean NOT NULL DEFAULT true,UNIQUE(user_id,salon_id));
      INSERT INTO users(id) VALUES(1),(2),(3),(4),(5),(6),(7);
      INSERT INTO salons(id) VALUES(1),(2);
      INSERT INTO salon_memberships(user_id,salon_id,role) VALUES(1,1,'owner'),(2,1,'admin'),(3,1,'employee'),(5,1,'owner'),(6,2,'owner'),(7,1,'owner');
      UPDATE users SET active=false WHERE id=5;`)
    await up({sql:sql=>db.query(sql)})
    const scopedPool={async connect(){const client=await pool.connect();try{await client.query(`SET search_path TO "${schema}"`);return client}catch(e){client.release();throw e}}}
    const service=createLegalAcceptanceService({dbPool:scopedPool,catalog:fakeCatalog})
    const seed=async(id='TERMS',lang=null,effective='2020-01-02T00:00:00Z')=>{
      for(const language of lang?[lang]:['hr','en'])await db.query(`INSERT INTO legal_document_releases
      (document_id,version,language,content_text,content_sha256,status,reviewed_at,effective_at)
      VALUES($1,'1.0',$2,$3,$4,'approved','2020-01-01',$5)`,[id,language,content(id,language),hash(content(id,language)),effective])
    }
    const count=async()=>Number((await db.query('SELECT count(*) AS n FROM legal_acceptance_receipts')).rows[0].n)
    await run({db,service,seed,count,pool:scopedPool,schema})
  }finally{
    try{if(created)await db.query(`DROP SCHEMA "${schema}" CASCADE`)}finally{try{await db.query('RESET search_path')}finally{db.release()}}
  }
}
export const cases=[
 ['migration starts empty',async f=>{assert.equal(await f.count(),0);assert.equal(Number((await f.db.query('SELECT count(*) AS n FROM legal_document_releases')).rows[0].n),0)}],
 ['owner gets server timestamp and archived hash',async f=>{await f.seed();const r=await f.service.accept('1','1',body());assert.equal(r.replayed,false);assert.equal(r.receipt.content_sha256,hash(content('TERMS','hr')));assert.equal(r.receipt.actor_role,'owner');assert.equal(r.receipt.method,'explicit_checkbox');assert.ok(Math.abs(Date.now()-new Date(r.receipt.accepted_at).getTime())<60000);assert.equal(await f.count(),1)}],
 ['same request returns original receipt without changing time',async f=>{await f.seed();const b=body();const a=await f.service.accept(1,1,b);const c=await f.service.accept(1,1,b);assert.equal(c.replayed,true);assert.deepEqual(c.receipt,a.receipt);assert.equal(await f.count(),1)}],
 ['same key different document conflicts',async f=>{await f.seed();await f.seed('DPA');const b=body();await f.service.accept(1,1,b);await assert.rejects(f.service.accept(1,1,{...b,document_id:'DPA'}),{code:'LEGAL_REQUEST_CONFLICT'});assert.equal(await f.count(),1)}],
 ['new key cannot overwrite accepted version',async f=>{await f.seed();await f.service.accept(1,1,body());await assert.rejects(f.service.accept(1,1,body()),{code:'LEGAL_VERSION_ALREADY_ACCEPTED'});assert.equal(await f.count(),1)}],
 ['language switch cannot replace first acceptance',async f=>{await f.seed();await f.service.accept(1,1,body());await assert.rejects(f.service.accept(1,1,body({language:'en'})),{code:'LEGAL_VERSION_ALREADY_ACCEPTED'})}],
 ...[2,3,4,5,6,999].map(id=>['reject non-owner or inactive user '+id,async f=>{await f.seed();await assert.rejects(f.service.accept(id,1,body()),{code:'LEGAL_ACCEPTANCE_FORBIDDEN'});assert.equal(await f.count(),0)}]),
 ['cross-salon list denied',async f=>{await f.seed();await f.service.accept(1,1,body());await assert.rejects(f.service.listOwn(1,2),{code:'LEGAL_ACCEPTANCE_FORBIDDEN'})}],
 ['other owner sees only own receipts',async f=>{await f.seed();await f.service.accept(1,1,body());assert.equal((await f.service.listOwn(7,1)).length,0);assert.equal((await f.service.listOwn(1,1)).length,1)}],
 ['inactive membership blocks replay',async f=>{await f.seed();const b=body();await f.service.accept(1,1,b);await f.db.query('UPDATE salon_memberships SET active=false WHERE user_id=1');await assert.rejects(f.service.accept(1,1,b),{code:'LEGAL_ACCEPTANCE_FORBIDDEN'})}],
 ['inactive salon denied',async f=>{await f.seed();await f.db.query('UPDATE salons SET active=false WHERE id=1');await assert.rejects(f.service.accept(1,1,body()),{code:'LEGAL_ACCEPTANCE_FORBIDDEN'})}],
 ['no release means no receipt',async f=>{await assert.rejects(f.service.accept(1,1,body()),{code:'LEGAL_RELEASE_UNAVAILABLE'});assert.equal(await f.count(),0)}],
 ['missing translation rejected',async f=>{await f.seed('TERMS','hr');await assert.rejects(f.service.accept(1,1,body()),{code:'LEGAL_RELEASE_UNAVAILABLE'})}],
 ['future release rejected',async f=>{await f.seed('TERMS',null,'2999-01-01');await assert.rejects(f.service.accept(1,1,body()),{code:'LEGAL_RELEASE_UNAVAILABLE'})}],
 ['translation effective dates must agree',async f=>{await f.seed('TERMS','hr');await f.seed('TERMS','en','2020-01-03');await assert.rejects(f.service.accept(1,1,body()),{code:'LEGAL_RELEASE_UNAVAILABLE'})}],
 ['hash mismatch against catalog rejected',async f=>{await f.seed();const service=createLegalAcceptanceService({dbPool:f.pool,catalog:{requireAcceptableDocument:(...a)=>({...fakeCatalog.requireAcceptableDocument(...a),sha256:'a'.repeat(64)})}});await assert.rejects(service.accept(1,1,body()),{code:'LEGAL_RELEASE_UNAVAILABLE'})}],
 ['release content hash verified by database',async f=>{await assert.rejects(f.db.query(`INSERT INTO legal_document_releases VALUES('TERMS','1.0','hr','changed',$1,'approved','2020-01-01','2020-01-02',clock_timestamp())`,['a'.repeat(64)]));}],
 ['draft cannot be inserted as approved release',async f=>{const t='INTERNI NACRT test';await assert.rejects(f.db.query(`INSERT INTO legal_document_releases VALUES('TERMS','1.0','hr',$1,$2,'approved','2020-01-01','2020-01-02',clock_timestamp())`,[t,hash(t)]))}],
 ['informational privacy document cannot be contract',async f=>{await assert.rejects(f.service.accept(1,1,body({document_id:'PRIVACY'})),{code:'LEGAL_DOCUMENT_NOT_CONTRACT'})}],
 ['archive cannot be updated or deleted',async f=>{await f.seed();await assert.rejects(f.db.query("UPDATE legal_document_releases SET version='2.0'"),/LEGAL_LEDGER_IMMUTABLE/);await assert.rejects(f.db.query('DELETE FROM legal_document_releases'),/LEGAL_LEDGER_IMMUTABLE/)}],
 ['receipts cannot be updated or deleted',async f=>{await f.seed();await f.service.accept(1,1,body());await assert.rejects(f.db.query("UPDATE legal_acceptance_receipts SET method='explicit_checkbox'"),/LEGAL_LEDGER_IMMUTABLE/);await assert.rejects(f.db.query('DELETE FROM legal_acceptance_receipts'),/LEGAL_LEDGER_IMMUTABLE/)}],
 ['direct SQL cannot accept for employee',async f=>{await f.seed();await assert.rejects(f.db.query(`INSERT INTO legal_acceptance_receipts(actor_user_id,salon_id,request_id,document_id,version,language,content_sha256,actor_role,method) VALUES(3,1,$1,'TERMS','1.0','hr',$2,'owner','explicit_checkbox')`,[randomUUID(),hash(content('TERMS','hr'))]),/LEGAL_ACCEPTANCE_FORBIDDEN/)}],
 ['direct SQL timestamp is replaced by database time',async f=>{await f.seed();const r=await f.db.query(`INSERT INTO legal_acceptance_receipts(actor_user_id,salon_id,request_id,document_id,version,language,content_sha256,actor_role,method,accepted_at) VALUES(1,1,$1,'TERMS','1.0','hr',$2,'owner','explicit_checkbox','2000-01-01') RETURNING accepted_at`,[randomUUID(),hash(content('TERMS','hr'))]);assert.ok(new Date(r.rows[0].accepted_at).getFullYear()>2020)}],
 ['no cascade loss on user deletion',async f=>{await f.seed();await f.service.accept(1,1,body());await f.db.query('DELETE FROM salon_memberships WHERE user_id=1');await assert.rejects(f.db.query('DELETE FROM users WHERE id=1'));assert.equal(await f.count(),1)}],
 ['down refuses nonempty ledger',async f=>{await f.seed();await assert.rejects(down({sql:sql=>f.db.query(sql)}),/LEGAL_LEDGER_NOT_EMPTY/);assert.equal(Number((await f.db.query('SELECT count(*) AS n FROM legal_document_releases')).rows[0].n),2)}],
 ['truncate receipts rejected',async f=>{await assert.rejects(f.db.query('TRUNCATE legal_acceptance_receipts'),/LEGAL_LEDGER_IMMUTABLE/)}],
 ['empty migration supports down and up',async f=>{await down({sql:sql=>f.db.query(sql)});await up({sql:sql=>f.db.query(sql)});assert.equal(await f.count(),0)}],
]
