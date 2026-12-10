# W1.3A - operativni pregled WhatsApp inboxa

Datum: 2026-12-10
Polazni commit: 61ddcb956088de2cd4d166b791ae32e0c10357c6
Status: implementirano; korisnicka puna regresija i staging provjera slijede.

## Opseg

Trajna CLI naredba zamjenjuje rucno lijepljenje SQL dijagnostike. Ovo je prvi
dio W1.3, ne worker i ne zatvaranje W1.3. Nema migracije: manifest ostaje 46.
Postojece webhook rute, konfiguracija prijama i zapisi ostaju nepromijenjeni.

Pregled jednog eksplicitno odabranog salona vraca broj poruka, statusa, pending
dogadjaja, zadnjih 30 minuta i najstariji pending datum. Prikazuje najvise 20
veza i 1-20 nedavnih dogadjaja. Brojaci su stringovi zbog PostgreSQL bigint.
Za veze prikazuje samo interne ID-eve, active i podudaranje s konfiguracijom.
Ako identifikatori resursa nisu konfigurirani, podudaranja su null, a
resource_configuration_complete je false; to nije dokaz greske baze.

Ne cita payload, provider_id, telefonske brojeve, kontakte ni tajne. Nema
HTTP endpointa, obrade dogadjaja, slanja poruka ili poziva Meta/OpenAI API-ja.
Pregled koristi vezu prema bazi, read-only repeatable-read transakciju,
statement timeout 5 s i lock timeout 1 s. Zavrsetak je ROLLBACK.
SQL pogreske sanitizirane su na WA_INSPECT_FAILED. Tajni URL se ne ispisuje.

## Koristenje iz backend mape

Pomoc bez baze:

    node scripts/whatsapp-inbox-inspect.js --help

DEV primjer (zamijeniti salon ID ako nije 1):

    node --env-file=.env scripts/whatsapp-inbox-inspect.js --dev --database salonai_dev --salon 1 --check

Render Shell nakon deploya ovog paketa:

    node scripts/whatsapp-inbox-inspect.js --staging --database zrihtan_staging --salon 1 --check
    echo $?

CLI ne ucitava dotenv samostalno. Za lokalni mod dozvoljen je samo localhost,
tocan naziv baze i ne-staging/ne-production okruzenje. TEST naziv mora imati
test segment ili biti salonai_regression. Staging zahtijeva APP_ENV=staging i
zrihtan_staging. Provjerava i current_database() nakon spajanja. Nema --apply.

## Provjere i primjena

28 unit/CLI testova i 6 PostgreSQL testova: izolacija salona, ogranicenje ispisa,
nepromijenjeni izvorni redci, pogresna baza/salon, sanitizirane greske i stvarno
odbijanje SQL DELETE-a unutar read-only transakcije.
DB testovi stvaraju/uklanjaju samo privremene sheme u lokalnoj TEST bazi.
Puna korisnicka regresija ostaje obavezna prije commita/deploya.

Instalacija dodaje pet datoteka, bez izmjene postojecih datoteka. Ne pokrece
migracije, commit, push ili deploy. Testovi ne trebaju Meta Access Token.

## Sljedeci dio W1.3

Odvojeni poslovi obrade s ogranicenim brojem pokusaja, vremenski ogranicenim
zauzecem posla, oporavkom nakon prekida i zastitom od zastarjelog izvrsitelja.
Izvorni inbox mora ostati sacuvan; poslovna obrada/rezervacija zahtijeva zasebne
provjere. Ovaj paket ne oznacava postojece pending dogadjaje kao obradjene.
