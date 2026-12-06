# W0 - WhatsApp testno okruzenje i odluke

Datum: 2026-12-06
Polazni commit: e38373d

## Potvrdjeno testiranje

Izvor dokaza: korisnikovi rezultati i Meta prikaz dolaznog dogadjaja.

- Meta razvojna aplikacija s WhatsApp namjenom je postavljena.
- Poslovni portfolio Zrihtan postoji.
- Meta testni broj je dodijeljen.
- Privremeni pristupni token je generiran.
- Vlastiti testni primatelj dodan je i odabran.
- Slanje iz Meta sucelja uspjelo je.
- Korisnik potvrdjuje primitak poruke u WhatsAppu.
- Korisnik je odgovorio testnom tekstualnom porukom.
- Meta testni prikaz sadrzi dolazni messages/text dogadjaj.

Ovo nije dokaz primitka u ZRIHTAN backendu.
Nije potvrden produkcijski onboarding stvarnog salona.
Token, osobni broj, identitet primatelja i cijeli payload nisu dio ovog zapisa.

## Odabrani razvojni smjer

- Izravni Meta WhatsApp Cloud API.
- Razvoj koristi Meta testne resurse.
- Osobni broj koristi se samo kao testni primatelj.
- Produkcijski posiljatelj predstavlja konkretan salon.
- Nije predvidjen zajednicki broj za sve salone.
- Planirano povezivanje salona: Embedded Signup.
- Resursi i ovlasti moraju biti izolirani po salonu.
- Tajne se koriste samo na backendu.
- Privremeni testni token nije produkcijsko rjesenje.

## Otvoreno prije produkcijskog povezivanja

- Potvrditi primjenjive Meta uvjete i troskove.
- Potvrditi zahtjeve Tech Provider/App Review i potrebne ovlasti.
- Razraditi povezivanje, opoziv pristupa i odvajanje salona.
- Odrediti postupak za postojece WhatsApp Business brojeve.
- Provjeriti stvarno vlasnistvo i ovlasti za svaki povezani resurs.
- Dovrsiti potrebne podatke pruzatelja i inventuru obrade.
- Produkcijska aktivacija nije odobrena ovim zapisom.

## Sljedeca implementacija

W1.1: konfiguracija i webhook.

- Offline provjera konfiguracije bez ispisivanja tajni.
- GET verifikacija webhooka.
- POST provjera potpisa nad izvornim tijelom zahtjeva.
- Provjera ocekivanog racuna i broja.
- Ogranicenje velicine i validacija dogadjaja.
- Testovi bez vanjskog slanja.
- Trajni prijam i obrada slijede prije aktivacije poslovnih radnji.

## Izvori

https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started
https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview

## Granice ovog koraka

Nema promjene aplikacije, migracije ili deploya.
Nema dodatnog slanja poruka.
Nema automatskog odgovaranja ili rezerviranja.
W0 testno okruzenje je potvrdjeno; produkcijski uvjeti ostaju otvoreni.