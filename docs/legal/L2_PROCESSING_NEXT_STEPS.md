# L2 — stanje nakon paketa obrade podataka

Interno, 2026-12-02. Polazni commit 89a870a.

## Ovim paketom završeno

- Evidentirana lokalna uporaba AI cjenika i staging rezultat false/false, bez nove aktivacije.
- Pripremljeni HR/EN DPA okviri s konkretnim prilozima i otvorenim stavkama.
- Pripremljen HR/EN registar stvarnih servisa, bez izmišljanja pravnih subjekata i ugovora.
- Pripremljen operativni postupak zahtjeva za podatke.

## Sljedeći razvojni koraci unutar L2

1. HR/EN uvjeti korištenja i dokument o kolačićima/pohrani iz već prikupljenih dokaza.
2. Struktura dokumenta pretplate bez cijena i komercijalnih obećanja, koja ostaju B0–B2.
3. Tehnička priprema verzioniranih dokumenata i evidencije prihvata prema L2_DOCUMENT_SPEC.md.
   Prije implementacije pregledati stvarne migracije i auth/tenant obrasce. Ne tražiti prihvat nacrta.
4. Zatvaranje stvarnih poslovnih i ugovornih podataka, rokova i stručni pregled prije aktivacije.

## Neriješene odluke, bez ponavljanja već potvrđenih pitanja

- Puni identitet stvarnog pružatelja i odgovorne osobe; budući obrt još nije registriran.
- Ugovori i postavke konkretnih računa servisa, čuvanje/logovi/backup.
- Provedba izvoza i brisanja te dokaz R2; ne može se zatvoriti pisanjem dokumenta.
- Šira aktivacija AI-ja na stagingu ostaje zaseban zadatak, nije preduvjet za daljnje pisanje L2.

Redoslijed roadmapa ostaje: L2 → W0–W3 → M1–M2 → R1–R2 → Pilot → B0 → B1 → B2.
L2 dokumentacijska priprema može napredovati dok su poslovni podaci otvoreni;
ukupni L2 i stvarni pilot ne označavaju se završenima bez preostalih kriterija.
Ovaj paket ne mijenja roadmap, aplikaciju, bazu, DNS ili Render.
