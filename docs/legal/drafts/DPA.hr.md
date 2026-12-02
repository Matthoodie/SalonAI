# Obrada podataka — nacrt ugovornog okvira i priloga

ID: ZRIHTAN-DPA | Jezik: hr
Version: 0.1 | Created: 2026-12-02 | Effective date: NOT SET
Status: INTERNAL DRAFT — NOT FOR PUBLICATION OR ACCEPTANCE
Professional review: pending. This package does not close L2.

Ovo nije ugovor spreman za potpis. Hoodie Media nije registriran subjekt.
D01: puni identitet pružatelja i ovlaštenog salona mora se dopuniti prije ugovaranja.
Predložene uloge: salon upravlja evidencijom svojih klijenata; pružatelj obrađuje taj opseg za salon.
Upiti pružatelju, njegovi ugovorni kontakti i druge vlastite svrhe zahtijevaju zasebnu analizu.

## Ugovorne teme za dovršetak

Predloženi okvir obuhvaća dokumentirane upute, povjerljivost, sigurnost, pomoć pri zahtjevima
ispitanika, provjerama i incidentima, odobravanje podizvršitelja, prijenose, povrat/brisanje
te dokazivanje ispunjenja i revizije. Nezakonite upute moraju se prijaviti salonu.
Točne odredbe i prilozi nisu usvojeni; stručni pregled ostaje otvoren.
Izvor okvira: GDPR čl. 28, https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/

## Prilog A — konkretan opseg ZRIHTAN-a

| Polje | Predloženi sadržaj / stanje |
|---|---|
| Predmet | Tehnička obrada podataka potrebna za ugovorene funkcije salona |
| Operacije | Unos, pohrana, dohvat, izmjena i ovlašteni prikaz; izvoz/brisanje tek prema provjerenom postupku |
| Osobe | Korisnici računa, članovi/zaposlenici salona, klijenti i kontaktne osobe |
| Podaci | Identifikatori, kontaktni podaci, termini, usluge, članstva i operativne bilješke; točan popis polja OPEN |
| Grooming | Podaci i fotografije ljubimca povezani s vlasnikom; ne smatrati ih automatski anonimnima |
| Trajanje | D02 OPEN: početak, prestanak, rok povrata i rokovi svake kategorije |
| AI cjenici | Lokalno testirano; staging nema ključ. Zasebna procjena sadržaja i pružatelja prije šire aktivacije |
| E-mail | Kontrolirani DEV test nije automatsko odobrenje produkcijske dostave |
| Osjetljiv sadržaj | Predloženo ograničenje unosa: ne unositi zdravstvene podatke ljudi, identifikacijske dokumente ili kartične podatke; tehnička blokada takvog slobodnog teksta nije dokazana |

## Prilog B — mjere i potrebni dokazi

D03: popis ovlaštenih operatera, način dodjele/ukidanja pristupa i provjera računa servisa.
D04: testovi izolacije salona i uloga te vezivanje dokaza uz release, bez pretvaranja broja testova u jamstvo.
D05: stvarne postavke backupa, test obnove, zaštita pristupa i postupak ponovnog brisanja nakon obnove.
D06: sigurna dostava izvoza i obrada brisanja; razlikovati osobni račun, članstvo i cijeli salon.
D07: stvarni logovi, tajne i rokovi; ovaj paket ne predstavlja pregled sadržaja svih logova.
D08: popis podizvršitelja i ugovori; vidjeti SUBPROCESSORS.hr.md.

## Prilog C — incidenti i prestanak

Predloženi postupak: evidentirati vrijeme saznanja, izolirati zahvaćeni tok, sačuvati potrebne
tehničke dokaze, odrediti salone/podatke i kontaktirati odgovornu osobu salona.
Izvršitelj obavješćuje voditelja bez nepotrebnog odgađanja; to nije obećanje da se može čekati 72 sata.
D09 OPEN: operativni kontakti i provedba dežurstva/eskalacije. Nema ugovorenog 24/7 SLA-a.
Izvor za incidentnu obavijest: GDPR čl. 33(2), isti službeni tekst.
D10 OPEN: završni postupak povrata/brisanja, zakonske iznimke, backup ciklus i potvrda izvršenja.
Nije implementirano trenutno brisanje svih kopija; odjava ne znači brisanje podataka.

## Aktivacija dokumenta

Prilozi D01–D10, stvarna implementacija i stručni pregled moraju biti razriješeni prije
predstavljanja ovog teksta kao ugovora spremnog za prihvat. HR/EN ažuriraju se zajedno.
