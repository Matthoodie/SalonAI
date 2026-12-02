# L2 — operativni nacrt za zahtjeve za podatke

Interno, verzija 0.1, 2026-12-02. Postupak je predložen, nije implementacija izvoza ili brisanja.
Kanal: info@zrihtan.com. Upite trenutačno osobno obrađuje operater, uz prosljeđivanje na Gmail.
U repozitorij se ne pohranjuje sadržaj stvarnih zahtjeva ni osobni podaci podnositelja.

## 1. Zaprimanje

U privatnoj evidenciji dodijeliti referencu i zabilježiti vrijeme, kanal, traženu radnju i odgovornu osobu.
Potvrditi primitak bez obećanja neprovjerenog rezultata. Ne tražiti lozinke, tokene ili API ključeve.

## 2. Razvrstavanje i provjera

- Osobni račun: potvrditi identitet prikladnim postupkom; e-mail adresa sama ne dokazuje ovlast nad salonima.
- Salon: potvrditi ovlaštenje podnositelja za konkretan salon i opseg podataka.
- Klijent salona: utvrditi koji salon odlučuje o zahtjevu; ne otkrivati članstva ili tuđe podatke.
- Nejasan zahtjev: zatražiti samo nužno pojašnjenje. Ne tražiti presliku dokumenta po automatizmu.

## 3. Plan izvršenja

Zabilježiti cilj, konkretne kategorije podataka, odgovornu osobu, primjenjiv rok i način provjere.
Rok i eventualno produljenje moraju biti provjereni prema primjenjivim pravilima; nema izmišljene SLA odgode.
Provjeriti račun u Clerku, članstva u aplikaciji, podatke salona, podršku i relevantne vanjske sustave.
Ne izvršavati SQL DELETE ni brisati Clerk račun bez utvrđene povezanosti i posljedica.
Posljednji vlasnik salona zahtijeva odluku o prijenosu upravljanja ili zatvaranju salona.

## 4. Izvoz

Koristiti pregledanu implementaciju s provjerom salona i ovlasti. Ukloniti tokene, interne tajne
te tuđe podatke. Dogovoriti siguran kanal i vremenski ograničen pristup kada je implementiran.
Običan kontaktni mailto nije implementirani kanal za siguran izvoz.

## 5. Brisanje

Utvrditi opseg, iznimke čuvanja, povezane zapise i aktivne integracije. Plan treba obuhvatiti
primarnu bazu, relevantne servise i backup ciklus. Zabilježiti što je obrisano, što ostaje i zašto.
Ako se baza obnovi iz kopije, postupak mora spriječiti trajno vraćanje prethodno obrisanih podataka.
Ne predstavljati deaktivaciju kao fizičko brisanje; ne izjednačavati odjavu s prestankom ugovora.

## 6. Provjera i zatvaranje

Provjeriti rezultat neovisnim dohvatom i testom izolacije. Podnositelju dati točan rezultat,
uključujući relevantna ograničenja. U privatnoj evidenciji zadržati minimalan dokaz izvršenja
prema tek usvojenom roku čuvanja, bez nepotrebnog dupliciranja izvoza.

## R2 kriteriji dokaza

Na sintetičkom salonu testirati: izvoz jednog salona, odbijanje drugog salona,
neovlašteni zahtjev, posljednjeg vlasnika, ponavljanje radnje, djelomičnu grešku i obnovu backupa.
Ovaj dokument ne tvrdi da su navedeni testovi već prošli.
