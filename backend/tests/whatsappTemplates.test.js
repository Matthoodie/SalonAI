import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {templateExamples,renderAppointmentDraft} from '../src/whatsapp/appointmentTemplates.js'
const input={kind:'confirmation',language:'hr',salon:'Studio',timezone:'Europe/Zagreb',startsAt:new Date('2027-01-01T23:00Z'),services:['Trim'],employee:'Ana'}
const render=patch=>renderAppointmentDraft({...input,...patch})
for(const x of templateExamples())test('draft '+x.kind+' '+x.language,()=>{
  assert.equal(x.delivery_authorized,false)
  assert.equal(x.draft,true)
  assert.equal(x.values.length,x.kind==='cancellation'?3:5)
  assert.deepEqual([...x.body.matchAll(/\{\{(\d+)\}\}/g)].map(m=>Number(m[1])),x.values.map((_,i)=>i+1))
  assert.ok(x.values.every(v=>x.preview.includes(v)))
  assert.equal(x.languageCode,x.language==='hr'?'hr':'en_US')
  assert.doesNotMatch(x.preview,/sutra|tomorrow|\{\{/i)
})
for(const [stamp,expected] of [
  ['2027-03-28T00:30Z','01:30 (UTC+01:00)'],['2027-03-28T01:30Z','03:30 (UTC+02:00)'],
  ['2027-10-31T00:30Z','02:30 (UTC+02:00)'],['2027-10-31T01:30Z','02:30 (UTC+01:00)']
])test('DST '+stamp,()=>assert.equal(render({startsAt:new Date(stamp)}).values[2],expected))
test('local midnight',()=>assert.deepEqual(render({}).values.slice(1,3),['02.01.2027.','00:00 (UTC+01:00)']))
test('salon date independent of server',()=>assert.equal(render({language:'en',timezone:'America/New_York'}).values[1],'01 Jan 2027'))
test('safe values and privacy',()=>{
  const text=render({services:['A  & B','C'],employee:'$&',client:'Hidden',notes:'Secret',pet:'Hidden'}).preview
  assert.ok(text.includes('A & B, C')&&text.includes('$&'))
  assert.doesNotMatch(text,/Hidden|Secret/)
})
test('cancellation minimal',()=>assert.doesNotMatch(render({kind:'cancellation'}).preview,/Ana|Trim/))
for(const [i,patch] of [{language:'de'},{language:'toString'},{kind:'__proto__'},{kind:'marketing'},
  {salon:''},{salon:'{{1}}'},{salon:'a\nb'},{employee:'\u202e'},{services:[]},{services:[null]},
  {services:Array(21).fill('a')},{services:Array(6).fill('a'.repeat(100))},{timezone:'Wrong/Zone'},
  {timezone:'+01:00'},{timezone:undefined},{startsAt:new Date(NaN)},{startsAt:'2027-01-01'}].entries())
  test('invalid draft '+i,()=>assert.throws(()=>render(patch),/WA_TEMPLATE/))
const cli=fileURLToPath(new URL('../scripts/whatsapp-templates.js',import.meta.url))
for(const action of ['--send','--approve','--publish','--preview','--check'])test('draft CLI '+action,()=>{
  const result=spawnSync(process.execPath,[cli,action],{encoding:'utf8'})
  assert.equal(result.status,['--preview','--check'].includes(action)?0:1)
  if(action==='--check')assert.equal(JSON.parse(result.stdout).templates,8)
})
