import test from 'node:test'
import assert from 'node:assert/strict'
import {groupCatalog,lookup,displayService} from '../src/whatsapp/bookingCatalog.js'
const row={id:'1',category:'Kosa',name:'Bojanje kose',price_cents:3250,default_duration_minutes:90,qualified:true}
const groups=groupCatalog([row,{...row,id:'2',name:'Pranje kose'},{...row,id:'3',name:'Šišanje'},
  {...row,id:'4',name:'Gel',category:'Nokti'},{...row,id:'5',name:'Farbanje izrasta'}])
for(const [q,expected] of [['farbanje',['1','5']],['bojenje',['1','5']],['boja',['1','5']],['sisanje',['3']],
  ['šišanje',['3']],['pranje',['2']],['wash',['2']],['Nokti',['4']],['gel',['4']],['drugo',[]],['',[]],
  ['farbanje izrasta',['5']],['haircut',['3']],['  PrAnJe   KOSE ',['2']]]){
  test('W3.2 search '+q,()=>assert.deepEqual(lookup(groups,q).map(x=>x.id),expected))
}
test('W3.2 duration and price',()=>assert.match(displayService(groups[0].items[0]),/1 h 30 min · 32,50/))
test('W3.2 category spacing and casing',()=>assert.equal(groupCatalog([row,{...row,id:'2',category:' kosa '}]).length,1))
test('W3.2 unqualified',()=>assert.match(displayService({...groups[0].items[0],qualified:false}),/upit salonu/))
test('W3.2 unclassified',()=>assert.equal(groupCatalog([{...row,category:null}])[0].category,'Ostalo'))
test('W3.2 zero price',()=>assert.match(displayService({...groups[0].items[0],price:0}),/0,00/))
test('W3.2 no negative prices',()=>assert.throws(()=>groupCatalog([{...row,price_cents:-1}])))
test('W3.2 natural order',()=>assert.equal(groupCatalog([{...row,name:'A10'},{...row,id:'2',name:'A2'}])[0].items[0].name,'A2'))
import {createBookingConversation} from '../src/whatsapp/bookingConversation.js'
test('W3.2 selected service with price shown once, then confirmed',()=>{
  const scope={salonId:'1',bindingId:'1',contactKey:'0'.repeat(64)}
  const service={...groups[0].items[0],slots:[{employeeId:'1',employee:'Ana',start:Date.UTC(2027,0,22,14)}]}
  const summary=displayService(service)
  const session=createBookingConversation({...scope,timezone:'Europe/Zagreb',language:'hr',services:[service],preselected:true,summary})
  const send=(id,body)=>session({...scope,id,kind:'message',payload:{type:'text',text:{body}}},Date.UTC(2027,0,20))
  const menu=send('1','1')
  assert.equal(menu.reply.split(service.name).length,2)
  assert.match(menu.reply,/15:00 · Ana/)
  assert.ok(send('2','1').reply.includes(summary))
  assert.equal(send('3','DA').phase,'proposal')
})

import {bookingGroups,bookingSearch} from '../src/whatsapp/bookingCatalog.js'
const mixed=groupCatalog([row,{...row,id:'2',name:'Bojanje kose 2',qualified:false},
  {...row,id:'3',name:'Pranje i feniranje',category:'Njega',qualified:false},
  {...row,id:'4',name:'Bojanje izrasta'},
  {...row,id:'5',name:'Bojanje kose 22'}])
test('W3.2 menu removes empty groups and keeps catalogue intact',()=>{
  const menu=bookingGroups(mixed)
  assert.equal(menu.length,1)
  assert.equal(menu[0].items.length,3)
  assert.equal(mixed.flatMap(g=>g.items).length,5)
})
test('W3.2 farbanje shows qualified choices',()=>{
  const r=bookingSearch(mixed,'farbanje')
  assert.equal(r.items.length,3)
  assert.ok(r.items.every(x=>x.qualified))
})
test('W3.2 service inquiry without a qualified employee',()=>{
  assert.deepEqual(bookingSearch(mixed,'pranje'),{items:[],askSalon:true})
})
test('W3.2 avoid substituting near matches for an exact unassigned service',()=>{
  assert.deepEqual(bookingSearch(mixed,'Bojanje kose 2'),{items:[],askSalon:true})
})
test('W3.2 unique exact name before partial variants',()=>{
  assert.deepEqual(bookingSearch(mixed,'bojanje kose').items.map(x=>x.id),['1'])
})
test('W3.2 missing term is not a request for salon contact',()=>{
  assert.deepEqual(bookingSearch(mixed,'masaža'),{items:[],askSalon:false})
})
