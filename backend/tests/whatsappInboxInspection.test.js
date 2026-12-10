import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {inspectionOptions, runInboxInspection} from '../src/whatsapp/inboxInspection.js'
const args = ['--dev', '--database', 'salonai_dev', '--salon', '1', '--check']
const env = {DATABASE_URL:'postgres://user:secret@127.0.0.1/salonai_dev'}
test('inspection: local DEV options accept explicit database and salon', () => {
  assert.deepEqual(inspectionOptions(args, env), {database:'salonai_dev',salonId:'1',limit:5,accountId:null,phoneId:null})
})
test('inspection: staging requires matching explicit environment', () => {
  const a = ['--staging','--database','zrihtan_staging','--salon','1','--check']
  assert.equal(inspectionOptions(a, {APP_ENV:'staging',DATABASE_URL:'postgres://user:secret@db.internal/zrihtan_staging'}).database, 'zrihtan_staging')
  assert.throws(() => inspectionOptions(a, {DATABASE_URL:'postgres://localhost/zrihtan_staging'}))
})
for (const value of ['0','-1','1 OR 1=1','01','9223372036854775808','1.1']) test('inspection: rejects salon '+value, () => {
  const a = [...args]; a[4] = value; assert.throws(() => inspectionOptions(a,env))
})
for (const value of ['0','21','5.5','-1','1e1']) test('inspection: rejects limit '+value, () => assert.throws(() => inspectionOptions([...args,'--limit',value],env)))
test('inspection: supports bounded limit', () => assert.equal(inspectionOptions([...args,'--limit','20'],env).limit,20))
for (const patch of [
  {DATABASE_URL:'postgres://localhost/wrong'},
  {DATABASE_URL:'postgres://remote/salonai_dev'},
  {DATABASE_URL:'postgres://localhost/salonai_dev?options=anything'},
  {DATABASE_URL:'https://localhost/salonai_dev'},
  {APP_ENV:'production'}, {APP_ENV:'staging'}, {RENDER:'true'},
]) test('inspection: rejects unsafe environment '+JSON.stringify(patch), async () => {
  let created = false
  const result = await runInboxInspection(args, {...env,...patch}, async () => {created=true})
  assert.equal(result.exitCode,1); assert.equal(created,false)
  assert.equal(JSON.stringify(result).includes('secret'),false)
})
test('inspection: no apply or arbitrary flags', () => {
  assert.throws(() => inspectionOptions([...args,'--apply'],env))
  assert.throws(() => inspectionOptions(args.map(x => x==='--check'?'--apply':x),env))
})
function client(failure) {
  const queries = []; let ended = false
  return {
    queries, get ended(){return ended}, async connect(){if(failure==='connect')throw Error('SECRET_URL')}, async end(){ended=true},
    async query(sql, params) {
      queries.push({sql,params})
      if (sql.includes('current_database')) return {rows:[{database_name:failure==='identity'?'production':'salonai_dev'}]}
      if (sql.includes('FROM salons')) return {rows:failure==='salon'?[]:[{salon_id:'1'}]}
      if (sql.includes('FROM whatsapp_inbox_bindings')) {
        if(failure==='sql')throw Error('SECRET_SQL_AND_PAYLOAD')
        return {rows:[]}
      }
      if (sql.includes('count(*)')) return {rows:[{total_events:'0'}]}
      return {rows:[]}
    },
  }
}
test('inspection: transaction is read-only and always rolled back', async () => {
  const db=client(); const result=await runInboxInspection(args,env,async()=>db)
  assert.equal(result.exitCode,0); assert.equal(db.ended,true)
  assert.match(db.queries[0].sql,/REPEATABLE READ READ ONLY/)
  assert.equal(db.queries.at(-1).sql,'ROLLBACK')
  assert.equal(db.queries.some(q=>/\b(INSERT|UPDATE|DELETE|COMMIT)\b/.test(q.sql)),false)
  assert.equal(db.queries.some(q=>/payload|provider_id/.test(q.sql)),false)
  assert.equal(result.report.processing_performed,false)
})
for (const failure of ['connect','identity','salon','sql']) test('inspection: failure closes connection and hides detail '+failure, async () => {
  const db=client(failure); const result=await runInboxInspection(args,env,async()=>db)
  assert.equal(result.exitCode,1); assert.equal(db.ended,true)
  assert.equal(JSON.stringify(result).includes('SECRET'),false)
  if(failure!=='connect')assert.equal(db.queries.at(-1).sql,'ROLLBACK')
})
test('inspection: CLI help works without dependencies or database', () => {
  const script=fileURLToPath(new URL('../scripts/whatsapp-inbox-inspect.js',import.meta.url))
  const result=execFileSync(process.execPath,[script,'--help'],{encoding:'utf8',env:{...process.env,DATABASE_URL:''}})
  assert.match(result,/Read-only inbox inspection/)
})
