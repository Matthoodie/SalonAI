# ZRIHTAN landing — lokalni pregled

Node 24/25. Nema ovisnosti: npm install i npm ci nisu potrebni.

```
node --test tests/landing.test.mjs
node scripts/build.mjs
node scripts/preview.mjs
```

Otvori http://127.0.0.1:4174 (ne file://). Ctrl+C gasi preview.
Sadržaj: src/content.mjs; predlošci: src/render.mjs; izgled: public/site.css.
Novi članak dodaje se u articles s istim id-jem, jedinstvenim HR/EN slugovima,
prijevodima naslova/sažetka i sekcijama. Zatim ponoviti testove i build.

Dist se ne commita. Preview je noindex. Nema backend veze ili automatskog emaila.
Detalji: ../docs/LANDING_L1_PREVIEW.md.
