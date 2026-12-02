# L2 — pregled prvih HR/EN nacrta

INTERNO, verzija 0.1, 2026-12-02. Nije pravno odobrenje ili dovršetak L2.

## Što ovaj paket dodaje

- PROVIDER.hr.md i PROVIDER.en.md: pružatelj, kontakt i opseg podrške.
- PRIVACY.hr.md i PRIVACY.en.md: tokovi, otvorene osnove/rokovi, servisi,
  pohrana, zahtjevi i granice potvrđenih funkcionalnosti.
- Ovaj popis odluka i provjera. Sve datoteke ostaju u docs/legal/drafts.

Paket ne mijenja landing, frontend, backend, bazu, roadmap ni lokalni
L2_PILOT_SCOPE.md. Ne dodaje javne rute, indeksiranje ili prihvat dokumenata.
Nacrti sadrže uredničke oznake; nisu stranice spremne za objavu.

## Otvorene odluke

| ID | Odluka / dokaz | Tko / način zatvaranja |
|---|---|---|
| P01 | Registrirani pružatelj i potpuni podaci | Operator nakon registracije i provjere |
| P02 | Identitet odgovorne osobe za SADAŠNJE upite i testne račune | Operator; ne odgađati analizu sadašnje obrade do registracije |
| P03 | Uloge, svrhe i osnova po toku | Operator i pravni pregled uz stvarnu inventuru |
| P04 | Obvezna/opcionalna polja i izvori podataka | Pregled koda, obrazaca i sheme |
| P05 | Točni subjekti servisa, ugovori, pristupi, lokacije | Pregled računa i aktualnih ugovora servisa |
| P06 | Prijenosi i zaštitni mehanizmi | Pregled stvarnih ugovora i lokacija |
| P07 | Rokovi i provedba brisanja, uključujući backup | Odluka operatora + tehnička provjera; ne izmišljati rokove |
| P08 | Konačna produkcijska inventura pohrane | Nakon produkcijske konfiguracije Clerk-a; prije stvarne uporabe |
| P09 | Zahtjevi, odgovornost, rokovi, izvoz i brisanje | L2 specifikacija + operativni dokaz u R2 prije pilota |
| P10 | AI/prepoznavanje cjenika i eventualno automatizirano odlučivanje | Pregled sadašnjeg koda i konfiguracije, zatim W dopune |

Za svaki servis bilježiti kategorije podataka, ugovorni račun, ulogu, svrhu,
trajanje, brisanje, pristup i dokaz. Ne kopirati API ključeve ili tokene u dokumente.

## Izvori i razina dokaza

- L2_DOCUMENT_SPEC.md i L2_DATA_INVENTORY.md pročitani na commitu 5c96b9a.
- L2_PILOT_SCOPE.md: korisnikova lokalna datoteka, primjena potvrđena ispisom;
  njezin stvarni sadržaj ovaj installer ne mijenja i ne proglašava pregledanim.
- Korisničke potvrde 2026-12-02: Hrvatska, B2B, osobna podrška, planirani obrt,
  nije registriran, uglavnom lokalni primjeri sa stvarnim imenima.
- L2_BROWSER_STORAGE_OBSERVATIONS.md i kasniji ispisi korisnika: inventura i odjava.
- b814dfa: isključena Clerk telemetrija; korisnički mrežni pregled je ograničen filtrom.
- 5c96b9a: korisnik potvrdio 396/396, audit 0 i staging funkcionalne provjere.
  To nije pravna provjera, penetracijski test ni jamstvo sigurnosti.
- GDPR službeni tekst: https://eur-lex.europa.eu/eli/reg/2016/679/oj
  čl. 13–14 okvir informiranja; čl. 28 zaseban ugovor prema utvrđenim ulogama.

## Urednička provjera

Oba jezika moraju zadržati isti opseg i iste P01–P10 oznake.
Ne objavljivati pravni identitet koji ne postoji. Ne tvrditi da sva obrada ostaje
u EU, da brisanje već radi ili da su svi pružatelji podizvršitelji.
Prije objave potvrditi prava, rokove, pritužbe, privole gdje su potrebne,
primatelje, prijenose i stvarni postupak kontakta. Stručna provjera ostaje otvorena.

## Što slijedi u postojećoj fazi L2

1. Pregled nacrta i dovršetak inventure/odluka, bez ponavljanja potvrđenog naziva.
2. HR/EN B2B uvjeti, DPA s prilozima, popis podizvršitelja i dokument pohrane.
3. Tehnička integracija samo odgovarajuće pripremljenih sadržaja; odvojiti interne nacrte.
4. Verzije, potrebni prihvati, završni pregled i evidencija prihvata L2.
5. W0–W3, M1–M2, R1–R2, pilot, B0–B2 ostaju dogovoreni redoslijed.
   Promjene stvarnih tokova ažuriraju L2 prije njihove stvarne uporabe.
