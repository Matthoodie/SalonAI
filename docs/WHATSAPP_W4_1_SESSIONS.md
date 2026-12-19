# W4.1 – nastavak razgovora nakon prekida

Polazna verzija je 665c958. Migracija 60 dodaje wa_sessions i wa_session_events. Nema obrade ranijih stvarnih poruka. Stari W3.5 ostaje jednokratni test, njegova povijest ostaje netaknuta. Na migraciji 60 dopuštena je samo njegova lokalna TEST regresija.

## Kako radi

- processTestInbox uzima do 20 sintetičkih ulaznih poruka po pozivu. watchTestInbox prati nove poruke do 30 ciklusa. Pokreću ih testovi na zasebnoj vezi s lokalnim PostgreSQL poslužiteljem. Prihvaćaju samo rezervirani raspon 120255501xx i traže isključenu WhatsApp konfiguraciju.
- Svaki događaj ima jednu transakciju. Zaključavanje veze salona prethodi odabiru događaja po ID-u. Primarni ključ događaja sprječava ponovnu obradu. Isti ID razgovora služi kao ključ rezervacije. Upis termina, potvrde, stanja i ishoda uspijeva zajedno ili se poništava.
- Aktivno stanje po salonu, vezi i sažetku kontakta uključuje jezik, identitet klijenta, odabir usluge, filtre, zaposlenika, ponudu, rok i testni kod. Ulazni tekst i broj telefona ne kopiraju se u nove tablice. Stanje sadrži podatke zaposlenika i treba ga tretirati kao privatno. Pri zatvaranju ili obradi isteka briše se snapshot.
- Nakon 15 minuta neaktivnosti razgovor istječe pri sljedećem prolasku. Ponuda zasebno vrijedi najviše 15 minuta od izdavanja. Najviše tri opcije, šest odgovora i dvije pogreške po razgovoru. STOP i NE prekidaju razgovor. Bez aktivne sesije izbor brojem ili potvrda ne stvaraju termin.
- Testni odgovor može biti simuliran, prešućen ili neizvjestan. Neizvjestan ishod zaustavlja daljnje odgovore tom kontaktu u istoj vezi. Nema automatskog ponavljanja ni ručnog brisanja evidencije. Simulacija ne dokazuje stvarnu dostavu.

## Lokalni prihvat

1. Iz čiste grane development pokrenuti INSTALL_VERIFY.ps1, TEST_DATABASE.ps1 i DEV_DATABASE.ps1 redom. Svaka skripta prima -RepoRoot. Zaustaviti se na prvoj pogrešci. Instalacija čuva kopije postojećih datoteka u privremenoj mapi.
2. TEST mora proći migraciju i punu regresiju. Scenariji uključuju novi proces nakon ponude i odabira, konkurentnu potvrdu, prekid prije završetka transakcije, gubitak odgovora, isteke, cijenu, odjavu, razdvajanje salona i kontakte. Testovi stvaraju i uklanjaju vlastite podatke.
3. U backend mapi pokrenuti `node --env-file=.env scripts/whatsapp-sessions.js --dev --database salonai_dev --salon 1 --check`. Na početku se očekuje 60 migracija, bez sesija i događaja. CLI podržava samo čitanje.
4. Provjeriti da se kalendar otvara i da prethodna DEV rezervacija ostaje neizmijenjena. Ne pokretati W3.5 ni aktivirati slanje.

U ovom paketu nema stalnog servisa, stvarne dostave ni AI poziva. Prije stvarne aktivacije W4.3 mora uključiti pravila obrade novih događaja, kontrolu protoka po kontaktu kroz više razgovora, provjeru dopuštenja, razrješenje neizvjesne dostave i isključivanje po salonu. Prijevremeni povrat migracije odbija se ako postoji povijest.
