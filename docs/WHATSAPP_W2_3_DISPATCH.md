# W2.3 — kontrola pokušaja isporuke i troška

Polazna verzija 10eb0db5ce827b54125e978ca5743563259f4bf7. Migracija 56.
Instalacija ostavlja tablice pravila, odobrenja i pokušaja prazne.
Ne pokreće raspoređivač, HTTP rutu, AI ili stvarno slanje. Nema promjena
postojeće W1.6 evidencije. Prije produkcije potrebni su W2.4 i W2.5.

## Pregled iz backend mape

    node --env-file=.env scripts/whatsapp-dispatch.js --dev --database salonai_dev --salon 1 --check
    node scripts/whatsapp-dispatch.js --staging --database zrihtan_staging --salon 1 --check

Naredba čita samo zbirne podatke. policy_enabled označava postavku u bazi,
pilot_requested postavku procesa, a approval_records lokalne zapise koji još
nisu istekli. Nijedna vrijednost sama ne odobrava slanje. due_unattempted
broji dospjele stavke bez pokušaja prije provjere svih ostalih uvjeta.

## Kontrola slanja

Interni dispatchPilot prihvaća jedan ID, ograničen je na Render staging,
salon 1 i eksplicitno dopušteni broj. Nije povezan s korisničkim sučeljem,
naredbom ni automatskim poslom. Ne uključivati u ovoj fazi. Potrebni su
izričito uključen plan i pravilo za istu vezu, konfiguracija procesa i
važeća potvrda odobrenja predloška. W2.2 ostaje katalog nacrta. Otisak
obuhvaća račun, pošiljatelja, naziv, jezik, kategoriju i tekst.
Interni zapis odobrenja mora se temeljiti na stvarnom provjerenom stanju
kod Mete. Ovaj paket ne registrira predloške niti sinkronizira opozive kod Mete.

Provjera obuhvaća W1.5C, dospijeće, odjave, aktivnost, verziju termina,
jezik i podatke iz W2.2. Stavke uključene u simulaciju W1.5B su isključene.
Nakon trajne rezervacije ponovno se provjeravaju uvjeti, odredište i sadržaj.
Naknadna promjena tijekom vanjskog poziva ne može povući već poslan zahtjev.

## Ograničenja

Redak pravila zaključava se po salonu. max_24h ograničava broj rezervacija
u prethodna 24 sata. budget_30d_micros pokriva prethodnih 720 sati.
reserve_micros je konzervativna procjena u milijuntim dijelovima EUR po
pokušaju. Potrebno ju je odrediti prema stvarnim cijenama za tržište.
Rezervacija ostaje uračunata i kod blokade, odbijanja ili nepoznatog ishoda.
Ovo nije obračun pružatelja niti jamstvo maksimalnog stvarnog računa.

Jedan outbox ID dopušta najviše jedan rezervirani pokušaj. Nakon prekida
nema automatskog ponavljanja. unknown zahtijeva operativni pregled.
Bez ID-a pružatelja nema automatskog povezivanja neizvjesnog pokušaja.
W2.1 status queued i dalje označava izvorni zapis. Za pregled isporuka
koristiti wa_dispatch_outcomes i isključiti već rezervirane ID-ove.
Prihvat zahtjeva nije dokaz primitka. Pregled spaja događaje za isti salon,
vezu, ID pružatelja i ključ primatelja. Prioritet je read, delivered, failed,
sent pa izvorni rezultat. Pojedinačni događaji ostaju u inboxu.
Ne uklanjati rezervaciju radi ponavljanja. Prije uključivanja treba provjeriti
i postupanje s novom verzijom istog termina nakon već poslane obavijesti.

Testovi koriste lokalnu izoliranu shemu i simulirani HTTP odgovor bez
pristupa Meti. Format predloška prati primjer Meta Cloud API-ja.
https://www.postman.com/meta/whatsapp-business-platform/request/o65u5m5/send-message-template-text
