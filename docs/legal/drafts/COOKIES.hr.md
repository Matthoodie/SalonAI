# Kolačići i pohrana u pregledniku — radni nacrt

ID: ZRIHTAN-COOKIES | Jezik: hr
Version: 0.1 | Created: 2026-12-02 | Effective date: NOT SET
Status: INTERNAL DRAFT — NOT FOR PUBLICATION OR ACCEPTANCE
Professional review: pending. Proposed wording is not an active contract.

## 1. Opseg opažanja

Odvojeno su pregledani landing preview i staging aplikacija. Opažanja su ograničena na prijavljene
sesije operatera 2026-12-02; nisu univerzalna tvrdnja o svim posjetima ni revizija produkcije.
Na landing preview domeni operater je potvrdio prazne Local Storage, Session Storage i cookies.
Zasebno opaženi Google cookies nisu pripisani kodu landinga.
Zahtjevi prema hostingu mogu stvarati poslužiteljske logove i kad je pohrana preglednika prazna.

## 2. Staging inventar

| Tehnologija / naziv | Svrha ili opažanje | Trajanje / granica dokaza |
|---|---|---|
| Local Storage: salonai:appearance:v1:<user-id> | Odabrana tema | Ostala nakon odjave; pregledani helper nema vremenski rok |
| Local Storage: salonai:language:v1:<user-id> | Odabrani jezik | Ostao nakon odjave; pregledani helper nema vremenski rok |
| Local Storage: __clerk_environment | Clerk zapis; točna interna svrha još se provjerava | Rok i ponašanje u produkciji OPEN |
| Local Storage: clerk_telemetry_throttler | Ranije uočen zapis povezan s Clerk telemetrijom | Prisutnost zapisa nije dokaz slanja; čišćenje/rok OPEN |
| Session Storage: salonai:selected-salon:<user-id> | Ranije opažen odabrani salon | Jedan zapis ostao nakon odjave; konačni ključ nije ponovno potvrđen. Obnova kartice može utjecati na trajanje |
| Cookies: __session i varijante | Ranije opaženi pri prijavi | Nisu bili na ranijem popisu nakon odjave; konačno trajanje produkcijske sesije OPEN |
| Cookies: __clerk_db_jwt i varijante | Opaženo na staging domeni uz Clerk development instancu | Ne prepisivati taj popis kao konačan produkcijski inventar |
| Cookies: __client_uat i varijante | Clerk zapis opažen na domeni zrihtan.com | Svrha, trajanje i klasifikacija po točnoj konfiguraciji OPEN |
| Cookies: __cf_bm / _cfuvid | Opaženi na Clerk povezanim domenama | Točna potreba, svrha i trajanje u konačnoj konfiguraciji OPEN |

Ne objavljuju se vrijednosti cookiesa, tokeni ni stvarni identifikatori korisnika.
Pohrana odabranog salona nije dokaz ovlaštenja; backend zasebno provjerava pristup.

## 3. Telemetrija — dopuna starijeg izvještaja

Na commitu 4eb92b7 pregledani frontend/src/main.jsx ima telemetry={false} na ClerkProvideru.
To dopunjuje stariju rečenicu iz L2_BROWSER_STORAGE_OBSERVATIONS.md da eksplicitne postavke nije bilo.
Operater nakon promjene nije vidio zahtjeve pri filtru telemetry tijekom prijave i navigacije.
To je ograničeno opažanje, ne dokaz odsutnosti svih drugih mrežnih zahtjeva ili telemetrije pod drugim nazivom.

## 4. Upravljanje pohranom

Tema i jezik mogu se promijeniti u aplikaciji. Njihovi pregledani helperi ne postavljaju rok isteka.
Brisanje podataka web-mjesta u pregledniku može ukloniti postavke i odjaviti korisnika;
ne briše automatski račun ni podatke salona na poslužitelju. Ne obećavati da obična odjava uklanja sve zapise.
C01 OPEN: odlučiti rok/čišćenje trajnih preferencija i provjeriti stvarnu provedbu.
C02 OPEN: konačni popis domena, svrha i trajanja uz produkcijsku Clerk konfiguraciju.

## 5. Odluka o opcionalnim tehnologijama

Ne proglašavati sve postojeće zapise nužnima samo zato što dolaze iz SDK-a.
Prema AZOP-ovu okviru, nužnost se procjenjuje prema zatraženoj usluzi; nenužne tehnologije
za koje je potrebna privola ne aktiviraju se unaprijed. Prihvaćanje i odbijanje trebaju biti jednako jednostavni.
C03 OPEN: klasifikacija trajnih preferencija i drugih zapisa te eventualna provedba izbora/privole.
Ovaj paket ne dodaje banner, analitiku, marketinške oznake niti opcionalne integracije.
Izvor: https://azop.hr/kolacici-gdpr/ i https://azop.hr/obrada-osobnih-podataka-kolacici/

## 6. Prije objave

C04 OPEN: usporediti konačni inventar s objavljenim buildom i pre-upload/vanjskim sadržajima.
Informacije o pružatelju ostaju u PROVIDER.hr.md; kontakt za pitanja je info@zrihtan.com.
Sve tvrdnje moraju odgovarati stvarnom izdanju, a HR/EN tekst mora imati isti opseg.
