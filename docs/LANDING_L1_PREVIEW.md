# L1 — lokalni HR/EN pregled landing stranice

Pripremljeno: 30. studenoga 2026. Polazna verzija: development bf937ae.
Status: PRIPREMLJENO, čeka korisnički vizualni prihvat. Nije javno objavljeno.

## Opseg

Zasebni direktorij landing/. Bez promjena backend/frontend izvornog koda,
lock datoteka, baze, tajni, DNS-a ili Render servisa. Nema novih npm ovisnosti.
Node 24 ili 25. Build je lokalna statička generacija HTML stranica.

- Hrvatska i engleska početna stranica.
- Sekcije mogućnosti, dvije djelatnosti, početak rada, vodiči, FAQ i kontakt.
- Tri cjelovita urednička nacrta u oba jezika, zajednički predložak članka.
- 11 HTML stranica ukupno, uključujući popise članaka i 404.
- Prikaz rasporeda je HTML/CSS ilustracija, nije screenshot stvarne aplikacije.
- Demonstracijski podaci, bez osobnih podataka i izmišljenih preporuka.
- Slanje upita otvara korisnikov email program na info@zrihtan.com.
  Poruka se šalje tek kada je korisnik sam pošalje u email programu.
- Primanje adrese potvrđeno prosljeđivanjem u Gmail. Odgovor iz običnog Gmaila
  prikazuje Gmail adresu; vlastiti izlazni sandučić nije konfiguriran ovim paketom.
- Nema obrazaca, analitike, kolačića, vanjskih fontova ili API poziva.
- Nema lažnih pravnih poveznica ili javne prijave na privatni staging.

## Pokretanje iz direktorija landing

```
node --test tests/landing.test.mjs
node scripts/build.mjs
node scripts/preview.mjs
```

Adresa: http://127.0.0.1:4174 ; EN: /en/ ; članci: /clanci/.
Ctrl+C gasi samo preview. Aplikacijski frontend i backend nisu potrebni.
Port se po potrebi bira naredbom: node scripts/preview.mjs --port 4175
Ne otvarati dist/index.html kao file:// jer su poveznice relativne prema korijenu weba.

## Automatske provjere

11 Node testova: jezici, glavna zaglavlja, mailto kodiranje, granice sadržaja,
članci, escaping, deterministički build, sve interne poveznice i sidra,
HTTP rute/404/redirect/HEAD/metode i odbijanje neispravnih putanja.
Testovi koriste samo privremene datoteke i lokalni HTTP poslužitelj.

## Ručni prihvat

- Desktop i mobilni izgled HR/EN; nema vodoravnog pomicanja.
- Mobilni izbornik, zatvaranje Escape, vidljiv fokus i navigacija tipkovnicom.
- Promjena jezika na početnoj, popisu i konkretnom članku zadržava odgovarajuću stranicu.
- FAQ se otvara; članci se otvaraju i izravno osvježavaju.
- Demo gumb vodi na kontakt. E-mail gumb otvara poruku odgovarajućeg jezika.
- Kada email program nije postavljen, adresa je vidljiva za ručno kopiranje.
- Pregledati sve tekstove i nacrte članaka prije objave.

## Što slijedi unutar L1/L2

Vizualne dorade prema prihvatu, konačni stvarni prikazi s demo podacima,
objavni SEO (canonical, hreflang, sitemap i OG slika) te hosting i javna domena.
Ovaj preview namjerno ima noindex i ne sadrži produkcijske SEO poveznice.
noindex nije zaštita pristupa; ovaj paket ne postavlja javni preview hosting.
L2: stvarni pružatelj, kontaktni proces i odgovarajući dokumenti prije javne aktivacije.
Kontaktni web-obrazac nije implementiran. Ako je potreban, njegov primitak,
privatnost, zaštita od zloupotrebe i pogreške moraju imati zaseban prihvat unutar L1/L2.
Nema tvrdnje o WCAG certificiranju ili izmjerenim produkcijskim Core Web Vitals.

## Vraćanje

Instalacija ispisuje direktorij sigurnosne kopije u TEMP-u. Iz njega se može
vratiti izvorni docs/ROADMAP_V1.md. Novi landing/ i ovaj dokument uklanjaju se
samo ako u međuvremenu nisu nastale korisničke izmjene. Ne koristiti git reset --hard.
