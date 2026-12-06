# Top 2000 Quiz

PWA die bijhoudt hoe goed je de NPO Radio 2 Top 2000 kent. Een fragment (30 of 20 sec) speelt af; vul artiest en titel in (1 punt elk) en eventueel het jaar (+1 bonus).

- **Spelmodi:** alles, decennium, genre of geslacht (man/vrouw), met meerdere keuzes tegelijk. Een ronde duurt tot je hem afrondt; daarna zie je de uitslag.
- **Live overzicht:** blauw = alleen artiest goed, oranje = alleen titel, groen = beide, rood = beide fout. Elk antwoord is een stip op het jaar van het nummer.
- **Stijlen:** knop rechtsonder (Bauhaus, Warm, Fris).
- **Audio:** Deezer 30-seconden previews (zonder login), iTunes als reserve.
- **Hosting:** statische bestanden. GitHub Pages: Settings → Pages → branch `main`, map `/`.

## Lijst
`data/top2000.json`: `{ meta, songs: [{ p, t, a, y, gn?, g?, d? }] }` (positie, titel, artiest, jaar, genre, geslacht m/v/x, Deezer-id).
Nu nog een demo-lijst. Vervang met `node tools/build-list.mjs lijst.csv 2025` (CSV: positie;titel;artiest;jaar).

**Genre** (veld `gn`) komt van Deezer (album-genre, via de workflow "Verrijk lijst" of `node tools/enrich.mjs`). Ontbrekende genres vult `python3 tools/genre-fill.py` aan: eerst via andere nummers van dezelfde artiest, anders met een eigen inschatting. Deezer-genres zijn grof (vooral Pop, Rock, Alternative).

**Voor wie** (veld `g`: `m` = voor mannen, `v` = voor vrouwen) is een eigen, stereotiepe inschatting per artiest, geen kenmerk van de artiest zelf. Aanpassen: pas de lijst `V` in `tools/audience.py` aan, of zet uitzonderingen per positie in `data/audience-overrides.json` (`{"1": "v"}`), en draai `python3 tools/audience.py`.

## Inloggen (Google) en voortgang synchroniseren
Zonder instelling werkt alles lokaal op het apparaat. Met Firebase (gratis plan) wordt je voortgang gekoppeld aan je account:
1. console.firebase.google.com → project maken → Web-app toevoegen → config kopiëren.
2. Authentication → Sign-in method → Google aanzetten. Bij Settings → Authorized domains: `reversedaan.github.io` toevoegen.
3. Firestore Database → aanmaken, en bij Rules plakken:
```
rules_version = '2';
service cloud.firestore { match /databases/{db}/documents {
  function isAdmin() { return request.auth != null && request.auth.token.email == 'JOUW_EMAILADRES@gmail.com' && request.auth.token.email_verified == true; }
  match /users/{uid}/{document=**} {
    allow read: if request.auth != null && (request.auth.uid == uid || isAdmin());
    allow write: if request.auth != null && request.auth.uid == uid;
  }
} }
```
4. Zet de config in `firebase-config.js` (`window.T2K_FIREBASE = { apiKey, authDomain, projectId, appId }`). Dit zijn geen geheimen.

## Tests
`node --test tests/*.test.js`

## Beheerder: overzicht van deelnemers

Alleen het account met het e-mailadres in `isAdmin()` (Firestore-regels hierboven) mag de voortgang van anderen lezen. De app probeert dat bij het inloggen; lukt het, dan verschijnt linksboven een ☰-menu met **Quiz** en **Deelnemers**. Voor andere gebruikers verandert niets. Het e-mailadres staat alleen in de regels, niet in de app.

## Team (beheerder)

Menu ☰ → **Team** (zichtbaar voor iedereen, ingelogd) toont de beste score van een vast team (`TEAM` in `app.js`, gevonden op voornaam), met overzicht per jaar, genre en decennium, filters op uitkomst en de weergaven Aandeel / Aantal / Dekking.

Voorstel voor een dynamische teamsamenstelling (nog niet gebouwd): per speler en per bak (genre/periode/taal) de kans op "beide goed" schatten met een voorzichtige correctie voor weinig data (bijv. (goed + 2)/(gevraagd + 4)), en daarna het vijftal kiezen dat samen de meeste nummers dekt (greedy: voeg telkens de speler toe die de meeste nog niet gedekte nummers oplevert; daarna wisselen tot er niets meer verbetert).

Omdat iedereen Team opent, moet elke ingelogde speler de gegevens van anderen kunnen lezen. Zet daarvoor in de Firestore-regels `allow read: if request.auth != null;` in plaats van de regel met `isAdmin()` (schrijven blijft alleen voor jezelf). Let op: dan kan elke ingelogde speler alle antwoorden lezen.
