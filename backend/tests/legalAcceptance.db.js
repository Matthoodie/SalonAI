import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {cases,withLegalFixture,body} from './helpers/legalAcceptanceCases.js'

// Import pg only after validating the explicit local TEST target. Never loads dotenv.
const url=new URL(process.env.DATABASE_URL||'invalid:')
const database=decodeURIComponent(url.pathname.slice(1))
if(!['postgres:','postgresql:'].includes(url.protocol)||!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||
  !(database==='salonai_regression'||/(^|[_-])test([_-]|$)/i.test(database))||url.search||url.hash) throw Error('LEGAL_TEST_LOCAL_DATABASE_REQUIRED')
const {default:pg}=await import('pg')
const pool=new pg.Pool({connectionString:url.toString(),max:6,connectionTimeoutMillis:5000,statement_timeout:15000})
after(()=>pool.end())
const actual=(await pool.query('SELECT current_database() AS name')).rows[0].name
assert.equal(actual,database,'Actual TEST database mismatch')
for(const [name,run] of cases)test('legal DB: '+name,()=>withLegalFixture(pool,run))
test('legal DB: concurrent duplicate produces one receipt',()=>withLegalFixture(pool,async f=>{
 await f.seed();const b=body();const results=await Promise.all([f.service.accept(1,1,b),f.service.accept(1,1,b)])
 assert.equal(results.filter(r=>r.replayed).length,1);assert.equal(await f.count(),1)
 assert.equal(results[0].receipt.id,results[1].receipt.id)
}))
