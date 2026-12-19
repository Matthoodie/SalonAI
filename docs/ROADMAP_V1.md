# ZRIHTAN — roadmap do javne V1

Ažurirano 19. prosinca 2026. · Opcija A · development 665c958

**W4.2 je prihvaćen na stagingu (9a6a618). W4.3 je pripremljen za lokalnu provjeru kontroliranog rada.** W3.5 je prihvaćen u kontroliranim uvjetima na stagingu. Jedan razgovor s postojećim kontaktom završio je jednim potvrđenim terminom. Stalna automatizacija i javna aktivacija ostaju isključene.

Mjerodavni su ovaj sažetak, odjeljak W4 i redoslijed iz odjeljka 12. Ranije bilješke o redoslijedu i otvorenim stavkama opisuju vrijeme nastanka pojedinih paketa. Promjenu opsega treba dogovoriti prije dodavanja obvezne faze.

I1 staging i L1 online preview prihvaćeni. L2 kod za izdanja i prihvat potvrđen na stagingu; prihvat je isključen.
Aktualni sažetak L2 niže ima prednost pred povijesnim bilješkama; javna pravna/poslovna aktivacija nije odobrena.
I1 tehnički staging prihvat potvrđen; zapis HOSTING_I1_ACCEPTANCE.md, commit bf937ae.
Niže povijesne I1 bilješke opisuju stanje pri izradi pojedinih paketa; novi prihvat ima prednost.
Statusi: ZAVRŠENO = korisnički potvrđeno; PRIPREMLJENO = paket čeka prihvat;
PLAN = još nije implementirano. Ranija povijest ostaje u ROADMAP_HISTORY_20261118.md.

## 1. Cilj i granice V1

ZRIHTAN služi frizerskim salonima/brijačnicama i salonima za njegu ljubimaca.
Jedna aplikacija, odvojeni saloni i uloge owner/admin/employee, HR/EN i dvije teme.
Beauty centri, sobe, uređaji i paralelni resursi ostaju V2.

Razlikujemo:
- zatvoreni razvoj i staging, sa sintetičkim podacima;
- kontrolirani besplatni pilot stvarnih salona, tek nakon operativne i pravne pripreme;
- javnu V1 s jasno objavljenim opsegom i podrškom;
- komercijalnu V1 s uključenom naplatom, nakon pilota i provjere billing sustava.
Javna pilot stranica nije obećanje da su sve planirane funkcije dostupne.

## 2. Potvrđeno završeno

- Autentikacija Clerk, lokalni korisnici, članstva i salonske ovlasti.
- Termini, više uzastopnih usluga, povijesne cijene/trajanja, promjene i statusi.
- Raspoloživost, kvalifikacije, smjene, iznimke, odsutnosti, blokade i zaštita termina.
- Klijenti, zaposlenici, usluge, kalendar i poslovni pregled.
- Uvoz cjenika u pregled koji korisnik potvrđuje; nema automatskog spremanja AI nacrta.
- Welcome i Magic Wizard; kreiranje salona još je kontrolirano konfiguracijom.
- Grooming: više ljubimaca po vlasniku, fotografija, veličina/težina, termin i povijest.
- HR/EN sučelje, svijetla/tamna/sistemska tema i lokalizirani odabir datoteka.
- Javni rebrand ZRIHTAN; unutarnji identifikatori projekta ostaju kompatibilni.
- Poslovne vrijednosti, trendovi i najuspješnije usluge.
- Planirani kapacitet, dnevni/tjedni prikaz bez vodoravnog klizača, mobilne kartice.
- Deterministički poslovni uvidi; potvrđen commit 4870d09 i frontend 326/326.
- Zadnje prijavljene provjere kapaciteta: 54/54 ciljane, PostgreSQL 7/7,
  puni backend 975/975. To nije tvrdnja da su nakon svake dorade ponovljene sve provjere.

## 3. Odluke i otvorene stavke

- Planirani naziv pružatelja: Hoodie Media; prema zadnjoj potvrdi nije registriran. Plan: obrt u Hrvatskoj.
  Puni registrirani naziv, identifikator i adresa čekaju potvrdu. Budući Matt Hoodie Media nije konačno određen.
- Početni ugovorni opseg potvrđen je kao B2B, početno tržište Hrvatska.
- Kasniji prelazak na novi obrt planira se kao zaseban pravni i operativni projekt.
- zrihtan.com kupljena na Porkbunu 20.11.2026., rok 20.11.2027.; auto-renew, lock i privacy uključeni prema korisničkoj slici.
  Predloženo: zrihtan.com javna stranica,
  app.zrihtan.com aplikacija, staging.zrihtan.com zaštićeni test, podrška pod /help.
  zrihtan.hr, zrihtan.eu i zrihtan.com.hr planirane kasnije kao preusmjeravanja; kupnja nije potvrđena.
  Druga domena nije nužna za landing; staging.zrihtan.com povezan je s Render frontend servisom.
  Postojeći URL forwarding ima nepoznato odredište; provjeriti prije spajanja hostinga.
