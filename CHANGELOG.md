# Änderungen · Changes

Ab 1.38.1 auf Englisch und Deutsch. From 1.38.1 on in English and German.

## 1.41.1 · Licenses

- The full license texts of SunCalc (BSD-2-Clause), React, three.js and NeonPlan 3D are now installed with 3D Captain and listed in `THIRD_PARTY_NOTICES.md`. Nothing else changes.

- Die vollständigen Lizenztexte von SunCalc (BSD-2-Clause), React, three.js und NeonPlan 3D werden jetzt mit 3D Captain installiert und stehen in `THIRD_PARTY_NOTICES.md`. Sonst ändert sich nichts.

Captain Connect: no change, the version stays 3.1. Keine Änderung, die Version bleibt 3.1.

## 1.41.0 · Everything on board, no reload by itself

- 3D Captain brings three.js along. Nothing is downloaded from the internet any more, also not on the first start.
- After an update an open page no longer reloads by itself. A notice with a button appears, and the page loads again when you press it. The service `fab3d.reload_screens` works as before.
- The complete source code of the panel is in `src`. `npm run build` creates everything in `frontend` from it.
- The temperature on a pinned thermostat shows the unit that is set in Home Assistant.

- 3D Captain bringt three.js mit. Aus dem Internet wird nichts mehr geladen, auch nicht beim ersten Start.
- Nach einem Update lädt eine offene Seite nicht mehr von selbst neu. Es erscheint ein Hinweis mit einem Knopf, und erst beim Drücken lädt die Seite neu. Der Dienst `fab3d.reload_screens` funktioniert wie bisher.
- Der komplette Quellcode des Panels liegt in `src`. `npm run build` erzeugt daraus alles in `frontend`.
- Die Temperatur an einem angehefteten Thermostat zeigt die Einheit, die in Home Assistant eingestellt ist.

Captain Connect: no change, the version stays 3.1. Keine Änderung, die Version bleibt 3.1.

## 1.40.0 · Vacation with return

- House mode: for “Away on vacation” you can now enter when you come back. 3D Captain passes the time on to Heating, Shutter and Light Captain.
- Heating Captain starts early enough so that the house is warm again. The house mode menu shows when that is expected to be.
- At the return time the house switches back to “At home” by itself, also if Home Assistant was off at that moment. You can change or remove the return at any time.
- The select entity for the house mode has the new attribute `return_time`.
- Each Captain has to follow the house mode for this. You switch that on under Captain Connect → House mode there.

- Hausmodus: Bei „Verreist“ trägst du jetzt ein, wann du zurückkommst. 3D Captain gibt die Zeit an Heating, Shutter und Light Captain weiter.
- Heating Captain fängt früh genug an zu heizen, damit das Haus wieder warm ist. Im Menü Hausmodus steht, wann das voraussichtlich ist.
- Zur Rückkehr steht das Haus von selbst wieder auf „Anwesend“, auch wenn Home Assistant in dem Moment aus war. Du kannst die Rückkehr jederzeit ändern oder entfernen.
- Die Auswahl-Entität für den Hausmodus hat das neue Attribut `return_time`.
- Jeder Captain muss dafür dem Hausmodus folgen. Das schaltest du dort unter Captain Connect → Hausmodus ein.

Captain Connect: new optional fields `until` and `start` in `house`, the version stays 3.1. Update all four plugins together. Neue optionale Felder `until` und `start` in `house`, die Version bleibt 3.1. Alle vier Plugins gemeinsam aktualisieren.

## 1.39.1 · Shutters work beside Shutter Captain

- Shutter buttons work again when Shutter Captain is installed. Before, 3D Captain held back every shutter command. All users may operate shutters, not only administrators.
- An alarm or a lock in Shutter Captain still holds the shutter. In front of an open window or door, and with frost lock, a second tap is needed. Stop always works.
- When a command is held back, a short note says why.
- The heating buttons in the building twin go through Heating Captain as well.

