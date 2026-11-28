# I1 — ispravak autentikacije frontend API zahtjeva

Baseline: development d22b0c3. Nema backend izmjena niti migracija.

## Uzrok

workspaceApi poziva fetch bez Authorization zaglavlja. Staging boundary traži
Bearer token prije Clerk autentikacije. Prijava u UI zato sama nije dovoljna.
Isto je vrijedilo za salonski API transport, prihvat pozivnice i podršku.
Clerk development-key upozorenje nije dokaz uzroka 401. Staging koristi test
instancu; produkcijska Clerk konfiguracija priprema se zasebno prije launcha.

## Izmjene

ApiSession veže useAuth().getToken prije montiranja App. Ključ komponente
uključuje korisnika i sesiju. authenticatedFetch dopušta samo relativne /api/
putanje, dohvaća token pri svakom zahtjevu te šalje Authorization: Bearer.
Ne sprema token u disk/storage, ne bilježi token, nema automatskog retryja POST-a.
Odjava/promjena sesije prekida zahtjeve i odbacuje zakašnjele rezultate.
Sačuvani su salon header, tijelo, FormData i binarne fotografije. Odgovori se
čitaju u memoriju; transport nije namijenjen streaming preuzimanjima.
Backend i salonske provjere pristupa ostaju nepromijenjeni.

## Provjere

Iz frontend mape:

    node --test tests/authenticatedFetch.test.mjs
    node --test
    npm run build

Očekivano: 25 novih testova i 396 ukupno na baselineu d22b0c3.
Dva ranija API integracijska testa sada eksplicitno postavljaju mock sesiju.
Izolirano provjeren React StrictMode mount, promjena sesije i cleanup.
Build u pripremi koristi javni sintetički test ključ, bez mrežne autentikacije.
Ove provjere ne dokazuju stvarnu Clerk/Render prijavu.

## Primjena i objava

Installer radi iz čistog development d22b0c3, uz hash provjere postojećih
izvora normalizirane za CRLF. --check ne piše; --apply radi backup i kopira
navedene datoteke. Nijedna baza se ne mijenja.
Nakon lokalnih provjera commit i push, zatim Render zrihtan-staging-web:
Manual Deploy > Deploy latest commit. Backend ne treba redeploy.
Build npm ci --include=dev && npm run build; root frontend; publish dist.
Postojeći frontend Clerk ključ i rewrite /api/* ostaju isti.

## Staging prihvat

Otvoriti https://staging.zrihtan.com u novom privatnom prozoru i prijaviti se
odobrenim računom. Network /api/auth/workspaces treba HTTP 200.
Prazna staging baza može vratiti workspaces: []; lokalni DEV salon ne očekivati.
Provjeriti stvaranje vlastitog testnog salona kroz UI, usluge i podršku.
Odjaviti se i ponovno prijaviti. Neodobreni račun i dalje mora biti odbijen.
Za eventualnu grešku poslati HTTP status i error.code, nikada JWT/Authorization,
cookie, Clerk secret key ili DATABASE_URL. Ne slati cijeli HAR.

## Povrat koda

Prije commita backup iz instalera sadrži ranije verzije promijenjenih datoteka.
Nakon commita koristiti pregledani git revert i ponovno objaviti frontend.
Povrat vraća i prethodni problem 401; nema promjene baze za poništavanje.
