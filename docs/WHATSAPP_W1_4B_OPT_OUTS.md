# W1.4B – odjava putem WhatsAppa

Migracija 49 obrađuje i stare poruke u inboxu. Za nove događaje PostgreSQL okidač
evidentira odjavu unutar transakcije primitka. Ne treba pokretati worker za odjavu.
Ako upis odjave ne uspije, ne potvrđuje se ni primitak poruke. Postojeći classify-v1
može i dalje označiti tekst kao text_ready. To nije provjera dopuštenja.

Prepoznaju se cijele tekstualne poruke STOP, ODJAVA i UNSUBSCRIBE, bez razlike između
velikih i malih ASCII slova i s razmacima, tabulatorima ili prijelomima retka na rubovima.
STOP! i slobodne rečenice ne obrađuju se automatski. Prije stvarnog slanja potrebno je
osigurati i pregled drugih zahtjeva za odjavu. START ne vraća dopuštenje.
Staging test STOP stvara trajnu blokadu za taj testni broj u salonu. Za kasniji test
slanja prvo treba izraditi i provjeriti postupak ponovne prijave ili koristiti drugi
kontrolirani broj. Ne brisati događaj kako bi se zaobišla zabrana.

Odjava je zasebna zabrana za salon i broj, ne prepisuje povijest odluka o privoli.
Isti broj u drugom salonu ostaje odvojen. Za zajednički broj odjava vrijedi za sve
klijente tog salona i obje svrhe, čak i za naknadno dodane klijente.
contactPermissions.inspect vraća blocked_by_opt_out i permission_granted. Odluka
decision može biti granted dok permission_granted ostaje false. Novi grant za
blokirani broj se odbija. Buduće slanje mora ponovno provjeriti efektivno dopuštenje
neposredno prije slanja. Trenutačno nema slanja ni sučelja za ponovnu prijavu.

Brojevi su međunarodne znamenke duljine 7–15, bez početne nule, uz opcionalni +.
Neispravni brojevi klijenta ne dobivaju dopuštenje. Neprepoznat identifikator
pošiljatelja evidentira se kao unresolved_events i ne povezuje se nagađanjem.
Prije uključivanja slanja razriješiti sve takve događaje. Broj nije kopiran u novu
tablicu u čitljivom obliku. SHA-256 po salonu je pseudonim, ne anonimizacija.
Zapis referencira izvorni događaj s ON DELETE RESTRICT. Retenciju i brisanje
treba uskladiti prije stvarne uporabe. Down odbija uklanjanje popunjene evidencije.

Pregled u Render Shellu nakon deploya:

    node scripts/whatsapp-opt-outs.js --staging --database zrihtan_staging --salon 1 --check

Brojači prikazuju događaje, jedinstvene blokirane brojeve, nerazriješene događaje
i trenutačno povezane klijente u salonu. Ne ispisuju broj, ključ ili tekst poruke.
Nema nove konfiguracije, tajni, Meta poziva, izmjena termina ni automatskog odgovora.
