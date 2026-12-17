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
3. Firestore Database → aanmaken, en bij Rules plakken (alle ingelogde spelers mogen elkaars gegevens lezen voor de Team-pagina; schrijven mag alleen jezelf):
```
rules_version = '2';
service cloud.firestore { match /databases/{db}/documents {
  match /users/{uid}/{document=**} {
    allow read: if request.auth != null;
    allow write: if request.auth != null && request.auth.uid == uid;
  }
  // Wie is er bezig met welke lijst op de Team-pagina
  match /claims/{id} {
    allow read: if request.auth != null;
    allow create, update: if request.auth != null && request.resource.data.uid == request.auth.uid;
    allow delete: if request.auth != null && resource.data.uid == request.auth.uid;
  }
} }
```
Daarna op **Publiceren** klikken. Zonder deze regels zien andere spelers de Team-pagina niet (melding "Geen toegang") en zijn er geen markeringen.
4. Zet de config in `firebase-config.js` (`window.T2K_FIREBASE = { apiKey, authDomain, projectId, appId }`). Dit zijn geen geheimen.

## Tests
`node --test tests/*.test.js`

## Beheerder: overzicht van deelnemers

De app probeert bij het inloggen de hele `users`-collectie te lezen en de tab **Deelnemers** (met Excel-export) is er voor de speler wiens account dat lukt. Met de regels hierboven kan dat nu iedereen; wil je dit alleen voor jezelf, geef dan de leesregel een `isAdmin()`-controle en geef Team een eigen regel.

## Team

Menu ☰ → **Team** (voor iedereen, ingelogd) heeft twee tabbladen: **Samenstelling** en **Overzicht**.

- Elk nummer bestaat uit twee onderdelen: artiest en titel. Het team kent een onderdeel zodra één lid het ooit goed had, dus spelers vullen elkaar aan.
- **Moeilijkheidsmodel** (`stats.js`, `modelFit`): elk onderdeel heeft een moeilijkheid, elke speler een vaardigheid. De kans dat speler p onderdeel i kent is sigmoid(mu + vaardigheid(p) − moeilijkheid(i)); beide worden met een lichte trek naar het gemiddelde geschat. Getoetste onderdelen tellen als gemeten, ongetoetste krijgen de voorspelde kans. Teamdekking = verwacht aandeel van de 2000 × 2 onderdelen dat minstens één lid kent.
- **Rest %** = het deel van wat het team nog mist dat een speler erbij dekt (dus een percentage, geen aantal). Het voorstel begint bij de speler met de hoogste dekking en voegt daarna telkens de speler met het hoogste Rest % toe. Spelers met minder dan 20 getoetste onderdelen (`MIN_TESTED` in `app.js`) staan met ⚠︎ in de lijst en doen niet mee in het voorstel.
- **Modelcheck**: 20% van de antwoorden wordt achtergehouden en voorspeld; de pagina toont voorspeld tegenover werkelijk en de foutmaat (Brier) tegenover een simpel model zonder moeilijkheid.
- Zelf toevoegen (+) of weghalen (✕) kan; "Voorstel op score" zet het voorstel terug. Teamgrootte: `TEAM_SIZE` (5). Het tabblad Overzicht werkt met het gekozen team.
- **Oefenen**: bij elk decennium en genre staat "Oefen N": alle nummers in die categorie die het team niet of niet compleet goed heeft. Zodra je zo'n ronde start, krijgt die lijst een rand met jouw naam voor iedereen (document `claims/{lijst}`); de rand verdwijnt als de ronde klaar is of na 12 uur. Het overzicht ververst als je het tabblad opent.
- Per speler staat een compacte samenvatting in `users/{uid}` (veld `known`, één teken per nummer: 1 artiest goed, 2 titel goed, 4 gespeeld). De app zet die bij inloggen en bij elke wijziging online. Zonder samenvatting leest Team de losse antwoorden (meer Firestore-reads).

## The Chain

Spelmodus **The Chain** (op de plek van "Voor wie"): een keten van 5 tot 7 nummers waarbij het laatste woord van elke titel het eerste woord van de volgende titel is (haakjes, "- Remastered" en leestekens tellen niet mee, hoofdletters en accenten ook niet). Bovenaan staat de keten met je eigen antwoorden (aan te passen met ✎). Het goede antwoord zie je pas in de uitslag, het fragment hoor je één keer en 6 seconden na het einde ervan gaat de app vanzelf door (knop "Volgende" met countdown). Antwoorden uit The Chain tellen niet mee in je totaal, score of het team; ze staan alleen bij de ronde zelf.

- De keten wordt bij het starten gemaakt uit een graaf van alle titels (`chainGraph`/`chainMake` in `stats.js`). Ongeveer 300 nummers kunnen een keten van minstens 5 beginnen, in totaal zijn er ruim 25.000 verschillende ketens van 5.
- Zo min mogelijk herhaling: van 80 kandidaat-ketens wint die met de minste overlap met je laatste 15 ketens (die lees ik uit je eigen eerdere antwoorden, dus dit werkt ook over apparaten heen).

