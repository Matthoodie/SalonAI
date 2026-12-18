import test from 'node:test'
import assert from 'node:assert/strict'
import {validateOutbox,enqueueOutbox,cancelOutbox} from '../src/whatsapp/outbox.js'
const valid={salonId:'1',bindingId:'2',appointmentId:'3',clientId:'4',kind:'confirmation',
  scheduledAt:'2030-05-01T10:00:00.000Z'}
for(const kind of ['confirmation','reminder','change','cancellation'])
  test('outbox accepts '+kind,()=>validateOutbox({...valid,kind}))
for(const [field,value] of Object.entries({salonId:'0',bindingId:'9223372036854775808',appointmentId:1,
  clientId:'01',kind:'marketing',scheduledAt:'2030-02-31T10:00:00.000Z',phone:'x',body:'x',token:'x'}))
  test('outbox denies '+field,async()=>assert.rejects(enqueueOutbox(null,{...valid,[field]:value}),{code:'WA_OUTBOX_INPUT'}))
test('outbox requires UTC',()=>assert.throws(()=>validateOutbox({...valid,scheduledAt:'2030-05-01T10:00:00'})))
test('outbox rejects arbitrary reason',async()=>assert.rejects(cancelOutbox(null,{salonId:'1',outboxId:'1',reason:'text'}),{code:'WA_OUTBOX_INPUT'}))
test('outbox sanitizes DB errors',async()=>assert.rejects(enqueueOutbox({query(){throw Error('SECRET')}},valid),{message:'WA_OUTBOX_DB'}))
