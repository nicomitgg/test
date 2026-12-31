# Deutschrap-Hitster

Partyspiel mit Deutschrap: Karte scannen, Song hören, Jahr raten.

- `cards/karten.pdf`: alle Karten zum Ausdrucken (6,5 x 6,5 cm, etwa wie die Original-Hitster-Karten)
- `cards/karten-playlist.pdf`: eigenes Paket mit 50 Songs quer durch die Genres. 7 davon gibt es auch in `karten.pdf`. Mit Titelkarte: `python3 cards/generate.py "Name, Name & Name"` erzeugt zusätzlich `cards/karten-special-edition.pdf` (bleibt lokal)
- `cards/geschenkkarte.pdf`: Karte mit dem QR-Code der Web-App zum Verschenken. Beschenkte mit eigenem Spotify-Konto vorher freigeben (siehe "Weitere Konten")
- `docs/`: die Web-App für iPhone und Android
- `songs.json`: Grundspiel mit 20 Songs
- `songs-asozial.json`: 50 asoziale Songs (derbe Texte und Titel)
- `songs-hits.json`: die meistgestreamten Songs von 26 Interpreten
- `songs-playlist.json`: die Songs für `karten-playlist.pdf`

## Einrichten

Du brauchst Spotify Premium.

1. **App veröffentlichen:** Auf GitHub unter *Settings > Pages* den Branch und den Ordner `/docs` auswählen. Bei einem privaten Repo braucht das einen bezahlten GitHub-Plan. Die App liegt danach unter `https://<name>.github.io/<repo>/`.
2. **Spotify-App anlegen:** Im [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) eine App erstellen, "Web API" auswählen und als Redirect-URI genau die Adresse eintragen, die die Web-App beim ersten Start anzeigt (mit `/` am Ende).
3. **Client-ID eintragen:** Entweder beim ersten Start in der Web-App oder dauerhaft für alle in `docs/config.js`. Sie ist nicht geheim. Das *Client Secret* wird nicht gebraucht und gehört nicht ins Repo.
4. **Weitere Konten:** Wer sich mit einem anderen Spotify-Konto anmelden will, muss im Dashboard unter *User Management* freigegeben sein (höchstens 5 Konten). Für einen Spieleabend reicht ein Konto.

Am Handy lässt sich die Seite über "Zum Home-Bildschirm" wie eine App ablegen.

## Drucken

`cards/karten.pdf` auf A4 drucken, am besten auf Papier ab 200 g/m²:

- **Beidseitig, an langer Kante spiegeln**
- **100 % / tatsächliche Größe**, nicht "an Seite anpassen"

Druck zuerst Blatt 1 zur Probe. Seitlich bleiben 7,5 mm Rand, das schaffen fast alle Drucker.

Danach mit der bunten Seite nach oben entlang der Farbwechsel schneiden. Die Karten liegen direkt aneinander, jede Kante braucht nur einen Schnitt.

Die Karten sind gemischt, auch ein Teil der Blätter ergibt schon ein gutes Spiel. Den Rest kannst du später drucken. Kommen Songs dazu, ändert sich die Reihenfolge: Dann alles neu drucken, sonst fehlen Karten oder sind doppelt.

## Spielen

1. Spotify öffnen, kurz etwas abspielen und zurück zur Web-App wechseln. Dann ist das Handy (oder die Box) als Gerät auswählbar.
2. Jeder bekommt eine Karte und legt sie mit dem Jahr nach oben vor sich. Das ist der Start der eigenen Zeitleiste.
3. Reihum: oberste Karte scannen, ohne die Rückseite anzusehen. Song anhören und die Karte dort in die Zeitleiste legen, wo sie zeitlich hingehört.
4. Umdrehen. Stimmt die Position, bleibt die Karte liegen. Sonst kommt sie weg. Bei gleichem Jahr gelten beide Seiten.
5. Wer zuerst 5 Karten hat, gewinnt.

**Nicht spicken:** Sperrbildschirm und Spotify-App zeigen den Titel, ebenso die normale Handykamera beim Scannen. Also immer in der Web-App scannen.

**Musik läuft beim Scannen weiter:** Das ist Absicht. Ohne Ton legt das iPhone die Spotify-App nach kurzer Zeit schlafen. Passiert das doch, tippe in der Meldung auf "Spotify öffnen" und wechsle zurück, dann startet der Song von selbst. Die App schaltet in Spotify "Titel wiederholen" ein. Das bleibt nach dem Spiel an, bis du es dort ausschaltest.

## Eigene Karten

Songs in einer der drei Listen ergänzen. Die `spotifyId` steht im Spotify-Link hinter `/track/`. Als Jahr zählt die Erstveröffentlichung. Dann:

```sh
pip install -r cards/requirements.txt
python cards/generate.py
```

## Lizenzen Dritter

Schrift [Anton](https://github.com/googlefonts/AntonFont) (OFL 1.1), QR-Scanner [jsQR](https://github.com/cozmo/jsQR) (Apache 2.0). Privates Fanprojekt ohne Verbindung zu Hitster oder Spotify.
