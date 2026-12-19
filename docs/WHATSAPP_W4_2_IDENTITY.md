# W4.2 – klijenti i ljubimci

Paket za lokalni prihvat na grani development nakon 888e657. Nema nove migracije. Automatska obrada dostupna je samo kroz sintetičku TEST obradu W4.1. Stvarni ulazni promet ostaje izvan ovog toka.

## Razgovor

Za postojećeg klijenta traži se jedan aktivan zapis s odgovarajućim brojem unutar salona. Više podudaranja ili neaktivan profil završavaju uputom da se klijent javi salonu. Uputa ne stvara zahtjev za djelatnika.

Novi klijent za osobni termin nakon odabira upisuje IME pa ime i prezime. Nakon sažetka mora izričito potvrditi termin kodom. Ime iz poruke može se nalaziti u ulaznim događajima i privremenom stanju razgovora. Zapis klijenta nastaje zajedno s terminom. Pri odustajanju i neuspješnom upisu nema novog profila. Potvrda ne daje marketinšku privolu.

U grooming salonu vlasnik upisuje ime postojećeg ljubimca. U mješovitom salonu postojeći klijent može upisati JA ili LJUBIMAC i ime. Odabir traži jednoznačno ime unutar aktivnih ljubimaca tog vlasnika i salona. Prije upisa ponovno se provjeravaju pripadnost, aktivnost, ime i revizija. Novi vlasnik bez evidentiranog ljubimca javlja se salonu za grooming. Sustav ne stvara životinju iz slobodnog teksta.

HR i EN koriste programska pravila. Najviše šest odgovora, dvije pogreške i tri ponuđena termina po razgovoru. Zadržava se potvrda kodom. Upit o cijeni ne stvara profil.

## Provjera

Iz backend direktorija pokrenuti `node scripts/whatsapp-identity-demo.js --check` ili `node scripts/whatsapp-identity-demo.js --demo hr`. Za engleski odabrati en. Prikaz koristi izmišljene podatke i fiksni demonstracijski kod. Upisi i poništavanje transakcija provjeravaju se u testovima na lokalnoj TEST bazi.

## Granice

Brojevi 120255501xx i prefiks +1 pripadaju sintetičkim primjerima. Zaštita stvaranja klijenta zaključava tablicu clients isključivo tijekom lokalne testne transakcije. Prije stvarne aktivacije u W4.3 treba osigurati normalizaciju stvarnih brojeva, usklađivanje svih načina unosa klijenta bez zaključavanja cijele tablice, pravila identifikacije i zaštitu podataka. Pokazni kod, kratki testni ciklusi i simulirani odgovori ne smiju se koristiti za stvarnu isporuku.
