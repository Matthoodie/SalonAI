# W1.4A – evidencija dopuštenja za kontakt

Interni sloj pohrane za WhatsApp. Bez HTTP ruta, korisničkog sučelja, čitanja stvarnih
poruka ili automatske dodjele dopuštenja. Migracija 48 ne prenosi stare poruke u privole.

Pozivatelj mora prije korištenja provjeriti ovlasti, identitet i dokaz. inspect prima salonId,
clientId (pozitivne decimalne nizove) i purpose (appointment_updates ili reminders).
Nepoznata odluka vraća permission_granted=false. Rezultat je samo jedan uvjet za buduće
slanje. Potrebne su i provjere odjave, telefona, termina, veze salona i pravila kanala.

record dodatno traži expectedRevision i expectedEvent iz aktualnog pregleda, decision
(granted ili withdrawn), language (hr ili en, za povlačenje smije biti null), source
(signed_form, client_action ili inbound_opt_out), evidenceRef i requestId (mali UUID v4).
Jezik se odnosi na primatelja za odabranu svrhu. Izvor inbound_opt_out dopušta samo
povlačenje. Ova faza ne prepoznaje STOP. Ne spremati tekst poruka u reference.
Referenca na dokaz je oznaka. Ovaj sloj ne potvrđuje postoji li izvorni dokaz.
Odvojene odluke za dvije svrhe zahtijevaju različite requestId vrijednosti.

Svaka nova odluka dodaje redak s vremenom baze. Ponovljeni zahtjev vraća aktualno stanje.
Sukob sadržaja s istim ID-om se odbija. Nakon WA_PERMISSION_STALE ponovno pročitati stanje.
Ne ponavljati staru dodjelu dopuštenja bez ponovne provjere. Paralelne odluke zaključavaju
redak klijenta. Promjena normaliziranog broja ili aktivnog statusa stvara novu reviziju
kontakta, čak i prije prve odluke. Povratak na stari broj ne obnavlja staro dopuštenje.
Zbog toga je prije uvođenja sučelja potrebno definirati postupak za prijenos i odjavu
pri promjeni broja. Podaci su vezani uz klijenta i salon, ne uz sve klijente istog broja.

Migracija dodaje UNIQUE(id,salon_id) i okidač na clients te dvije tablice.
Brisanje klijenta koji ima povijest odluka blokira strani ključ RESTRICT.
Prazna povijest ne blokira brisanje. Prije stvarne uporabe definirati retenciju, brisanje,
ovlasti i provjeru dokaza. Down odbija uklanjanje popunjenih tablica.
Lokalna prilagodba baze koristi scripts/whatsapp-permissions-migrate.js uz --test ili --dev,
--check ili --apply i --database NAME. Prihvaća povijest 47/48.
Staging koristi postojeći manifest. U ovom paketu nema promjene rada W1.3C.
