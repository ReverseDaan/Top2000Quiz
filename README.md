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

Genre en geslacht staan niet in de officiële lijst. Verrijk ze daarna automatisch (Deezer + MusicBrainz): Actions → "Verrijk lijst" → Run workflow, of lokaal `node tools/enrich.mjs` (±30 min). Zonder die gegevens zijn de modi Genre en Geslacht leeg.

## Inloggen (Google) en voortgang synchroniseren
Zonder instelling werkt alles lokaal op het apparaat. Met Firebase (gratis plan) wordt je voortgang gekoppeld aan je account:
1. console.firebase.google.com → project maken → Web-app toevoegen → config kopiëren.
2. Authentication → Sign-in method → Google aanzetten. Bij Settings → Authorized domains: `reversedaan.github.io` toevoegen.
3. Firestore Database → aanmaken, en bij Rules plakken:
```
rules_version = '2';
service cloud.firestore { match /databases/{db}/documents {
  match /users/{uid}/{document=**} { allow read, write: if request.auth != null && request.auth.uid == uid; }
} }
```
4. Zet de config in `firebase-config.js` (`window.T2K_FIREBASE = { apiKey, authDomain, projectId, appId }`). Dit zijn geen geheimen.

## Tests
`node --test tests/*.test.js`
