# L2: dokumenti i uvjeti u aplikaciji

Polazni commit: f2eafae. Paket ne dodaje migracije ni ovisnosti.

## Ponasanje

- Prijavljen korisnik vidi sedam skupina dokumenata na HR/EN.
- Svi dokumenti ostaju u pripremi. Nacrti, interne putanje i hash vrijednosti nisu izlozeni API-jem.
- Vlasnik vidi najvise 100 svojih prihvata za izricito odabrani salon. Admin i zaposlenik nemaju pristup toj evidenciji.
- Identitet dolazi iz postojece Clerk provjere, a clanstvo se ponovno provjerava u bazi.
- Nema kontrola za prihvat. POST /api/legal/receipts vraca 409 LEGAL_ACCEPTANCE_DISABLED nakon autentikacije.
- GET /api/legal/documents?language=hr|en vraca samo status nacrta.
- GET /api/legal/receipts zahtijeva x-salon-id i vlasnicku ulogu.
- Odgovori imaju private, no-store. UI koristi postojeci authenticatedFetch.
- Zatvaranje dijaloga ili promjena korisnika/salona prekida UI zahtjeve; zakasnjeli odgovori se odbacuju.
- Render runtime cita samo backend/src/legal/documentCatalog.json; ne treba pristup internim Markdown dokumentima izvan backend direktorija.

## Granice

Ovo je prikaz statusa i postojecih potvrda, ne objava tekstova i ne aktiviranje prihvata.
Odobrena izdanja, njihov prikaz i aktiviranje prihvata zahtijevaju zasebnu uskladenu implementaciju nakon dovrsetka dokumenata.
Hoodie Media jos nije registrirani pruzatelj prema dosad potvrdenim informacijama.
Ovaj paket ne zatvara cijelu L2 fazu i ne odobrava javni ili komercijalni launch.

## Provjere prije isporuke

- 30 testova API-ja i statusa dokumenata: PASS.
- 412 frontend testova (396 postojecih i 16 novih): PASS.
- Frontend produkcijski build: PASS.
- Izolirana provjera React sucelja: HR/EN, statusi, vlasnik/zaposlenik, prekid zahtjeva, zakasnjeli odgovor, greska, zatvaranje i povrat fokusa: PASS.
- Puna backend regresija na korisnikovoj TEST bazi izvodi se nakon lokalne instalacije; nije zamijenjena izoliranim testovima.

## Lokalni prihvat

Ponovno pokrenuti backend nakon instalacije, frontend osvjeziti.
U salonu otvoriti Dokumenti i uvjeti: sedam stavki U pripremi, bez Prihvati gumba.
Vlasnik salona bez prethodnih prihvata vidi praznu evidenciju. Greska pri dohvatima nije predstavljena kao prazna evidencija.
Provjeriti engleski jezik, tamnu temu, mobilni prikaz, Escape/zatvaranje, prijavu i odjavu.
Na pocetnom ekranu bez salona dostupni su statusi dokumenata bez evidencije salona.

## Objava

Nakon lokalnih provjera i commita objaviti najprije backend, zatim frontend, oba s istog commita.
Nema nove migracije; staging-migrate --check treba i dalje pokazati 44 primijenjene i 0 pending.
Ne objavljivati landing niti ukljucivati prihvat nacrta.