- E-mail servis: Resend; notify.zrihtan.com verificirana, zaseban test dostave potvrđen.
- Hosting: Render, projekt ZRIHTAN / Staging. Naplatni servis, cijene pretplate i rokovi čuvanja još nisu odabrani.
- WhatsApp produkcijski/pilot broj NIJE ODABRAN; ne povezivati privatni broj automatski.
- Prvi razvoj WhatsAppa koristi testne resurse i dogovorene testne primatelje.
- Službeničke obveze i dopuštenost konkretnog poslovnog angažmana provjeriti zasebno;
  izostanak isplate ne tretirati kao automatsku pravnu dozvolu.
- Prije uporabe stvarnih podataka odrediti ugovornu stranu, ovlasti i obveze obrade.

## 4. Podrška — razvojni zapisi

### S1A — ugovor prijave i validacija (ZAVRŠENO, 9623fcf)
- Kategorije help/bug/idea, naslov 5–160 i opis 20–5000 Unicode znakova.
- HR/EN, UUID v4 za sigurno ponavljanje, hash normaliziranog sadržaja.
- Neobavezan kontekst salona; novi prijavljeni korisnik bez salona također je podržan.
- Samo oznaka stranice iz dopuštenog popisa i oznaka verzije; nema automatskog
  slanja tokena, kolačića, URL parametara, sadržaja obrazaca ili podataka klijenata.
- Odbijanje identiteta autora, statusa, uloge i privitaka iz korisničkog zahtjeva.
- 23 testa. Nema migracije, API rute, UI-ja, slanja poruka niti .env promjene.

### S1B — baza i korisnički API (ZAVRŠENO, 1a96b01)
- Migracija za prijave i potrebne indekse; status zaprimljeno na serveru.
- Prijavljeni aktivni račun iz postojeće autentikacije; ne zahtijevati salon.
- Autor se uzima isključivo sa servera. Za opcionalni salon provjeriti aktivno članstvo.
- Korisnik vidi samo svoje prijave, bez prava pregleda tuđih zbog salonske owner uloge.
- Idempotencija jedinstvena po autoru i request_id; isti sadržaj vraća istu prijavu,
  promijenjeni sadržaj s istim ključem vraća 409, bez novih zapisa.
- Ograničenje učestalosti i veličine tijela na serveru, transakcije i provjera aktivnog računa.
- Popis po stabilnom kursoru, najviše 20 rezultata; privatni odgovori bez predmemorije.
- Testovi izolacije korisnika/salona, dvostrukog i istodobnog slanja, pogrešaka i rollbacka.
- TEST migracija i DB provjere prije DEV migracije.
- S1B: 32 KiB JSON, najviše 5 novih prijava/sat i 20/24 sata po računu; ponavljanje postojeće prijave ne troši kvotu.
- Greške podrške ne bilježe opis prijave ni SQL parametre. Nema UI-ja, privitaka, odgovora ni e-mail slanja u S1B.
- Autor zadržava pristup svojim prijavama nakon prestanka članstva; novi salonski zahtjev zahtijeva aktivno članstvo.

### S2 — HR/EN korisničko sučelje (ZAVRŠENO, 3b71a1a)
- Pomoć i podrška u aplikaciji i početnom Welcome zaslonu.
- Obrazac, objašnjenje da se ne unose lozinke/osjetljivi podaci, potvrda s brojem prijave.
- Vlastite prijave i statusi; čuvanje istog request_id kod neizvjesnog ishoda.
- Nema automatskog screenshotanja. Privitci ostaju zasebna kasnija dorada.
- Teme, mobilni prikaz, promjena jezika, računa i salona te nedostupna mreža.
- Pristup iz aplikacije, Welcome zaslona i onboardinga u zasebnom dijalogu.
- Spremljeni pokušaj u sessionStorage odvojen po lokalnom korisniku; isti sadržaj i UUID do potvrde.
- S2 ne dodaje migracije, ovisnosti, e-mailove ni platformne ovlasti. Detalji: SUPPORT_PHASE2.md.

### S3 — operativna obrada i odgovor (UI/API završeni; e-mail integracija i operativni prihvat u tijeku)
- Posebna platformna ovlast podrške, odvojena od owner/admin salona.
- Kontrolirano dodjeljivanje i opoziv pristupa, audit radnji, bez impersonacije klijenta.
- Pregled prijave, odgovor i promjena statusa s kontrolom istodobnih izmjena.
- Korisnik čita odgovore samo na svojoj prijavi.
- Obavijest e-mailom nakon odabira servisa; spremljena prijava ne ovisi o uspjehu e-maila.
- Praćenje novih prijava, radno vrijeme podrške i realno obećani rok odgovora.
- Definirati rokove čuvanja i brisanje; sustav podrške nije trajni arhiv svih podataka.

