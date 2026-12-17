import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const file=fileURLToPath(new URL('../scripts/whatsapp-opt-outs.js',import.meta.url))
const run=args=>spawnSync(process.execPath,[file,...args],{env:{...process.env,DATABASE_URL:'postgres://secret@localhost/salonai_dev',APP_ENV:'development'},encoding:'utf8'})
test('opt out help without database',()=>assert.equal(run(['--help']).status,0))
for(const flag of ['--run','--apply','--delete'])test('opt out rejects '+flag,()=>{
 const r=run(['--dev','--database','salonai_dev','--salon','1',flag])
 assert.equal(r.status,1);assert.equal(r.stderr.trim(),'WA_OPT_OUT_CHECK_FAILED')
})
