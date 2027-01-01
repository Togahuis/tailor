# Vaste stem voor de app

De app speelt vooraf opgenomen zinnen af, zodat elke klant op elk toestel dezelfde natuurlijke stem hoort.
Klanten kunnen geen stem kiezen. Ontbreekt een opname, dan leest het toestel die ene zin zelf voor.

## Wat je nodig hebt
- `tools/zinnen.csv`: 36 zinnen, met per zin de bestandsnaam (`01.mp3` t/m `36.mp3`).
- Een dienst met een natuurlijke Nederlandse computerstem, bijvoorbeeld:
  - **ElevenLabs** (elevenlabs.io): kies een stem die je mooi vindt en het model *Multilingual v2*.
  - **Microsoft Azure Speech**: de stemmen *Fenna* (vrouw), *Colette* (vrouw) of *Maarten* (man).

## Manier 1: met de hand (geen techniek nodig)
1. Open `tools/zinnen.csv` (dubbelklikken opent het in Excel).
2. Plak elke zin in de website van de dienst en download het geluid als **mp3**.
3. Geef het bestand de naam uit de kolom *bestand*, bijvoorbeeld `05.mp3`.
4. Gebruik voor alle zinnen **dezelfde stem en dezelfde instellingen**, en een rustig tempo.

## Manier 2: alles in één keer met het script
Op een computer met Python 3:
```
cd tools
python maak_stem.py azure  <sleutel> westeurope nl-NL-FennaNeural
# of
python maak_stem.py eleven <sleutel> <stem-id>
```
De bestanden komen in `tools/audio/`.

## Uploaden
1. Ga op GitHub naar de repository, klik op **Add file → Upload files**.
2. Sleep alle mp3-bestanden erin en zet ze in de map `audio` (typ `audio/` voor de naam, of maak eerst de map aan).
3. Klik op **Commit changes**. Na een paar minuten gebruikt de app de nieuwe stem.

## Een zin veranderen
De zinnen staan in `js/stem.js` en in `js/klant.js`. Verander je een zin, neem dan dat ene bestand opnieuw op.
De app koppelt op tekst: klopt de tekst in `stem.js` niet met wat de app wil zeggen, dan leest het toestel de zin voor.
