# W1.4C-1 | Evidencija dopuštenja za WhatsApp

Migracija 50 dodaje praznu tablicu whatsapp_permission_audit. Stare odluke ostaju
bez naknadno dodijeljenog autora. Redak sadrži interni ID korisnika i tadašnju
ulogu, prethodni očekivani događaj i vrijeme. Čuva se uz odluku u istoj transakciji.
Down odbija uklanjanje popunjene evidencije.

GET /api/clients/:id/whatsapp-permissions
Koristi postojeću autentikaciju i kontekst aktivnog salona. Pristup imaju owner i admin.
Vraća revision, active, has_phone, blocked_by_opt_out, writes_enabled, permissions
za appointment_updates i reminders te najnovijih 20 odluka s oznakom history_truncated.
Odluke prethodne revizije nisu važeće. Povijest prikazuje ulogu, bez ID-a autora, telefona,
referenci i tijela poruka. STOP ostaje zasebna blokada. Provjerava se permission_granted.
Trenutačni odgovor nije ovlaštenje za slanje. Provjeru treba ponoviti pred isporuku.

POST na istoj adresi prima isključivo JSON sa svih sedam polja.

- purpose je appointment_updates ili reminders.
- decision je granted ili withdrawn.
- language je hr ili en, za povlačenje može biti null.
- evidence_ref je UUID v4 stvarnog potpisanog obrasca u vanjskoj evidenciji.
- request_id je zaseban UUID v4 za ponavljanje iste radnje.
- expected_revision je niz znamenki iz zadnjeg GET odgovora.
- expected_event je event_id odabrane svrhe ili null ako odluke nema.

Koriste se mala slova u UUID vrijednostima. Server postavlja signed_form.
UUID ne dokazuje postojanje obrasca. Nema učitavanja ni provjere potpisa.
Za test koristiti samo sintetičke podatke. Nema odobrenja za rad sa stvarnim privolama.
Uz zadane postavke POST je isključen. U izoliranim testovima koristi se
WHATSAPP_PERMISSION_WRITES=manual uz APP_ENV test, dev, development ili staging.
Zadržati isključeno na Renderu. U produkcijskom načinu ovaj API ne omogućuje upis.

201 nova odluka, 200 isti zahtjev s trenutnim stanjem, 409 sukob ili blokada.
Nakon 409 ponovno učitati podatke bez automatskog ponavljanja promjene.
Za klijenta izvan salona vraća se 404. Prije upisa provjerava se aktivno članstvo u bazi.
Ova faza ne uključuje sučelje, ponovno aktiviranje, slanje, obradu poruka ni rezervacije.