### S3A — platformne ovlasti i audit (ZAVRŠENO, 25c2f00)
- Korisnički potvrđeno: 10/10 PostgreSQL, cijeli backend 1076/1076; commit/push čist.
- Ispravljen verifier: stari appointments.test.js koristi bazu, puni skup ide s TEST konfiguracijom.
- Posebna platform_support_access ovlast; salonske uloge ne dodjeljuju pristup.
- Kontrolirani CLI: točan Clerk user ID, naziv baze, očekivana revizija, razlog;
  pregled plana po zadanim postavkama, upis samo uz --apply.
- Nijedna ovlast ne dodjeljuje se instalacijom ili migracijom.
- Revizija sprečava prepisivanje tuđe novije promjene; grant i audit su jedna transakcija.
- Audit bilježi DB ulogu izvršitelja, vrijeme, cilj, promjenu i razlog; nema izmjene/brisanja kroz aplikaciju.
- Provjera pristupa veže ovlast uz lokalni ID i trenutačni Clerk identitet, uz zaključavanje do kraja transakcije.
- Nema HTTP administracijskih ruta ni operatorskog prikaza u S3A; detalji SUPPORT_PHASE3A.md.

### S3B — API obrade i odgovora (ZAVRŠENO, 9725dea)
- Potvrđeno: 12/12 PostgreSQL, 1121/1121 backend, migracije i commit/push.
- Ovlast se provjerava u istoj transakciji kao pristup prijavi/odgovor/promjena statusa.
- Audit operaterskih radnji, zaštita istodobnih izmjena i privatni odgovori autora.
- GET pristup/popisi/detalj/poruke; POST odgovor ili status uz UUID i expected_revision.
- Odgovor/status/receipt/audit u jednoj transakciji; replay ne duplicira poruku.
- Autorski GET razgovora samo za vlastitu prijavu, bez otkrivanja operatorskih ID-jeva.
- Paginacija 20 prijava / 50 poruka; 32 KiB JSON, odgovor do 5000 znakova, 120 odgovora/sat/operater.
- Nema novog UI-ja, korisničkih nastavaka razgovora ni e-maila u S3B. Detalji SUPPORT_PHASE3B.md.

### S3C — sučelje operatera i razgovora (ZAVRŠENO, 325464e)
- Korisnik potvrdio 45/45 ciljanih testova, ručni rad i čist commit/push.
- Paket SUPPORT_PHASE3C.md: operatorski popis/odgovori/status i autorovo čitanje odgovora.
- SessionStorage pokušaji, stabilan UUID, kontrola revizije, prekid zahtjeva i HR/EN.
- Nema nove migracije ni e-maila; korisnički nastavci razgovora nisu implementirani.
- Operater vidi red prijava; korisnik samo razgovore vlastitih prijava; HR/EN i teme.

### S3D-A — evidencija obavijesti (ZAVRŠENO, 736b3ef)
- Jedan held događaj za svaki novi odgovor operatera, u istoj transakciji s odgovorom i auditom.
- Nema događaja za promjenu statusa; nema popunjavanja povijesnih poruka.
- Minimalni identifikatori i HR/EN jezik prijave, bez kopije e-maila ili sadržaja razgovora.
- Read-only lokalni CLI s eksplicitnim nazivom baze; nema HTTP outbox pristupa.
- Nova migracija, bez novih ovisnosti, DNS/.env promjena, workera ili stvarnog slanja.
- Detalji: SUPPORT_PHASE3DA.md; 127 izoliranih testova lokalno, 10 DB testova na korisničkom TEST-u.

### S3D-B — servis i kontrolirana isporuka (B1/B2/B3 DEV prihvat završen)
- Odabir pružatelja, verificiranje domene/pošiljatelja, testni primatelji i DNS prema servisu.
- Worker, pokušaji/lease, idempotencija i neizvjestan ishod, praćenje isporuke.
- Ponovno provjeriti aktualni potvrđeni kontakt autora prije slanja.
- Ne slati automatski held događaje nastale prije aktivacije; izričit prag i pravila čuvanja.
- Nedostupan vanjski e-mail servis ne gubi spremljenu prijavu niti odgovor.

## 5. Domena, staging i javne stranice

### I1 — infrastruktura za razvoj integracija (TEHNIČKI STAGING PRIHVAT ZAVRŠEN)
- Kupnja zrihtan.com potvrđena; slijede provjera 2FA/oporavka, ovlaštenja, DNS i hosting.
- HTTPS, zaštićeni staging bez indeksiranja, posebna baza i odvojene tajne.
- Odabir API rasporeda /api ili api poddomene, CORS, dopuštene Clerk adrese/povratne rute.
- Privremeni i produkcijski resursi ne dijele bazu, tokene ili stvarna plaćanja.
- Dogovor tko upravlja računima pružatelja i kako se osigurava pristup/oporavak.

### L1 — landing HR/EN (ONLINE PREVIEW TEHNIČKI PRIHVAĆEN; JAVNA OBJAVA PREOSTAJE)
- zrihtan.com: opis, stvarne funkcije, frizerski/barber i grooming scenariji, demo,
  prikaz aplikacije, FAQ, kontakt i footer dokumenata.
