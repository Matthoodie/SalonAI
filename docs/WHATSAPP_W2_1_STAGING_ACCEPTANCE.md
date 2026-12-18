# W2.1 — provjera staging okruženja

Commit 1ab431b1e936f1975bd66e88d294bb254c1a5922. Operater je potvrdio
2150 lokalnih testova, 55 primijenjenih migracija na stagingu i oba
aktivna okidača. Planiranje je bilo isključeno. Nakon kreiranja, pomicanja i
otkazivanja testnog termina svi brojači izlaznih obavijesti ostali su na nuli.
Ranija testna isporuka W1.6 sačuvala je statuse sent, delivered i read.
Webhook radi u načinu receive-only. Automatsko slanje ostalo je isključeno.

Provjera obuhvaća ponašanje aplikacije s isključenim planiranjem. Aktivno
planiranje provjereno je na sintetičkim podacima u izoliranim testovima.
