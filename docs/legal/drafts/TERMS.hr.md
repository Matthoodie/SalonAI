# Uvjeti korištenja — radni nacrt

ID: ZRIHTAN-TERMS | Jezik: hr
Version: 0.1 | Created: 2026-12-02 | Effective date: NOT SET
Status: INTERNAL DRAFT — NOT FOR PUBLICATION OR ACCEPTANCE
Professional review: pending. Proposed wording is not an active contract.

## 1. Strane i namjena

ZRIHTAN je aplikacija za upravljanje radom salona. Početno tržište je Hrvatska,
a početni SaaS opseg poslovna/profesionalna uporaba (B2B), uključujući obrte.
Zaposlenik pristupa preko članstva i ovlasti; klijent koji rezervira termin time ne postaje SaaS pretplatnik.
T01 OPEN: puni registrirani naziv pružatelja, adresa, registracijski podaci i ovlaštenje za pružanje usluge.
Hoodie Media trenutačno nije registriran subjekt. Budući naziv Matt Hoodie Media nije konačno određen.
Ovaj nacrt ne stvara pretplatu ni ugovorni odnos. Stvarni status stranke ne određuje samo oznaka B2B.

## 2. Funkcije i faza proizvoda

Aplikacija obuhvaća salone, članstva, zaposlenike, usluge, klijente i termine te pripadajuće prikaze i podršku.
Grooming funkcije obrađuju podatke ljubimaca povezane s vlasnicima.
Dostupnost pojedine funkcije ovisi o konfiguraciji, ovlastima i prihvaćenom opsegu izdanja.
Staging je kontrolirano testno okruženje. Nije jamstvo produkcijske dostupnosti.
WhatsApp, automatske AI rezervacije i naplata nisu potvrđene aktivne funkcije ovog nacrta.

## 3. Računi i ovlasti

Predložena pravila: koristiti vlastiti račun, čuvati pristup i dodjeljivati samo potrebne ovlasti.
Vlasnik salona upravlja ovlaštenjima u okviru implementiranih funkcija.
Ne dijeliti tokene, lozinke ni API ključeve. Prijaviti sumnju na neovlašteni pristup.
T02 OPEN: točan trenutak sklapanja, ovlašteni potpisnik i postupak prihvata za salon.
Prihvat ugovora, primitak obavijesti o privatnosti i opcionalne privole moraju biti razdvojeni.
Ovaj paket ne implementira niti aktivira takav prihvat.

## 4. Uneseni sadržaj

Predložena pravila: unositi podatke potrebne za rad salona i imati odgovarajuće ovlasti za njihovu uporabu.
Ne koristiti aplikaciju za neželjene poruke, neovlašten pristup ili pokušaje pristupa drugom salonu.
Ne unositi lozinke, kartične podatke, identifikacijske dokumente ili zdravstvene podatke ljudi u slobodne bilješke.
Ovo je predloženo ograničenje uporabe, ne tvrdnja da aplikacija automatski prepoznaje i blokira takav sadržaj.
T03 OPEN: prava na sadržaj i ograničena ovlast pružatelja za tehničku obradu, bez prijenosa vlasništva nad podacima.

## 5. Uvoz i AI prepoznavanje cjenika

Lokalni testovi prepoznavanja slika/PDF-a potvrđeni su; staging nema OpenAI API ključ.
Kod aktivirane funkcije dokument se šalje vanjskom AI servisu. Koristiti samo sadržaj za koji postoji ovlast;
prije učitavanja ukloniti nepotrebne osobne podatke. Javno dostupan cjenik nije automatski anoniman.
Korisnik treba provjeriti nazive, cijene, valutu i trajanje prije potvrde uvoza; rezultat može biti netočan.
T04 OPEN: konačna obavijest prije učitavanja i usklađenost s registrom servisa prije šire aktivacije.

## 6. Podrška i dostupnost

Kontakt je info@zrihtan.com; upite trenutačno osobno obrađuje operater putem prosljeđivanja na Gmail.
Slanje odgovora s adrese info@zrihtan.com još nije potvrđeno. Podrška u aplikaciji zaseban je kanal.
Nije ugovoren 24/7 režim, zajamčeno vrijeme odgovora ili postotak dostupnosti.
T05 OPEN: radno vrijeme, eskalacija, održavanje, obavijesti o prekidima i konačan opseg podrške.
Ovaj opis ne mijenja primjenjive zakonske rokove.

## 7. Privatnost i obrada

Vidjeti PRIVACY.hr.md, DPA.hr.md, SUBPROCESSORS.hr.md i COOKIES.hr.md; svi su interni nacrti.
Izvoz i brisanje provode se tek prema utvrđenom i provjerenom postupku, ne na temelju obećanja u nacrtu.
Odjava nije brisanje računa; zatvaranje računa nije automatsko brisanje salona.

## 8. Prestanak, ograničenje pristupa i podaci

T06 OPEN: razlozi i razmjer ograničenja pristupa, obavijest, mogućnost otklanjanja i pregled odluke.
T07 OPEN: otkazivanje, posljednji vlasnik, prijenos upravljanja, rok preuzimanja podataka i čuvanje kopija.
Ne obećavati trenutno brisanje svih backup kopija ni neograničen besplatan izvoz nakon prestanka.
Odjava i deaktivacija člana nisu otkazivanje buduće pretplate.

## 9. Cijene, odgovornost i promjene

Cijene, porezni tretman, obnova i povrati nisu određeni; vidjeti SUBSCRIPTION.hr.md i faze B0–B2.
T08 OPEN: jamstva i razumna odgovornost uz stručni pregled; nema općeg odricanja od svih zakonskih prava.
T09 OPEN: mjerodavno pravo i rješavanje sporova, bez izmišljanja nadležnog suda.
T10 OPEN: obavijesti o promjenama, potreba ponovnog prihvata i očuvanje prihvaćene verzije.
Oznaka verzije nacrta nije datum stupanja na snagu. Hrvatski i engleski tekst mijenjaju se zajedno.
