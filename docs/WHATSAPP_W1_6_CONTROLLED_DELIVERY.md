# W1.6 — jedan kontrolirani testni odgovor

Polazni commit be789933a711b8b7cf08d47b3dfb496988a04257. Migracija 54.
Ovaj korak provjerava izlazni transport za jedan izricito zatrazen test.
Nema registracije rute, pozadinskog posla, AI poziva ili automatskog odgovora.
Konfiguracija webhooka ostaje receive-only. Naredba za odgovor ima zasebnu
rucnu potvrdu. Ne koristi se za klijente, termine ili obavijesti iz reda W2.

## Pregled iz backend mape

    node --env-file=.env scripts/whatsapp-test-delivery.js --dev --database salonai_dev --salon 1 --check
    node scripts/whatsapp-test-delivery.js --staging --database zrihtan_staging --salon 1 --check

Pregled ne prikazuje telefon, poruku, token ili Meta ID. messages_sent se
odnosi samo na pregled. slot_used oznacava da je jedini pokusaj rezerviran.
attempt_state je stanje pokusaja. statuses sadrzi samo povezane statuse webhooka.

## Granice zasebnog testa nakon staging provjere

- Samo Render staging, baza zrihtan_staging, salon 1 i prethodno provjereni
  par Meta testnih resursa vezan uz taj salon. Promjena para zahtijeva pregled.
- Potreban je vlastiti testni broj u medjunarodnom formatu (samo znamenke).
  Posljednja ulazna poruka s njega mora biti tocno ZRIHTAN W16 TEST.
  I Meta vrijeme i vrijeme primitka moraju biti unutar 10 minuta.
  Blokira se prethodni STOP ili nerazrijesena odjava. Nema obnove dopustenja.
- Tek nakon odobrenja operatera, jednokratna CLI opcija --reply-once zamjenjuje
  --check na stagingu. Zahtijeva W16_CONFIRM=ONE_TEST_REPLY, W16_RECIPIENT i
  W16_TOKEN u procesu. Unositi skriveno, u privremenu podljusku. Nikad ne
  stavljati vrijednosti u povijest, Git, trajne postavke servisa ili logove.
- Jedini dopusteni tekst je fiksna obavijest o testu. API je Graph v27.0.
  Rezervacija se potvrdi u bazi prije poziva. Ponovna provjera neposredno
  prije zahtjeva obuhvaca tada potvrdjene promjene. Kasniji STOP ne moze
  opozvati zahtjev koji je vec krenuo.
- Postoji samo jedno mjesto u cijeloj bazi. Dva procesa ne mogu poslati
  dva zahtjeva. Nakon rezervacije nema resetiranja ni automatskog ponavljanja,
  cak ni kod odbijanja. Ne brisati redak. Kod unknown prvo provjeriti
  telefon, Meta alat i dogadjaje. Bez primljenog ID-a nema pouzdanog
  automatskog povezivanja neizvjesnog ishoda sa statusom.
- accepted znaci prihvat zahtjeva uz wamid. Za dokaz isporuke trazi se
  delivered/read ili potvrda primatelja. Slanje na stvarnu mrezu nije dio
  instalacije. Nema tvrdnje o cijeni isporuke.
- Jedan pokusaj ogranicava broj zahtjeva. Opci limit troska, rad s redom za
  termine, ponovni pokusaji i razrjesavanje neizvjesnih ishoda za redovne
  obavijesti nisu aktivirani. Prije redovnog slanja potrebna je W1.5C provjera
  aktualnih podataka i dopustenja za svaki konkretan termin.

https://www.postman.com/meta/whatsapp-business-platform/request/8gvd47s/send-text-message
