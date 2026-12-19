# W2.5 – integracijske provjere obavijesti

Paket proširuje postojeće testove u backend/tests/whatsappDispatch.db.js.
Aplikacijski kod, migracije i konfiguracija ostaju nepromijenjeni.

Svaki slučaj koristi vlastitu privremenu shemu u lokalnoj TEST bazi.
Klijentska funkcija settingsRequest komunicira preko lokalnog HTTP poslužitelja
s pravim usmjerivačem postavki. Prijavljeni vlasnik i podaci su simulirani.
Okidači i provjere koriste PostgreSQL. Odgovori pružatelja, odobrenja predložaka
i događaji isporuke su sintetički. Nema vanjskog slanja, Meta tokena ni AI poziva.

- Dva toka provjeravaju potvrdu, pomicanje i otkazivanje termina na HR i EN,
  zaštitu od zastarjelog zapisa, duplikate, redoslijed statusa i izolaciju salona.
- Podsjetnik prati jezik svojeg dopuštenja i smije se obraditi tek po dospijeću.
- Sedam slučajeva blokira pokušaj nakon odjave, povlačenja dopuštenja, promjene
  postavki, pomicanja termina, promjene kontakta, deaktivacije veze ili gubitka odobrenja.
- Tri slučaja provjeravaju dnevni limit, rezervacije kroz 720 sati i prekid odgovora.
  Neizvjestan ishod ostaje evidentiran bez ponovnog slanja.

Za lokalni prihvat očekuje se svih 13 novih slučajeva i puna backend regresija.
Opseg prihvata ne obuhvaća produkcijsko slanje, stvarna Meta odobrenja,
naplatu, rad vanjskog raspoređivača ili korisničku prijavu kroz preglednik.