- Rollladen-Knöpfe funktionieren wieder, wenn Shutter Captain installiert ist. Bisher hielt 3D Captain jeden Rollladen-Befehl zurück. Alle Benutzer dürfen Rollläden bedienen, nicht nur Administratoren.
- Ein Alarm oder eine Sperre in Shutter Captain hält den Rollladen weiterhin. Vor einem offenen Fenster, einer offenen Tür und bei Frostsperre ist ein zweites Tippen nötig. Stopp geht immer.
- Wird ein Befehl zurückgehalten, sagt ein kurzer Hinweis warum.
- Auch die Heizungsknöpfe im Gebäudezwilling laufen über Heating Captain.

Captain Connect: no new or changed fields. Keine neuen oder geänderten Felder.

## 1.39.0 · Closer to a real home

- Furniture and objects in Wohnatelier and Abendmodus have natural shapes: upholstery with cushions, beds with pillows and blankets, kitchens with sink and hob, shelves with books, plants and trees with leaves, folded curtains and much more. Colours, sizes and assigned devices stay as they are.
- Walls have a light cut edge without drawn lines and skirting boards. Sunlight is stronger, wood and lawn look calmer, and the lawn no longer repeats visibly. A heating radiator still turns orange.
- Drawing takes about as long as before, because the parts of an object are now drawn together.
- Room menu: where Heating Captain looks after a thermostat, temperature, mode and profile go through Heating Captain. Without Heating Captain everything works as before.
- All menus: the close button sits at the very top right and stays there while scrolling.
- House mode, “Other Captains”: if a plugin does not report, the menu says which setting is missing there.
- Möbel und Gegenstände in Wohnatelier und Abendmodus haben natürliche Formen: Polster mit Kissen, Betten mit Decke, Küchen mit Spüle und Kochfeld, Regale mit Büchern, Pflanzen und Bäume mit Blättern, Vorhänge mit Falten und vieles mehr. Farben, Maße und zugeordnete Geräte bleiben.
- Wände haben eine helle Schnittkante ohne gezeichnete Linien und Sockelleisten. Das Sonnenlicht ist kräftiger, Holz und Rasen wirken ruhiger, und der Rasen wiederholt sich nicht mehr sichtbar. Ein heizender Heizkörper wird weiterhin orange.
- Das Zeichnen dauert etwa so lange wie bisher, weil die Teile eines Gegenstands jetzt zusammen gezeichnet werden.
- Zimmermenü: Wo Heating Captain ein Thermostat betreut, laufen Temperatur, Betriebsart und Profil über Heating Captain. Ohne Heating Captain bleibt alles wie bisher.
- Alle Menüs: Der Schließen-Knopf sitzt ganz oben rechts und bleibt beim Blättern dort.
- Hausmodus, „Andere Captains“: Meldet sich ein Plugin nicht, steht dort, welche Einstellung in ihm fehlt.
- Captain Connect: no new or changed fields. Keine neuen oder geänderten Felder.

## 1.38.4 · Status chips on the phone

- Phone: status chips are no longer cut off at the edge of the screen. They wrap into two rows, the picture starts below. What does not fit opens with a tap on “+3”, alerts always stay in view.
- Phones in landscape and small tablets: the chips in the header end with “+3” as well instead of running out of the screen. On narrow phones in landscape they were missing altogether.
- Phone: the 3D picture is sharp at every level, and the sky fades in below the header instead of ending at a hard edge.
- Handy: Statuschips werden am Bildschirmrand nicht mehr abgeschnitten. Sie stehen in bis zu zwei Zeilen, das Bild beginnt darunter. Was nicht hineinpasst, öffnet ein Tipp auf „+3“. Meldungen bleiben immer sichtbar.
- Handy im Querformat und kleine Tablets: Auch in der Kopfzeile endet die Reihe jetzt mit „+3“, statt aus dem Bild zu laufen. Auf schmalen Handys im Querformat fehlten die Chips bisher ganz.
- Handy: Das 3D-Bild ist auf jeder Leistungsstufe scharf, und der Himmel blendet unter der Kopfzeile weich ein, statt an einer harten Kante zu enden.
- Captain Connect: no new or changed fields. Keine neuen oder geänderten Felder.

