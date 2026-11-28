# Top 2000 Quiz

PWA die je overhoort op de NPO Radio 2 Top 2000. Een fragment (30 of 20 sec) van een willekeurig nummer wordt afgespeeld; vul artiest en titel in (1 punt elk) en eventueel het jaar (+1 bonus).

- Audio: Deezer 30-seconden previews (zonder login), met iTunes als reserve. Nummers zonder preview worden overgeslagen.
- Geen build-stap: statische bestanden, host op GitHub Pages (Settings → Pages → branch `main`, map `/`).
- Lijst: `data/top2000.json` (`{ meta, songs: [{p, t, a, y}] }`). Nu nog een demo-lijst.
  Vervang met `node tools/build-list.mjs lijst.csv 2025` (CSV: positie;titel;artiest;jaar).
- Tests: `node --test tests/matching.test.js`.
