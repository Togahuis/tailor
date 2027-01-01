# Maat nemen

Web-app waarmee klanten met hun telefoon hun maten laten bepalen: schouderbreedte, armlengte, mouwlengte en borstomvang.

- **Stem:** vooraf opgenomen zinnen in `audio/` (zie STEM.md).
- **Klant:** `index.html`. Foto's van voorkant, rugzijde, zijkant en (optioneel) schuin van voren, met live houdingshulp, waterpas, zelfontspanner en gesproken aanwijzingen. Eerst zet de klant de telefoon recht (grote waterpas); daarna bewaakt de app de stand en geeft signalen op afstand: rood/groen scherm, piepjes en (Android) knipperende zaklamp. De app plaatst meetpunten automatisch, maakt het gezicht onherkenbaar, verwijdert locatiegegevens en laat de klant een maatblad (`.jpg`) en een gegevensbestand (`.txt`) versturen via WhatsApp of e-mail.
- **Controle (voor ons):** `controle.html`. Open het `.txt`-bestand van een klant, verschuif punten waar nodig en sla de gecorrigeerde maten op.
- **Privacyverklaring:** `privacy.html` (concept, laten nakijken).
- **Merkteken:** `merkteken.pdf` (bron: `tools/merkteken.py`). 2 x 2 vakken van 8 cm. De app vindt het automatisch (`js/marker.js`), meet tot op een fractie van een pixel en vergelijkt de schaal met die uit de lichaamslengte; een verschil boven 2% komt als waarschuwing op het maatblad.

## Hoe de maten berekend worden

- Schaal per foto: lichaamslengte (kruin tot voetzool, uit het silhouet), het merkteken, of een A4-blad dat de klant zelf aanwijst.
- Voorwaarden voor een goede meting (staan op de startpagina): strakke kleding, blote voeten of sokken, effen achtergrond met kleding die ervan afsteekt, licht van voren. De app zoekt de rand van het lichaam; bij weinig contrast of losse kleding worden borstbreedte en -diepte te groot en zijn kruin en voetzool minder zeker.
- Voetzool: de grond onder de enkels (enkel + 4% van de lengte), niet de onderkant van het silhouet. De tenen staan dichter bij de camera en lijken daardoor lager; op navelhoogte scheelde dat ongeveer 5% in de schaal.
- Borstbeen tot grond: bij foto's uit de app gecorrigeerd voor perspectief (het kuiltje ligt ongeveer 7 cm vóór het lichaamsvlak; horizon = midden van het beeld omdat de telefoon waterpas staat).
- Schuine foto: de app schat de echte draaihoek (3D-schouderstand en verkorting van de schouderbreedte) en rekent daarmee: breedte als functie van de hoek w(θ) = c0 + c2·cos2θ + c4·cos4θ uit de drie foto's, omtrek = π·c0. Op de controlepagina kun je de hoek zelf invullen. Live laat de app alleen tussen ongeveer 38° en 52° afgaan.
- Camerahoogte: live controle dat de telefoon niet te laag of te hoog staat (horizon tussen 30% en 85% van de lichaamshoogte).
- Lichaamslengte: opgegeven door de klant (met merkteken en hele lichaam in beeld ook gemeten, als controle).
- Borstbeen tot grond: verticale afstand van de bovenkant van het borstbeen (kuiltje in de hals, paars punt) tot de voetzool, op de voorfoto. Alleen als de voeten in beeld zijn.
- Schouderbreedte, armlengte (schouderpunt tot polsknobbel), bovenarm en onderarm: gemiddelde van voor- en rugfoto (dezelfde arm, namelijk de arm die het merkteken niet vasthoudt). Liggen de twee meer dan 2 cm uit elkaar (1,5 cm voor boven- en onderarm), dan verschijnt een waarschuwing.
- Borstomvang: met de schuine foto via de formule van Cauchy (omtrek = π/4 × (breedte voor + 2 × breedte schuin + diepte zij)), zonder aanname over de vorm. Zonder schuine foto: ovale doorsnede uit breedte en diepte. Zonder zijfoto: diepte geschat (voorlopig).
- De borstlijn ligt op alle foto's op dezelfde hoogte als op de voorfoto. Op de zij- en schuine foto wordt die gemeten vanaf de heupen (in cm), omdat de schouders meebewegen als de armen omhoog gaan. Op de voor- en rugfoto hangen de armen ontspannen, ongeveer een handbreedte van het lichaam (de app controleert dat). Bij de schuine foto houdt de klant de armen horizontaal, zodat ze borst en rug niet bedekken.

Alles draait op het toestel zelf. Er is geen server en er worden geen foto's geüpload. Houdingsherkenning: MediaPipe Pose (Apache 2.0), meegeleverd in `mp/`.

## Instellen

1. Vul in `js/config.js` de bedrijfsnaam, het e-mailadres, eventueel een telefoonnummer en de bewaartermijn in.
2. Zet GitHub Pages aan: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main`, map `/ (root)` → Save**.
3. Na een minuut staat de app op `https://<organisatie>.github.io/tailor/`. De controlepagina staat op `.../tailor/controle.html`.
4. Open de link op een telefoon en kies **Zet op beginscherm** (iPhone: deelknop in Safari; Android: menu in Chrome).

## Bijwerken

Verhoog na een wijziging `VERSION` in `sw.js`, zodat telefoons de nieuwe versie ophalen.
