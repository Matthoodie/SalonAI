# W1.3B - kontrolirana obrada inboxa

Datum: 2026-12-10
Polazni commit: f43d836b15ac8712f3fef6d1a09951bcdf6389ed
Status: implementacijski paket; korisnicke TEST/DEV/staging provjere slijede.

## Stvarna promjena

Migracija 47: 1796860800000_create-whatsapp-processing-jobs.
Nova tablica whatsapp_processing_jobs vezana je slozenim stranim kljucem na
izvorni dogadjaj, njegovu vezu i salon. Inbox dobiva UNIQUE(id,binding_id,salon_id);
izvorni redci, njihov sadrzaj i state=pending ostaju nepromijenjeni.
Postojeci staging manifest prosiren je s 46 na 47 provjerenih migracija.
Nema frontend promjena, novih HTTP ruta niti automatskog pokretanja iz servera.

## Znacenje obrade

Jedina faza u ovom paketu je classify-v1:
- text_ready: tekst spreman za buducu poslovnu obradu.
- status_recorded: prepoznat ulazni status; nije potvrda slanja iz ove aplikacije.
- manual_review: druga vrsta poruke zahtijeva buducu rucnu/posebnu obradu.

Posao done znaci dovrseno razvrstavanje, ne izvrsenu rezervaciju, rijesen zahtjev
klijenta ili poslan odgovor. Povezivanje s terminima dolazi zasebno. Nema Meta/AI
poziva, preuzimanja medija, slanja poruka ili automatske promjene termina.
W1.3A i dalje prikazuje izvorni pending; novi CLI prikazuje stanje posla obrade.

## Transakcije, preuzimanje i oporavak

Naredba obraduje samo eksplicitni salon + event, uz tocnu konfiguraciju account/phone
i aktivnu vezu. Ne skenira sve salone. Posao se stvara tek pri --process-one.
UNIQUE(event_id,stage) sprjecava stvaranje vise poslova za istu fazu.
Transakcija drzi FOR SHARE na vezi i FOR UPDATE na poslu. Istodobni pozivi mogu
kratko cekati redak; samo jedan dobiva aktivno preuzimanje. Busy nije pogreska.
Preuzimanje traje 120 sekundi i ima novi UUID pri svakom pokusaju.
Zavrsetak provjerava UUID i rok unutar zakljucanog retka i ponovno u UPDATE-u.
Zastarjeli izvrsitelj ne moze prepisati rezultat novijeg pokusaja.

Stanja: ready -> processing -> done; pogreska -> retry -> processing ili failed.
Najvise tri pokusaja. Poznata pogreska daje cekanje 60 s nakon prvog i 120 s nakon
 drugog pokusaja. Treci neuspjeh zavrsava s failed. Nakon prekida procesa isti
rucni poziv moze preuzeti istekli posao; nakon treceg isteka prelazi u failed.
Nema pozadinskog rasporedivaca: cekanje samo po sebi NE pokrece novi pokusaj.
Oporavak zahtijeva novu eksplicitnu invokaciju. Done/failed poslovi ne krecu iznova.
Rucni reset terminalnih poslova nije dio ovog paketa.

Deaktivirana ili promijenjena veza blokira preuzimanje i dovrsetak; operater mora
istraziti konfiguraciju. SQL timeout 5 s i lock timeout 2 s. Greske su sanitizirane.
Ako se veza izgubi nakon COMMIT-a, naredba moze prijaviti gresku iako je promjena
spremljena: prvo --check, zatim po potrebi ponoviti isti event. Ne stvarati kopiju.
last_error je posljednja oznaka, ne potpuna povijest svih pokusaja.

## CLI i aktivacija

    node scripts/whatsapp-process-one.js --help

Naredba zahtijeva eksplicitni DATABASE_URL, tocnu bazu i konfigurirane
WHATSAPP_MESSAGING_ACCOUNT_ID / WHATSAPP_PHONE_NUMBER_ID. Ne ucitava dotenv sama.
--dev: localhost + salonai_dev; --test: localhost + test naziv ili salonai_regression.
--staging: APP_ENV=staging + zrihtan_staging. Produkcijski mod nije podrzan.

Primjer pregleda nakon migracije i deploya:

    node scripts/whatsapp-process-one.js --staging --database zrihtan_staging --salon 1 --event 1 --check

--check ne stvara posao; job:null je ocekivano prije prve obrade.
--process-one zahtijeva WHATSAPP_PROCESSING_MODE=manual u procesu koji pokrece CLI.
Zadano je disabled. Samo postavljanje te varijable ne pokrece obradu.
Ne mijenjati WHATSAPP_WEBHOOK_MODE; prijam i obrada su odvojene stvari.
Ne unositi Meta Access Token za ovaj paket.

Pri uspjesnom pozivu izlazni kod je 0 i izvjestaj sadrzi stanje posla; busy,
retry_wait i failed mogu biti uredan rezultat bez novog preuzimanja. Procitati
reason/state, ne samo izlazni kod. Nema ispisa poruke ili lease tokena.
Pri pogresci database_writes_possible oznacava da je poziv trazio obradu;
ne tvrdi da su prethodni koraci vraceni ako je COMMIT vec uspio.

## Redoslijed primjene

1. INSTALL_VERIFY.ps1: instalacija i ciljani testovi; nema migracije ili baze.
2. TEST_DATABASE.ps1: nova migracija samo lokalne TEST baze, puna regresija.
3. Nakon prolaznosti DEV migracija pomocu whatsapp-processing-migrate.js.
4. Commit/push i backend deploy. Render koristi staging-migrate.js i manifest 47.
5. Staging --check baze, inboxa i posla. Obrada jos nije aktivirana.
6. Zasebna kontrolirana obrada jednog vlastitog testnog dogadjaja, pa ponovni
   poziv koji mora vratiti isti done posao bez povecanja attempts.

Ne pokretati stare povijesne migration helpere za ranije faze nakon ovog paketa.
Novi helper zahtijeva povijest 46/47 i migrira samo prijelaz na 47. Ne radi down,
seed, ukljucivanje pravnog prihvata ili ukljucivanje obrade.
Down odbija uklanjanje popunjene tablice poslova.

## Provjere i preostali posao

29 unit/CLI testova + 17 PostgreSQL testova novog paketa.
DB testovi koriste izolirane privremene sheme samo na lokalnoj TEST bazi.
Provjerene su konkurentnost, istek preuzimanja, stari token, maksimalni pokusaji,
rollback, izolacija salona, deaktivacija veze i nepromijenjen izvorni inbox.
Puna korisnicka regresija obavezna prije DEV/staging primjene.
Ovo ne zatvara cijeli W1: poslovna obrada, privole/odjave, kontrolirano slanje,
retencija/brisanje i operativni rasporedivac ostaju zaseban posao.
