#!/usr/bin/env python3
"""Maakt alle gesproken zinnen van de app als mp3 met een natuurlijke computerstem.

Gebruik (op je eigen computer, met Python 3):
  Microsoft Azure:  python maak_stem.py azure  <sleutel> <regio>   [stem]      bijv. westeurope, stem nl-NL-FennaNeural
  ElevenLabs:       python maak_stem.py eleven <sleutel> <stem-id>

De bestanden komen in de map 'audio' naast dit script. Upload die map daarna naar de repository (zie STEM.md).
De zinnen komen uit zinnen.csv in dezelfde map.
"""
import csv, json, os, sys, urllib.request
from xml.sax.saxutils import escape

here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, 'audio'); os.makedirs(out, exist_ok=True)
rows = list(csv.DictReader(open(os.path.join(here, 'zinnen.csv'), encoding='utf-8'), delimiter=';'))

def azure(key, region, voice='nl-NL-FennaNeural'):
    url = f'https://{region}.tts.speech.microsoft.com/cognitiveservices/v1'
    for r in rows:
        ssml = (f"<speak version='1.0' xml:lang='nl-NL'><voice name='{voice}'>"
                f"<prosody rate='-8%'>{escape(r['tekst'])}</prosody></voice></speak>")
        req = urllib.request.Request(url, data=ssml.encode('utf-8'), headers={
            'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'application/ssml+xml',
            'X-Microsoft-OutputFormat': 'audio-24khz-96kbitrate-mono-mp3', 'User-Agent': 'tailor-stem'})
        save(r, urllib.request.urlopen(req).read())

def eleven(key, voice_id):
    url = f'https://api.elevenlabs.io/v1/text-to-speech/{voice_id}'
    for r in rows:
        body = json.dumps({'text': r['tekst'], 'model_id': 'eleven_multilingual_v2'}).encode('utf-8')
        req = urllib.request.Request(url, data=body, headers={'xi-api-key': key, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'})
        save(r, urllib.request.urlopen(req).read())

def save(r, data):
    open(os.path.join(out, r['bestand']), 'wb').write(data)
    print('klaar:', r['bestand'], '-', r['tekst'])

if __name__ == '__main__':
    if len(sys.argv) >= 4 and sys.argv[1] == 'azure': azure(*sys.argv[2:5])
    elif len(sys.argv) == 4 and sys.argv[1] == 'eleven': eleven(sys.argv[2], sys.argv[3])
    else: print(__doc__)
