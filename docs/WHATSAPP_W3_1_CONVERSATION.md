# W3.1 – vođeni razgovor o rezervaciji

Lokalna simulacija koristi izmišljene podatke i fiksni početni datum 20. siječnja 2027.
Iz direktorija backend pokrenuti jednu od naredbi

    node scripts/whatsapp-booking-demo.js --check
    node scripts/whatsapp-booking-demo.js --demo hr
    node scripts/whatsapp-booking-demo.js --demo en
    node scripts/whatsapp-booking-demo.js --interactive hr

TERMIN → 1 → 2 → DA stvara samo prijedlog. NE prekida zahtjev.
ODJAVA, STOP i UNSUBSCRIBE zaustavljaju simulaciju bez odgovora. Ovdje se ne
mijenjaju stvarna dopuštenja. Zahtjev za osobom završava u stanju handoff,
bez stvarnog prosljeđivanja djelatniku.

Razgovor koristi pravila i unaprijed zadane poruke. Jezik određuje pozivatelj.
Najviše tri usluge u ulaznom primjeru i tri ponuđena termina. Nema pretraživanja
većeg kataloga ni slobodnog tumačenja datuma. Dva neprepoznata odgovora
završavaju razgovor. Granica je šest izlaznih poruka. Po isteku 15 minuta
sljedeći unos zatvara razgovor. Statusi i ponovljeni događaji ne produžuju rok.

Jedna instanca čuva stanje u memoriji za jednu kombinaciju salona, veze i
pseudonimnog ključa kontakta. Pozivatelj osigurava pouzdan izvor događaja,
vremena i kataloga. Nema povezivanja na webhook, stvarne dostupnosti, upisa
u kalendar, AI poziva ili vanjskih mrežnih zahtjeva. Prije stvarne rezervacije
treba ponovno provjeriti ovlasti, identitet, dostupnost i zaštitu od duplikata.
