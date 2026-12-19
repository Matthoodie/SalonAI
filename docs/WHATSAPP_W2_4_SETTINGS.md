# W2.4 – WhatsApp obavijesti u postavkama salona

Polazište je razvojna grana d6ed275. Migracija 57 dodaje wa_notification_preferences
i mijenja funkciju wa_plan_appointment. Ne mijenja prijašnje migracije ni postojeće
termine. Povrat migracije zahtijeva zaseban pregled.

GET /api/salon-setup/whatsapp prikazuje postavke vlasniku i administratoru.
PUT sprema izbor vlasnika uz provjeru verzije. Istodobna zastarjela izmjena vraća
409. Salon i korisnik dolaze iz prijavljenog konteksta. Zaposlenik nema pristup.
Spremaju se verzija, zadnji urednik i vrijeme. Nema javne aktivacije, tokena ni
prikaza brojeva, tekstova poruka ili identifikatora primatelja.

Bez plana i spremljenog izbora sve su vrste isključene. Početni razmak je 1440
minuta. Postojeći aktivni plan bez spremljenog izbora zadržava prijašnje ponašanje.
Izbor se može spremiti bez veze s brojem. Spremanje ne stvara plan ni politiku.
Isključivanje vrste otkazuje pripadajuće zapise u redu bez pokušaja slanja.
Promjena razmaka uklanja takve podsjetnike bez ponovnog planiranja starih termina.
Nove postavke vrijede za nove i izmijenjene termine kad je plan aktivan.
Prije pokušaja slanja provjerava se i odabrana vrsta. Započeti pokušaj nije moguće opozvati.
Jezik proizlazi iz dopuštenja klijenta za odgovarajuću svrhu.

Prikaz prijama provjerava konfiguraciju i aktivnu vezu bez poziva Meti.
Prikaz zadnjih 20 pokušaja odnosi se samo na W2.3. Rezervacije za prethodnih
720 sati nisu račun. Limiti i status pravila dostupni su samo za čitanje.
Izmjena izgleda ujednačava odmak i veličinu gumba dokumenata i podrške.

Lokalno pokrenuti instalaciju, TEST i DEV redom. U DEV postavkama provjeriti
spremanje i ponovno učitavanje te vratiti početni izbor. Provjera stanja
iz backenda glasi

    node --env-file=.env scripts/whatsapp-settings.js --dev --database salonai_dev --salon 1 --check

Nakon lokalnog prihvata prvo objaviti API s migracijom 57, zatim web.
Na stagingu koristiti samo provjeru

    node scripts/whatsapp-settings.js --staging --database zrihtan_staging --salon 1 --check
