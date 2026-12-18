import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {liveScope,postTestReply} from '../src/whatsapp/testDelivery.js'
const scope={phoneId:'123456789',recipient:'385910000000'}
for(const [http,body,state] of [
  [200,{messages:[{id:'wamid.test'}]},'accepted'],
  [200,{messages:[]},'unknown'],[200,{messages:[{id:'x'}]},'unknown'],
  [200,{messages:[{id:'wamid.1'},{id:'wamid.2'}]},'unknown'],
  [400,{error:{code:1}},'rejected'],[401,{error:{code:190}},'rejected'],
  [403,{error:{code:10}},'rejected'],[429,{error:{code:4}},'unknown'],
  [500,{error:{code:1}},'unknown'],[408,{},'unknown'],[302,{},'unknown'],
  [200,null,'unknown']
]){
  test('delivery '+http+' '+JSON.stringify(body),async()=>{
    let calls=0
    const r=await postTestReply(async(url,opts)=>{
      calls++
      return {status:http,json:async()=>body}
    },scope,'fixture')
    assert.equal(r.state,state)
    assert.equal(calls,1)
  })
}
test('fixed POST and no redirect',async()=>{
  let captured
  await postTestReply(async(url,opts)=>{captured={url,opts};throw Error('offline')},scope,'fixture')
  assert.equal(captured.url,'https://graph.facebook.com/v27.0/123456789/messages')
  assert.equal(captured.opts.method,'POST')
  assert.equal(captured.opts.redirect,'error')
  const body=JSON.parse(captured.opts.body)
  assert.equal(body.to,scope.recipient)
  assert.equal(body.type,'text')
  assert.equal(body.text.preview_url,false)
  assert.doesNotMatch(captured.opts.body,/fixture/)
})
test('timeout redacted and never retried',async()=>{
  let calls=0
  const r=await postTestReply(async()=>{calls++;throw Error('secret')},scope,'fixture')
  assert.deepEqual(r,{state:'unknown'})
  assert.equal(calls,1)
})
test('unexpected JSON',async()=>{
  assert.deepEqual(await postTestReply(async()=>({status:200,json(){throw Error()}}),scope,'fixture'),{state:'unknown'})
})
for(const x of ['','+385123456','001234567','123','1234567890123456']){
  test('invalid destination '+x,async()=>{
    let calls=0
    await postTestReply(async()=>{calls++},{...scope,recipient:x},'fixture')
    assert.equal(calls,0)
  })
}
const env={APP_ENV:'staging',RENDER:'true',WHATSAPP_WEBHOOK_MODE:'receive-only',WHATSAPP_APP_SECRET:'a'.repeat(32),
  WHATSAPP_VERIFY_TOKEN:'b'.repeat(32),WHATSAPP_MESSAGING_ACCOUNT_ID:'11111111',WHATSAPP_PHONE_NUMBER_ID:'22222222',W16_CONFIRM:'ONE_TEST_REPLY'}
for(const patch of [{},{APP_ENV:'production'},{RENDER:'false'},{W16_CONFIRM:''},{WHATSAPP_WEBHOOK_MODE:'disabled'}]){
  test('unapproved resources '+JSON.stringify(patch),()=>{
    assert.throws(()=>liveScope({...env,...patch},scope.recipient,'c'.repeat(40)))
  })
}
for(const action of ['--run','--send','--reply-once']){
  test('local CLI refuses '+action,()=>{
    const r=spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/whatsapp-test-delivery.js',import.meta.url)),
      '--test','--database','local_test','--salon','1',action],{encoding:'utf8',env:{...process.env,DATABASE_URL:'postgres://localhost/local_test'}})
    assert.equal(r.status,1)
    assert.match(r.stderr,/WA_TEST_DELIVERY_CHECK_REQUIRED/)
  })
}