## 1.38.3 · Safer display and access rights

- Security: units of temperature, humidity and CO₂ sensors and of thermostats are escaped in the room label. Before, a manipulated unit could run script in the browser.
- Security: `fab3d.ask` needs a Home Assistant administrator. Automations and scripts without a user keep working. `fab3d.show`, `fab3d.ask` and the automatic camera only change what a screen shows, never the stored plan or style.
- Privacy: only administrators see the list of open screens. The ID of the user who saved is no longer sent.
- Checks for HACS and hassfest run on GitHub.
- Sicherheit: Einheiten von Temperatur-, Feuchte- und CO₂-Sensoren und von Thermostaten sind im Raumschild maskiert. Vorher konnte eine manipulierte Einheit Skripte im Browser ausführen.
- Sicherheit: `fab3d.ask` verlangt einen Administrator von Home Assistant. Automationen und Skripte ohne Benutzer funktionieren weiter. `fab3d.show`, `fab3d.ask` und die automatische Kamera ändern nur die Anzeige, nie den gespeicherten Plan oder das Design.
- Datenschutz: Nur Administratoren sehen die Liste der offenen Bildschirme. Die Kennung des speichernden Benutzers wird nicht mehr verschickt.
- Prüfungen für HACS und hassfest laufen auf GitHub.
- Captain Connect: no new or changed fields. Keine neuen oder geänderten Felder.

## 1.38.2 · English in the furniture library

- English: furniture library, building menus, robot vacuum button and some editor buttons are now in English. German is unchanged.
- Englisch: Möbelbibliothek, Bau-Menüs, Knopf für den Saugroboter und einige Knöpfe im Editor sind jetzt übersetzt. Die deutsche Oberfläche bleibt gleich.
- Captain Connect: no new or changed fields. Keine neuen oder geänderten Felder.

## 1.38.1 · English in all views

- English: menu, navigation, views, Captain Connect, media, devices and the date are now in English. German is unchanged.
- Englisch: Menü, Navigation, Ansichten, Captain Connect, Medien, Geräte und das Datum sind jetzt übersetzt. Die deutsche Oberfläche bleibt gleich.
- First version on GitHub. Erste Fassung auf GitHub.
- Captain Connect: no new or changed fields. Keine neuen oder geänderten Felder.

## 1.38.0 · Autos, Garagen und Carports

- Editor, neue Gruppe „Auto & Garage“ (auch unter „Draußen“): zwölf Autos vom Kleinwagen bis zum Transporter, frei einfärbbar. Das bisherige Auto ist jetzt ein Kompaktwagen mit neuem Aussehen, vorhandene Pläne bleiben gültig.
- Garage, Doppelgarage mit einem oder zwei Toren, drei Carports, Stellplatz und Reifenregal. Ein Auto lässt sich hineinschieben und im Plan weiter anklicken. Garagen sind von oben offen, damit das Auto sichtbar bleibt, wahlweise mit Glas-, Flach- oder Satteldach.
- Jedes Tor folgt einem Torantrieb oder Kontakt. Ein Tipp auf die Garage bewegt das Tor nicht, sondern öffnet ein Fenster mit den Tasten.
- „Auto Pro“ (Ladestand, Reichweite, Schloss, Klima) gibt es bei allen Autos.
- Fehler behoben: Ein Auto ohne verknüpfte Entität war im Haus unsichtbar.
- Captain Connect: keine neuen oder geänderten Felder.

## 1.37.1 · Wohnungsauswahl im Editor

- Editor: Die Auswahl der Wohnung neben „3D Captain“ öffnete sich hinter der Werkzeugleiste und war dadurch nicht zu sehen. Sie liegt jetzt darüber, ist deckend und schließt sich mit einem Tipp daneben oder mit Esc.
- Captain Connect: keine Änderung.

