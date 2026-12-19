import test from 'node:test'
import assert from 'node:assert/strict'
import {fullName,resolveDetails,identityPrompt} from '../src/whatsapp/bookingIdentity.js'
import {understand} from '../src/whatsapp/bookingLanguage.js'

for(const input of [null,'','Ana','Ana 123','Ana\nKovač','Ne hvala','DA 123456','Ana <Kovač>','a'.repeat(101)+' B']){
  test('W4.2 rejects invalid name '+String(input).slice(0,12),()=>assert.equal(fullName(input),null))
}
for(const input of ['Iva Kovač','Ana-Marija Šarić','Mia O’Connor']){
  test('W4.2 full name '+input,()=>assert.equal(fullName(input),input))
}
const pet={id:'8',name:'Žućo',revision:3}
const owner={clientId:'1',business:'grooming',pets:[pet]}
test('W4.2 pet diacritics',()=>assert.deepEqual(resolveDetails(owner,'zuco'),{type:'pet',...pet}))
test('W4.2 ambiguous pet',()=>assert.equal(resolveDetails({...owner,pets:[pet,pet]},'zuco'),null))
test('W4.2 mixed personal',()=>assert.deepEqual(resolveDetails({...owner,business:'mixed'},'ja'),{type:'person'}))
test('W4.2 never list pets',()=>assert.doesNotMatch(identityPrompt('grooming','1',false),/Žućo/))
test('W4.2 no automatic pet creation',()=>assert.equal(resolveDetails({...owner,clientId:null},'IME Iva Kovač'),null))
test('W4.2 name marker required',()=>assert.equal(resolveDetails({business:'hair',clientId:null},'Iva Kovač'),null))
for(const [input,term] of [
  ['Željela bih dogovoriti termin za feniranje','feniranje'],
  ['Dobar dan, želio bih se naručiti na brijanje','brijanje'],
  ['I would like to schedule an appointment for a haircut','haircut'],
  ['Mogu li rezervirati termin za pranje psa?','pranje psa']
])test('W4.2 '+input,()=>assert.equal(understand(input,[],'Europe/Zagreb',Date.now()).term,term))
