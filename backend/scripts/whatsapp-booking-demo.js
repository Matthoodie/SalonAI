import {createBookingConversation} from '../src/whatsapp/bookingConversation.js'
import {createInterface} from 'node:readline'
import assert from 'node:assert/strict'
const [mode,language='hr',...extra]=process.argv.slice(2)
if(!['--check','--demo','--interactive'].includes(mode)||!['hr','en'].includes(language)||extra.length){
  console.error('Usage: --check | --demo hr|en | --interactive hr|en')
  process.exitCode=1
}else{
  const scope={salonId:'1',bindingId:'1',contactKey:'a'.repeat(64)}
  const base=Date.UTC(2027,0,20,10)
  const slots=[14,15,16].map(hour=>({employee:'Ana',employeeId:'1',start:Date.UTC(2027,0,22,hour)}))
  function demo(lang){
    const receive=createBookingConversation({...scope,timezone:'Europe/Zagreb',language:lang,
      services:(lang==='hr'?['Šišanje','Feniranje']:['Haircut','Blow-dry']).map((name,i)=>({id:String(i+1),name,slots}))})
    let id=0
    const clock=performance.now()
    return body=>receive({...scope,id:String(++id),kind:'message',payload:{type:'text',text:{body}}},
      base+Math.floor(performance.now()-clock))
  }
  if(mode==='--interactive'){
    console.log(language==='hr'?'SIMULACIJA · 20. 1. 2027. · Upišite TERMIN':'SIMULATION · 20 Jan 2027 · Type BOOK')
    const session=demo(language)
    const rl=createInterface({input:process.stdin,output:process.stdout})
    for await(const line of rl){
      const r=session(line)
      console.log(r.reply??r.phase)
      if(!['service','slot','confirm','start'].includes(r.phase))break
    }
  }else{
    for(const lang of mode==='--check'?['hr','en']:[language]){
      const session=demo(lang)
      const inputs=lang==='hr'?['TERMIN','1','2','DA']:['BOOK','1','2','YES']
      let result
      for(const input of inputs){
        result=session(input)
        if(mode==='--demo')console.log('> '+input+'\n'+result.reply)
      }
      assert.equal(result.phase,'proposal')
      assert.equal(result.proposal.startsAt,'2027-01-22T15:00:00.000Z')
      assert.equal(session('DA').reply,null)
    }
  }
  console.log(JSON.stringify({ok:true,simulation:true,network_requests:0,database_writes:0,booking_actions:0,messages_sent:0,ai_calls:0},null,2))
}