- Dok je kreiranje kontrolirano: Zatraži pristup / demo, uz Prijavu za postojeće korisnike.
- Zbirka potencijalnih korisnika ima svrhu, rok čuvanja i pravila kontaktiranja.
- Ne objavljivati izmišljene preporuke, cijene, broj korisnika ili neimplementirane funkcije.
- Osnovni SEO, pristupačnost, mobilni prikaz, performanse i provjera kontaktnog obrasca.

### L2 — pravni i korisnički dokumenti (TEHNIČKA ZAVRŠNA PROVJERA; AKTIVACIJA OTVORENA)
- Stvarni podaci pružatelja, kontakt i oznaka verzije/datuma primjene dokumenata.
- Pravila privatnosti, uvjeti korištenja i DPA za salonske podatke.
- Popis podizvršitelja, svrhe obrade, međunarodni prijenosi gdje postoje, rokovi čuvanja.
- Inventura kolačića/tehnologija; privola samo gdje je potrebna, jednako jednostavno povlačenje.
- Pravila pretplate/otkazivanja/povrata prije naplate; dobrovoljno money-back jamstvo
  definirati odvojeno od zakonskih prava. B2B/B2C opseg mora biti izričit.
- Evidencija prihvaćene verzije uvjeta i postupak obavijesti o materijalnim promjenama.
- Postupci pristupa, ispravka, izvoza/povrata i brisanja podataka uz provjeru ovlasti.
- Brisanje korisničkog računa nije automatsko brisanje cijelog salona; zaštititi
  posljednjeg vlasnika, prijenos ovlasti, poslovnu evidenciju i obveze čuvanja.
- Tekstovi odgovaraju stvarnoj implementaciji i prolaze stručnu provjeru prije objave.

### L2 — aktualni tehnički status, 6. 12. 2026.

- 14 internih nacrta / 7 HR–EN parova; nacrti nisu objavljeni pravni dokumenti.
- Evidencija prihvata, odobrena izdanja, čitač i izričit prihvat implementirani.
- Staging backend 79d536e54ebdf1785284466fafd3228c1c2d6f86 potvrđen izlazom Shella;
  45/45 migracija, pending 0, acceptance_enabled=false, izlazni kod 0.
- Korisnik potvrdio 1607/1607 backend i 444/444 frontend testova te lokalne/staging provjere.
- Završni paket dodaje povezane HTTP/PostgreSQL testove i offline provjeru nacrta/manifesta;
  korisnik potvrdio 1630/1630 backend i 128/128 ciljanih testova te offline PASS. Nema nove migracije ni promjene runtime koda.
- Završna evidencija: docs/legal/L2_TECHNICAL_REVIEW.md.
- Nakon uspješne završne provjere i spremanja rezultata slijedi W0 tehnička priprema.
  Ne uvodi se dodatna L2 razvojna kategorija.
- Otvoreno prije stvarnih ugovora/pilota: registrirani pružatelj, konačan sadržaj i stručni
  pregled, rokovi čuvanja i operativni postupci, provjera podizvršitelja te izričita objava/aktivacija.
- W/M integracije moraju dopuniti inventuru obrade kada budu stvarno implementirane;
  billing sadržaj dovršava se u B0–B2. Nema automatskog otvaranja javnog pristupa ili naplate.

## 6. WhatsApp i dogovoreni AI

Kontrolirani opseg W0–W3 završava prihvatom W3.5. Izvorni ciljevi u nastavku uključuju i kasnije mogućnosti. Produkcijska odobrenja, grooming u razgovoru i AI nisu potvrđeni tim testom.

### W0 — odluke i testno okruženje (izvorni opseg)
- Meta testni resursi za slanje/primanje; osobni broj može biti samo testni primatelj.
- Produkcijski pošiljatelj je identificirani salon; zajednički broj za sve salone nije prešutna pretpostavka.
- Izbor direct Cloud API ili posrednika prema povezivanju više salona, trošku i održavanju.
- Provjera uvjeta dobavljača, povezivanja/odvajanja broja, ovlasti aplikacije i potrebnih odobrenja.

### W1 — komunikacijska podloga (izvorni opseg)
- Evidencija dopuštenja za kontakt, svrhe/kategorije poruka, jezika primatelja i odjave.
- Jezik poruke klijenta odvojen je od jezika korisnika aplikacije.
- Tajne na serveru, izolacija salona, trajni red poruka, ključevi protiv duplikata,
  pokušaji uz ograničenja i kontrola troška; validacija potpisa webhookova.
- Neizvjestan ishod slanja ne ponavljati slijepo; evidentirati i razriješiti status.

### W2 — obavijesti i podsjetnici (izvorni opseg)
- Potvrda, promjena, otkazivanje i jedan dogovoreni podsjetnik.
- U trenutku slanja ponovno provjeriti stanje termina, salon, primatelja i dopuštenje.
- Reschedule/otkazivanje uklanja zastarjele podsjetnike; vremenska zona salona.
- Predlošci HR/EN i Meta pravila/odobrenja prema aktualnom postupku pružatelja.
- Evidencija queued/sent/delivered/failed; ne tvrditi da je isporučeno na sam API accept.
- Isključivanje funkcije i ograničeni pilot; simulirane pogreške, dupli webhookovi i prekidi.

