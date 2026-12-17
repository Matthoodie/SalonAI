const hr={
 renew:'Ponovno prijavi', renewed:'Ponovna prijava',partial:'Odjava se i dalje primjenjuje na svrhe bez nove odluke.',
 reconfirm:'Potvrđujem novu prijavu nakon odjave samo za odabranu svrhu i novi potpisani obrazac.',
 title:'WhatsApp komunikacija', read:'Samo pregled', refresh:'Osvježi', loading:'Učitavam dopuštenja…',
 error:'Dopuštenja trenutačno nisu dostupna.', denied:'Nemate pristup dopuštenjima ovog klijenta.',
 inactive:'Klijent je arhiviran.', missing:'Za ovog klijenta nema valjanog broja telefona.',
 blocked:'Primljena je odjava za ovaj broj. Obje vrste poruka su blokirane.',
 appointment_updates:'Obavijesti o terminima', reminders:'Podsjetnici',
 granted:'Odobreno', withdrawn:'Povučeno', unknown:'Nije evidentirano', disabled:'Neaktivno',
 history:'Povijest odluka', empty:'Još nema evidentiranih odluka.', limited:'Prikazano je 20 najnovijih odluka.',
 owner:'Vlasnik',admin:'Administrator',legacy:'Uloga nije zabilježena', earlier:'Raniji kontakt',
 grant:'Evidentiraj dopuštenje', withdraw:'Evidentiraj povlačenje',
 evidence:'Referenca potpisanog obrasca (UUID v4)', lang:'Jezik obrasca',
 confirm:'Potvrđujem da potpisani obrazac odgovara ovom klijentu, svrsi i odluci.',
 save:'Spremi odluku',cancel:'Odustani', saving:'Spremam…', saved:'Odluka je spremljena.',
 conflict:'Podaci su se promijenili ili je odluka blokirana. Provjerite osvježeni prikaz.',
 uncertain:'Spremanje nije potvrđeno. Provjerite povijest prije novog unosa.',
 invalid:'Unesite valjanu referencu obrasca.', test:'Samo za testne podatke. Spremanje ne šalje poruku.'
}
const en={
 renew:'Re-enrol', renewed:'Re-enrolment',partial:'The opt-out still applies to purposes without a new decision.',
 reconfirm:'I confirm re-enrolment after the opt-out for this purpose only, using a new signed form.',
 title:'WhatsApp communication',read:'Read only',refresh:'Refresh',loading:'Loading permissions…',
 error:'Permissions are currently unavailable.',denied:'You cannot view permissions for this client.',
 inactive:'This client is archived.',missing:'This client has no valid phone number.',
 blocked:'This number has opted out. Both message types are blocked.',
 appointment_updates:'Appointment updates',reminders:'Reminders',
 granted:'Granted',withdrawn:'Withdrawn',unknown:'Not recorded',disabled:'Inactive',
 history:'Decision history',empty:'No decisions recorded yet.',limited:'Showing the 20 most recent decisions.',
 owner:'Owner',admin:'Administrator',legacy:'Role unavailable',earlier:'Previous contact',
 grant:'Record permission',withdraw:'Record withdrawal',evidence:'Signed form reference (UUID v4)',lang:'Form language',
 confirm:'I confirm that the signed form matches this client, purpose and decision.',
 save:'Save decision',cancel:'Cancel',saving:'Saving…',saved:'Decision saved.',
 conflict:'The information changed or the decision is blocked. Review the refreshed status.',
 uncertain:'Save unconfirmed. Check the history before entering another decision.',
 invalid:'Enter a valid form reference.',test:'Test data only. Saving does not send a message.'
}
export const permissionText=language=>language==='en'?en:hr
