# L2 — dopuna inventara: stvarna uporaba i konfiguracija

Interno, 2026-12-02. Polazni commit: 89a870a. Dopunjuje L2_DATA_INVENTORY.md.
Ovaj dodatak ima prednost nad ranijim općenitim opisom AI-ja kao isključivo budućeg toka.
Ne mijenja postojeću datoteku inventara ni aplikaciju.

## Potvrđene činjenice i granice dokaza

| Tok | Dokaz | Zaključak |
|---|---|---|
| AI cjenici lokalno | Izjava operatera: uspješno učitavanje generiranih i javnih internetskih cjenika | Postojeća uporaba OpenAI-ja; dokumenti nisu svi dokazano bez osobnih podataka |
| AI staging | Operaterov ispis: openai_key_configured=false, custom_pricelist_model_configured=false | U provjerenom procesu nema ključa; prepoznavanje nije konfigurirano. Ne tvrditi da nikad ranije nije bilo poziva |
| Kontakt | Ranije potvrđeno prosljeđivanje info@zrihtan.com na osobni Gmail | Primanje radi; poslovni sandučić i ugovorna provjera nisu dovršeni |
| Resend | Raniji kontrolirani DEV test i primljena poruka | Nije dokaz aktivne automatske staging/produkcijske dostave |
| Clerk | Prijava/odjava i ograničena provjera telemetrije | Ne predstavlja potpunu mrežnu ili sigurnosnu reviziju |

## Pregledani kod na commitu 89a870a

- backend/src/routes/serviceRoutes.js uključuje /import/recognize.
- backend/src/routes/pricelistRecognitionRoutes.js provjerava članstvo i owner/admin ulogu te ograničava datoteku na 8 MB.
- backend/src/services/pricelistRecognitionService.js koristi OPENAI_API_KEY i OpenAI Responses API; zadani model gpt-4.1-mini ako nema zasebne postavke.
- backend/src/services/pricelistDocumentWorker.js pretvara slike u JPEG; provjereni PDF prosljeđuje s izvornim bajtovima. Nema redakcije sadržaja prije slanja.
- Uputa modelu da vrati samo usluge ne sprječava slanje imena, adresa ili telefona koji su na dokumentu.
- Zahtjev postavlja store:false. To nije dokaz nultog zadržavanja kod pružatelja; uvjeti i postavke konkretnog računa nisu provjereni.
- backend/src/repositories/pricelistRecognitionRepository.js bilježi salon_id, usage_date i attempts. Rezervacija pokušaja nastaje prije vanjskog poziva, pa broj pokušaja nije dokaz uspješnih slanja.
- Pregledana funkcija prepoznavanja ne sprema dokument u bazu. Ovo nije dokaz odsutnosti dokumenta iz svih logova, kopija ili ostalih dijelova sustava.

Izvorni kod: https://github.com/Matthoodie/SalonAI/tree/89a870a/backend/src
Pregledani su navedeni moduli, ne cijeli repozitorij ni stvarni sadržaj baza.

## Granice sljedeće aktivacije

Za sada ne dodavati OpenAI ključ na staging samo radi dokumentacije.
Prije uključivanja: provjeriti račun/ugovore i obradu, prikazati obavijest prije učitavanja,
koristiti testni cjenik bez kontakata klijenata, pregledati rezultat prije potvrde uvoza,
provjeriti kvote i postupanje pri grešci. Aktivacija je zaseban implementacijski korak.
WhatsApp, AI rezervacije i billing nisu potvrđeni ovim nalazom.

## Preostali dokazi koji se ne mogu zaključiti iz koda

Za svaki servis treba evidentirati vlasnika računa, stvarni plan, točan ugovorni subjekt,
važeće uvjete/DPA gdje je potreban, regije i udaljeni pristup, prijenose, rokove i brisanje.
Ne kopirati ključeve, tokene, sadržaj upita ili podatke klijenata u Git.