### W3 — vođena rezervacija i AI (izvorni opseg)
- Najprije deterministički tok: usluga, zaposlenik/raspoloživost, vlasnik i ljubimac.
- Izričita potvrda sažetka prije rezervacije, ponovna provjera kroz postojeći booking servis.
- AI tumači namjeru i predlaže strukturirani nacrt; ne određuje slobodna vremena sam.
- Bez izravnog zapisivanja u bazu mimo ovlasti i booking pravila.
- Identifikacija klijenta, privatnost povijesti, ograničenja tokena/troškova i predaja salonu.
- Prihvatiti definiran minimalni opseg prije javnog obećanja AI rezerviranja.
- n8n je opcionalna orkestracija, ne autoritet za termine i ne obavezna nova ovisnost.

### W4 — dogovoreni završetak WhatsApp cjeline

| Paket | Opseg | Uvjet za završetak |
| --- | --- | --- |
| W4.1 | Trajno stanje i automatska obrada testnih poruka | Nastavak nakon prekida, izolacija kontakata i salona, kontrola isteka, odjave i duplikata. Simulirana dostava u TEST bazi. |
| W4.2 | Postojeći i novi klijenti, prirodni upiti i grooming | Jednoznačan odabir klijenta, usluge i po potrebi ljubimca. Nejasnoće preuzima salon. |
| W4.3 | Povezivanje salona, ovlasti, uključivanje, isključivanje i isporuka | Provjerena dostava u kontroliranim uvjetima, oporavak, ograničenja i zaustavljanje obrade po salonu. Stvarna aktivacija zahtijeva zasebnu odluku. |

Zatim slijedi M1. Promjene i otkazivanja iz razgovora, napredni AI i distribucija kroz trgovine ostaju izvan obveznog opsega V1. R1/R2 provjeravaju spremnost prije besplatnog pilota sa salonima.

## 7. Mobilni prikaz i PWA

### M1 — mobilna upotrebljivost (PLAN)
- Provjera glavnih tokova na stvarnim Android/iOS uređajima: tipkovnica, navigacija,
  kalendar, obrasci, privatne fotografije, safe-area, dodir, duži HR/EN tekstovi.

### M2 — PWA (PLAN)
- Manifest, ikone, ispravan start URL/scope na app poddomeni i instalacijske upute.
- HTTPS, ažuriranje aplikacije i jasan offline ekran bez nesigurnog offline rezerviranja.
- Predmemorija samo namjerno odabranih javnih statičkih resursa. Bez spremanja
  privatnih API odgovora, fotografija klijenata/ljubimaca i auth tokova u service worker cache.
- Odjava/promjena računa i verzije provjereni; stari kod ne smije tiho ostati aktivan.

### M3 — tehnički prototip za trgovine (PLAN; nije uvjet web/PWA objave)
- Kandidat omotača tek nakon provjere Clerk prijave, deep linkova, sesije i kamere.
- Google Play/App Store računi, potpisivanje, privatnost, brisanje računa i testna distribucija.
- Aktualna pravila naplate u trgovinama provjeriti prije store monetizacije.
- PWA instalacija nije automatska objava u trgovinama; odobrenje nije zajamčeno datumom.

## 8. Produkcijska spremnost — obavezni izlazni kriteriji

### R1 — sigurnost i pouzdanost (PLAN)
- Odvojeni prod DB/Clerk/tajne; nema razvojnih zaobilazaka autentikacije.
- Pregled svih ruta, korisničkih/službenih ovlasti, izolacije salona, uploadova i rate limita.
- Kritične booking promjene i integracije otporne na istodobnost/ponavljanje zahtjeva.
- Privatna pohrana medija, plan povećanja prostora, ograničenja i backup.
- Kontroliran rollout migracija i verzija; rollback aplikacije uz kompatibilnost podataka.
- Automatizirani backup i uspješan probni povrat na odvojenu bazu, uz dogovorene ciljeve oporavka.
- Nadzor dostupnosti i grešaka, sanitizirani logovi, upozorenja i postupak incidenta.
- Upravljački pristup platformi zaštićen, auditiran i opoziv.
- Praćenje troška AI/WhatsApp/hostinga, ograničenja i prekidači za isključivanje.

### R2 — operativni prihvat (PLAN)
- Upute za vlasnika i zaposlenika; aktivna podrška koja stvarno zaprima i rješava prijave.
- Postupak zatvaranja salona, prijenosa vlasnika, izvoza/povrata i brisanja podataka.
- Završni E2E frizerski i grooming scenarij: registracija, wizard, članstvo,
  prvi termin, promjena, otkazivanje, završetak i statistika.
- Test izolacije dva salona i nekoliko računa, HR/EN, teme i mobitel.
- Provjera performansi s realnim volumenom; frontend agregate ne koristiti nad
  skraćenom/paginiranom poviješću bez serverskih agregata.
