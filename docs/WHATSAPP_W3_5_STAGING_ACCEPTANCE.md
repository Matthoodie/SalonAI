# W3.5 – prihvat kontrolirane WhatsApp rezervacije

**Rezultat – PASS, 19. prosinca 2026.** Operater je potvrdio prikaz termina u staging kalendaru. Završna provjera baze potvrdila je jednu rezervaciju s izvorom `whatsapp`.

## Provjerena verzija

- Grana `development`, commit `665c958d3c24571f7a50f72c768b501d84ef08c2`.
- Lokalni HEAD i GitHub odgovaraju SHA-u iz ranijeg ispisa Render Shella. Radna mapa bila je čista.
- Baza `zrihtan_staging`, 59 primijenjenih migracija bez zaostataka.
- Izvori su operaterovi ispisi iz lokalnog terminala i Render Shella te vizualna provjera kalendara.

| Provjera | Prošlo |
|---|---:|
| Lokalna regresija backenda | 2503/2503 |
| Ciljani testovi na stagingu | 167/167 |
| Provjera staging okruženja i baze | 16/16 |
| Provjera prije aktivacije | 14/14 |
| Završna provjera | 21/21 |

## Rezervacija i dostava

Klijent je zatražio brijanje, odabrao ponuđeni termin pa potvrdio rezervaciju jednokratnim kodom. Baza bilježi jedan razgovor s obrađenim porukama, tri koraka i jednu potvrdu upisa. Broj razgovora računa se prema različitim identifikatorima u tablici koraka. Pokretanje procesa bez evidentirane poruke ne ulazi u taj broj.

| Podatak | Rezultat |
|---|---|
| Termin | ID 3, `confirmed`, izvor `whatsapp` |
| Usluga | Brijanje, ID 2, 20,00 EUR |
| Vrijeme u zoni Europe/Zagreb | 21.12.2026. od 08:00 do 08:30 |
| Vrijeme u UTC-u | 21.12.2026. od 07:00 do 07:30 |
| Trajanje | 30 minuta prema zapisu i razlici vremena |
| Odgovori koje je API prihvatio | 3 |
| Potvrde čitanja | 3 |
| Neuspjeli ili neizvjesni odgovori | 0 |

Za svaki odgovor zabilježeni su statusi `sent` i `read`. Završna dijagnostika računa `read` kao dokaz dostave. U dostavljenom ispisu nema zasebnog statusa `delivered`. Broj dostavljenih odgovora provjeren je odvojeno od 21 automatske provjere.

## Stanje nakon testa

Webhook je ostao u načinu `receive-only`. Planiranje i automatsko slanje bili su isključeni. Izlazni red bio je prazan. Završna provjera potvrdila je da privremene varijable W35 više nisu postavljene u Shellu. Provjera nije upisivala podatke ni slala poruke. Pilot koristi programska pravila bez AI poziva.

Sačuvati evidenciju pilota. Ne pokretati isti pilot ponovno. Dokument ne sadrži brojeve telefona, tokene, kodove potvrde ni tijela poruka.

## Granice prihvata

Prihvat pokriva jedan ručno pokrenut razgovor za postojeći testni kontakt u jednom salonu. Stanje odabira čuva se u memoriji procesa. Ovim testom nisu potvrđeni nastavak nakon prekida, ponovljeni razgovori, istodobni razgovori različitih klijenata ni stalni rad u produkciji.

## Predložena sljedeća provjera u lokalnoj TEST bazi

1. Prekinuti proces nakon ponude i nakon odabira. Obnoviti razgovor uz isti odabir i izvorni rok isteka.
2. Ponoviti isti ulazni događaj prije i nakon ponovnog pokretanja. Provjeriti da nema dvostrukog odgovora ni rezervacije.
3. Simulirati prekid nakon upisa termina, prije potvrde dostave. Pronaći postojeću rezervaciju i označiti neizvjesnu dostavu za pregled.
4. Izmjenjivati poruke dvaju kontakata te istog kontakta u dva salona. Provjeriti izolaciju i zabranu prihvata tuđeg ili isteklog koda.
5. Očuvati ograničenja razgovora i odjavu nakon ponovnog pokretanja. Koristiti simulirano slanje bez vanjskih poziva.
