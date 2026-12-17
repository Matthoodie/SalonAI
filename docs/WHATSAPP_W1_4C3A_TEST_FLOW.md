# W1.4C-3A | Kontrolirana provjera dopuštenja

Test povezuje frontend permissionApi i salonApiContext s Express rutom i PostgreSQL bazom.
Koristi nasumični lokalni port na 127.0.0.1, simulirani identitet člana i zasebne
privremene sheme u lokalnoj TEST bazi. Skripta u svakoj shemi stvara minimalne
testne tablice i primjenjuje definicije 48 do 50. Nakon scenarija uklanja shemu
i provjerava uklanjanje. Ne mijenja migracijsku povijest. Potreban je cijeli repozitorij.

1. Zabrana upisa prema zadanim postavkama i kad klijent pokuša promijeniti zastavicu.
2. Vlasnik evidentira dvije odluke, administrator ih povlači. Provjeravaju se autori.
3. Ponovljeni zahtjev daje jedan zapis. Promjena reference izaziva sukob.
4. Od dva istodobna zahtjeva sa starim stanjem samo jedan uspijeva.
5. Povratak prethodnog broja ne vraća staro dopuštenje.
6. Arhiviranje i ponovno aktiviranje poništavaju važenje prethodnih odluka.
7. Zaposlenik i pristup klijentu drugog salona odbijaju se.
8. Sintetički STOP blokira obje svrhe. START ne uklanja blokadu.

Test ne koristi stvarne poruke, potpise ni Clerk sesije. Ne provjerava React obrazac,
prijavljeni staging promet ili valjanost vanjskog dokaza. Ostaviti upise isključene
u DEV i staging okruženju. Nema slanja, trajne promjene postavki ili deploya.