### Chain-uitslag
De uitslag van een Chain-ronde toont per nummer artiest + titel, je antwoorden met ✓/✗, een slangetje van het laatste woord van een titel naar het eerste van de volgende, en je jaar in groen (precies of 1 ernaast), oranje (binnen 5) of rood. Bij oranje en rood kun je met ▲ ▼ het jaar opnieuw proberen.

## Tuvaanse keelzang
Grapjesronde onder Decennium (eerste chip): de 5 meest beluisterde nummers van Huun-Huur-Tu (vaste lijst `TUVA` in `app.js`, posities 9001+). Ze staan niet in de Top 2000, dus de antwoorden tellen net als bij The Chain niet mee in totaal, score en team.

## Gebruikersmenu en instellingen
Rechtsboven zit een gebruiker-icoon met een menu: **Instellingen** en **Inloggen/Uitloggen**. De instellingenpagina bevat de fragmentlengte (20 of 30 seconden), de optie **Fragment automatisch herhalen** (na het einde begint het fragment opnieuw; werkt niet bij The Chain), of het jaar meetelt en het wissen van de lokale voortgang.

## Meerkeuze
Instelling **Meerkeuze**: in de gewone rondes kies je artiest, titel en jaar uit 4 opties in plaats van te typen. Je kiest eerst uit 4 artiesten; daarna verschijnen 4 nummers van de gekozen artiest (16 combinaties, zonder artiest zijn er geen titels), plus 4 jaren. De afleiders worden per nummer gegenereerd (`mcOptions` in `stats.js`): artiesten en jaren uit vergelijkbare nummers (zelfde genre, dichtbij in jaar, zelfde type zang, vergelijkbare bekendheid). De titels komen alleen van de gekozen artiest: de app haalt via Deezer de nummers van die artiest op (ook buiten de Top 2000) en combineert die met zijn Top 2000-nummers (`mcPick`). Bij de goede artiest staat het goede nummer erbij, bij een andere artiest nooit een variant ervan. Het ophalen gaat via de artiestpagina van Deezer (eerst de volledige naam, dan pas het eerste deel), de verzoeken gaan na elkaar en een mislukte poging wordt opnieuw gedaan en niet onthouden. Lukt het niet, dan staat er "Opnieuw proberen" en kun je het antwoord zelf typen (telt dan ook niet mee voor je score). Meerkeuze-antwoorden staan alleen bij de ronde (`ans` van de ronde) en tellen niet mee in score, totaaloverzicht en team. Niet beschikbaar bij The Chain en Tuvaanse keelzang.

### Taal bij meerkeuze
Afleiders sluiten aan bij de taal van het nummer (`langOf` / `songLangs` in `stats.js`). De taal volgt uit woordlijsten voor de titel (nl, en, de, fr, es); lukt dat niet, dan geldt de taal van de andere nummers van dezelfde artiest. Afleider-artiesten en titels in een aantoonbaar andere taal vallen af; onbepaalde (korte of taalloze) titels blijven mogelijk. De taal volgt eerst uit woordlijsten, daarna uit een klein taalmodel (letterdelen) dat de app zelf op de herkende titels van de lijst traint (Zoutelande, Sterrenstof), dan uit de andere nummers van dezelfde artiest (ook "BLØF ft. Geike" telt als BLØF) en tot slot uit de artiestnaam ("De Jeugd Van Tegenwoordig"). Is de taal van het goede nummer zelf niet te bepalen (circa 9% van de lijst, vooral korte titels als "Papa"), dan wordt er niet op taal gefilterd.

## Muziekquiz (vaste lijsten)
Instellingen → **Muziekquiz: …** opent een quizmasterscherm met een vaste lijst fragmenten op volgorde. De lijsten (The Chain, Treinen) staan in `setlist.js`; een nieuwe lijst daar krijgt vanzelf een knop: afspelen, opnieuw, vorige/volgende, 20 of 30 seconden, antwoord per nummer of allemaal tonen. Titels zijn standaard verborgen. Fragmenten komen van Deezer (iTunes als reserve) en beginnen vooraan in de preview. Met **Andere versie** kies je een andere uitvoering; die keuze blijft op het apparaat bewaard. `must` in de lijst geeft een waarschuwing als de gevonden versie niet klopt (Band Aid 20 uit 2004). Dit scherm telt niet mee in score, rondes of team.

**Antwoorden tonen** opent op elke lijst een schermvullend antwoordscherm: groot rondenummer, titel en artiest, met 10 seconden van het fragment. Volgende (of →) toont en speelt het volgende nummer; ← gaat terug, spatie pauzeert, Esc sluit. De muziekquizpagina's hebben een eigen vaste stijl (`data-theme="pubquiz"`); de gekozen app-stijl komt terug zodra je de pagina verlaat. Lettertypen in `fonts/`: Funnel Display en Hanken Grotesk (SIL Open Font License).