- Build, migracije i svi potrebni testovi; pregled ovisnosti i utvrđenih ranjivosti.
- Uklonjeni blokirajući problemi; poznata ograničenja jasno dokumentirana.

## 9. Kontrolirani besplatni pilot

- Odabrani frizerski/barber i grooming salon, dogovoreni opseg i trajanje pilota.
- Prije stvarnih podataka: odabrani pružatelj, potrebni ugovori/dokumenti i operativna zaštita.
- Pristup kreiranju salona otvara se kontrolirano, ne samo uklanjanjem zastavice.
- Produkcijski deploy s oznakom verzije i smoke provjerom, nadzor i kanal podrške.
- Bilježiti uspjeh ključnih radnji, prijave problema i stvarnu vrijednost korisnicima.
- Ispraviti blokere i potvrditi planove/cijene prije uključivanja naplate.

## 10. Billing i komercijalna V1

### B0 — poslovne odluke
- Pravna/ugovorna strana i račun naplate, planovi, EUR, porezni tretman i izdavanje računa.
- Pretplata pripada salonu; vlasnik upravlja naplatom. Korisnik može imati više salona.
- Trial, ograničenja, uključeni WhatsApp/AI trošak, otkazivanje i dobrovoljni povrati.

### B1 — tehnička integracija i sandbox
- Checkout/portal, serverska provjera prava, potpisani webhookovi, idempotencija i
  obrada događaja koji dolaze pogrešnim redoslijedom.
- Aktivacija tek nakon pouzdane serverske potvrde; povratak na success URL nije dokaz plaćanja.
- Obnova, otkazivanje na kraju razdoblja, neuspjela naplata i dogovoreno razdoblje oporavka.
- Bez automatskog brisanja podataka zbog neuspjele naplate; pristup/povrat definirani pravilima.
- Računi i računovodstveni postupak potvrđeni; payment provider nije sam po sebi cijela lokalna usklađenost.

### B2 — uključivanje stvarne naplate i publish
- Završni pravni/cjenovni sadržaj, stvarni ključevi i kontrolirana provjera naplate/povrata.
- Zatvoreni blokirajući pilot problemi, odobrenje objave, verzija/tag i release bilješke.
- Provjera nakon deploya: prijava, salon, termin, mediji, podrška, WhatsApp i billing.
- Javni landing prikazuje stvarno dostupne funkcije i jasne cijene/uvjete.
- Plan podrške i praćenja nakon objave; datum se veže uz kriterije, ne izmišljeni postotak dovršenosti.

## 11. Kasnija promjena pružatelja usluge

- Razlikovati vlasništvo/licencu nad kodom i brendom od ugovorne strane prema salonima.
- Pravno urediti uporabu proizvoda od početnog obrta i uvjete kasnijeg prijenosa.
- Napraviti inventuru domene, hostinga, Clerk/Meta/e-mail/naplatnih računa i ovlaštenih osoba.
- Promjenu ugovorne strane, DPA/privatnost i obavijesti korisnicima provjeriti pravno;
  ne pretpostavljati da promjena naziva u footeru prenosi ugovore ili podatke.
- Migraciju aktivnih pretplata i Meta resursa uskladiti s pravilima pružatelja.
- Stari računi/financijska povijest ostaju povezani s tadašnjim izdavateljem.
- Prijenos može biti nakon V1; početni ugovorni odnos mora biti uređen prije pilota/naplate.

## 12. Redoslijed i sljedeći korak

S1A → S1B → S2 → S3 → I1/L1/L2 → W0/W1/W2/W3 → W4.1/W4.2/W4.3 → M1/M2 → R1/R2 → pilot → B0/B1/B2.
Domena, pravne odluke, landing sadržaj i plan billing-a mogu se pripremati paralelno.
M3/store distribucija je zasebna grana nakon mobilne provjere i ne blokira web/PWA V1.

### Povijesni zapisi prije opcije A

S3D-A: korisnik potvrdio TEST/DEV migracije i held događaj; commit 736b3ef.
S3D-B1: 19/19 testova, commit ae3ed5b; zasebna Resend testna poruka stigla u Gmail.
S3D-B2: korisnik potvrdio 166 izoliranih, 17 novih + 10 outbox DB testova i puni
backend s TEST bazom; commit/push b6d1478, radna kopija čista.
B2 pohranjuje zamrznutu poruku/pokušaje, zaključavanje, lease i neizvjestan ishod.
Još ne pokreće samostalno stvarno slanje iz aplikacije.

### S3D-B3 — završna kontrolirana DEV integracija (ZAVRŠENO, 0d76fad)

