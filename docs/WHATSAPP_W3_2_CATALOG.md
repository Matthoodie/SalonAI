# W3.2 – pretraga usluga i pregled slobodnih termina

Pokrenuti iz backend mape. Potrebna je lokalna baza salonai_dev s aktivnim salonom.
Za drugi salon promijeniti vrijednost iza --salon.

    node --env-file=.env scripts/whatsapp-booking-catalog.js --dev --database salonai_dev --salon 1 --check
    node --env-file=.env scripts/whatsapp-booking-catalog.js --dev --database salonai_dev --salon 1 --catalog
    node --env-file=.env scripts/whatsapp-booking-catalog.js --dev --database salonai_dev --salon 1 --interactive hr

Prva naredba prikazuje samo brojčani sažetak i provjerava uzorak jedne usluge
s kvalificiranim djelatnikom. Nula ponuđenih termina dopušten je rezultat.
Druge dvije naredbe lokalno prikazuju cjenik ili pregled razgovora.
Koristiti hr ili en. Nazivi usluga ostaju na jeziku salona. Cijene su u eurima.

- K1 otvara prvu kategoriju s prikazanog popisa. Pretraga radi i po nazivu.
- Upišite farbanje za bojanje ili sisanje za šišanje. Prikazuje se samo sadržaj salona.
- DALJE prikazuje iduću stranicu. Za velike kataloge unesite precizniji pojam
  ili izravno #12 za dvanaestu stavku trenutačnog cjenika.
- Jedinstven rezultat odmah prikazuje ponudu. Brojevi 1 do 3 vrijede za
  trenutačnu stranicu. Naredbe DA i NE vrijede za zahtjev, bez upisa.
- Usluga bez aktivnog kvalificiranog djelatnika označena je za upit salonu.
- Prikazuju se najviše tri najranije kombinacije djelatnika i početka unutar
  sedam kalendarskih dana uključujući danas, uz korak od 30 minuta.
  Cijela usluga mora stati u radno vrijeme. Izračun koristi postojeći
  getAvailabilityDayContext s opcionalnom vezom radi konzistentnog čitanja.
  Aplikacijski pozivi bez dodatnog argumenta zadržavaju zadani pool.
- Testni razgovor obrađuje jednu uslugu. Početni popis kategorija pripada
  lokalnom alatu. Broj odgovora ostaje ograničen, pa za novi upit pokrenite
  simulator iznova. Za prekid koristite Ctrl+C.

Baza se čita unutar kratkih READ ONLY transakcija s razinom REPEATABLE READ.
Odabir ne zaključava termine. Prije upisa u W3.3 nužna je nova provjera.
Nema promjene sučelja web aplikacije, migracije, aktivacije webhooka, slanja,
poziva AI-ju ili dohvaćanja podataka klijenata za prikaz.

## Odabir u razgovoru

Puni cjenik zadržava sve aktivne usluge i redne brojeve. Oznake K1, K2 i dalje
vrijede za skraćeni popis kategorija s barem jednom uslugom za koju postoji
aktivan kvalificirani zaposlenik. Raspoloživost se provjerava nakon odabira.
Pretraga daje prednost točnom nazivu. Za uslugu bez dodijeljenog djelatnika
simulator upućuje na salon. Ne mijenja cijene, trajanja, nazive ili dodjele.
