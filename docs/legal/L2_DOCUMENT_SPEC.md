# L2 — specifikacija dokumenata i tehničkog prihvata

INTERNO / NACRT 0.1, 2026-12-01. Predložene rute još nisu implementirane.
Ovo je urednička i implementacijska specifikacija, a ne uvjeti koje korisnici prihvaćaju.

## Dokumenti HR/EN

| Dokument | Predložena HR / EN ruta | Sadržaj za pripremu |
|---|---|---|
| Pružatelj i kontakt / Provider and contact | /pruzatelj/ ; /en/provider/ | identificirani subjekt, kontakt, podrška i datum podataka |
| Privatnost / Privacy | /privatnost/ ; /en/privacy/ | tokovi, uloge, svrhe, osnove, primatelji, prijenosi, čuvanje, prava i kontakt |
| Uvjeti korištenja / Terms | /uvjeti/ ; /en/terms/ | opseg proizvoda, poslovni korisnici ako potvrđeno, računi/ovlasti, obveze, podrška, prestanak, promjene |
| Obrada podataka / DPA | /obrada-podataka/ ; /en/data-processing/ | ugovorne strane, upute, opseg obrade i prilozi prema utvrđenim ulogama |
| Vanjski izvršitelji / Subprocessors | /podizvrsitelji/ ; /en/subprocessors/ | potvrđene uloge i točni subjekti, svrhe, lokacije i mehanizam promjena |
| Kolačići i tehnologije / Cookies and technologies | /kolacici/ ; /en/cookies/ | stvarna inventura, svrhe i trajanja te upravljanje privolom ako je primjenjivo |
| Pretplata i povrati / Subscription and refunds | /pretplata-i-povrati/ ; /en/subscription-and-refunds/ | struktura sada; cijene, obnova, otkazivanje i povrati nakon B0, prije naplate |

Svaki konačni dokument ima ID, verziju, jezik, datum primjene, status stručne provjere
te arhivu prethodnih verzija. Datum izrade nacrta nije datum stupanja na snagu.
HR/EN trebaju imati jednak opseg; promjene moraju ažurirati oba jezika.
Nacrte držati izvan javnog builda. Buduća preview implementacija ne smije prikazivati
PENDING vrijednosti kao stvarne podatke, tražiti prihvat nacrta ili uključiti indeksiranje.

## Evidencija uvjeta — specifikacija, još nije implementacija

- Razlikovati ugovorni prihvat, potvrdu primitka obavijesti i opcionalne privole.
- Privatnost ne svoditi na prisilni checkbox za opću privolu.
- Ugovorni prihvat mora biti vezan uz ovlaštenog korisnika i salon kad prihvaća za salon.
- Backend provjerava podržanu verziju; ne vjeruje samo klijentskom datumu ili verziji.
- Predložena evidencija: dokument/verzija/jezik, actor ID, salon ID gdje primjenjivo,
  serversko vrijeme, način prihvata i referenca na nepromjenjiv sadržaj/hash.
- Ne dodavati IP/UA u trajnu evidenciju bez definirane potrebe i čuvanja.
- Ponovljeni zahtjev ne stvara proturječne prihvate; drugi salon nema pristup tuđoj evidenciji.
- Materijalna promjena zahtijeva dogovoreni postupak obavijesti/prihvata, ne tiho prepisivanje.

## Zahtjevi za podatke — predloženi postupak

1. Zaprimiti zahtjev kroz dogovoreni kanal i dodijeliti referencu.
2. Provjeriti identitet i ovlasti razmjerno zahtjevu; ne tražiti lozinku ili token.
3. Utvrditi odnosi li se na vlastiti račun, salon ili klijenta salona i tko odlučuje.
4. Evidentirati opseg, odgovornu osobu, primjenjiv rok, ograničenja i odluku.
5. Za izvoz koristiti siguran način dostave; ne izlagati tuđi salon i tajne.
6. Za brisanje provjeriti posljednjeg vlasnika, prijenos upravljanja, obveze čuvanja,
   aktivne integracije i backup ciklus. Zatvaranje računa nije brisanje cijelog salona.
7. Izvršiti provjerenu operaciju i zabilježiti rezultat i obavijest podnositelju.

Ovaj postupak sam po sebi ne implementira izvoz ni brisanje. R2 dokazuje operativni rad.
Kod prihvata L2 povezati svaku tvrdnju u tekstu s implementacijom ili stvarnim ručnim postupkom.
Ne obećavati trenutno brisanje svih backup kopija ako to nije moguće dokazati.

## Kriteriji prije stvarnog pilota

- Odabran pružatelj i uređene ovlasti nad proizvodom i računima.
- Utvrđene uloge, inventura, rokovi i ugovori relevantnih servisa.
- HR/EN tekstovi pregledani, verzionirani i usklađeni s implementacijom.
- Potrebni ugovori/prihvati i kanal zahtjeva rade; prava/izvoz/brisanje provjereni.
- Evidentirane promjene W0–W3 i M1/M2 prije stvarne uporabe.
- Operativne zaštite i kriteriji R1/R2 potvrđeni.

## Kriteriji prije naplate

B0 potvrđuje cijene i komercijalne odluke; B1 testira naplatu, otkazivanje i povrate;
B2 provjerava konačne dokumente i stvarno uključivanje. Ne uvoditi jamstvo od 14/30 dana
ili tvrdnju da zakonska prava ne vrijede samo na temelju ovog nacrta.

## Izvor za pravnu provjeru

GDPR, službeni tekst: https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/
Članci 13–14 daju okvir informiranja, a članak 28 okvir ugovora o obradi.
To nije potpuna pravna analiza projekta. Konačna primjena ovisi o stvarnim ulogama,
subjektu, ugovorima i obradi; stručna provjera prije objave ostaje kriterij roadmapa.