- Jedna odabrana obavijest; aktualna potvrđena primarna Clerk adresa autora.
- Read-only početak/popisi/pregled/status, odvojene naredbe pripreme i slanja.
- Točan naziv DEV baze, Clerk TEST ključ, jedan primatelj i izričit ID događaja.
- Postojeći transport B1 i trajna evidencija B2; nema masovnog slanja starog held reda.
- Nema novih migracija, ovisnosti, UI-ja, javnog API-ja ni workera na startupu.
- Korisnik potvrdio 206 izoliranih, PostgreSQL 6 + 17 + 10 i puni backend; svi izlazni kodovi 0.
- DEV događaj #2 / prijava #4: accepted, attempt_count=1; primitak u Gmailu potvrđen.
- Zaseban terminalski rezultat ručnog replay testa nije dostavljen; ne navoditi ga kao potvrđen.
- Detalji SUPPORT_PHASE3DB3.md. Nakon prihvata slijedi I1 — domena i hosting.

### Otvoreni kriteriji aktivacije na hostingu (I1 / R1 / R2)

- Automatsko izvršavanje obavijesti, izolirane tajne i odvojeni staging/produkcija.
- Izričita granica aktivacije, monitoring te postupak za neizvjestan ishod.
- Pouzdana provjera provider statusa; accepted nije delivered.
- Pravila čuvanja/brisanja i operativni odgovori podrške prije stvarnog pilota.
- Ne označavati produkcijsko e-mail slanje završenim samo na temelju DEV testa.

Domena je kupljena; aplikacija još nije time objavljena. I1 je sljedeća kategorija,
a ne novi niz funkcionalnih S paketa. L1/L2, W0–W3, M1/M2, R1/R2, pilot i billing
ostaju u ranije dogovorenom redoslijedu.

### I1 — potvrđena infrastruktura i konfiguracijska podloga

- Render projekt ZRIHTAN / Staging u Hobby workspaceu.
- zrihtan-staging-db: PostgreSQL 18, Frankfurt, 1 GB, 256 MB RAM;
  6.30 USD/mj. osnovica, vanjski pristup isključen prema korisničkoj potvrdi.
- Lokalni PostgreSQL 18.6; frontend build uspješan na 0d76fad.
- Budžet približno 30 EUR/mj., bez kupnje Pro workspacea.
- HOSTING_I1_CONFIGURATION.md: ZAVRŠENO, 2e2cb56, korisnik potvrdio 42/42.
- Zaseban staging server lokalno prihvaćen: abf6707, korisnik potvrdio 87/87. Nema deploya ni staging migracije.
- Slijedi hosting entry point, gate svih API ruta, povezivanje frontenda,
  health/readiness, uredno gašenje i kontrolirana staging migracija/deploy.

### I1 — staging runtime (ZAVRŠENO lokalno, abf6707)

- Zaseban stagingServer.js: provjera konfiguracije prije importa aplikacije.
- Clerk sesija + tester allowlist prije svih poslovnih ruta; /healthz jedina javna GET/HEAD provjera.
- Točan HTTPS origin, ograničeni CORS, no-store/noindex.
- Provjera stvarnog naziva baze, HTTP port i uredno gašenje.
- 45 novih izoliranih testova; ukupno s prethodnim konfiguracijskim testovima 87.
- Nije provedena stvarna Clerk/Render integracija ni objava. Slijedi kontrolirana
  staging migracija i konfiguracija Web Service/Static Site u okviru I1.

### I1 — kontrolirane staging migracije (PRIPREMLJENO)

- HOSTING_I1_MIGRATIONS.md: read-only --check i eksplicitni --apply.
- Stvarni naziv baze, PostgreSQL 18, prava, btree_gist i poznata povijest.
- Manifest 43 postojećih migracija; nema novih domenskih migracija.
- Provjereni client predaje se runneru, zaključavanje i transakcija migracija.
- 49 novih izoliranih testova; s konfiguracijom/runtimeom ukupno 136.
- Render baza nije migrirana ovim paketom. Slijede konfiguracija Web Servicea,
  kontrolirani pre-deploy, frontend povezivanje i staging prihvat.

### I1 — frontend Clerk token integration (PRIPREMLJENO, 2026-11-27)

- Polazni commit d22b0c3. Korisnik potvrdio staging health OK i 43/43 migracije.
- Staging login otvara aplikaciju, ali /api/auth/workspaces vraća 401.
- Ispravak: aktivni Clerk session token u Authorization za sve frontend API pozive.
- Učitavanje aplikacije čeka povezivanje sesije; odjava/promjena sesije odbacuje stare zahtjeve.
- Backend Bearer provjera, allowlist i salonska izolacija ostaju uključeni.
- Lokalno: 396 frontend testova prolazi, 25 novih transport testova; React StrictMode provjera i Vite build uspješni.
- Stvarni staging prihvat nakon ručne objave frontenda još NIJE potvrđen.
- Nema nove migracije, promjene ovisnosti, DNS-a ili automatskog slanja obavijesti.
- Slijedi nastavak I1 staging prihvata prema HOSTING_I1_FRONTEND_AUTH.md.



### L1 — lokalni pregled, 30. studenoga 2026. (PRIPREMLJENO)

