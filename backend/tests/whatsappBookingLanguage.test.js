import test from 'node:test'
import assert from 'node:assert/strict'
import {understand,preview} from '../src/whatsapp/bookingLanguage.js'
const employees=[{id:'4',name:'Ana Kovač'}],timezone='Europe/Zagreb',now=Date.parse('2026-12-20T23:30:00Z')
const parse=s=>understand(s,employees,timezone,now)
for(const [input,expected] of [
  ['Imate li sutra nešto slobodno za šišanje?',{date:'2026-12-22',term:'sisanje'}],
  ['Može farbanje u petak nakon 16 sati?',{term:'farbanje',date:'2026-12-25',from:'16:01'}],
  ['Htio bih se naručiti kod Ane.',{term:'',employee:'4'}],
  ['Koliko košta feniranje duge kose?',{price:true,term:'feniranje duga kosa'}],
  ['cijena muškog šišanja',{price:true,term:'musko sisanje'}],
  ['danas u 15:30',{date:'2026-12-21',from:'15:30',to:'15:30'}],
  ['prekosutra poslije 15',{date:'2026-12-23',from:'15:01'}],
  ['u nedjelju prije 13',{date:'2026-12-27',to:'12:59'}],
  ['u ponedjeljak od 15',{date:'2026-12-21',from:'15:00'}],
  ['nakon 15.30',{from:'15:31'}],['do 16',{to:'16:00'}],
  ['sutra ujutro',{to:'11:59'}],['popodne',{from:'12:00'}],['navečer',{from:'18:00'}],
  ['Can I book a haircut tomorrow after 15 with Ana?',{term:'haircut',employee:'4',from:'15:01'}],
  ['how much is a blow dry?',{term:'blowdry',price:true}],
  ['kod Ane Kovač',{employee:'4'}],['kod Ive',{staffError:true}],
  ['u 24:00',{invalid:true}],['u 16:60',{invalid:true}],['sutra danas',{invalid:true}],
  ['prije 0',{invalid:true}],['nakon 23:59',{invalid:true}],['u 12 u 13',{invalid:true}],
  ['pranje i feniranje',{term:'pranje feniranje'}],['Može neki drugi termin?',{more:true}],
  ['Može ranije?',{earlier:true}],['STOP',{end:true}],['odjava',{end:true}],['ne',{end:true}],
  ['salon',{help:true}],['x'.repeat(201),{end:true}]
])test('W3.4 '+input.slice(0,40),()=>assert.partialDeepStrictEqual(parse(input),expected))
const groups=[{items:['Muško šišanje','Žensko šišanje','Feniranje - duga kosa','Pranje'].map((name,i)=>({
  name,id:String(i+1),qualified:i!==3,category:'Kosa',minutes:30,price:1800
}))}]
const chat=(options={})=>preview({groups,employees,timezone,language:'hr',now:()=>now,find:async()=>[{start:now+3600000,employee:'Ana'}],...options})
test('W3.4 ambiguous first name',()=>assert.ok(understand('kod Ane',[...employees,{id:'6',name:'Ana Ivić'}],timezone,now).staffError))
test('W3.4 free price query',async()=>assert.match((await chat({find:assert.fail})('Koliko košta feniranje duge kose?')).message,/18,00/))
test('W3.4 unqualified',async()=>assert.match((await chat({find:assert.fail})('pranje')).message,/salonu/))
test('W3.4 refusal',async()=>assert.equal((await chat()('ne')).done,true))
test('W3.4 bounded handoff',async()=>{const ask=chat();await ask('xyz');assert.equal((await ask('xyz')).done,true);assert.equal((await ask('šišanje')).message,'')})
test('W3.4 idle expiry',async()=>{let t=now;const ask=chat({now:()=>t});t+=900000;assert.equal((await ask('šišanje')).done,true)})
test('W3.4 six turns',async()=>{const ask=chat();for(let i=1;i<=6;i++)assert.equal((await ask('šišanje')).done,i===6)})
test('W3.4 preview only',async()=>{const ask=chat();await ask('šišanje');await ask('1');await ask('1');assert.match((await ask('DA')).message,/nije rezerviran/)})
test('W3.4 employee retained',async()=>{let filter;const ask=chat({find:async(s,t,f)=>{filter=f;return []}});await ask('kod Ane sutra');await ask('muško šišanje');assert.equal(filter.employee,'4');assert.equal(filter.date,'2026-12-22')})
test('W3.4 next and earlier',async()=>{const seen=[];const ask=chat({find:async(s,t,f)=>{seen.push(f);return [{start:now+1000,employee:'Ana'}]}});await ask('muško šišanje nakon 13');await ask('dalje');await ask('ranije');assert.equal(seen[1].after,now+1000);assert.equal(seen[2].before,now+1000)})
test('W3.4 price followup',async()=>{const ask=chat({find:assert.fail});await ask('Koliko košta?');assert.match((await ask('muško šišanje')).message,/18,00/)})
test('W3.4 earlier natural',()=>assert.ok(parse('Imate li nešto ranije?').earlier))
test('W3.4 preserve genitive',()=>assert.equal(parse('bojanje cijele kose').term,'bojanje cijele kose'))
test('W3.4 service clarification keeps day',async()=>{let date;const ask=chat({find:async(s,t,f)=>{date=f.date;return []}});await ask('sutra šišanje');await ask('muško šišanje');assert.equal(date,'2026-12-22')})
for(const [i,d] of ['pon','uto','sri','čet','pet','sub','ned'].entries()){
  test('W3.4 short day '+d,()=>assert.partialDeepStrictEqual(parse('šišanje '+d+' 15h'),{term:'sisanje',date:'2026-12-'+(21+i),from:'15:00',to:'15:00'}))
}
test('W3.4 minutes',()=>assert.equal(parse('pon. 15:30').from,'15:30'))
test('W3.4 invalid time',()=>assert.ok(parse('pon 25h').invalid))
test('W3.4 two times',()=>assert.ok(parse('pon 12h 13h').invalid))
test('W3.4 Marko',()=>assert.equal(understand('kod Marka',[{id:'37',name:'Marko Jurić'}],timezone,now).employee,'37'))
test('W3.4 two Anas',()=>assert.equal(understand('kod Ane Kovač',[...employees,{id:'6',name:'Ana Ivić'}],timezone,now).employee,'4'))
test('W3.4 operator transcript',async()=>{
  const seen=[]
  const ask=chat({find:async(s,t,f)=>{seen.push([s.name,f]);return []}})
  await ask('Htio bih se naručiti kod Ane.')
  assert.match((await ask('Muško šišanje')).message,/BILO TKO/)
  assert.match((await ask('Može neki drugi termin?')).message,/Muško šišanje/)
  await ask('šišanje pon 15h')
  assert.deepEqual(seen.at(-1),['Muško šišanje',{employee:'4',date:'2026-12-21',from:'15:00',to:'15:00'}])
  assert.equal(seen.length,2)
})
test('W3.4 explicitly relax employee only',async()=>{
  const seen=[]
  const ask=chat({employees:[{...employees[0],services:[]}],find:async(s,t,f)=>{seen.push(f);return []}})
  assert.match((await ask('muško šišanje kod Ane pon 15h')).message,/nije dodijeljena/)
  await ask('BILO TKO')
  assert.deepEqual(seen.at(-1),{date:'2026-12-21',from:'15:00',to:'15:00'})
})
test('W3.4 explicitly relax time only',async()=>{
  const seen=[]
  const ask=chat({find:async(s,t,f)=>{seen.push(f);return []}})
  await ask('muško šišanje kod Ane pon 15h')
  await ask('BILO KADA')
  assert.deepEqual(seen.at(-1),{employee:'4'})
})
