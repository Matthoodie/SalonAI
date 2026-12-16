# W1.3C – ograničeni ciklusi razvrstavanja

Paket koristi migraciju 47 i postojeći classify-v1. Ne uvodi servis pri pokretanju aplikacije.
Naredba sama bira najstarije dostupne događaje za aktivnu vezu konfiguriranog računa,
broja i odabranog salona. Ne koristi izvorni pending kao dokaz da posao čeka obradu.
Uzima događaje bez posla, ready, dospjele retry i processing s isteklim rokom.
Preskače done, failed, aktivna preuzimanja i nedospjele pokušaje. Treći istek završava s failed.
W1.3B ponovno provjerava vezu, rok i vlasništvo svakog posla u transakciji.

## Staging nakon deploya

Iz backend mape prvo provjeriti red bez upisa.

    node scripts/whatsapp-processing-worker.js --staging --database zrihtan_staging --salon 1 --check --limit 1

Samo za kontrolirani testni salon i nakon provjere odabranih ID-eva, primjer za jedan ciklus.

    WHATSAPP_PROCESSING_MODE=batch node scripts/whatsapp-processing-worker.js --staging --database zrihtan_staging --salon 1 --run --limit 1

Odabir se ponavlja pri pokretanju. Novi događaj može stići nakon pregleda.
Aktivacija vrijedi samo za proces u toj Bash naredbi. Ne postavljati batch trajno na web servisu.
Lokalni načini zahtijevaju APP_ENV=test ili development, odgovarajući naziv i lokalnu bazu.
Za staging je potreban APP_ENV=staging. Svi načini traže konfigurirane ID-eve resursa.

## Ograničenja i nadzor

Limit je 1 do 10 po ciklusu. Zadano je jedan ciklus, a --cycles 1 do 20 dopušten je uz --run.
Pauza između ciklusa traje 15 sekundi. Nakon posljednjeg ciklusa proces se gasi.
Nema trajnog raspoređivača. Sljedeći poziv ponovno provjerava rokove prema satu baze.
Svaki posao se zasebno potvrđuje. Ako dođe do pogreške, prvo ponoviti --check.
Raniji poslovi mogu već biti dovršeni. Kod 0 označava uspješan poziv, provjeriti i failed,
waiting, busy te pojedinačne rezultate. expired je podskup eligible. Brojači su tekstualni.
Pregled prikazuje interne ID-eve, bez sadržaja poruka ili telefonskih brojeva.
Nema slanja, AI poziva ni promjene termina. Rezultat done označava razvrstavanje.