## 1.37.0 · Mülltonnen, Briefkästen, Waschmaschine und Trockner

- Editor, neue Gruppe „Müll & Post“: Mülltonnen mit 120, 240 und 1100 Litern, Bioeimer, Gelbe Säcke, Altpapier und Altglas. Farbe und Deckelfarbe sind frei wählbar, gängige Farben liegen als Knöpfe bereit.
- Jede Tonne lässt sich mit einem Abholtermin verknüpfen, zum Beispiel aus Waste Collection Schedule. Gelesen werden Sensoren in allen Anzeigeformen der Integration, andere Sensoren mit Datum oder Tagen und Kalender. Liefert eine Entität mehrere Abfallarten, wählst du je Tonne die passende.
- Vier Briefkästen und eine Paketbox mit zwei Entitäten: „Post gekommen“ und „Post geleert“. Es gilt, was zuletzt geschah. Kontakte, Taster, Zähler, Ereignisse und Zeitstempel sind möglich. Ein Neustart von Home Assistant zählt nicht als Post.
- Waschmaschine, Trockner, Spülmaschine und Waschturm zeigen aus, läuft, Pause, fertig oder Störung, dazu Restzeit und Programm. Verstanden werden die Zustände von WashData, Home Connect, Miele, SmartThings, LG ThinQ und ähnlichen, außerdem eine Leistungsmessung oder ein An/Aus-Sensor.
- Im Haus steht das als kleines Schild am Gegenstand, nebeneinander stehende teilen sich eines. Ein Tipp darauf oder Menü → Haushalt öffnet die Liste mit allen Terminen und Zeiten. Alle Benutzer sehen das, einrichten können es nur Administratoren.
- Die Meldung „ist fertig“ erscheint jetzt auch bei Maschinen, die ihren Zustand als Text melden. In den Ansichten fährt die Kamera dafür nicht mehr zur Maschine.
- Captain Connect: keine neuen oder geänderten Felder.

## 1.36.0 · Schönere 3D-Ansicht, Leistungsstufe und Termine

- Wohnatelier, Abendmodus und Raumplan: Holz, Stoff und Wände haben eine feine Oberfläche, Möbel leicht runde Kanten, und wo Dinge auf dem Boden stehen, liegt ein weicher Schatten. Das gilt für jede Leistungsstufe.
- „Ausgewogen“ zeigt zusätzlich den Schatten der Sonne und Lichtreflexe. „Hoch“ zeigt dazu Schatten der Lampen und Spiegelungen im Boden. Der Raumplan bleibt ruhig und ohne Spiegelung.
- Abendmodus: Lampen überstrahlen helle Wände und Schränke nicht mehr.
- Menü → Darstellung → Leistung: Automatisch, Hoch, Ausgewogen oder Sparsam. Jeder Benutzer kann wählen, es gilt nur für das eigene Gerät. Nach dem Wechsel leuchten eingeschaltete Lampen sofort weiter.
- Unter dem Datum stehen die Termine von heute und morgen, höchstens drei. Administratoren wählen im Kalender: heute und morgen, nur heute, nächste Termine oder nichts, und welche Kalender dort erscheinen. Ohne große Uhr steht der erste Termin oben als Chip. Das ersetzt das Widget „Nächster Termin“.
- Captain Connect: keine neuen oder geänderten Felder.

## 1.35.0 · Lampen, Licht und neue Einstellungen

