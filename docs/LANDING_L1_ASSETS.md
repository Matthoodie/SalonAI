# L1 — optimizacija datoteka brenda

Datum: 30. 11. 2026. Polazni commit: 3082dec.

## Rezultat
| Namjena | Dimenzije | Bajtovi |
|---|---:|---:|
| Izvornik (arhiva) | 1254 × 1254 | 1669200 |
| Znak aplikacije i landinga | 256 × 256 | 65612 |
| Favicon aplikacije i landinga | 64 × 64 | 6776 |
| Open Graph / summary kartica | 512 × 512 | 233565 |

Izvornik: docs/brand/zrihtan-source.png. SHA256: f7c50735f7da4ae30d420674e92b8769bec41b982885ae590857b9785cb521f0.
Izvedenice su izrađene iz istog RGBA izvornika smanjenjem Lanczos filtrom i optimiziranim PNG zapisom. Ne koristi se promjena palete, dodavanje bijele pozadine ili precrtavanje. Rezolucija se smanjuje; pikseli izvedenica stoga nisu identični izvorniku. Prozirni kutovi ostaju prozirni.

Znak se prikazuje u postojećim CSS dimenzijama, dostatno manjima od 256 px. Favicon dobiva zasebnu sliku i novu verziju URL-a. Open Graph navodi stvarnih 512 × 512 piksela zasebne slike. To je kvadratni znak, ne novi promotivni banner. Arhivski izvornik ne ulazi u frontend ni landing build. Nisu dodane npm ovisnosti.

## Provjere
- npm test u landing mapi: 18 testova.
- npm run build u landing i frontend mapama.
- Veličine, PNG dimenzije, alfa kanal i asset reference provjereni pri izradi paketa.
- Lokalno vizualno provjeriti znak na tamnoj i svijetloj pozadini, desktopu i uskom zaslonu, HR/EN, sidebar i wizard.
- Favicon može ostati u memoriji preglednika; provjeriti osvježavanjem i novom privatnom karticom.

Noindex, robots zabrana, sadržaj, kontakti i sitemap ostaju postojeći. Staging se mijenja tek nakon zasebnog deploya. Nema izmjena backenda niti baze.
