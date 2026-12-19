import {fold} from './bookingCatalog.js'

export function fullName(text){
  if(typeof text!=='string'||/[\p{C}\p{Zl}\p{Zp}]/u.test(text))return null
  const name=text.normalize('NFC').trim().replace(/ +/g,' ')
  const parts=name.split(' ')
  if(name.length>100||parts.length<2||parts.length>5)return null
  if(parts.some(part=>!/^\p{L}+(?:[-'’]\p{L}+)*$/u.test(part)))return null
  if(/\b(da|ne|yes|no|stop|odjava|cancel|termin|salon|help|pomoc|necu|hvala|please|sutra|neka|moze)\b/.test(fold(name)))return null
  return name
}

export function identityPrompt(business,clientId,en){
  if(business==='grooming')return en?'Enter your pet’s name.':'Kako se zove vaš ljubimac?'
  if(business==='mixed'&&clientId)return en?'Reply ME or PET followed by the name.':'Za sebe napišite JA, za ljubimca LJUBIMAC i ime.'
  if(!clientId)return en?'For a personal booking enter NAME and your full name. We create your client profile only after confirmation.':
    'Za termin za osobu napišite IME pa ime i prezime. Profil klijenta otvorit ćemo tek nakon potvrde.'
  return null
}

export function resolveDetails({business,clientId,pets},text){
  if(typeof text!=='string'||text.length>120||/[\p{C}\p{Zl}\p{Zp}]/u.test(text))return null
  const input=text.trim()
  if(!clientId){
    if(business==='grooming')return null
    const name=fullName(input.match(/^(?:ime|name) +(.+)$/iu)?.[1])
    return name?{type:'person',name}:null
  }
  if(business==='mixed'&&/^(ja|me)$/i.test(input))return {type:'person'}
  if(business!=='mixed'&&business!=='grooming')return null
  const key=business==='mixed'?input.match(/^(?:ljubimac|pet) +(.+)$/iu)?.[1]:input
  if(!key||!fold(key))return null
  const matches=pets.filter(p=>fold(p.name)===fold(key))
  if(matches.length!==1)return null
  const {id,name,revision}=matches[0]
  if(/[\p{C}\p{Zl}\p{Zp}]/u.test(name))return null
  return {type:'pet',id,name,revision}
}

export async function identityFlow(db,salonId,clientId,business,language){
  const en=language==='en'
  const prompt=!clientId&&business!=='grooming'?
    (en?'Your first and last name? Your profile is created only after confirmation.':
      'Vaše ime i prezime? Profil otvaramo tek nakon potvrde.'):identityPrompt(business,clientId,en)
  if(!prompt)return null
  return {prompt,resolve:async text=>{
    if(!clientId&&!/^(ime|name) /i.test(text.trim()))text='IME '+text.trim()
    const pets=clientId?(await db.query(`SELECT id::text,name,revision FROM client_pets
      WHERE salon_id=$1 AND client_id=$2 AND active ORDER BY id LIMIT 51`,[salonId,clientId])).rows:[]
    if(pets.length>50&&!(business==='mixed'&&/^(ja|me)$/i.test(text.trim())))return null
    return resolveDetails({business,clientId,pets},text)
  }}
}
