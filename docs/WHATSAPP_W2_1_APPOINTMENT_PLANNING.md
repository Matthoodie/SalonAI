# W2.1 — priprema obavijesti iz termina

Polazna verzija a0b996c1d99c609ce13035c73a72852a526b8b48.
Migracija 55. Nema povijesnog popunjavanja ni aktivacije salona.
Nema slanja, vanjskog poziva, AI obrade, promjene sucelja ili pokretanja workera.

## Pravila

Samo salon s eksplicitno ukljucenim planom i aktivnom vezom priprema stavke
u whatsapp_outbox. Nova tablica je prazna, enabled je zadano false.
Plan se u ovom paketu ukljucuje samo na sintetickim podacima u TEST shemama.
Promjena termina i priprema stavki dijele transakciju. Neocekivana SQL greska
ponistava transakciju. Nedostatak dopustenja samo preskace pripremu obavijesti.

- Potvrdjeni novi termin ili prijelaz u confirmed daje confirmation.
- Promjena vremena, zaposlenika, glavne usluge, cijene, trajanja ili revizije
  primatelja daje change. Novi klijent ima vlastitu provjeru i confirmation.
- Otkazivanje prethodno potvrdjenog buduceg termina daje cancellation.
- Nova verzija ponistava prethodne stavke na cekanju. Ako je isti updated_at
  ponovno koristen za drukciji termin, stare stavke se gase bez novih stavki.
- Promjena samo updated_at ne generira poruku o promjeni. Preracunava se
  podsjetnik. Izravne izmjene podstavki bez izmjene roditeljskog termina nisu
  zaseban okidac. Prije aktivacije treba provjeriti tokove s vise usluga.
- Jedan podsjetnik po terminu. Razmak je 1 do 10080 stvarnih minuta prije
  pocetka. Testovi koriste 1440 minuta. Ako je rok prosao, nema naknadnog
  podsjetnika. Za lokalni prikaz vremena u predloscima koristi se zona salona.
- Najnovija odluka i jezik provjeravaju se zasebno za appointment_updates i
  reminders. Neodredjena odjava za salon zaustavlja novu pripremu. Promjena
  dopustenja izvan termina trazi ponovnu provjeru prije ikakve isporuke.
- Iskljucenje ili uklanjanje aktivnog plana ponistava sve stavke na cekanju
  za tu vezu i salon. Promjena razmaka sama ne preracunava stare termine.

## Pregled iz backend mape

    node --env-file=.env scripts/whatsapp-planning.js --dev --database salonai_dev --salon 1 --check
    node scripts/whatsapp-planning.js --staging --database zrihtan_staging --salon 1 --check

trigger_enabled i disable_trigger_enabled potvrdjuju instalaciju. planning_enabled
ostaje false, reminder_minutes null. Brojaci pokrivaju izlazni red salona.
Prije stvarne aktivacije potrebno je uskladiti raspored s vlasnikom salona,
pripremiti predloske, provjeriti ovlasti i aktualnost svake poruke u trenutku
slanja te razraditi zivotni ciklus isporuke i ogranicenje troska.
