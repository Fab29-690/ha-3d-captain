# Captain Connect

[English](CAPTAIN-CONNECT.md) · [Zurück zu 3D Captain](../README.de.md)

Captain Connect verbindet 3D Captain, Light Captain, Shutter Captain und Heating Captain innerhalb von Home Assistant. Es gibt keinen zusätzlichen Server, keinen Broker und keine Cloud. Jedes Plugin läuft auch allein.

## Einrichten

1. Mindestens zwei Captains installieren.
2. In 3D Captain jedem Raum im Editor seinen Bereich aus Home Assistant zuordnen. Jeder Bereich darf nur einmal vorkommen.
3. Menü → **Captain Connect** öffnen. Oben steht, welche Captains verbunden sind.
4. Räume einzeln **freigeben**. „Mit Geometrie und Gerätepositionen“ gibt zusätzlich Raumhöhe, Fensterausrichtung und Geräteplätze frei.
5. In den anderen Captains die Freigabe ebenfalls einschalten.

Nur Administratoren sehen und ändern Freigaben. Sie lassen sich jederzeit widerrufen und erlauben keine Steuerung.

## Was ausgetauscht wird

| Von | Daten |
|---|---|
| 3D Captain, normale Freigabe | Raumfläche, Raumtemperatur des gewählten Sensors, Fensterfläche, Raum von Sensor und Rollläden |
| 3D Captain, mit Geometrie | dazu Raumhöhe, Fensterausrichtung, Fensterkontakt, Raum der platzierten Geräte |
| Heating Captain | zum Beispiel Temperatur, Sollwert und Heizbedarf |
| Light Captain | zum Beispiel Lichtzustand, Helligkeit, Anwesenheit und gemessene Lichtstärke |
| Shutter Captain | zum Beispiel Position und die nächste geplante Fahrt |

Benutzernamen und vollständige Gerätezustände werden nicht weitergegeben. Im Plan zeigst du die Werte unter Menü → **Gebäudezwilling** als Ebenen.

## Hausmodus

Der Hausmodus steht oben in der Mitte. Zur Wahl stehen Anwesend, Abwesend, Urlaub zu Hause, Verreist, Gäste, Homeoffice und eigene Modi. Alle Benutzer dürfen wählen, Administratoren bearbeiten.

- 3D Captain gibt die Wahl nur weiter, wenn das Weitergeben eingeschaltet ist. Es stellt selbst nichts um.
- Jeder Captain entscheidet selbst, ob er folgt, und welche seiner Betriebsarten zu welchem Hausmodus gehört.
- Ein Captain folgt nur, wenn sein Modus noch zur vorherigen Wahl passte. Sonst zeigt 3D Captain die Abweichung mit **Übernehmen** und **So lassen**.
- In Automationen steht der Hausmodus als Auswahl-Entität bereit.
- Bei Verreist kannst du die Rückkehr eintragen. 3D Captain gibt sie als `until` weiter, und zu dieser Zeit steht das Haus von selbst wieder auf Anwesend. Heating Captain antwortet mit `start`, ab wann es voraussichtlich heizt. Ältere Captains überlesen beide Felder.

## Abweichungen

Captain Connect vergleicht, was in mehreren Plugins hinterlegt ist: Raum und Etage, Fensterausrichtung, zugeordnetes Thermostat, Fensterkontakt, Raumtemperatur, Urlaub und Hausmodus.

Weichen Angaben ab, erscheint ein Hinweis mit beiden Werten. Bei Widersprüchen, die eine Automatik betreffen, pausiert nur die gemeinsame Automatik für dieses Gerät. Du gleichst den Wert in einem Plugin an oder wählst **Ist so gewollt**.

## Für Entwickler

Eine Integration nimmt teil, wenn ihr geladener Config Entry `entry.runtime_data.captain_connect` bereitstellt. Der Adapter läuft im Event Loop und darf ihn nicht blockieren.

| Methode | Ergebnis |
|---|---|
| `get_manifest()` | `plugin_id`, `plugin_version`, `connect_version`, `status`, `capabilities` |
| `get_snapshot(area_id=None)` | freigegebene Räume im Format 3.0 |
| `get_snapshot_v31(area_id=None)` | freigegebene Räume im Format 3.1, optional mit `house` |

- `rooms` enthält je Bereich eine Liste von Werten pro Fähigkeit, zum Beispiel `room.temperature`. Jeder Wert nennt Einheit, Art, Qualität, Messzeit in UTC und Quelle. Fehlende Werte sind `null`.
- Räume und Geräte werden über die Kennungen von Home Assistant zugeordnet, nie über Namen.
- Ein Snapshot darf höchstens fünf Minuten alt sein. Partner haben drei Sekunden zum Antworten.
- Nach einer Änderung folgt das Ereignis `captain_connect_updated` mit `source`, `area_ids` und `changed_capabilities`, ohne Messwerte. Eine neue Wahl des Hausmodus meldet `captain_house_mode`.
- Aus einem Ereignis darf keine Steuerung abgeleitet werden. Connect ist ein Lesekanal.
- Fehler eines Partners betreffen die anderen nicht.

Das Format 3.0 beschreibt das [JSON-Schema](../contracts/3.0/connect.schema.json) mit [Beispielen](../contracts/3.0/fixture.json). Format 3.1 steht in [`captain_contract.py`](../custom_components/fab3d/captain_contract.py). Diese Datei, `captain_exchange.py` und `captain-deviations.js` sind in allen Captains gleich.