- Editor: 84 neue Lampen und beleuchtete Möbel in den Gruppen Licht, LED & Leuchtmöbel und Außenlicht. Verknüpft mit einem Licht aus Home Assistant leuchten sie im Haus mit dessen Helligkeit und Farbe.
- Die Einstellungen sind neu geordnet und enthalten nur noch, was in den Ansichten wirkt. Entfernt: „Anflug aus dem All“, Designs umschalten, Hintergrund, Sonnenbahn, Drehen als Bildschirmschoner.
- Wieder wirksam: Größe der Raumnamen, Tag und Abend nach Uhrzeit, Sprache, Start-Stockwerk. Die Rückkehr zur Startansicht schließt jetzt auch offene Fenster. Die Regenwarnung nutzt die gewählte Wetterquelle.
- Eigene Knöpfe lassen sich vollständig unter Favoriten bearbeiten, auch mit Dienst, Seite oder Adresse.
- Erweiterungen, Zeitreise und Warnungen passen zur gewählten Ansicht. Spaß-Pakete und die alte Kamerawand werden dort nicht mehr angeboten.
- Vor dem Laden einer Datei entsteht ein Sicherungspunkt. Wiederherstellen braucht einen zweiten Tipp.
- Captain Connect: keine neuen oder geänderten Felder.

## 1.34.0 · Stockwerke, Wetter und mehr Möbel

- Der Raumplan ist fest in 2D. Er lässt sich nicht mehr drehen, verschieben oder zoomen.
- Häuser mit mehreren Stockwerken: In allen Ansichten wählst du rechts am Rand ein Stockwerk, mehrere oder alle. Mehrere stehen beschriftet nebeneinander, die Raumliste ist nach Stockwerken sortiert. Bei nur einem Stockwerk erscheint die Auswahl nicht.
- Wetter: Ein Tipp auf die Außentemperatur oder der Menüpunkt „Wetter“ öffnet aktuelle Werte, Wetterlage, Stunden und Tage. Administratoren wählen dort die Wetterquelle und schalten den Himmel ein oder aus.
- Ein dezenter Himmel in Wohnatelier und Abendmodus zeigt Tag, Dämmerung, Nacht, Sonne, Mond, Wolken, Nebel, Regen und Schnee. Der Raumplan bleibt ohne Himmel.
- Editor: 261 neue Möbel und Alltagsgegenstände, zusammen 362, in neuen Gruppen wie Licht, Deko, Kinder, Flur, Haushalt, Hobby und Tiere.
- Captain Connect: keine neuen oder geänderten Felder.

## 1.33.0 · Szenen für alle im Haushalt

- Szenen und Lichtangaben aus Light Captain sehen jetzt auch Benutzer ohne Admin-Rechte, sobald sie in Light Captain ab 1.0.0 unter Einstellungen → Bedienung im Haushalt freigegeben sind. Ohne Freigabe erscheint nichts. Messwerte der anderen Captains bleiben Administratoren vorbehalten.

## 1.32.1 · Hausmodus klein in der Kopfzeile

- Oben steht nur noch der Modus für das ganze Haus und eine Zahl, wenn andere Captains abweichen. Die Modi von Heizung, Licht und Rollläden siehst du nach einem Tipp darauf.
- Heating, Light und Shutter Captain zeigen den Hausmodus genauso klein, die anderen Modi erscheinen im geöffneten Fenster.

## 1.32.0 · Hausmodus auf der Übersicht

- Der Hausmodus steht jetzt immer oben in der 3D-Ansicht, auch wenn noch keiner gewählt ist. Auf breiten Bildschirmen siehst du daneben den Modus von Heizung, Licht und Rollläden. Ein Tipp öffnet die Auswahl.
- Die Modi der anderen Captains sind auch sichtbar, bevor du einen Hausmodus wählst oder den Abgleich einschaltest. Verglichen und gefragt wird erst danach.
- Heating, Light und Shutter Captain zeigen den Hausmodus mit Auswahlmenü auf ihrer eigenen Übersicht. Alle vier Plugins gemeinsam aktualisieren.

## 1.31.0 · Hausmodus übernehmen oder so lassen

- Neu: „Übernehmen“ auf der Seite Hausmodus für Heizung, Licht und Rollläden. Der Knopf erscheint, wenn ein Captain dem Hausmodus folgt und gerade anders steht. „So lassen“ gibt es weiterhin.
- Wurde in einem Captain etwas von Hand geändert, überschreibt der nächste Hausmodus das nicht mehr. 3D Captain fragt erst nach.
- Während ein Captain umstellt, steht dort „wird umgestellt …“.
- Captain Connect: Die gemeinsamen Dateien sind in allen vier Plugins gleich. Alle vier gemeinsam aktualisieren.

