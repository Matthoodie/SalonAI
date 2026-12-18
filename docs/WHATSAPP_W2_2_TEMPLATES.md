# W2.2 — nacrti obavijesti na hrvatskom i engleskom

Polazna verzija 1ab431b1e936f1975bd66e88d294bb254c1a5922. Baza ostaje na 55 migracija.
Pregled iz mape backend koristi isključivo izmišljene podatke.

    node scripts/whatsapp-templates.js --check
    node scripts/whatsapp-templates.js --preview

## Sadržaj

Četiri vrste imaju po dvije jezične inačice. Jezik određuje važeća odluka
klijenta za konkretnu svrhu. Oznake hr i en_US te kategorija UTILITY prijedlozi
su za kasniji pregled na Meti. Predlošci nisu prijavljeni ili odobreni.
Nazivi i parametri moraju se uskladiti s odobrenom verzijom prije slanja.

Parametri su naziv salona, lokalni datum i vrijeme s pomakom od UTC-a.
Potvrda, promjena i podsjetnik dodaju popis usluga iz snimke termina
po redoslijedu stavki te trenutačni naziv zaposlenika. Nazivi usluga ostaju
na izvornom jeziku kataloga. Otkazivanje izostavlja ta dva podatka.
Prije uključivanja pregledati s vlasnikom salona dopušten opseg prikaza
usluga i imena zaposlenika. Ime klijenta, telefon, bilješke i podaci ljubimca
ne ulaze u tekst. Prikaz odgovara i rezervacijama za kućne ljubimce.

## Granice

Interni appointmentDraft koristi jedan SQL upit s provjerama W1.5C, plana,
salona, veze i neriješenih odjava. Dopušta pregled prije dospijeća.
Za nevažeći ili tuđi redak vraća null. Pogrešna zona ili nedopušten sadržaj
prekidaju izradu. Ne zapisivati povratne podatke u log. Prikaz nije ovlast
za slanje. W2.3 treba ponovno provjeriti dospijeće, aktivnost, odjavu,
odobrenje predloška, ograničenja troška i moguće prethodne pokušaje.
Nema HTTP rute, poziva prema Meti, prevođenja putem AI-ja ni aktivacije plana.

## zrihtan_confirmation_v1 / hr

Potvrđujemo vaš termin u salonu {{1}} za {{2}} u {{3}}. Usluge – {{4}}. Termin vodi {{5}}. Vidimo se!

> Potvrđujemo vaš termin u salonu Studio Mia za 22.01.2027. u 15:00 (UTC+01:00). Usluge – Šišanje, Feniranje. Termin vodi Ana. Vidimo se!

## zrihtan_confirmation_v1 / en_US

Your appointment at {{1}} is confirmed for {{2}} at {{3}}. Services – {{4}}. Your appointment is with {{5}}. See you then!

> Your appointment at Studio Mia is confirmed for 22 Jan 2027 at 15:00 (UTC+01:00). Services – Haircut, Blow-dry. Your appointment is with Ana. See you then!

## zrihtan_change_v1 / hr

Vaš termin u salonu {{1}} je izmijenjen. Aktualni termin je {{2}} u {{3}}. Usluge – {{4}}. Termin vodi {{5}}.

> Vaš termin u salonu Studio Mia je izmijenjen. Aktualni termin je 22.01.2027. u 15:00 (UTC+01:00). Usluge – Šišanje, Feniranje. Termin vodi Ana.

## zrihtan_change_v1 / en_US

Your appointment at {{1}} has changed. It is now scheduled for {{2}} at {{3}}. Services – {{4}}. Your appointment is with {{5}}.

> Your appointment at Studio Mia has changed. It is now scheduled for 22 Jan 2027 at 15:00 (UTC+01:00). Services – Haircut, Blow-dry. Your appointment is with Ana.

## zrihtan_cancellation_v1 / hr

Otkazan je vaš termin u salonu {{1}} za {{2}} u {{3}}. Za novi termin javite se salonu.

> Otkazan je vaš termin u salonu Studio Mia za 22.01.2027. u 15:00 (UTC+01:00). Za novi termin javite se salonu.

## zrihtan_cancellation_v1 / en_US

Your appointment at {{1}} on {{2}} at {{3}} has been cancelled. Please contact the salon to book a new appointment.

> Your appointment at Studio Mia on 22 Jan 2027 at 15:00 (UTC+01:00) has been cancelled. Please contact the salon to book a new appointment.

## zrihtan_reminder_v1 / hr

Podsjećamo vas na termin u salonu {{1}} za {{2}} u {{3}}. Usluge – {{4}}. Termin vodi {{5}}. Vidimo se!

> Podsjećamo vas na termin u salonu Studio Mia za 22.01.2027. u 15:00 (UTC+01:00). Usluge – Šišanje, Feniranje. Termin vodi Ana. Vidimo se!

## zrihtan_reminder_v1 / en_US

A reminder about your appointment at {{1}} on {{2}} at {{3}}. Services – {{4}}. Your appointment is with {{5}}. See you then!

> A reminder about your appointment at Studio Mia on 22 Jan 2027 at 15:00 (UTC+01:00). Services – Haircut, Blow-dry. Your appointment is with Ana. See you then!
