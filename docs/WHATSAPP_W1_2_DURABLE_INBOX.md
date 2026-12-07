# W1.2 - trajni WhatsApp inbox

Datum: 2026-12-06
Polazni commit: da7808cbd81fd605549badd66c04066f409474bd
Status: lokalni implementacijski paket; korisnicke TEST/DEV/staging provjere slijede.

## Sto se mijenja

- Migracija 46: 1796601600000_create-whatsapp-inbox.
- whatsapp_inbox_bindings veze account_id + phone_id na salon_id; active je zadano false.
- whatsapp_inbox_events sprema pojedinacne poruke/statuse i stanje pending.
- Nema frontend promjena, obrade rezervacija, AI poziva, preuzimanja medija ili slanja.
- createApp i stagingServer ostaju nepromijenjeni u odnosu na W1.1.
- Legal final check provjerava cijeli manifest i zadrzava L2 kao prvih 45 migracija.
  Broj globalnih migracija vise nije pogresno ogranicen na tocno 45.
- Prihvat pravnih dokumenata i dalje ostaje iskljucen prema postojecoj konfiguraciji.

## Nacini rada

WHATSAPP_WEBHOOK_MODE: disabled (zadano), verify-only ili receive-only.
receive-only zahtijeva iste cetiri tajne/identifikatore i APP_ENV kao verify-only.
Offline konfiguracijski izvjestaj pokazuje konfigurirani nacin, ne dokazuje dostupnost
baze ni aktivnu vezu na salon. Access Token nije potreban za ovaj prijam.

- disabled: 404 bez baze.
- verify-only: GET verifikacija; valjan POST 503 bez baze, kao W1.1.
- receive-only: GET verifikacija; potpisan i provjeren POST ide u transakciju.
- HTTP 200 {received:true} tek nakon COMMIT, ili nakon potvrde vec spremljenih duplikata.
- Nedostupna baza, nepostojeca/neaktivna veza, SQL greska ili konflikt: sanitizirani 503.
- Svi W1.1 limiti/potpisi/tocna ruta/Clerk zastita ostaju na snazi.

## Transakcije i izolacija

Cijela ulazna serija provjerava se prije zapisivanja. U jednoj transakciji dohvat
aktivne veze FOR SHARE sprjecava promjenu veze tijekom prijama. Redak dogadjaja
ima slozeni strani kljuc (binding_id,salon_id). Isti par resursa ne moze pripadati
dvama salonima. Nova veza nikad ne nastaje automatski iz webhook sadrzaja.
HTTP ne prima salon_id od posiljatelja i nema javni endpoint za upravljanje vezama.

Za poruke identitet je [message, provider_id]. Za statuse identitet ukljucuje
provider_id, status i provider_timestamp; sent/delivered/read ostaju zasebni dogadjaji.
Kljuc je SHA256, jedinstven unutar veze. Objektni redoslijed JSON kljuceva ne mijenja
kontrolni zbroj. Nizovi zadrzavaju redoslijed. Isti kljuc s drukcijim sadrzajem daje
konflikt i cijela serija se vraca bez novih zapisa; originalni redak se ne prepisuje.
Normalizirani kljucevi sortiraju se prije unosa zbog istodobnih preklapajucih serija.
SQL statement timeout 5 s; lock timeout 3 s. Staging pool ima postojeci connection timeout.
Ako COMMIT uspije, a HTTP odgovor se izgubi, ponovni zahtjev prepoznaje duplikat.

## Podaci i ogranicenja

Sprema se sadrzaj pojedinacne messages/statuses stavke, ukljucujuci tekst poruke,
identifikator posiljatelja/primatelja i referencu medija ako postoji. Ne spremaju se
HTTP zaglavlja, tajne, cijeli sirovi envelope, contacts profili ni poznato
internal_1p_only_data polje poruke. Nema ispisa tijela u logove/HTTP odgovore.
To su osobni podaci kada se koristi stvarni WhatsApp racun. U ovoj fazi koristimo
sinteticne testove i kasnije iskljucivo vlastiti kontrolirani Meta testni broj.
Retencija, brisanje, operativni pregled i obradni worker nisu dio ovog paketa.
Nema automatskog brisanja. Produkcijski promet ostaje iskljucen dok se to ne definira.
Nepodrzane vrste envelopea i konflikti nisu potvrdjeni kao uspjesno primljeni.
W1.2 ne tvrdi da aplikacija podrzava sve Meta webhook fieldove; podrzava messages
s porukama/statusima prema validatoru W1.1.

Runtime konfiguracija jos uvijek bira jedan par resursa za kontrolirani test.
DB model podrzava odvojene veze, ali produkcijsko ukljucivanje vise salona i provjera
vlasnistva nisu gotovi. Stvarne veze se ne stvaraju ovim instalaterom ili migracijom.

## Migracije i provjere

Nova lokalna naredba: node scripts/whatsapp-inbox-migrate.js --help.
--test|--dev --check|--apply --database NAME zahtijeva eksplicitni lokalni URL,
tocni naziv i povijest od 45/46 poznatih migracija. Ne ucitava dotenv samostalno.
--check ne pise; --apply dodaje samo novu migraciju uz postojecu valjanu povijest.
Nema down/seed/aktivacije. Down u migraciji odbija uklanjanje popunjenih tablica.
Postojeca legal-release-migrate naredba ostaje povijesni alat za raniji L2 korak.
Render koristi postojece staging-migrate.js i manifest s 46 migracija.

INSTALL_VERIFY.ps1: 157 ciljanih testova + offline check. Nema migracija.
TEST_DATABASE.ps1: provjeri backend/.env.test, primijeni migraciju SAMO na lokalnoj
TEST bazi, pokreni punu backend regresiju. DB testovi inboxa koriste privremene sheme
koje stvaraju i uklanjaju u TEST bazi. Nema DEV/staging migracija.
Novi testovi: 26 unit/HTTP/CLI + 20 PostgreSQL testova.
Na polaznom repozitoriju ocekuje se 1758 ukupnih backend testova (1712 + 46).

Provjereno u pripremi: 157 ciljano; 868 siri unit skup; 20 PostgreSQL;
migracija 45 -> 46 i ponovno pokretanje bez nove migracije.
Puna regresija svih korisnickih DB testova ostaje korisnicka provjera.
Linux Node 24.22.3/PostgreSQL 18; PowerShell wrapperi pregledani, nisu izvrsavani na Windowsu.

## Redoslijed

1. Lokalna instalacija i offline provjere, webhook disabled.
2. TEST migracija i puna regresija. Poslati rezultate.
3. Nakon prolaznosti DEV migracija i lokalni smoke test aplikacije.
4. Commit/push, backend deploy s manifestom 46, staging --check.
5. Zasebna kontrolirana priprema veze na vlastiti testni salon i Meta konfiguracije.
   Nemoj sad rucno unositi SQL veze, tajne ili pretplatu na Meta webhook.
6. Provjera stvarnog testnog dogadjaja, trajnog zapisa i duplikata.

Protokol GET/HMAC/HTTP200: https://developers.facebook.com/docs/graph-api/webhooks/getting-started
Transakcije, duplikati, ogranicenja i konfiguracijski nacini odluke su ovog projekta.
