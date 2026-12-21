# Maat nemen

Web-app waarmee klanten met hun telefoon hun maten laten bepalen: schouderbreedte, armlengte, mouwlengte en borstomvang.

- **Klant:** `index.html`. Drie foto's (voorkant, rugzijde, zijkant) met live houdingshulp, waterpas en zelfontspanner. De app plaatst meetpunten automatisch, maakt het gezicht onherkenbaar, verwijdert locatiegegevens en laat de klant een maatblad (`.jpg`) en een gegevensbestand (`.txt`) versturen via WhatsApp of e-mail.
- **Controle (voor ons):** `controle.html`. Open het `.txt`-bestand van een klant, verschuif punten waar nodig en sla de gecorrigeerde maten op.
- **Privacyverklaring:** `privacy.html` (concept, laten nakijken).

Alles draait op het toestel zelf. Er is geen server en er worden geen foto's geüpload. Houdingsherkenning: MediaPipe Pose (Apache 2.0), meegeleverd in `mp/`.

## Instellen

1. Vul in `js/config.js` de bedrijfsnaam, het e-mailadres, eventueel een telefoonnummer en de bewaartermijn in.
2. Zet GitHub Pages aan: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main`, map `/ (root)` → Save**.
3. Na een minuut staat de app op `https://<organisatie>.github.io/tailor/`. De controlepagina staat op `.../tailor/controle.html`.
4. Open de link op een telefoon en kies **Zet op beginscherm** (iPhone: deelknop in Safari; Android: menu in Chrome).

## Bijwerken

Verhoog na een wijziging `VERSION` in `sw.js`, zodat telefoons de nieuwe versie ophalen.
