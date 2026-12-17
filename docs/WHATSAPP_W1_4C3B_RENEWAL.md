# W1.4C-3B | Kontrolirana ponovna prijava

Polazna verzija cb972ab. Prethodna regresija operatera 1944/1944.
Migracija 51 dodaje renewal_scope na događaj dopuštenja i funkciju
wa_stop_scope. Sažetak obuhvaća sve ID-eve pristiglih odjava za isti salon i broj.
Broj i izvorni tekst poruke ne ulaze u odgovor API-ja. Prethodne odluke i odjave ostaju.
Svaka nova odjava mijenja sažetak čak i kada joj je ID manji. Zakašnjela odjava
konzervativno vraća blokadu. Promjena broja ili aktivnosti mijenja reviziju.

GET vraća blocked_by_opt_out na vrhu kao oznaku postojanja odjave za broj.
Za pojedinu svrhu koristi permissions[].blocked_by_opt_out i permission_granted.
Običan POST ne uklanja odjavu. Poseban POST na nastavak /renew zahtijeva
vlasnika, aktualnu reviziju, prethodni događaj, točan sažetak odjava,
novu referencu potpisanog obrasca i izričitu potvrdu. Upis i trag autora su atomski.
Referenca nije provjera valjanosti dokaza. Povijest u sučelju označava ponovne prijave.
Zbroj blokiranih brojeva u izvještaju o odjavama ostaje povijesni broj.

Ručna ponovna prijava radi samo u izoliranom testnom okruženju s generiranom
wa_flow shemom, lokalnim PostgreSQL poslužiteljem i simuliranim identitetima.
Test privremeno postavlja zastavice samo u vlastitom objektu konfiguracije.
Ne mijenjati .env, .env.test ili Render. START i dalje nema učinka.
Nema slanja, automatske promjene odluka ili obrade rezervacija.

INSTALL_VERIFY.ps1 provjerava polaznu verziju, kopira datoteke,
pokreće ciljane testove, frontend testove i build.
TEST_DATABASE.ps1 primjenjuje 51 samo u lokalnoj TEST bazi i pokreće punu regresiju.
DEV migraciju izvršiti zasebno prije pokretanja novog backenda.
Za staging prvo primijeniti backend s migracijom, zatim frontend.
Provjera prijavljenog staging GET zahtjeva ostaje otvorena.
Prije stvarne uporabe potrebni su provjera autentičnosti dokaza,
obrada nejasnih odjava, pravila čuvanja i ponovna provjera prije slanja.