- Polazni commit bf937ae; I1 tehnički prihvat zabilježen u HOSTING_I1_ACCEPTANCE.md.
- info@zrihtan.com prosljeđuje na korisnikov Gmail; potvrđen primitak testa iz druge adrese u Inbox.
- landing/ je zaseban statički projekt bez npm ovisnosti, baze i pristupa aplikacijskom API-ju.
- HR/EN početna, popis članaka, tri urednička nacrta u oba jezika i 404 stranica.
- Postojeći ZRIHTAN logotip; ilustrativni raspored s jasno označenim demo podacima.
- Kontakt je mailto upit, bez obrasca, automatskog slanja ili potvrde rezervacije demonstracije.
- Lokalni pregled na 127.0.0.1:4174; noindex; nije javna objava.
- Detalji i kriteriji: LANDING_L1_PREVIEW.md. Korisnički vizualni prihvat još nije potvrđen.
- Za javni L1 ostaju konačni prikazi proizvoda, SEO canonical/hreflang/sitemap/OG slika,
  hosting konfiguracija i stvarna mjerenja. L2 donosi podatke pružatelja i dokumente.
- I1 nepotvrđene operativne stavke (drugi račun, 2FA/oporavak) ostaju vidljive u prihvatu.
- Slijed L1 → L2 → W0–W3 → M1/M2 → R1/R2 → pilot → B0–B2 ostaje nepromijenjen.


### L1 — usklađivanje logotipa (30. 11. 2026.)

- Paket zamjenjuje bijelu pozadinu starog znaka korisnikovim izvornim transparentnim PNG-om u aplikaciji, faviconu i landingu. Vizualna potvrda i objava slijede zasebno.
- Detalji: `docs/BRAND_LOGO_POLISH.md`.
- Evidentirano za sljedeću UI doradu: položaj i razmaci gumba podrške te obrub/kontrast odabira datoteke u wizardu i ostalim mjestima uvoza; provjeriti obje teme, HR/EN i mobilni prikaz. Nije promijenjen redoslijed glavnih faza roadmapa.


### L1 — metapodaci i sitemap (30. 11. 2026.)

- b3b51d1: lokalni landing i zajednički branding spremljeni; korisnik potvrđuje transparentni logo.
- Dodana priprema canonical, HR/EN hreflang, Open Graph i XML sitemap za 10 sadržajnih ruta. 404 je isključen iz sitemap-a i canonical oznaka.
- Preview i dalje koristi noindex/nofollow te robots Disallow: /. Nema deploya ni prijave sitemap-a tražilicama.
- Preostalo prije javne objave: optimizirane izvedenice logotipa, završna vizualna/prodajna provjera sadržaja, L2 podaci pružatelja i dokumenti te zasebna aktivacija indeksiranja i hostinga.
- Upute: docs/LANDING_L1_METADATA.md.


### L1 — optimizirane izvedenice logotipa (30. 11. 2026.)

- Polazni commit 3082dec: metapodaci i sitemap spremljeni.
- Paket priprema PNG znak 256 × 256 za aplikaciju i landing, favicon 64 × 64 te kvadratni znak za dijeljenje 512 × 512. Izvorni PNG čuva se u docs/brand/zrihtan-source.png i ne kopira u web build.
- Dimenzije prikaza, oblik znaka, gradijent, prozirni kutovi i ljubičasta točka ostaju postojeći. Smanjene slike su izvedenice; nisu pikselno identične izvorniku zbog smanjenja rezolucije.
- Nema nove ovisnosti projekta, migracija, DNS promjena, deploya niti uključivanja indeksiranja.
- Detalji i izmjerene veličine: docs/LANDING_L1_ASSETS.md. Lokalna vizualna potvrda slijedi nakon instalacije.
- Preostalo: završna provjera sadržaja i mobitela, L2 podaci/dokumenti te zasebna javna objava. Ranije bilješke o neoptimiziranim slikama opisuju prethodno stanje.


### L1/L2 — aktualni status (1. 12. 2026.)

- L1: 1ddc7fb optimizirani asseti; d8e432c dokumentira prihvat online pregleda.
- Render build 18/18, 11 HTML stranica; HR/EN, kontakt, članci i mobilni prikaz potvrđeni.
- GET početna/EN 200, nepostojeća putanja 404; sve s noindex/nofollow zaglavljem;
  robots Disallow: /. Auto-Deploy Off. Detalji: LANDING_L1_ACCEPTANCE.md.
- Ranije bilješke o nepotvrđenim L1 testovima/assetima opisuju prethodno stanje.
- Glavna domena, konačna javna objava i aktivacija indeksiranja ostaju zasebni koraci.
- L2: pripremljena interna evidencija odluka, inventura i specifikacija dokumenata;
  docs/LEGAL_L2_PREPARATION.md i docs/legal/L2_*.md. Nema objave pravnih tekstova.
- Pružatelj, B2B/B2C opseg, rokovi čuvanja i ugovorne provjere ostaju otvoreni.
- L2 nije završen dok primjenjivi izlazni kriteriji nisu potvrđeni; B0 komercijalne
  odluke dopunjuju dokumente prije naplate, a W/M promjene ažuriraju inventuru.
- Slijed: L2 → W0/W1/W2/W3 → M1/M2 → R1/R2 → pilot → B0 → B1 → B2.
