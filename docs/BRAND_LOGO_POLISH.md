# ZRIHTAN — transparentni logo

Datum: 30. 11. 2026.
Polazno stanje: bf937ae + instalirani L1 preview (necommitiran).

## Uzrok i opseg
Stari znak ima neprozirne bijele kutove. Korisnikov novi PNG ima prozirne kutove i izraženiji ljubičasti gradijent. Koristi se dostavljeni izvorni PNG bez precrtavanja ili izmjene piksela (1254 × 1254, 1.67 MB po kopiji). Optimizirane male izvedenice ostaju zaseban zadatak prije javne objave; sada se čuva izvornik.

Zamijenjen je zajednički Brand asset aplikacije (prijava, dobrodošlica, sidebar, layout, onboarding), PNG favicon i zajednički landing asset (zaglavlje, podnožje, ilustracija, favicon, HR/EN i članci). Favicon aplikacije dobiva novu verziju URL-a radi cachea; veličina se više ne deklarira pogrešno kao 64 × 64.

CSS raspored i dimenzije prikaza ostaju postojeći. Backend, baze, autentikacija, e-mail i Render ne mijenjaju se. Vanjski servisi poput Clerk dashboard branding nisu obuhvaćeni zamjenom repozitorijskih datoteka.

## Provjere na računalu korisnika
1. Instalacija provjerava postojeće L1 datoteke i tri frontend datoteke; čuva sigurnosnu kopiju prije zamjene.
2. Pokrenuti landing testove i build, zatim frontend build.
3. Pregledati landing HR/EN, zaglavlje, podnožje, članak te aplikaciju u svijetloj i tamnoj temi na desktopu i uskom zaslonu. Osvježiti Ctrl+Shift+R; favicon po potrebi provjeriti u novoj privatnoj kartici.
4. Commit/push/deploy su zaseban korak nakon provjera.

## Evidentirano za sljedeću UI doradu
- Poravnanje gumba Pomoć i podrška, razmaci do rubova i okolnog sadržaja.
- Vidljivost gumba za odabir/uvoz datoteke u wizardu i ostalim mjestima: obrub, kontrast, hover, tipkovnički fokus, obje teme i mobilni prikaz.

Nema automatskog slanja poruka ni promjene podataka.
