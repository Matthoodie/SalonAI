# L2 — početna inventura podataka i servisa

INTERNO / NACRT 0.1, 2026-12-01. Nije potpuna evidencija aktivnosti obrade.
Izvori: korisničke potvrde, postojeći roadmap i L1 testovi.
Ugovori servisa, točna polja u bazi, lokacije svih obrada i rokovi NISU revidirani ovim paketom.

## Tokovi koje treba provjeriti

| Tok | Podaci koje treba evidentirati | Poznata komponenta | Što ostaje provjeriti |
|---|---|---|---|
| Posjet landingu | IP, vrijeme i tehnički podaci zahtjeva/logova | Render/CDN | logovi, pristupi, trajanje, lokacije |
| Upit za demo | pošiljatelj, sadržaj upita i odgovori | mailto → Porkbun forwarding → Gmail | ugovorni računi, pristupi, brisanje, čuvanje; izbjegavati podatke klijenata |
| Prijava korisnika | ID računa, kontakt, potvrda adrese, sesija | Clerk + backend | stvarna polja, kolačići, tokeni, logovi, brisanje |
| Rad salona | članstva, zaposlenici, kontakti klijenata, termini | PostgreSQL + API | svrhe, ovlasti, izvoz, izolacija i rokovi |
| Grooming | podaci ljubimca povezani s vlasnikom, bilješke/mediji | postojeća aplikacija | točna pohrana i prava pristupa; podaci povezani s vlasnikom nisu automatski anonimni |
| Podrška | autor, tekst prijave/odgovora, audit i statusi obavijesti | DB + operaterski API | pristupi podrške, rokovi, privici i sadržaj logova |
| E-mail obavijesti | potvrđena adresa primatelja, broj prijave, provider ID | Resend, DEV kontrolirani test | produkcijska aktivacija, ugovor, rokovi i prijenosi |
| WhatsApp i AI | još nije potvrđen konačni tok | plan W0–W3 | dopuniti prije aktivacije, ne opisivati kao već uvedeno |
| Naplata | još nije odabran servis | plan B0–B2 | podaci računa, statusi pretplate i događaji; dopuniti nakon odluke |

## Vanjski servisi — radni popis, ne konačni popis podizvršitelja

- Render: potvrđena staging baza Frankfurt; ne zaključivati da sva obrada/logovi/CDN ostaju u EU.
- Clerk: autentikacija potvrđena; ugovorna osoba, regije, podizvršitelji i transferi PENDING.
- Resend: notify.zrihtan.com i DEV dostava potvrđeni; regija slanja nije dokaz lokacije svih obrada.
- Porkbun: domena i prosljeđivanje e-maila; razdvojiti registraciju domene od obrade poruka.
- Google/Gmail: odredišni inbox potvrđen; provjeriti vrstu računa, uvjete i operativni pristup.
- GitHub: izvorni kod; provjeriti da nema produkcijskih podataka i tajni u kodu/logovima CI-ja.
- Media storage, Meta/WhatsApp, AI i billing: konačne usluge/ugovori još se moraju utvrditi.

Za svaki servis dopuniti: točan subjekt, funkciju i ulogu, podatke, lokacije,
ugovor/DPA gdje je primjenjivo, prijenose, podizvršitelje, rokove, brisanje i odgovornu osobu.
Ne proglašavati svaki servis podizvršiteljem bez utvrđene uloge.

## Uloge i rokovi — radne hipoteze

Predložena analiza: salon određuje svrhe evidencije svojih klijenata, a pružatelj
obrađuje te podatke za salon; pružatelj može zasebno određivati svrhe svojih
ugovornih kontakata, podrške i naplate. Potvrditi po toku prije pisanja finalnih dokumenata.
Za svaki tok navesti svrhu, pravnu osnovu/ulogu, kategorije osoba, pristupe,
rok ili kriterij čuvanja, postupak brisanja i dokaz izvršenja. Sve vrijednosti zasad PENDING.

## Kolačići i slične tehnologije

Posebno pregledati landing i prijavljenu aplikaciju, HR/EN, prije/poslije prijave i odjave.
U DevTools Application zabilježiti nazive, svrhu, domenu i trajanje cookies,
localStorage, sessionStorage, IndexedDB i service workera; bez kopiranja vrijednosti tokena.
U Network pregledati treće strane i ugrađene sadržaje.
L1 test bez analitike nije potpuna inventura aplikacije ni mrežnih servisa.
Odluku o banneru/privoli donijeti na temelju nalaza i primjenjivih pravila;
ne dodavati prazni banner niti tvrditi da nema kolačića bez provjere.