## 1.30.0 · Hausmodus wirkt, Licht im Plan

- Der Hausmodus kann jetzt etwas bewirken: Heating, Light und Shutter Captain übernehmen ihn auf Wunsch. Was bei jedem Modus passiert, legst du im jeweiligen Captain unter Captain Connect → Hausmodus fest. Auch eigene Modi werden weitergegeben.
- Die Seite Hausmodus zeigt bei jedem Captain, ob er folgt.
- Licht aus Light Captain beim Raum: Automatik, Probelauf oder von Hand, Lichtprofil, Lichtbereiche und Szenen. Szenen starten mit einem Tipp über Home Assistant. Szenen für das ganze Haus stehen auf der Seite Licht.
- Neue Ebenen im Gebäudezwilling: Lichtautomatik, Lichtprofil und Lichtbereiche.
- Die Lichtdaten liefert Light Captain nur an Administratoren und nur für freigegebene Zonen. Ohne Light Captain ändert sich nichts.

## 1.29.0 · Hausmodus

- Neu: Hausmodus für das ganze Haus mit Anwesend, Abwesend, Urlaub zu Hause, Verreist, Gäste und Homeoffice. Er steht in der Kopfzeile und als erster Eintrag im Menü. Jeder Nutzer kann ihn wählen.
- Administratoren legen eigene Modi an, blenden vorhandene aus und wählen Namen und Symbol. Der Grundtyp eines eigenen Modus sagt den anderen Captains, was er bedeutet.
- Der Vergleich zeigt, welcher Modus in Heizung, Licht und Rollläden gilt. Passt er nicht zum Hausmodus, erscheint ein Hinweis mit „So lassen“ und dem Weg zum Plugin. Eine neue Wahl fragt wieder.
- Der Hausmodus stellt in dieser Version noch nichts um. „Übernehmen“ kommt später.
- Das Weitergeben an die anderen Captains ist anfangs aus und wird unter Hausmodus → Bearbeiten eingeschaltet.
- Neue Auswahl-Entität „Hausmodus“ in Home Assistant, die auch in Automationen nutzbar ist.

## 1.28.1 · Kameras ausblenden und Rechte

- Bearbeiten, Einrichten und Verändern ist Administratoren von Home Assistant vorbehalten: Editor, Einstellungen, Erweiterungen, Chips, Favoriten, Kalenderauswahl, Kameras und Raumzuordnung. Alle anderen sehen und bedienen weiterhin alles.
- Die Integration lehnt das Speichern durch andere Nutzer selbst ab. Das gilt auch für die Auswahl und die Aktion zum Wechseln des gemeinsamen Stils. Automationen laufen weiter.
- Unter Kameras → Einrichten lässt sich für alle Geräte festlegen, welche Kameras in der Kameraansicht erscheinen. Zugeordnete Türen bleiben beim Ausblenden erhalten.

## 1.28.0 · Kalender, Chips, Favoriten, Kameras und Editor

