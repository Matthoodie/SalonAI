# W1.4C-2 | Klijenti i WhatsApp

Klijenti → Detalji → WhatsApp komunikacija. Koristi se postojeći salonFetch.
Provjeriti oba jezika i teme, uski zaslon, povijest, osvježavanje i promjenu klijenta.
Samo pregled mora biti vidljiv uz zadanu konfiguraciju. Nema promjene varijabli.
U kartici Network provjeriti GET whatsapp-permissions i HTTP 200.
U slučaju pogreške treba prikazati obavijest bez prethodnih odluka.
Na stagingu provjeriti commit backenda, svih 50 migracija i prijavljeni GET.

Ako API u kontroliranoj okolini dopusti ručni upis, obrazac traži jezik,
referencu potpisanog obrasca i izričitu potvrdu. UUID ne potvrđuje potpis.
Koristiti samo sintetičke podatke u izdvojenom testu. Odjava ostaje na snazi.
Nakon neizvjesnog odgovora provjeriti povijest prije ponovnog unosa.
Nema slanja, ponovne prijave ni automatskog stvaranja odluka.
