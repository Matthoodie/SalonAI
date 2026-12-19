# W3.5 – jedan kontrolirani razgovor na stagingu

Polazište 76221ec2be739050e52fb30b825c0e6657589641. Migracija 59 dodaje wa_booking_pilot_turns.
Nema javne rute, automatskog odgovaranja, AI poziva ni promjene webhook načina.
Lokalni programi INSTALL_VERIFY, TEST_DATABASE i DEV_DATABASE ne pokreću pilot.
TEST koristi privremene podatke i simulirani transport. DEV migrira shemu i provjerava podatke.

## Pregled

    node --env-file=.env scripts/whatsapp-booking-pilot.js --dev --database salonai_dev --salon 1 --check
    node scripts/whatsapp-booking-pilot.js --staging --database zrihtan_staging --salon 1 --check

Pokreni odgovarajući redak iz backend direktorija. Prvi je samo za lokalni DEV, drugi za Render Shell.
Pregled ne traži token. Prikazuje broj koraka, prihvaćenih i neizvjesnih odgovora te rezervacija.
sample_slots je uzorak prve kvalificirane usluge za sljedećih sedam dana.
prior_test_client_matches na DEV smije biti nula. Na stagingu prije aktivacije mora biti jedan.
Najprije potvrdi prikladnu uslugu, stvarno raspoloživog zaposlenika, klijenta i praznu povijest pilota.

## Granice zasebnog testa

Samo ručno pokrenut proces na stagingu u Renderu, salon 1 i poznati testni par resursa.
Privremene vrijednosti W35_RECIPIENT, W35_TOKEN i W35_CONFIRM unose se samo za zasebno odobren test.
Nemoj ih spremati u trajne postavke servisa, repozitorij ili zapisnike.
Broj mora odgovarati W1.6 testu i točno jednom aktivnom klijentu bez duplikata ili blokade.
Ne stvaraju se klijenti. Planiranje, dispatch i outbox trebaju ostati isključeni odnosno prazni.

Test traje najviše deset minuta uz kratke mrežne i SQL rokove. Jedan proces čuva stanje razgovora u memoriji.
Prva svježa poruka počinje prikazanom oznakom W35 i kodom te nazivom usluge u istom retku.
Za svaki idući korak pričekaj odgovor. Završna odluka mora glasiti DA i prikazani šesteroznamenkasti kod.
NE prekida. STOP prekida bez odgovora i može aktivirati postojeću blokadu broja.
Jedna usluga za osobu, hrvatski odgovori, do šest odgovora, najviše jedan termin.
Odabrani termin se ponovno provjerava pri upisu. Slot se ne drži tijekom razgovora.

Svaki korak zauzima trajno mjesto prije slanja. Postojeći zapis sprječava novi razgovor i nakon odustajanja.
Ne ponavljaj nakon prekida ili neizvjesnog odgovora. Koristi --check i provjeri kalendar.
Prihvat API zahtjeva ne jamči dostavu. Upis može uspjeti prije gubitka završnog odgovora.
Baza čuva ID događaja i identifikator odgovora bez dodatne kopije teksta ili telefona u novoj tablici.
Postojeći inbox zadržava poruke. Pilot čita inbox odvojeno od radnika za klasifikaciju.
Ovo nije produkcijski servis ni radnik koji se automatski oporavlja nakon prekida.