- Ein Tipp auf Uhr oder Datum öffnet den Kalender mit Monatsansicht und Terminen. Die Kalender aus Home Assistant sind einzeln wählbar, der nächste Termin kann bei der Uhr stehen.
- Die Status-Chips aus den Einstellungen stehen oben am Bildschirm in den Farben der gewählten Ansicht. Jeder Chip kann stattdessen bei der Uhr oder unter Favoriten liegen.
- Neuer Menüpunkt Favoriten: Schnellwahl in einem kleinen Seitenmenü mit Geräten, Buttons und Chips. In der Menüleiste erscheint er, sobald es Favoriten gibt, und lässt sich ausblenden.
- Neuer Menüpunkt Kameras: eine oder mehrere Kameras nebeneinander, live über den Player von Home Assistant. Je Kamera lässt sich eine Tür zuordnen. „Sprechen“ öffnet den Kamera-Dialog von Home Assistant, wenn die Kamera Gegensprechen unterstützt.
- In Kameras, Favoriten und Chips braucht Aufschließen oder Türöffnen immer einen zweiten Tipp.
- Testlauf und Verbindungsstatus von Captain Connect stehen im Menü statt in der Kopfzeile. Erweiterungen liegen unter Einstellungen.
- Die klassische Ansicht entfällt im Panel. Eine gespeicherte Auswahl „Klassisch“ wird zu „Automatisch“. Dashboard-Karten bleiben unverändert.
- Editor in den Farben der gewählten Ansicht, 3D-Vorschau wie die Hauptansicht, Vorschaubilder der Möbel aus den echten 3D-Modellen, deckende Menüs und Fenster. Die Möbelauswahl liegt über der Werkzeugleiste, offene Menüs schließen beim nächsten Klick.
- Behoben: Kam die Meldung über das eigene Speichern vor der Antwort, lud das Panel den Plan neu und verwarf neuere Eingaben.

## 1.27.0 · Captain Connect 3.1

- Alle Captains verwenden ein gemeinsames Datenformat. Die bisherige Schnittstelle 3.0 bleibt daneben verfügbar.
- Neuer Abschnitt Abweichungen im Captain-Connect-Dialog. Er vergleicht Räume, Etagen und Fensterausrichtungen im Plan mit den anderen Plugins und Home Assistant. „Ist so gewollt“ bestätigt einen Unterschied für alle Plugins.
- Weicht eine Angabe zu einem Rollladen oder Thermostat ab, wartet die betroffene Gruppe der gemeinsamen Automatik. Der Gruppendienst bewegt immer alle Rollläden zusammen.
- Räume, deren Etage im Plan von Home Assistant abweicht, lassen sich jetzt freigeben, damit der Unterschied sichtbar wird.
- Eine Freigabe umfasst für 3.1 den Raum im Plan. Verschobene Geräte beenden sie nicht mehr, sondern erscheinen als Abweichung. Für 3.0 gelten die bisherigen strengen Regeln.
- Export-Datei, Sprachbefehl und Fehlermeldungen heißen jetzt durchgängig 3D Captain.
- Das Panel kennt wieder seine eigene Version und lädt beim ersten Öffnen nicht mehr doppelt.

## Gebäudezwilling

- Kombinierbare Ebenen, Raumdetails und lokale Geräteprofile im bestehenden 3D-Modell.
- Getrennte Freigabe für Gebäudegeometrie und Gerätepositionen, Prüfung der HA-Etage und versionierte Änderungen.
- Live-Anbindung an öffentliche Partnerdaten mit getrennten Soll- und Istwerten. Geschützte Einzelbefehle setzen kompatible Dienste voraus. Bei unklarer Zuständigkeit können auch bislang direkt bedienbare Geräte gesperrt sein.
- Animierte Lamellen, Fensterzustände und schematische Heizkreise. Keine physikalische Lux- oder Wärmesimulation.

## Captain Connect 3.0

- Neuer optionaler Leseadapter für 3D Captain mit versioniertem Manifest, Raum-Snapshot und Änderungsereignissen.
- Deutsche und englische Diagnose für Tablet und klassische Ansicht. Administratoren können Räume einzeln freigeben und die Freigabe widerrufen.
- Home-Assistant-IDs bestimmen Raum und Etage. Bei unklarer Zuordnung oder einem Austausch der zugeordneten Quelle wird eine bestehende Freigabe ausgesetzt.
- Der Abgleich für Heating und Shutter Captain liest öffentliche Connect-Daten. Ohne Adapter bleibt die manuelle HA-Verknüpfung verfügbar.
- Bestehende Status-API, Automatikregeln und Berechtigungen bleiben erhalten. Connect 3.0 aktiviert keine Geräteaktionen.
