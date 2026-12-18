# W1.5B — simulacija obrade izlaznog reda

Polazna verzija 31570535b814fbb32393496edfdbd3123b15dd96.
Migracija 53 uvodi whatsapp_outbox_simulations bez popunjavanja starih redaka.
Ne mijenja prethodne migracije. Za svaki izvorni zapis postoji najvise jedan
zapis simulacije. Salon se odreduje preko izvornog zapisa.

## Granice

Nema slanja, mreznog poziva prema Meti, automatskog pokretanja, izmjene termina
ili promjene dopustenja. Nema novog HTTP endpointa ili varijable na Renderu.
Konzolni alat podrzava samo pregled. Upis simulacije koristi samo testni modul
s izricitim parametrima environment=test i mode=simulate na lokalnom PostgreSQL
posluzitelju u zasebnoj shemi wa_box_ s 32 heksadecimalna znaka.
Testovi stvaraju sinteticke podatke i uklanjaju shemu nakon provjere.

## Obrada

- simulateBatch prihvaca 1 do 10 stavki i zadani ishod success, transient ili permanent.
- Zadatak zakljucava pripadni zapis pomocu FOR UPDATE SKIP LOCKED te ponovno
  provjerava uvjete nakon zakljucavanja. Preuzimanje traje do 60 sekundi.
- Zavrsiti moze samo vlasnik aktualnog UUID tokena unutar roka i istog salona.
  Istekli pokusaj novi poziv moze preuzeti. Nakon isteka treceg pokusaja
  sljedeci poziv biljezi failed bez cetvrtog pokusaja.
- Privremena pogreska odgada novi pokusaj za 15, zatim 30 sekundi.
  Treca pogreska i trajna pogreska zavrsavaju s failed.
- Otkazivanje izvora ponistava aktivno preuzimanje i cekanje. Vec zavrsena
  simulacija ostaje povijesni zapis. Praznu tablicu moguce je ukloniti kroz
  down unutar transakcije. Popunjena tablica odbija down.

## Tumacenje pregleda

total broji izvorne stavke za salon. eligible broji dospjele kandidate za
simulaciju ili oporavak, ukljucujuci istekle zadnje pokusaje. expired je
podskup processing. cancelled broji otkazane simulacije. Zbroj svih brojaca
ne mora odgovarati total. simulated ostavlja izvornu stavku queued.
Simulacija ne provjerava aktualnost dopustenja prije stvarne isporuke i ne
smije se koristiti kao autorizacija za slanje. Nema prijenosa stanja u zivu isporuku.

## Pregled iz backend mape

    node --env-file=.env scripts/whatsapp-outbox-worker.js --dev --database salonai_dev --salon 1 --check
    node scripts/whatsapp-outbox-worker.js --staging --database zrihtan_staging --salon 1 --check

Za staging koristiti tek nakon zasebne objave backenda i potvrde 53 migracije.
