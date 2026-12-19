# W4.3 – kontrolirana obrada i rezervacija

## Opseg paketa

Lokalni prihvat počinje s 9a6a618 i 60 migracija. Migracija 61 dodaje evidenciju aktivacije po salonu i pokušaja odgovora. Ne pokreće radnika, ne mijenja postavke slanja i ne obrađuje postojeće poruke. Postojeći jednokratni W3.5 ostaje odvojen. Testna obrada W4.1 i W4.2 i dalje je lokalna.

Nova funkcija zaključava broj unutar salona tijekom unosa ili promjene telefona u klijentima. Transakcija otvaranja novog testnog profila uzima istu bravu prije ponovne pretrage. Ručni unos i dalje može stvoriti podudaranje jer postojeći CRM dopušta zajednički broj. Razgovor s nejednoznačnim kontaktom ne smije automatski odabrati profil. Provjera prefiksa je osnovna provjera oblika. Ne utvrđuje vlasništvo broja.

## Lokalni postupak

Pokrenuti INSTALL_VERIFY.ps1, TEST_DATABASE.ps1 i DEV_DATABASE.ps1 uz -RepoRoot. Zaustaviti se na prvoj pogrešci. Instalacija čuva kopije postojećih datoteka. TEST primjenjuje migraciju 61 i koristi zasebne sintetičke salone. DEV primjenjuje istu migraciju pa čita stanje. Migracija odbija povratak ako je zabilježeno korištenje kontroliranog rada.

Iz mape backend pokrenuti `node scripts/whatsapp-identity-demo.js --demo hr` za primjere i `node --env-file=.env scripts/whatsapp-booking-control.js --dev --database salonai_dev --salon 1 --check` za provjeru. Očekuje se 61 migracija, number_lock uključen, armed isključen i nula pokušaja.

## Granice kontroliranog testa

Samo ručno pokrenut proces na Render stagingu smije obraditi testni kontakt iz ranije isporuke. Potrebna je odgovarajuća aktivna veza broja i računa, jedan aktivni klijent, isključeno planiranje i slanje obavijesti, prazan izlazni red, provjera odjave i privremene vjerodajnice. Postupak ne dodjeljuje privolu. Prije stvarnog testa provjeriti Meta aplikaciju, token i primatelja zasebno. Vjerodajnice ne spremati u repozitorij ni trajne varijable servisa.

Za već povezani testni salon 1 proces čeka svježu poruku s jednokratnim početnim kodom i uslugom. Radi najdulje deset minuta uz najviše šest odgovora i jedan termin. Odgovor DA vrijedi uz WhatsApp kontekst posljednjeg prihvaćenog upita za potvrdu. Za običnu tekstualnu poruku traži se DA i broj iz aktualnog upita. Ako se pojavi više neobrađenih poruka ili zastarjeli kontekst, obrada se zaustavlja.

Rezervacija i evidencija pokušaja spremaju se u jednoj transakciji. Prije mrežnog zahtjeva ishod je unknown. Prekid može ostaviti spremljen termin bez potvrde dostave. Ne ponavljati slanje ni rezervaciju. Provjeriti brojače, kalendar i statuse dobavljača. Prihvat API-ja i dostava prate se odvojeno. Neizvjestan ishod zahtijeva ručni pregled.

Provjera --check samo čita stanje. Oznaka armed govori da vremensko odobrenje još vrijedi, ne dokazuje da je proces pokrenut. Nakon prekida prije isteka moguć je nastavak uz novu provjeru iste veze i primatelja. Nepoznat ishod blokira ponavljanje. Ručni prekid zaustavlja buduću obradu, a započeti mrežni zahtjev može dovršiti slanje. Nakon isteka prozor bez evidentiranih pokušaja može se ponovno otvoriti. Povijest pokušaja ostaje sačuvana.

## Preostalo prije prihvata W4.3

Kontrolirana provjera stvarne isporuke i oporavka na stagingu još nije provedena. Za samostalni rad salona treba dovršiti povezivanje novih računa i autorizaciju korisnika, kontrolu radnika po salonu, stvarni unos novih kontakata i grooming, limite troška kroz više razgovora te postupak razrješenja neizvjesne dostave. Ovaj paket nema stalni produkcijski servis ni samostalnu aktivaciju za druge salone. Ove stavke ostaju unutar W4.3.
