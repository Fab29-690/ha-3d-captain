# 3D Captain

**Dein Zuhause als lebendiger 3D-Grundriss in Home Assistant.** Zeichne deine Räume, platziere deine Geräte und bediene Licht, Klima, Rollläden, Medien und Kameras direkt im Haus.

[English](README.md) · [Captain Connect](docs/CAPTAIN-CONNECT.de.md) · [Änderungen](CHANGELOG.md)

![Das Beispielhaus in der Ansicht Wohnatelier](docs/images/day-de.png)

Alle Bilder zeigen ein erfundenes Beispielhaus.

## Video

Zwei Minuten Rundgang mit Ton und Untertiteln, auch durch Captain Connect. Die Stimme ist computererzeugt. Kein Video zu sehen, zum Beispiel in HACS? [Hier auf GitHub](https://github.com/Fab29-690/ha-3d-captain/blob/main/README.de.md#video) läuft es.

https://github.com/user-attachments/assets/9026fe39-44b9-48da-a7fc-71d536006f88

## Was es kann

- **Drei Ansichten.** *Wohnatelier* ist eine helle 3D-Ansicht, *Abendmodus* eine dunkle mit warmem Licht, *Raumplan* eine feste Draufsicht mit Raumliste. *Automatisch* richtet sich nach der Sonne.
- **Bedienen.** Ein Tipp auf einen Raum zeigt Licht, Heizung, Rollläden, Medien und Szenen. Die Leiste unten ordnet dasselbe nach Geräteart.
- **Editor.** Zeichne Räume, Türen, Fenster, Stockwerke und Dächer oder lege sie aus deinen Bereichen in Home Assistant an. Die Bibliothek enthält mehrere hundert Möbel, Lampen, Autos und Garagen. Pläne lassen sich auch importieren, zum Beispiel aus Sweet Home 3D.
- **Haushalt.** Mülltonnen mit Abholtermin, Post im Briefkasten, Waschmaschine und Trockner mit Restzeit.
- **Überblick.** Uhr, Kalender, Wetter, Status-Chips, Favoriten und Kameras.
- **Für jeden Bildschirm.** Panel in der Seitenleiste, Dashboard-Karte, Handy und Wandtablet, auf Deutsch und Englisch.
- **Rechte.** Nur Administratoren bearbeiten und richten ein. Alle anderen sehen und bedienen.

| Abendmodus | Raumplan |
|---|---|
| ![Abendmodus](docs/images/night-de.png) | ![Raumplan](docs/images/plan-de.png) |
| **Ein Raum** | **Editor** |
| ![Ein Raum mit seinen Leuchten](docs/images/room-de.png) | ![Der Editor](docs/images/editor-de.png) |

## Captain Connect

Captain Connect ist die Schnittstelle zwischen den Captain-Plugins. 3D Captain kennt deine Räume, Fenster und den Platz der Geräte. [Light Captain](https://github.com/Fab29-690/ha-light-captain), [Shutter Captain](https://github.com/Fab29-690/ha-shutter-captain) und [Heating Captain](https://github.com/Fab29-690/heating-captain) wissen, was Licht, Rollläden und Heizung gerade tun. Captain Connect bringt beides zusammen.

![Captain Connect zeigt eine Abweichung zwischen zwei Plugins](docs/images/connect-de.png)

- **Ein Hausmodus für alle.** Du wählst einmal Anwesend, Abwesend, Gäste oder Verreist. Jeder Captain folgt, wenn du das dort eingeschaltet hast. Wurde in einem Captain etwas von Hand geändert, fragt 3D Captain vorher. Bei Verreist trägst du ein, wann du zurückkommst, und die Heizung fängt rechtzeitig an.
- **Gemeinsame Daten.** 3D Captain liefert Raumfläche, Fensterfläche und Fensterausrichtung. Die anderen liefern Temperatur, Heizbedarf, Licht und Rollladenpositionen, die im Plan erscheinen.
- **Widersprüche fallen auf.** Zeigt ein Fenster in einem Plugin nach Westen und im anderen nach Süden, bekommst du einen Hinweis. Nur die gemeinsame Automatik für dieses Gerät pausiert. Kein Plugin überschreibt ein anderes.
- **Du entscheidest.** Freigaben sind anfangs aus und gelten Raum für Raum. Alles bleibt in deinem Home Assistant, ohne zusätzlichen Server und ohne Cloud.

Jeder Captain funktioniert auch allein. Mehr steht in der [Beschreibung von Captain Connect](docs/CAPTAIN-CONNECT.de.md), auch der Teil für Entwickler.

![Ein Hausmodus für alle Captains](docs/images/house-mode-de.png)

## Installation

Du brauchst Home Assistant 2024.4 oder neuer.

**Mit HACS**

1. HACS → drei Punkte → *Benutzerdefinierte Repositories*. `https://github.com/Fab29-690/ha-3d-captain` eintragen und *Integration* wählen.
2. *3D Captain* öffnen, herunterladen und Home Assistant neu starten.
3. *Einstellungen → Geräte & Dienste → Integration hinzufügen → 3D Captain*.

**Von Hand**

Den Ordner `custom_components/fab3d` in den Ordner `custom_components` deiner Konfiguration kopieren, Home Assistant neu starten und mit Schritt 3 weitermachen.

Alles für die 3D-Ansicht bringt die Integration mit, auch three.js. Aus dem Internet lädt sie nichts. Nach einem Update zeigen offene Seiten von 3D Captain einen Hinweis mit einem Knopf, der die neue Version lädt.

## Erste Schritte

1. In der Seitenleiste **3D Captain** öffnen, dann Menü → **Editor**.
2. Etagen und Räume aus Home Assistant anlegen oder selbst zeichnen.
3. Jedem Raum den passenden Bereich aus Home Assistant zuordnen. Seine Geräte erscheinen dann im Raum.
4. Türen, Fenster, Lampen und Möbel platzieren und mit Entitäten verknüpfen.
5. Zurück zu **3D** wechseln und oben rechts die Ansicht wählen.

## Dashboard-Karte

*Karte hinzufügen* → **3D Captain** öffnet einen Editor. In YAML:

```yaml
type: custom:fab3d-card
floor: floor_eg     # mit dieser Etage starten
room: room_ab12     # oder diesen Raum öffnen
height: 420
header: true        # Chips für Etagen und Räume
kiosk: false        # für Wandtablets
```

## Dienste

| Dienst | Wirkung |
|---|---|
| `fab3d.show` | Etage, Raum, Gerät oder Kamera zeigen, auf allen Bildschirmen oder einem |
| `fab3d.set_style` | Design wechseln |
| `fab3d.announce` | Nachricht auf den Bildschirmen zeigen und vorlesen |
| `fab3d.ask` | Anfrage in Worten senden, nur für Administratoren und Automationen |
| `fab3d.reload_screens` | Bildschirme neu laden |

## Entwicklung

Die Quellen des Panels liegen in `src`. `npm install` und `npm run build` erzeugen daraus alles in `custom_components/fab3d/frontend`: `fab3d.js`, `version.json` und die Kopie von three.js in `vendor`.

```
npm install
npx playwright install chromium
npm run build
npm run test:unit
npm run test:python      # braucht Python 3
npm run pictures         # die Bilder oben
```

## Lizenz

[MIT](LICENSE). 3D Captain ist [NeonPlan 3D](https://github.com/Mastershort/neonplan3d) von Mastershort nachempfunden, siehe [Hinweise zu fremder Software](THIRD_PARTY_NOTICES.md).
