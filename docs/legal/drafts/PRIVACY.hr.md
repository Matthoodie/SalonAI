# ZRIHTAN — obavijest o privatnosti

ID: ZRIHTAN-PRIVACY | Verzija: 0.1 | Jezik: hr
Datum nacrta: 2026-12-02 | Datum primjene: NIJE ODREĐEN
Status: INTERNI NACRT — NIJE ZA OBJAVU ILI PRIHVAT
Stručna provjera: nije provedena. Odgovarajući prijevod: PRIVACY.en.md.

## 1. Opseg i odgovorna osoba

Nacrt opisuje poznate tokove landinga, staging aplikacije i podrške te označava
nepotvrđene dijelove buduće usluge. ZRIHTAN je naziv proizvoda. Hoodie Media nije
potvrđen kao registrirani subjekt, a planirani obrt nije zamjena za identitet
osobe odgovorne za sadašnju obradu.

[OTVORENO P01/P02: navesti stvarnog voditelja obrade i kontakt za svaki sadašnji
i budući tok; povezati s PROVIDER.hr.md. Kontakt za upite: info@zrihtan.com.]

Radna podjela za buduću uslugu: salon određuje svrhe evidencije svojih klijenata,
a pružatelj obrađuje te podatke za salon. Za vlastite kontakte, podršku i sigurnost
uloge treba zasebno utvrditi. [OTVORENO P03: potvrditi podjelu po stvarnom toku.]
Ovaj tekst nije ugovor o obradi podataka niti zamjenjuje obavijest salona klijentima.

## 2. Koji podaci i zašto

| Tok | Podaci i svrha | Status |
|---|---|---|
| Posjet landingu | Adresa IP, vrijeme i tehnički podaci zahtjeva mogu biti obrađeni za isporuku stranice i zaštitu | Provjeriti stvarne logove Rendera/CDN-a |
| Upit ili demo | Adresa pošiljatelja, sadržaj upita i odgovor, za komunikaciju | Potvrđeno prosljeđivanje u Gmail; nema automatskog upisa u newsletter |
| Prijava | Identifikator računa, kontakt, potvrda adrese i sesija, za prijavu i kontrolu pristupa | Clerk i aplikacijski backend; točna polja i rokovi PENDING |
| Rad salona | Članstva, zaposlenici, podaci klijenata i termini, za rad salona | Opseg ovisi o unesenim podacima i ulozi korisnika |
| Grooming | Podaci ljubimca, bilješke, mjerenja i fotografije povezane s vlasnikom | Ne smatrati automatski anonimnima; konačan opseg inventure PENDING |
| Podrška u aplikaciji | Autor, tekst prijave/odgovora, status i operaterska evidencija | Potvrđen razvoj funkcionalnosti; rokovi i pristupi za konačnu uslugu PENDING |
| E-mail obavijest podrške | Adresa primatelja, broj prijave i status dostave | Resend potvrđen u kontroliranom DEV testu; ne tvrditi da je automatsko produkcijsko slanje uključeno |

Navedeni podaci mogu potjecati od korisnika računa, ovlaštenog člana salona,
osobe koja šalje upit te tehničkih sustava prijave i hostinga.
Ne šaljite osjetljive ili nepotrebne podatke kroz slobodan tekst podrške.

## 3. Pravne osnove i obveznost podataka

[OTVORENO P03: za svaki tok potvrditi svrhu i osnovu iz članka 6. GDPR-a;
ako se koristi legitimni interes, opisati interes i procjenu; gdje se koristi
privola, definirati odvojeno prikupljanje i povlačenje.]

B2B oznaka sama ne određuje osnovu za podatke zaposlenika ili klijenata.
Opća privola za sve obrade nije predložena kao rješenje.

Za odgovor na e-mail potreban je kontakt za odgovor; bez njega operator ne može
odgovoriti. Prijava i ovlasti zahtijevaju podatke računa. [OTVORENO P04: potvrditi
obvezna i opcionalna polja, posljedice neunošenja te eventualne zakonske obveze.]

## 4. Primatelji i lokacije

