# L1 — priprema metapodataka i sitemap-a

Datum: 30. 11. 2026.
Polazni commit: b3b51d1.

## Sadržaj paketa
- Canonical adrese koriste https://zrihtan.com, uključujući završnu kosu crtu na sadržajnim rutama.
- Svaka sadržajna stranica povezana je s vlastitim HR i EN prijevodom; x-default vodi na HR verziju.
- Open Graph ima URL, naziv weba, tip website/article i postojeći transparentni logo. Twitter summary koristi iste Open Graph podatke.
- Generira se dist/sitemap.xml s 10 sadržajnih URL-ova i jezičnim alternativama. 404 nije uključen.
- 404 ostaje noindex bez canonical/hreflang oznaka.
- Postojeći noindex/nofollow, robots Disallow: / i HTTP preview zaštite ostaju uključeni.

Canonical URL je metapodatak; dodavanje ne znači da je stranica objavljena ili indeksirana. Sitemap se sada ne šalje tražilicama. Preview oznake ostaju vidljive. Nema analitike, cookie bannera, mrežnog slanja, izmjena aplikacije, migracija, DNS-a ili Render deploya.

## Lokalna provjera
Iz landing mape:

    npm test
    npm run build
    npm run preview

Očekivano: 16 testova; 11 HTML stranica; dist/sitemap.xml. Izgled se ne mijenja. Generirane datoteke unutar dist/ ne commitiraju se.

## Preostali uvjeti javne objave
- Optimizirati logo i favicon: sada je svaki PNG izvorni 1254x1254 / 1.67 MB. Trenutni kvadratni logo može služiti kao osnovna kartica dijeljenja; nije izrađen zaseban široki promotivni vizual.
- Završno pregledati HR/EN sadržaj i članke, provjeriti kontaktni tok i prikaz na mobitelu.
- L2: definirani pružatelj usluge, kontaktni i relevantni pravni dokumenti.
- Zasebna konfiguracija javnog hostinga/domene i test stvarnog HTTP statusa 404.
- Tek pri odobrenoj javnoj objavi promijeniti sve slojeve zabrane indeksiranja, pregledne oznake i dodati sitemap u robots.txt. Provjeriti stvarne HTTP odgovore nakon deploya.

Ovaj paket ne označava L1 niti produkcijsku objavu završenima.
