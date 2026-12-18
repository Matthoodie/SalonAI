# W1.5C — provjera prije zavrsetka simulacije

Polazna verzija 51cd154ea572efed2dc8719e54b154e7888b22b6.
Baza ostaje na 53 migracije. Bez promjena sucelja, novih varijabli ili slanja.

## Pravila

Zavrsni SQL UPDATE testa u istoj naredbi provjerava aktivni salon, vezu i
konfigurirani par Meta identifikatora, klijenta, telefon, reviziju kontakta,
verziju i stanje termina, svrhu, jezik i najnoviju odluku o dopustenju.
Odjava nakon obnove mijenja wa_stop_scope i blokira stari zapis. Nova odluka
za istu svrhu zahtijeva novi pregled namjere. Ponovno odobrenje ne ozivljava
staru namjeru. Potvrde, promjene i podsjetnici traze potvrdjen termin.
Obavijest o otkazivanju trazi otkazan termin. Konzervativno se i za nju
zahtijeva da izvorni pocetak jos nije prosao. Dospijece mora prethoditi pocetku.

Izvorni red ostaje nepromijenjen. Ako uvjeti vise ne vrijede, simulacija
zavrsava kao failed/permanent, bez novog pokusaja. Zadrzana su pravila za
otkazanu stavku, istek preuzimanja, token i zastitu od ponavljanja iz W1.5B.
Zakljucavanje i jedinstveni kljuc sprjecavaju dvostruki uspjeh za isti outbox ID.

## Pregled iz backend mape

    node --env-file=.env scripts/whatsapp-outbox-eligibility.js --dev --database salonai_dev --salon 1 --check
    node scripts/whatsapp-outbox-eligibility.js --staging --database zrihtan_staging --salon 1 --check

Pregled vraca samo brojace po prvom razlogu. resources_configured opisuje format
identifikatora. U DEV okruzenju bez Meta konfiguracije false je ocekivano.
ready_for_simulation broji samo spremne stavke bez prethodne simulacije.
simulation_exists izdvaja i one koje cekaju ponovni pokusaj. Za rokove i
preuzimanje koristi se zaseban W1.5B pregled. Prazan red ne dokazuje
ponasanje nad stvarnim porukama.

## Ogranicenja

delivery_authorized ostaje false. Pregled je snimka baze. Zavrsna provjera
uzima u obzir promjene potvrdjene prije pocetka SQL naredbe. Ne pokriva
promjene tijekom buduceg HTTP poziva, kasnjenja webhooka ili nepoznati
ishod slanja. Za stvarni transport treba zasebna evidencija pokusaja,
zastita od ponovnog slanja i provjera neposredno prije vanjskog poziva.
Nijedan rezultat simulacije ne odobrava stvarnu isporuku.