Poznati servisi: Render za hosting; Clerk za prijavu; Porkbun za prosljeđivanje
pošte; Google/Gmail za primitak i obradu upita; Resend u kontroliranom testu slanja.
To su nazivi usluga, ne provjeren popis ugovornih pravnih osoba ili podizvršitelja.
GitHub se koristi za kod; ne unositi podatke klijenata ili tajne u repozitorij.

[OTVORENO P05: za svaki tok potvrditi ugovorni subjekt, ulogu, podatke, pristupe,
ugovor/DPA gdje je primjenjiv, podizvršitelje i lokacije obrade.]

Frankfurt za staging bazu i Irska za Resend slanje ne dokazuju da svi logovi,
podrška i druge obrade ostaju u EU. [OTVORENO P06: potvrditi prijenose izvan EGP-a,
primjenjive zaštitne mehanizme i način dobivanja njihove kopije.]

## 5. Čuvanje i brisanje

[OTVORENO P07: odrediti i provesti rokove ili kriterije zasebno za upite, račune,
salonske podatke, podršku, tehničke logove, dostavu poruka i sigurnosne kopije.]

Odjava nije brisanje računa ili salona. Brisanje korisničkog računa ne smije se
bez provjere izjednačiti s brisanjem cijelog salona. Ovaj nacrt ne obećava trenutačno
brisanje svih sigurnosnih kopija niti već implementiran samostalni izvoz/brisanje.

## 6. Pohrana u pregledniku

U pregledanoj sesiji landing previewa lokalna i sesijska pohrana te kolačići
njegove domene bili su prazni. To nije tvrdnja o svim posjetima ili server-logovima.

Staging je imao ključeve __clerk_environment i clerk_telemetry_throttler te
salonai:appearance:v1:<user-id> i salonai:language:v1:<user-id> za temu i jezik.
Postavke su ostale nakon odjave. Za odabir salona ranije je opažen
salonai:selected-salon:<user-id> u sesijskoj pohrani.

Opaženi su Clerkovi sesijski/razvojni kolačići i Cloudflareovi __cf_bm / _cfuvid.
Točan produkcijski popis, svrhe i trajanja još treba potvrditi. Brisanje pohrane
preglednika može ukloniti lokalne postavke i odjaviti korisnika, ali ne briše
zapise iz baze ili e-mail sandučića.

ClerkProvider ima telemetry={false}; u korisničkom pregledu mreže s filtrom
telemetry nisu uočeni odgovarajući zahtjevi. To nije potpuna revizija mrežnog prometa.
[OTVORENO P08: konačna inventura i odluka o upravljanju opcionalnim tehnologijama.]

## 7. Zahtjevi i prava

Upit možete poslati na info@zrihtan.com. Ovisno o primjenjivim uvjetima, prava
uključuju pristup, ispravak, brisanje, ograničenje, prenosivost i prigovor;
privolu je moguće povući gdje je osnova obrade. Moguća je pritužba nadležnom
nadzornom tijelu, u Hrvatskoj AZOP-u: https://azop.hr/.

Za podatke koje salon vodi o klijentu treba utvrditi odgovorni salon. Operator
ne smije bez provjere otkriti ili izbrisati podatke drugog salona. Ne šaljite
lozinku ili token radi identifikacije.
[OTVORENO P09: potvrditi odgovornu osobu, primjenjive rokove, razmjernu provjeru
identiteta/ovlasti i provjereni postupak izvoza, brisanja i sigurnog odgovora.]

## 8. Planirane funkcionalnosti i promjene

WhatsApp tokovi, buduće AI rezervacije i naplata nisu potvrđeni kao aktivni
ovim nacrtom. Ostale moguće AI funkcionalnosti, uključujući prepoznavanje cjenika,
treba zasebno inventarizirati; ne tvrditi da projekt uopće ne koristi AI.
[OTVORENO P10: potvrditi postoji li odlučivanje/profiliranje iz članka 22. GDPR-a;
opisati ga ako je primjenjivo.]

Prije aktivacije novih tokova ažurirati odgovarajuće obavijesti. Konačne izmjene
moraju imati verziju, datum primjene i arhivu; način obavijesti korisnicima još
nije određen. Sadašnji datum je datum nacrta, a ne početak primjene.

Izvor za stručni pregled: GDPR, članci 6, 12–22, 28 i 44–49:
https://eur-lex.europa.eu/eli/reg/2016/679/oj
