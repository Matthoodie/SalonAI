import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {classifyReply,dispatchPilot,templateFingerprint} from '../src/whatsapp/dispatch.js'
import {templateExamples} from '../src/whatsapp/appointmentTemplates.js'
const message={id:'wamid.test'}
for(const [i,[status,body,expected]] of [
  [200,{messages:[message]},'accepted'],[200,null,'unknown'],[200,{},'unknown'],
  [200,{messages:[{id:'raw'}]},'unknown'],[200,{messages:[message,message]},'unknown'],
  [200,{error:{code:1},messages:[message]},'unknown'],[201,{messages:[message]},'accepted'],
  [302,{},'unknown'],[400,{error:{code:1}},'rejected'],[401,{error:{code:190}},'rejected'],
  [403,{error:{code:2}},'rejected'],[404,{error:{code:3}},'rejected'],[422,{error:{code:4}},'rejected'],
  [408,{error:{code:1}},'unknown'],[429,{error:{code:1}},'unknown'],[500,{error:{code:1}},'unknown'],
  [503,{},'unknown'],[400,{},'unknown']
].entries())test('dispatch response '+i,()=>assert.equal(classifyReply(status,body).state,expected))
test('approval digest binds account, sender, language, category and text',()=>{
  const scope={accountId:'11111111',phoneId:'22222222'}
  const drafts=templateExamples()
  const hashes=drafts.map(x=>templateFingerprint(scope,x))
  assert.equal(new Set(hashes).size,8)
  for(const key of ['body','name','languageCode','proposedCategory'])
    assert.notEqual(hashes[0],templateFingerprint(scope,{...drafts[0],[key]:'x'}))
  for(const key of ['accountId','phoneId'])
    assert.notEqual(hashes[0],templateFingerprint({...scope,[key]:'x'},drafts[0]))
})
test('pilot disabled by default',async()=>assert.rejects(dispatchPilot(null,'1'),/WA_DISPATCH_DENIED/))
const cli=fileURLToPath(new URL('../scripts/whatsapp-dispatch.js',import.meta.url))
for(const action of ['--send','--apply','--run','--enable','--reply-once']){
  test('dispatch CLI rejects '+action,()=>{
    const r=spawnSync(process.execPath,[cli,'--test','--database','local_test','--salon','1',action],
      {encoding:'utf8',env:{...process.env,DATABASE_URL:'postgres://localhost/local_test'}})
    assert.equal(r.status,1)
    assert.equal(r.stderr.trim(),'WA_DISPATCH_CHECK_FAILED')
  })
}
