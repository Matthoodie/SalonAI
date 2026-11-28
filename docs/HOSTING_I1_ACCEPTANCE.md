# I1 — prihvat staging okruzenja

Datum korisnicke potvrde: 2026-11-28.
Potvrdjena verzija aplikacije: cadde3c, development.

## Status

TEHNICKI STAGING PRIHVAT USPJESAN.
Sljedeca razvojna kategorija: L1 — landing HR/EN.
Ovo nije prihvat javne produkcije, stvarnih podataka ili naplate.

## Potvrdjeno

- Frontend: https://staging.zrihtan.com
- Backend: https://zrihtan-staging-api.onrender.com
- HTTPS i certifikat domene potvrđeni ranije.
- Clerk prijava i autentificirani dohvat radnih prostora rade.
- Korisnik je prosao carobnjak i kreirao salon.
- Kreiran jedan zaposlenik i dvije usluge.
- Korisnik potvrdio prethodno zadane provjere spremanja podataka.
- Testni termin je kreiran i provjeren.
- Prijava podrske je poslana i provjerena.
- Backend /healthz: HTTP 200.
- Backend /api/auth/workspaces bez prijave: HTTP 401.
- Frontend /api/auth/workspaces bez prijave: HTTP 401.
- Git development je cist i uskladjen s origin/development.
- Ranije potvrđeno: staging baza ima 43 primijenjene migracije,
  bez preostalih migracija; read-only provjera ima izlazni kod 0.
- Ranije potvrđeno: frontend 396/396 testova i uspjesan build.

## Jos nije zasebno potvrđeno

- Pristup prijavljenog racuna koji nije na staging allowlisti.
- 2FA i postupak oporavka racuna Porkbun, Render, GitHub i Clerk.

## Granice prihvata

- Staging ostaje namijenjen kontroliranom testiranju.
- Ne kopirati lokalnu razvojnu bazu ni stvarne podatke klijenata.
- Automatsko slanje e-mail obavijesti na hostingu nije prihvaceno
  ovim testom. Ranije je potvrđena kontrolirana DEV isporuka.
- Produkcijska izolacija, backup/restore, pregled ovisnosti,
  vise salonskih racuna i operativni prihvat ostaju R1/R2.
- L1 se priprema prije javne objave; podaci pruzatelja i dokumenti
  uskladjuju se kroz L2.

## Veza s roadmapom

Ovaj zapis nadopunjuje starije I1 zapise u ROADMAP_V1.md.
Ranije oznake PRIPREMLJENO opisuju stanje prilikom izrade paketa.
Za stvarni staging prihvat mjerodavan je ovaj kasniji zapis.
Redoslijed ostaje: L1, L2, W0-W3, M1/M2, R1/R2, pilot, B0-B2.
