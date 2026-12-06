# W1.1 - konfiguracija i verifikacija WhatsApp webhooka

Datum: 2026-12-06
Polazni commit: e38373d54f7cc71386c68ddc7838138a7b53fc9b
Status: lokalni paket za provjeru; korisnicka regresija i deploy jos nisu potvrdjeni.

## Svrha i granice

Tocna ruta: /api/webhooks/whatsapp.
Paket uvodi konfiguraciju, GET verifikaciju i provjeru autenticnosti POST dogadjaja.
Ne uvodi migracije, trajni inbox, slanje, obradu rezervacija, AI ni frontend promjene.
W0 dokument ostaje sacuvan i nije dio datoteka koje instalater prepisuje.

## Nacini rada

- WHATSAPP_WEBHOOK_MODE nije postavljen ili je disabled: tocna ruta vraca 404.
- verify-only: GET uz tocni token vraca izvorni broj izazova kao text/plain.
- Potpisan i strukturno ispravan POST za ocekivane resurse vraca 503
  WHATSAPP_INBOX_NOT_READY. To je namjerno: dogadjaj NIJE trajno spremljen.
- Pogresan potpis: 401. Tudji racun ili broj: 403. Neispravan payload: 400.
- Preveliko tijelo: 413; nepodrzani format/kompresija: 415; druge metode: 405.
- Nema uspjesnog POST 200/202 dok W1.2 ne uvede pouzdan trajni prijam.

Nemoj pretplatiti Meta aplikaciju na ovu rutu ili slati stvarne dogadjaje u ovoj fazi.
503 nije potvrda isporuke i moze izazvati ponavljanja; paket je zasad za lokalne testove.
GET verifikacija sama po sebi ne dokazuje da je prijam dogadjaja spreman.

## Konfiguracija (ne unositi sada u Render)

| Varijabla | Vrijednost / uvjet |
| --- | --- |
| WHATSAPP_WEBHOOK_MODE | disabled ili verify-only |
| APP_ENV | development, test ili staging za verify-only |
| WHATSAPP_APP_SECRET | Meta App Secret: 32 heksadecimalna znaka |
| WHATSAPP_VERIFY_TOKEN | zasebna nasumicna tajna, 32-128 URL-safe znakova |
| WHATSAPP_MESSAGING_ACCOUNT_ID | ocekivani Messaging account ID, decimalni niz |
| WHATSAPP_PHONE_NUMBER_ID | ocekivani Phone Number ID, decimalni niz |

App Secret, Verify Token i pristupni Access Token tri su razlicite stvari.
Access Token za ovaj prijam/verifikaciju nije potreban. Nema izlaznih API poziva.
Offline CLI cita samo trenutni proces; ne ucitava .env i ne otvara bazu/mrezu.
Naredba: node scripts/whatsapp-config-check.js --check-env
Upute: node scripts/whatsapp-config-check.js --help
Stvarne tajne ne zapisivati u Git, screenshotove ili zapisnike.
Pri kasnijoj aktivaciji osigurati da proxy/APM ne zapisuje verify_token query ni tijelo.

## Ugradnja u aplikaciju

createApp montira middleware prije express.json i poslovnih auth middlewarea.
StagingServer ga montira i prije vanjske Clerk provjere, bez izmjene stagingBoundary.
Samo potpuno tocna ruta ulazi u WhatsApp middleware. Prefiksi, podputanje,
velika/mala slova i kodirane varijante ne dobivaju iznimku od staging provjere.
POST provjerava HMAC-SHA256 nad izvornim bajtovima, s constant-time usporedbom.
Duplicirana zaglavlja potpisa i komprimirana tijela se odbijaju.
Svi odgovori imaju no-store, noindex i nosniff. Ne ispisuju tijelo ili tajne.
Ogranicenje je 128 KiB i najvise 100 dogadjaja/promjena u jednom zahtjevu.
Cijela serija mora odgovarati ocekivanom racunu i broju prije rezultata provjere.
Nepoznata dodatna polja providera toleriraju se, ali ne koriste za identitet ili ovlasti.
Ovo je jednokratna testna konfiguracija jednog para resursa; nije produkcijsko
povezivanje salona. W1.2/W1.4 moraju dodati trajnu mapu vlasnistva i izolaciju.

## Provjere

82 nova testa: konfiguracija, offline CLI, GET, potpisi, izvorni bajtovi, duplicirana
zaglavlja, velicine, format, serije, resursi, statusi, tocna ruta i stvarni createApp.
Zajedno s 45 postojecih staging hosting testova: 127 testova.
HTTP testovi koriste loopback i sinteticne tajne/podatke; ne koriste Meta API.
Puna korisnicka TEST regresija pokrece se odvojeno preko TEST_DATABASE.ps1.
Nema novih DB testova ili migracija; postojece testove treba pokretati samo na TEST bazi.
Paket ne zahtijeva frontend build jer nema frontend izmjena.

## Sljedeci koraci

1. Lokalna instalacija, 127 ciljanih testova i offline check.
2. Puna backend regresija na lokalnoj TEST bazi.
3. Evidencija rezultata; commit zajedno s postojecim W0 zapisom.
4. W1.2 trajni inbox, deduplikacija i provjera prijama prije Meta pretplate.
Deploy ovog paketa sada nije potreban. Serveri imaju disabled zadanu postavku.
Ako je lokalni backend radio tijekom instalacije, restartati ga za ucitavanje novog koda.

## Izvori pregledani 2026-12-06

https://developers.facebook.com/docs/graph-api/webhooks/getting-started
https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started
https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/overview

Protokol GET/potpisa temelji se na Meta dokumentaciji. Ogranicenja 128 KiB/100
te verify-only/503 ponasanje odluke su ovog paketa, a ne Meta zahtjevi.
