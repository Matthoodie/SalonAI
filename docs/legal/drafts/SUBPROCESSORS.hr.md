# Vanjski servisi — radni registar

ID: ZRIHTAN-SUBPROCESSORS | Jezik: hr
Version: 0.1 | Created: 2026-12-02 | Effective date: NOT SET
Status: INTERNAL DRAFT — NOT FOR PUBLICATION OR ACCEPTANCE
Professional review: pending. This package does not close L2.

Ovo je radni popis servisa, ne odobren konačni popis podizvršitelja.
Nazivi su brendovi; točni pravni subjekti nisu potvrđeni. Ulogu treba utvrditi po toku.
Ne tvrditi da je svaki servis podizvršitelj ili da se svi podaci obrađuju u EU.

| Servis | Potvrđena funkcija/uporaba | Podaci/tok | Status provjere |
|---|---|---|---|
| Render | Hosting staging aplikacije, PostgreSQL i landing preview | Zahtjevi, baza, tehnički logovi | Baza Frankfurt potvrđena; svi ostali tokovi/lokacije i ugovori OPEN |
| Clerk | Autentikacija na development instanci | Račun, identitet, sesija | Produkcijska konfiguracija, uvjeti i čuvanje OPEN |
| OpenAI | Prepoznavanje cjenika lokalno; staging bez ključa | Slika/PDF, prompt i rezultat | Ugovorni račun, regije i zadržavanje OPEN; store:false nije dovoljan dokaz |
| Resend | Kontrolirana DEV dostava podrške | Adresa, obavijest, identifikator dostave | Staging/produkcijska aktivacija i ugovorna provjera OPEN |
| Porkbun | Domena i prosljeđivanje info e-maila | Registracijski podaci i odvojeno sadržaj pošte | Razdvojiti domenu i forwarding; uloge/uvjeti OPEN |
| Google/Gmail | Odredište proslijeđenih upita | Poruke, pošiljatelji i odgovori | Osobni sandučić potvrđen; prikladnost poslovnog aranžmana OPEN |
| GitHub | Izvorni kod i dokumentacija | Repozitorij i eventualni razvojni logovi | Nije predviđena pohrana podataka klijenata; audit tajni nije obavljen ovim paketom |
| Cloudflare | Uočeni tehnički tragovi u HTTP/cookie pregledima | Mrežni/sigurnosni podaci | Izravni račun nije potvrđen; provjeriti lanac Render/Clerk, ne navoditi zaseban ugovor bez dokaza |

## Otvorene stavke za svaki redak

S01: vlasnik računa i puni ugovorni subjekt.
S02: ugovor, verzija/datum dokumenta i dokaz primjenjivosti na konkretni račun.
S03: podaci, uloga, regije pohrane/obrade, udaljeni pristup i prijenosi.
S04: zadržavanje, backup i dokaziv postupak brisanja.
S05: daljnji pružatelji i postupak obavijesti o njihovoj promjeni.

## Predloženi postupak promjene

Interno evidentirati novi servis i njegov tok prije uključivanja. Ažurirati oba jezika,
usporediti uvjete s postojećom obradom i provesti potrebnu ugovornu provjeru.
Način odobrenja, obavijesti salonu i postupanje s prigovorom ostaju OPEN u DPA-u.
WhatsApp i naplata nisu aktivni servisi ovog popisa; dodaju se prema stvarnim odlukama W/B faza.

Dokaz uporabe: ../L2_PROCESSING_EVIDENCE.md. Javna objava ovog nacrta nije dopuštena njegovim statusom.
