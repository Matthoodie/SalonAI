# W1.5A | Red odlaznih WhatsApp poruka

Migracija 52 stvara praznu tablicu whatsapp_outbox. Postojeći termini ne stvaraju zapise.
Nema javne rute, spajanja na Meta API, automatskog stvaranja poruka ili workera.
Postojeća aplikacija i dalje radi bez poziva funkcija za upis.

## Ugovor za sljedeće pakete

enqueueOutbox(db,input) prima pg.Client iz transakcije promjene termina.
Isti klijent baze mora izvršiti BEGIN, spremanje termina, evidentiranje namjere
i COMMIT. Kod pogreške pozivatelj mora pokrenuti ROLLBACK.
Identifikatori salonId, bindingId, appointmentId i clientId su pozitivni decimalni nizovi.
scheduledAt je UTC ISO vrijeme s milisekundama. Vrste confirmation, change i cancellation
koriste appointment_updates. reminder koristi reminders i dopušten je samo jedan u redu
po terminu. Prije promjene vremena podsjetnika treba otkazati postojeći redak
i spremiti novu verziju termina. Otkazivanje starog retka provodi cancelOutbox
uz salonId, outboxId i razlog manual, superseded, permission_changed ili appointment_cancelled.
W2 će povezati te operacije s događajima kalendara. Kod promjene termina
potrebno je dosljedno osvježiti updated_at. CURRENT_TIMESTAMP vrijedi za cijelu
transakciju pa se evidentira konačno stanje nakon svih izmjena.

Jedinstvenost vrijedi za salon, termin, vrstu i punu baznu vrijednost updated_at.
Isti zahtjev ne mijenja raspored, drugi raspored iste verzije izaziva sukob.
Otkazani redak ostaje otkazan. Identitet klijenta je snimka pri unosu.
Korištenje zasebnih stranih ključeva sprečava promjenu salona i omogućuje da
termin naknadno dobije drugog klijenta. Postojeći redak ne smije se preusmjeriti.
Dok postoje zapisi, brisanje referenciranih redaka je ograničeno. Prije produkcije
odrediti retenciju, čišćenje i postupak za zahtjeve za brisanje.

Pri upisu provjeravaju se aktivnost, pripadnost salonu, vrsta termina, početak,
valjanost broja i zadnje dopuštenje za odgovarajuću reviziju, svrhu i odjave.
Ne kopiraju se brojevi, nazivi, tijela poruka ili tokeni. Red ipak sadrži identifikatore.
Provjera vrijedi za trenutačni presjek baze. Promjene nakon upisa ne otkazuju red
automatski. Prije isporuke W1.5C mora ponovno provjeriti sve uvjete, uključujući
verziju termina, aktualnog klijenta, potvrđeni resurs, nerazriješene odjave,
dokaz dopuštenja i svježinu poruke. Jedinstvenost retka nije jamstvo jednokratne
isporuke kod pružatelja. W1.5B mora proširiti stanja i okidač prije obrade.
Down odbija uklanjanje popunjene tablice.

## Provjera bez upisa

    node --env-file=.env scripts/whatsapp-outbox.js --dev --database salonai_dev --salon 1 --check
    node scripts/whatsapp-outbox.js --staging --database zrihtan_staging --salon 1 --check

Očekuje se prazan red u obje okoline. Nisu potrebne nove varijable.
