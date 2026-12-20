import {matchConfirmation} from '../src/whatsapp/bookingControl.js'
import assert from 'node:assert/strict'
import {preview} from '../src/whatsapp/bookingLanguage.js'
import {groupCatalog} from '../src/whatsapp/bookingCatalog.js'
import {identityFlow} from '../src/whatsapp/bookingIdentity.js'

const [mode,language='hr',...rest]=process.argv.slice(2)
if(!['--check','--demo'].includes(mode)||!['hr','en'].includes(language)||rest.length){
  console.error('Usage: --check | --demo hr|en')
  process.exitCode=1
}else{
  const log=(...args)=>{if(mode==='--demo')console.log(...args)}
  let scenarios=0
  for(const lang of mode==='--check'?['hr','en']:[language]){
    const en=lang==='en'
    for(const kind of ['new','existing','grooming','mixed']){
      const business=['new','existing'].includes(kind)?'hair':kind
      const clientId=kind==='new'?null:'5'
      const name=kind==='grooming'?(en?'Dog wash':'Pranje psa'):(en?'Haircut':'Šišanje')
      const pets=[{name:'Luna',id:'8',revision:1}]
      const identity=kind==='new'?await identityFlow(null,'1',null,business,lang):
        kind==='existing'?null:await identityFlow({query:async()=>({rows:pets})},'1',clientId,business,lang)
      const groups=groupCatalog([{id:'1',name,category:'Demo',price_cents:2500,default_duration_minutes:30,qualified:true}])
      const ask=preview({groups,language:lang,employees:[],timezone:'Europe/Zagreb',now:()=>Date.UTC(2027,0,20,10),
        durable:true,identity,pilot:{code:'123456',controlled:true},find:async()=>[9,11,14].map(hour=>({
          start:Date.UTC(2027,0,21,hour),employeeId:'1',employee:'Ana'
        }))})
      const steps=[(en?'I would like to book ':'Željela bih dogovoriti termin za ')+name,'1']
      if(identity)steps.push(kind==='new'?(en?'Iva Smith':'Iva Kovač'):kind==='mixed'?(en?'ME':'JA'):'Luna')
      steps.push(en?'YES 123456':'DA')
      log('\n'+(en?'SIMULATION':'SIMULACIJA')+' · '+(en?kind:({new:'Novi klijent',existing:'Postojeći klijent',grooming:'Ljubimac',mixed:'Mješoviti salon'})[kind]))
      let result
      for(const text of steps){
        log('> '+text)
        if(text==='DA'){
          const code=matchConfirmation({fresh:true,provider_id:'wamid.demo',
            snapshot:{code:'123456',clientId,conversation:result.snapshot}},{text:{body:text}},clientId)
          assert.equal(code,'123456')
          result=await ask('DA '+code)
        }else result=await ask(text)
        if(result.message)log(result.message)
      }
      assert.equal(result.confirmation?.service.name,name)
      if(kind==='grooming')assert.equal(result.confirmation.details.id,'8')
      if(kind==='new')assert.ok(result.confirmation.details.name)
      log(en?'Preview complete. No booking created.':'Pregled završen. Termin nije rezerviran.')
      scenarios++
    }
  }
  console.log(JSON.stringify({ok:true,scenarios,simulation:true,database_writes:0,booking_actions:0,messages_sent:0,ai_calls:0},null,2))
}
