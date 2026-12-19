# W3.4 Prirodni upiti u lokalnom pregledu

Pokretanje iz direktorija backend uz lokalni .env

    node --env-file=.env scripts/whatsapp-booking-language.js --dev --database salonai_dev --salon 1 --check
    node --env-file=.env scripts/whatsapp-booking-language.js --dev --database salonai_dev --salon 1 --interactive hr

Za engleske odgovore zamijeni hr s en. Nazivi usluga ostaju iz cjenika.
Primjeri zasebnih razgovora

- Koliko košta feniranje duge kose?
- Imate li sutra nešto slobodno za šišanje?
- Može farbanje u petak nakon 16 sati?
- Htio bih se naručiti kod Ane.

Danas i idućih šest dana prema vremenu salona. Ime dana znači prvo pojavljivanje uključujući danas.
Nakon i prije su isključivi, od i do uključivi. Vrijeme je 24-satno. U 15 traži točno 15 sati.
Ujutro je prije podneva, popodne do 17.59, navečer od 18 sati.
Najviše tri vremena, DALJE za kasnije, RANIJE za ranije. NE prekida. DA završava samo pregled.
Upiti za cijenu završavaju nakon prikaza. Ponovni ulazak pokreće prazan razgovor.
Ograničenja su šest odgovora, dva neuspjela pokušaja ukupno, 200 znakova po unosu i 15 minuta mirovanja provjerenih na sljedećem unosu.
Pravila podržavaju odabrane izraze i padeže. Nema općeg razumijevanja jezika, proizvoljnih datuma,
kombinacija usluga, izmjena i otkaza postojećeg termina ili automatskog prijevoda cjenika.
Bez modela, slanja i zapisivanja. Ne prosljeđivati izravno u bookingCommit.
Prije stvarne integracije potrebna je pouzdana identifikacija pošiljatelja i ponovna provjera ponude.

Kratice pon, uto, sri, čet, pet, sub i ned prate isti raspon od sedam dana.
15h i 15:30 traže točan početak. Ako nema rezultata, BILO TKO uklanja izbor zaposlenika
i zadržava vrijeme, a BILO KADA uklanja vremenske uvjete i zadržava zaposlenika.
Dostupnost i dodjele čitaju se iz lokalne baze. Za pregled ažuriranih dodjela pokreni novi razgovor.
