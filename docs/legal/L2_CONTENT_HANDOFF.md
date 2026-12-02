# L2 — prijelaz s nacrta na tehničku pripremu

Interno, 2026-12-02. Polazni commit 4eb92b7. Ovo nije prihvat cijelog L2 ni odobrenje objave.

## Obuhvaćene skupine HR/EN nacrta

| Skupina | Datoteke u docs/legal/drafts | Stanje |
|---|---|---|
| Pružatelj | PROVIDER.hr.md / PROVIDER.en.md | Ranije pregledani nacrti; stvarni identitet otvoren |
| Privatnost | PRIVACY.hr.md / PRIVACY.en.md | Raniji nacrti; ažurirati pri zatvaranju inventara |
| Obrada | DPA.hr.md / DPA.en.md | Okvir i prilozi; nije ugovor spreman za potpis |
| Servisi | SUBPROCESSORS.hr.md / SUBPROCESSORS.en.md | Radni registar; ugovori/pravni subjekti otvoreni |
| Uvjeti | TERMS.hr.md / TERMS.en.md | Dodano ovim paketom |
| Pohrana | COOKIES.hr.md / COOKIES.en.md | Dodano; dopunjuje stariju tvrdnju o telemetriji |
| Pretplata | SUBSCRIPTION.hr.md / SUBSCRIPTION.en.md | Struktura; komercijalne odluke B0–B2 |

## Izvori ovog paketa

Pregledani na GitHub commitu 4eb92b7:
- docs/legal/L2_DOCUMENT_SPEC.md
- docs/legal/L2_CONFIRMED_DECISIONS.md
- docs/legal/L2_BROWSER_STORAGE_OBSERVATIONS.md
- frontend/src/main.jsx (telemetry={false})
- frontend/src/components/Theme/themePreference.js
- frontend/src/components/Language/languagePreference.js

Ranije pregledani kod AI cjenika na 89a870a i potvrde operatera opisani su u L2_PROCESSING_EVIDENCE.md.
Ovaj paket ne provodi novu potpunu mrežnu, cookie ili pravnu reviziju.
Referentne smjernice provjerene 2026-12-02:
https://azop.hr/kolacici-gdpr/
https://azop.hr/obrada-osobnih-podataka-kolacici/

## Sljedeći implementacijski paket — konkretan opseg

Početak: pregledati backend migracije, testne obrasce i postojeće auth/tenant servisne funkcije.
Prvi tehnički sloj: katalog dokumenata s ID-om, jezikom, verzijom, hashom sadržaja,
statusom nacrt/odobreno i datumom primjene. Dokumentacija iz docs/ ne kopira se automatski u javni dist.
Katalog mora odbiti nepoznati dokument, dupliciranu verziju, nedostajući jezik i izmijenjen sadržaj.
Nacrt ne smije postati aktivan za prihvat. Nakon pregleda kataloga slijedi backend evidencija i UI.

Predviđeni prihvat: server potvrđuje aktivnu verziju, identitet i ovlast korisnika za salon;
pohranjuje serversko vrijeme i referencu na nepromjenjiv tekst. Nema povjerenja samo u klijentski datum.
Ponovljeni zahtjev mora biti idempotentan. Drugi salon ne smije čitati ili pisati tuđe prihvate.
Privatnost nije prisilna opća privola. Opcionalne privole imaju zaseban životni ciklus.
IP i user-agent ne dodavati u evidenciju bez određene svrhe i roka.

## Preostali uvjeti aktivacije

Stvarni pružatelj; stvarne uloge/ugovori/rokovi; završni stručni pregled i usklađen HR/EN tekst.
Dokaz izvoza/brisanja/obnove ostaje R2. Novi W/M tokovi moraju ažurirati dokumente prije uporabe.
Registracija obrta nije potrebna za pisanje koda, ali se ne može zamijeniti izmišljenim subjektom u ugovoru.
Ne tražiti od korisnika da ponovno potvrđuje lokalno korištenje AI-ja ili false/false staging rezultat.
Redoslijed ostaje L2 → W0–W3 → M1–M2 → R1–R2 → Pilot → B0 → B1 → B2.
