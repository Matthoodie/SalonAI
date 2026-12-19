import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {createBookingConversation,limits} from '../src/whatsapp/bookingConversation.js'

const scope={salonId:'1',bindingId:'2',contactKey:'a'.repeat(64)}
const now=Date.UTC(2027,0,20,10)
const slot={employeeId:'8',employee:'Ana',start:now+3600000}
const service={name:'Šišanje',id:'7',slots:[slot]}
const cfg={...scope,timezone:'Europe/Zagreb',language:'hr',services:[service]}
function session(options={}){
  const receive=createBookingConversation({...cfg,...options})
  let id=0
  return (body,time=now,patch={})=>receive({...scope,id:String(++id),kind:'message',payload:{type:'text',text:{body}},...patch},time)
}
for(const [language,begin,yes] of [['hr','termin','DA'],['en','book','YES']]){
  test('W3.1 '+language+' proposal only after explicit confirmation',()=>{
    const send=session({language})
    assert.equal(send(begin).phase,'service')
    assert.equal(send('1').phase,'slot')
    const confirm=send('1')
    assert.equal(confirm.phase,'confirm')
    assert.equal(confirm.proposal,undefined)
    assert.match(confirm.reply,/12:00/)
    const r=send(yes)
    assert.equal(r.phase,'proposal')
    assert.deepEqual(r.proposal,{salonId:'1',bindingId:'2',employeeId:'8',serviceId:'7',startsAt:new Date(slot.start).toISOString()})
    assert.equal(send(yes).reply,null)
    assert.equal(send(yes).proposal,undefined)
  })
}
for(const text of ['STOP',' stop ','ODJAVA','Unsubscribe','\tOdjava\n']){
  test('W3.1 silent stop '+JSON.stringify(text),()=>{
    const s=session()
    s('sisanje');s('1')
    assert.deepEqual(s(text),{phase:'stopped',reason:'opt_out',reply:null})
    assert.equal(s('DA').reply,null)
  })
}
for(const word of ['NE','odustani','CANCEL','quit']){
  test('W3.1 cancel '+word,()=>{
    const s=session()
    s('termin');s('1');s('1')
    assert.equal(s(word).phase,'cancelled')
    assert.equal(s('da').reply,null)
  })
}
for(const text of ['osoba','salon','help','agent','human','x'.repeat(201)]){
  test('W3.1 handoff '+text.slice(0,12),()=>{
    const s=session()
    assert.equal(s(text).phase,'handoff')
    assert.equal(s('termin').reply,null)
  })
}
for(const patch of [{salonId:'2'},{bindingId:'1'},{contactKey:'b'.repeat(64)},{id:'0'}]){
  test('W3.1 invalid scope '+Object.keys(patch)[0],()=>{
    const s=session()
    assert.throws(()=>s('termin',now,patch),/WA_BOOKING_INPUT/)
    assert.equal(s('termin').phase,'service')
  })
}
test('W3.1 exact service name without accents',()=>assert.equal(session()(' SISANJE ').phase,'slot'))
test('W3.1 ignores metadata',()=>assert.equal(session()('DA',now,{kind:'status'}).reply,null))
test('W3.1 no catalogue',()=>assert.equal(session({services:[]})('termin').phase,'handoff'))
test('W3.1 no upcoming times',()=>assert.equal(session()('sisanje',slot.start).phase,'handoff'))
test('W3.1 reply limit and no reflection',()=>{
  const s=session()
  const answers=Array.from({length:20},()=>s('PRIVATE_INPUT'))
  assert.equal(answers.filter(x=>x.reply).length,2)
  assert.equal(answers[1].phase,'handoff')
  assert.doesNotMatch(JSON.stringify(answers),/PRIVATE_INPUT/)
  assert.equal(limits.replies,6)
})
test('W3.1 count mistakes across phases',()=>{
  const s=session()
  s('termin');s('9');s('1')
  assert.equal(s('99').phase,'handoff')
  assert.equal(s('1').reply,null)
})
test('W3.1 duplicate selection never advances state or refreshes timeout',()=>{
  const s=session()
  s('termin');s('1')
  assert.equal(s('1',now+899999,{id:'2'}).reason,'duplicate')
  assert.equal(s('1',now+900000).phase,'expired')
  assert.equal(s('da',now+900001).reply,null)
})
test('W3.1 last second before idle limit',()=>{
  const s=session()
  s('termin')
  assert.equal(s('1',now+899999).phase,'slot')
})
test('W3.1 elapsed time invalidates confirmation',()=>{
  const s=session()
  s('sisanje',slot.start-60000);s('1',slot.start-59999)
  assert.equal(s('da',slot.start).phase,'handoff')
})
test('W3.1 sorted, bounded offers',()=>{
  const slots=[5,4,3,2,1].map(n=>({...slot,start:now+n*3600000}))
  const s=session({services:[{...service,slots}]})
  const list=s('sisanje')
  assert.equal(list.reply.split('\n').length,4)
  s('3')
  assert.equal(s('da').proposal.startsAt,new Date(now+10800000).toISOString())
})
test('W3.1 never accepts numerical confirmation',()=>{
  const s=session()
  s('sisanje');s('1')
  assert.equal(s('1').proposal,undefined)
  assert.equal(s('DA!').phase,'handoff')
})
test('W3.1 independent contact sessions',()=>{
  const a=session(),b=session()
  a('termin');a('1')
  assert.equal(b('1').phase,'start')
  assert.equal(a('1').phase,'confirm')
})
for(const [key,value] of Object.entries({language:'de',timezone:'Bogus/Zone',services:[service,service],salonId:'0',contactKey:'raw'})){
  test('W3.1 reject '+key,()=>assert.throws(()=>session({[key]:value})))
}
for(const mode of ['--check','--demo','--interactive','--send']){
  test('W3.1 CLI '+mode,()=>{
    const r=spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/whatsapp-booking-demo.js',import.meta.url)),mode],
      {input:'TERMIN\n1\n2\nDA\n',encoding:'utf8',timeout:8000})
    if(mode==='--send')return assert.equal(r.status,1)
    assert.equal(r.status,0,r.stderr)
    for(const key of ['ai_calls','network_requests','database_writes','messages_sent','booking_actions'])
      assert.ok(r.stdout.includes('"'+key+'": 0'))
    if(mode!=='--check')assert.match(r.stdout,/još nije rezerviran/)
  })
}
