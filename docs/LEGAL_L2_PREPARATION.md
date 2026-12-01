# L2 — priprema informacija i dokumenata

Datum: 2026-12-01. Status: INTERNA PRIPREMA, NIJE OBJAVLJENA POLITIKA.
Polazni commit: d8e432c. L1 online pregled prihvaćen prema LANDING_L1_ACCEPTANCE.md.

## Opseg ovog paketa

- Evidencija potvrđenih i nedostajućih podataka pružatelja.
- Početna inventura obrade i vanjskih servisa s razinom potvrđenosti.
- Specifikacija HR/EN dokumenata i postupaka; nije konačni pravni tekst.
- Kriteriji dovršetka L2 i kasnijih dopuna.
- Ažuriranje statusa roadmapa bez promjene redoslijeda faza.

Datoteke su samo u docs/. Nema novih web ruta, migracija, konfiguracije tajni,
naplate, slanja poruka, DNS izmjena ili uključivanja indeksiranja.
Instalacija paketa nije završetak L2 niti potvrda pravne usklađenosti.

## Potvrđeno

- Brend ZRIHTAN; domena zrihtan.com.
- Kontakt info@zrihtan.com prosljeđuje se na Gmail; primitak potvrđen.
- Prosljeđivanje ne dokazuje mogućnost slanja odgovora kao info@zrihtan.com.
- Staging aplikacija i zaseban landing pregled na Renderu.
- Landing preview: bez aplikacijskog kontaktnog obrasca i analitike prema L1 testovima;
  kontakt otvara mailto nacrt u korisnikovu programu.
- To ne znači da hosting ne obrađuje mrežne zahtjeve/logove ili da je aplikacija bez kolačića.
- Pružatelj usluge još nije odabran. Kupac domene nije automatski ugovorni pružatelj.

## Redoslijed unutar L2

1. Dopuniti odluke u legal/L2_DECISIONS.md; neriješeno ostaje PENDING.
2. Provjeriti stvarno ponašanje aplikacije i račune servisa prema L2_DATA_INVENTORY.md.
3. Pripremiti HR/EN nacrte i stranice prema L2_DOCUMENT_SPEC.md.
4. Implementirati i dokazati evidenciju prihvata verzije i postupke za podatke;
   postojeće funkcionalnosti prvo pregledati, ne pretpostavljati da nedostaju ili da postoje.
5. Uskladiti tekstove s dokazima, odabranim pružateljem i stručnom provjerom.

Cijene, naplatni servis i dobrovoljno jamstvo ostaju odluke B0; ovo nije njihova aktivacija.
L2 mora biti ponovno usklađen nakon WhatsApp/PWA/billing promjena.
Za W razvoj može se nastaviti s testnim resursima i izričito evidentiranim otvorenim
L2 stavkama; to se ne smije označiti kao potpuno završen L2.
Prije pilota sa stvarnim podacima moraju biti riješeni primjenjivi L2 blokatori.
Prije naplate moraju biti potvrđeni komercijalni dokumenti i B0/B1/B2 kriteriji.

## Dogovoreni slijed

L2 → W0/W1/W2/W3 → M1/M2 → R1/R2 → pilot → B0 → B1 → B2.
M3/trgovine ostaju opcionalna zasebna grana. Nema novih glavnih faza.

## Provjera ovog paketa

Installer --check/--apply/--verify provjerava polazne i izlazne hash vrijednosti.
Ovaj paket nema aplikacijske testove jer mijenja samo dokumentaciju.
Postojećih 18 landing testova ne treba ponavljati radi samih Markdown izmjena.
Ne objavljivati docs/legal kao javnu mapu niti kopirati nacrte u landing/public.
