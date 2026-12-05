import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
const command=new URL('../scripts/legal-release-migrate.js',import.meta.url)
const run=(args,env={})=>spawnSync(process.execPath,[fileURLToPath(command),...args],{encoding:'utf8',env:{...process.env,...env}})
test('local migration help does not require environment or DB',()=>assert.equal(run(['--help'],{DATABASE_URL:''}).status,0))
for(const [title,url,args] of [
 ['remote host','postgres://agent@remote.invalid/salonai_test',['--test','--apply','--database','salonai_test']],
 ['DEV disguised as test','postgres://agent@127.0.0.1/salonai_dev',['--test','--apply','--database','salonai_dev']],
 ['database mismatch','postgres://agent@127.0.0.1/salonai_test',['--test','--apply','--database','another_test']],
 ['missing explicit target','postgres://agent@127.0.0.1/salonai_test',['--test','--apply']],
 ['query override','postgres://agent@127.0.0.1/salonai_test?host=remote.invalid',['--test','--apply','--database','salonai_test']]
])test('local migration rejects '+title+' before DB',()=>{const r=run(args,{DATABASE_URL:url,APP_ENV:'development',RENDER:''});assert.equal(r.status,1);assert.match(r.stderr,/LOCAL_(DATABASE|MIGRATION_ARGUMENTS)/);assert.doesNotMatch(r.stderr,/password|ECONN|remote.invalid/)})
