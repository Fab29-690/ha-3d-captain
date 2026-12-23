// Languages. The UI is written in German; other languages are applied by translating
// the rendered texts (text nodes, titles, placeholders) and the 3D tags on the fly.
import { FURNITURE, LAMP_KINDS, OPENING_KINDS, GARDEN_KINDS, DEVICE_KINDS } from './model.js';

export const LANGUAGES = { auto: 'Automatisch (wie Home Assistant)', de: 'Deutsch', en: 'English' };

const EN = {
  '3D daneben': '3D alongside', '3D-Grundriss für Home Assistant': '3D floor plan for Home Assistant', 'Abspielen auf': 'Play on', 'Akzent': 'Accent', 'Alle Etagen': 'All floors', 'Alle Grundrisse': 'All floor plans',
  'Alle Module sind eingebaut und lokal.': 'All modules are built in and local.', 'Alle Module sind eingebaut, kostenlos und laufen lokal in deinem Home Assistant. Schalte ein, was du brauchst.': 'All modules are built in, free and run locally in your Home Assistant. Turn on what you need.',
  'Alle Räume': 'All rooms', 'Als angemeldeter HA-Benutzer fortfahren': 'Continue as signed-in HA user', 'An Wand': 'On wall', 'Anschlag': 'Hinge', 'Ansehen': 'View', 'Anzeige': 'Display', 'Art': 'Kind', 'Auf diesem Gerät merken': 'Remember on this device', 'Aus': 'Off', 'aus': 'off',
  'Auslöser': 'Trigger', 'Auswählen': 'Select', 'Auswählen / verschieben (V)': 'Select / move (V)', 'Autarkie': 'Self-sufficiency', 'Autarkie jetzt:': 'Self-sufficiency now:', 'Automatisch': 'Automatic', 'Automatisch nach Sonne wechseln': 'Switch automatically with the sun',
  'Automatisch: Halloween vom 20. Oktober bis 1. November, Weihnachten vom 1. Dezember bis 6. Januar, Feuerwerk an Silvester ab 18 Uhr bis 3 Uhr nachts. Jetzt aktiv:': 'Automatic: Halloween from 20 October to 1 November, Christmas from 1 December to 6 January, fireworks on New Year’s Eve from 6 pm to 3 am. Active now:',
  'Außen': 'Outdoor', 'Bauen': 'Build', 'Bauen → Raum. Wände entstehen von selbst.': 'Build → Room. Walls appear by themselves.', 'Bauen → Tür/Fenster auf eine Wand klicken.': 'Build → click a door/window onto a wall.', 'Beenden': 'Exit', 'Beim Hineinzoomen': 'When zooming in', 'Beschriftung': 'Labels',
  'Bewegungsmelder': 'Motion sensor', 'Bezeichnung': 'Label', 'Blickwinkel (°)': 'Field of view (°)', 'Bodenbelag': 'Flooring', 'Breite': 'Width', 'Briefkasten im Editor setzen und mit einem Sensor verknüpfen.': 'Place a mailbox in the editor and link it to a sensor.', 'Brüstung': 'Sill', 'Dach': 'Roof',
  'Dach im Grundriss zeigen': 'Show roof in plan', 'Dachschräge': 'Sloped ceiling', 'Das Haus trägt den Style – Editor und Knöpfe bleiben neon.': 'The house wears the style – editor and buttons stay neon.', 'Datei wählen …': 'Choose file …', 'Demo · Beispieldaten': 'Demo · sample data', 'Der Papierkorb ist leer.': 'The trash is empty.', 'Dicke': 'Thickness',
  'Die Tagesbilanz kommt aus den Energie-Einstellungen von Home Assistant (Einstellungen → Dashboards → Energie). Sobald dort Zähler eingetragen sind, erscheint sie hier.': 'The daily balance comes from Home Assistant’s energy settings (Settings → Dashboards → Energy). As soon as meters are set there, it appears here.',
  'Diesem Raum ist keine Home-Assistant-Area zugeordnet – im Editor auswählen.': 'No Home Assistant area is assigned to this room – choose one in the editor.', 'Draußen': 'Outside', 'Drehung (°)': 'Rotation (°)', 'Durstig unter (%)': 'Thirsty below (%)', 'Ebene': 'Level', 'Editor': 'Editor', 'Eigene Bodenfarbe': 'Custom floor colour', 'Eigenverbrauch': 'Self-consumption',
  'Ein Loch im Boden dieser Etage – für Treppen und Lufträume. Ecken ziehen zum Formen.': 'A hole in this floor – for stairs and voids. Drag corners to shape it.', 'Einrichten:': 'Set up:', 'Einstellungen': 'Settings', 'Einstellungen der Module': 'Module settings', 'Einstellungen schließen': 'Close settings', 'Endgültig löschen': 'Delete forever', 'Energie': 'Energy', 'Entfernen': 'Remove', 'Entität': 'Entity',
  'Entität (z. B. Weihnachtsmodus)': 'Entity (e.g. Christmas mode)', 'Entität: Bodenfeuchte-Sensor (%).': 'Entity: soil moisture sensor (%).', 'Entität: Sensor mit Abholdatum oder „Tage bis Abholung“.': 'Entity: sensor with pickup date or “days until pickup”.', 'Etage löschen': 'Delete floor', '3D Captain lädt …': '3D Captain is loading …', 'Farbe': 'Colour', 'Farbe / Oberfläche': 'Colour / surface', 'Farben': 'Colours', 'Farbtemperatur': 'Colour temperature',
  'Fassadenfarbe': 'Facade colour', 'Favoriten': 'Favourites', 'Favoriten legst du in den Einstellungen fest.': 'Set favourites in the settings.', 'Fertig': 'Done', 'Figur': 'Figure', 'First': 'Ridge', 'Form': 'Shape', 'Gelöschte Pläne bleiben 30 Tage hier.': 'Deleted plans stay here for 30 days.', 'Geräte': 'Devices', 'Giebelgaube': 'Gable dormer',
  'Grundriss komplett': 'Whole floor plan', 'Grundriss von unten': 'Plan from below', 'Größte Verbraucher heute': 'Biggest consumers today', 'HA-Etage': 'HA floor', 'Haus': 'House', 'Haustiere bekommst du über die Live-Anwesenheit: Ein Tracker mit „Hund“, „Katze“ oder „Halsband“ im Namen wird zum Hund bzw. zur Katze.': 'Pets come from live presence: a tracker with “dog”, “cat” or “collar” in its name becomes a dog or a cat.',
  'Heatmap': 'Heat map', 'Heizkreise': 'Heating circuits', 'Helligkeit': 'Brightness', 'Heute': 'Today', 'Hier umsehen': 'Look around here', 'Hinspringen': 'Go there', 'Hinweis ab (Tage vorher)': 'Remind from (days before)', 'Hoch': 'High', 'Home-Assistant-Adresse': 'Home Assistant address', 'Home-Assistant-Area': 'Home Assistant area', 'Hund': 'Dog', 'Höhe': 'Height',
  'Höhe (leer = Decke)': 'Height (empty = ceiling)', 'Höhe (leer = Raum)': 'Height (empty = room)', 'Höher setzen (m)': 'Raise by (m)', 'Jede Änderung siehst du sofort am Haus.': 'You see every change on the house right away.',
  'Jedes Gebäude (Haus, Garage, Gartenhaus, Ferienwohnung …) ist ein eigener Plan. „Grundstück“ zeigt alle zusammen.': 'Every building (house, garage, shed, holiday flat …) is its own plan. “Property” shows them all together.', 'Jetzt ✕': 'Now ✕', 'Kalt': 'Cold', 'Kamera': 'Camera', 'Kamerabild auf diesem Bildschirm': 'Camera image on this screen', 'Katze': 'Cat',
  'Keine Geräte in dieser Area.': 'No devices in this area.', 'Keine HA-Area zugeordnet': 'No HA area assigned', 'Keine Kameras gefunden.': 'No cameras found.', 'Keine Leistungs-Sensoren erkannt. Lege sie unter 🧩 Module → Energie Pro fest.': 'No power sensors found. Set them under 🧩 Modules → Energy Pro.', 'Kippfenster': 'Tilt window', 'Klima': 'Climate', 'Kniestock (m)': 'Knee wall (m)',
  'Knöpfe ausblenden': 'Hide buttons', 'Knöpfe zeigen': 'Show buttons', 'Kontakt (offen)': 'Contact (open)', 'Kontakt (offen/zu)': 'Contact (open/closed)', 'Ladestand': 'Charge', 'Lage auf dem Grundstück': 'Position on the property', 'Langlebiges Zugriffstoken': 'Long-lived access token',
  'Leer gelassen sucht 3D Captain passende Sensoren am Namen. Kabel entstehen zwischen Solarfeld, Wechselrichter, Batterie, Wallbox und Zähler, die du im Editor platzierst.': 'Left empty, 3D Captain looks for matching sensors by name. Cables run between the solar array, inverter, battery, wallbox and meter you place in the editor.',
  'Lege unter 🧩 Module → Auto Pro die Entitäten deines Autos fest.': 'Set your car’s entities under 🧩 Modules → Car Pro.', 'Leistung (W)': 'Power (W)', 'Leuchte': 'Lamp', 'Lichter, die an sind': 'Lights that are on', 'Live-Bild': 'Live image', 'Live-Regie: bei Ereignissen zur Kamera fliegen': 'Live director: fly to the camera on events', 'Luftfeuchte': 'Humidity', 'Lädt gerade': 'Charging',
  'Länge': 'Length', 'Länge (First)': 'Length (ridge)', 'Länge (m)': 'Length (m)', 'Läuft ab (Wert)': 'Runs out (value)', 'Mehr': 'More', 'Meine Blöcke': 'My blocks', 'Mensch': 'Human', 'Mittel': 'Medium', 'Motor (zum Öffnen)': 'Motor (to open)', 'Möbel': 'Furniture', 'Möbel setzen': 'Place furniture', 'Möbel, Raumsets und eigene Blöcke.': 'Furniture, room sets and your own blocks.', 'Müll': 'Bins',
  'Mülltonnen im Editor mit einem Abhol-Sensor verknüpfen.': 'Link bins to a pickup sensor in the editor.', 'Nach Sonnenuntergang': 'After sunset', 'Nach Tageszeit': 'By time of day', 'Nachts dimmen': 'Dim at night', 'Name': 'Name', 'Name des Plans': 'Plan name', 'Neigung (°)': 'Pitch (°)', 'Neutral': 'Neutral', 'Nichts passiert.': 'Nothing happened.', 'Noch kein Grundriss': 'No floor plan yet', 'Nur der Raum': 'Only the room',
  'Nur zeigen, während …': 'Only show while …', 'PV-Leistung (W)': 'PV power (W)', 'Person (optional, für zu Hause / weg)': 'Person (optional, for home / away)', 'Pflanzen': 'Plants', 'Pflanzen im Editor mit einem Feuchte-Sensor verknüpfen.': 'Link plants to a moisture sensor in the editor.', 'Plan-Einstellungen': 'Plan settings', 'Post': 'Mail',
  'Profil → Sicherheit → Langlebige Zugangstoken → Token erstellen': 'Profile → Security → Long-lived access tokens → Create token', 'Qualität': 'Quality', 'Raum anlegen': 'Create room', 'Raum wählen → HA-Area → „Geräte aus Area platzieren“.': 'Choose room → HA area → “Place devices from area”.', 'Raum-Sensor oder Tracker': 'Room sensor or tracker', 'Raumset einfügen': 'Insert room set', 'Regler': 'Sliders', 'Reichweite': 'Range',
  'Restlaufzeit (Sensor)': 'Remaining time (sensor)', 'Restlaufzeiten': 'Remaining times', 'Richtung (°)': 'Direction (°)', 'Rollo': 'Blind', 'Rückgängig (Strg+Z)': 'Undo (Ctrl+Z)', 'Saison': 'Season', 'Schalter': 'Switches', 'Schleppgaube': 'Shed dormer', 'Schließen': 'Close', 'Schloss': 'Lock', 'Sender & Playlists': 'Stations & playlists', 'Solar, Speicher, Wallbox …': 'Solar, storage, wallbox …',
  'Solarfeld auf dem Dach': 'Solar array on the roof', 'Solarfeld auf der Südseite': 'Solar array on the south side', 'Spiegeln': 'Mirror', 'Sprechen': 'Speak', 'Sprechen / Assist': 'Speak / Assist', 'Standard': 'Default', 'Start': 'Start', 'Stil': 'Style', 'Style löschen': 'Delete style', 'Suchen …': 'Search …', 'Temperatur': 'Temperature', 'Temperatur-Sensor (sonst automatisch)': 'Temperature sensor (otherwise automatic)',
  'Tiefe': 'Depth', 'Tipp: Lege diese Datei in': 'Tip: put this file in', 'Typ': 'Type', 'Türen, Fenster und Möbel seitlich und in der Höhe ziehen.': 'Drag doors, windows and furniture sideways and up and down.', 'Umschalten': 'Toggle', 'Verbindung zu Home Assistant getrennt – verbinde neu …': 'Connection to Home Assistant lost – reconnecting …', 'Verknüpfen:': 'Link:', 'Vollbild': 'Full screen', 'Von Hand': 'Manual',
  'WASD / Pfeiltasten · ziehen zum Umsehen': 'WASD / arrow keys · drag to look around', 'WP': 'HP', 'Wandansicht': 'Wall view', 'Wandfarbe innen': 'Inside wall colour', 'Warm': 'Warm', 'Wechseln zu': 'Switch to', 'Wiederherstellen': 'Restore', 'Wiederholen (Strg+Y)': 'Redo (Ctrl+Y)', 'Wo ist …?': 'Where is …?', 'Wo ist …? Raum oder Gerät suchen': 'Where is …? Search room or device', 'Wände': 'Walls',
  'Zeichne dein Zuhause im Editor – oder lege Etagen und Räume direkt aus Home Assistant an.': 'Draw your home in the editor – or create floors and rooms straight from Home Assistant.', 'Zeichnen:': 'Draw:', 'Zentrale': 'Control centre', 'Zurück': 'Back', 'Zurück zum Grundriss': 'Back to the plan', 'Zurück zum Haus': 'Back to the house', 'Zustand': 'State',
  'entity_id hinzufügen': 'add entity_id', 'fehlt': 'missing', 'links': 'left', 'rechts': 'right', 'und öffne': 'and open', 'Öffnen': 'Open', 'Öffnen:': 'Open:', 'Öffnungswinkel (°) – ohne Kontakt bzw. ganz offen': 'Opening angle (°) – without contact or fully open', 'Über Boden': 'Above floor', 'Überstand': 'Overhang',
  '– aus –': '– off –', '– keine –': '– none –', '– wählen –': '– choose –', '„Zeige Küche“, „Wo ist der Fernseher?“, „Licht aus“, „Style wohnlich“ …': '“Show kitchen”, “Where is the TV?”, “Lights off”, “Style homely” …', '… bei Bewegung an einer Kamera': '… on motion at a camera', '… wenn Waschmaschine & Co. fertig sind': '… when the washing machine & co. are done',
  'Alle Bildschirme neu laden': 'Reload all screens', 'Vergangenheit – nur ansehen': 'Past – view only', 'Zeitreise': 'Time travel', 'Alles aus': 'All off', 'Freie Wand': 'Free wall', 'Wand': 'Wall', 'Rollos auf': 'Blinds up', 'Rollos zu': 'Blinds down', 'Solar': 'Solar', 'Wärme': 'Heat', 'Wärme Pro': 'Heat Pro', 'Bearbeiten': 'Edit', 'Zum Editor': 'To the editor', 'Erweiterungen': 'Extensions',
  'Aktuellen Style kopieren und anpassen': 'Copy the current style and adjust it', 'Geräte aus Area platzieren': 'Place devices from area', 'Style bearbeiten': 'Edit style', '90° drehen': 'Rotate 90°', 'Duplizieren': 'Duplicate', 'Kopie': 'Copy', 'Backup einspielen': 'Restore backup', 'Einspeisung': 'Feed-in', 'Importieren': 'Import', 'Netzbezug': 'Grid import', 'Deckenöffnung': 'Ceiling opening',
  'Auslöser ': 'Trigger', 'Etage': 'Floor', 'Etage darüber': 'Floor above', 'Keller': 'Basement', 'Keller darunter': 'Basement below', 'Leerer Plan': 'Empty plan', 'Sender': 'Station', 'Tracker': 'Tracker', 'Alle aus': 'All off', 'Kamerawand': 'Camera wall', 'Designs': 'Designs', 'Sound & Kino': 'Sound & cinema', 'Dach jetzt ein/aus': 'Roof on/off now', 'Aus HA anlegen': 'Create from HA', 'Dachteil': 'Roof part', 'Gaube': 'Dormer',
  'Plan, Dach & Wände': 'Plan, roof & walls', 'Raum': 'Room', 'Raumset …': 'Room set …', 'Verbraucht': 'Used', 'Durchschauen': 'Look through', 'Alle an': 'All on', 'Wasser': 'Water', 'Daten & Sicherung': 'Data & backup', 'Pläne & Import': 'Plans & import', 'Kopieren': 'Copy', 'Fixieren / Lösen': 'Pin / unpin', 'Sicherungspunkt': 'Restore point', 'Raum nach Wandlängen': 'Room from wall lengths', 'Wandtablet': 'Wall tablet', 'geladen / entladen': 'charged / discharged',
  'Grundriss gesperrt – nur Auswählen und Ansehen. Entsperren unter ⚙.': 'Plan locked – only select and view. Unlock under ⚙.', 'Verbindung': 'Connection', 'Gas': 'Gas', 'Bildschirme': 'Screens', 'Karte für diesen Raum': 'Card for this room', 'Löschen': 'Delete', 'Grundstück': 'Property', 'Auto Pro': 'Car Pro', 'Rundgang': 'Walk', 'Als Block speichern': 'Save as block', 'Module': 'Modules', 'Wandansicht öffnen': 'Open wall view', 'Raum saugen': 'Vacuum room',
  'Haushalt': 'Household', 'Dachfenster': 'Roof window', 'Favoriten ': 'Favourites', 'Sprache': 'Language', 'Ansicht': 'View', 'Daten': 'Data', 'Sicherungen': 'Backups', 'Speichern': 'Save', 'Abbrechen': 'Cancel', 'Hinzufügen': 'Add', 'Wirklich löschen?': 'Really delete?', 'Name ': 'Name',
  // module names and descriptions
  'Kamera-Cockpit': 'Camera cockpit', 'Wetter draußen': 'Weather outside', 'Live-Bildschirme': 'Live screens', 'Energie Pro': 'Energy Pro', 'Haushalt Pro': 'Household Pro', 'Live-Anwesenheit': 'Live presence', 'Spaß-Pakete': 'Fun packs',
  'Durch Kameras schauen, Kamerawand, Bewegungsspur und Live-Regie': 'Look through cameras, camera wall, motion trail and live director', 'Regen, Schnee, Nebel, Wolken, Gewitter, Sonne und Mond ums Haus': 'Rain, snow, fog, clouds, thunderstorms, sun and moon around the house', 'Cover und App-Farben auf Fernsehern, Kamerabilder auf Bildschirmen': 'Covers and app colours on TVs, camera images on screens',
  'Energie fließt durch leuchtende Kabel, Tageskurven als Hologramm, Autarkie': 'Energy flows through glowing cables, day curves as holograms, self-sufficiency', 'Lautsprecher pulsieren, Now-Playing-Karten, Sender und Playlists': 'Speakers pulse, now-playing cards, stations and playlists', 'Ladestand, Reichweite, Schloss und Klima am Auto': 'Charge, range, lock and climate at the car',
  'Die letzten 24 Stunden oder 7 Tage abspielen, „Während du weg warst“': 'Replay the last 24 hours or 7 days, “While you were away”', 'Mülltermine, Post im Briefkasten, durstige Pflanzen, Restlaufzeiten': 'Bin days, mail in the mailbox, thirsty plants, remaining times', 'Wärmepumpe mit Zustand, COP und Vorlauf, Warmwasser, Fußbodenheizkreise': 'Heat pump with state, COP and flow, hot water, floor heating circuits',
  'Jede Person und jedes Haustier läuft in den Raum, den ihr Bluetooth-Tracker meldet (Bermuda, ESPresense, Raum-Sensoren)': 'Every person and pet walks to the room their Bluetooth tracker reports (Bermuda, ESPresense, room sensors)', 'Halloween mit Kürbissen und Fledermäusen, Weihnachten mit Lichterketten und Baum, Silvester-Feuerwerk': 'Halloween with pumpkins and bats, Christmas with fairy lights and a tree, New Year’s fireworks',
  'Raum-Tracker automatisch finden (Bermuda, ESPresense, mqtt_room)': 'Find room trackers automatically (Bermuda, ESPresense, mqtt_room)', 'Gefunden': 'Found', 'nicht zu Hause': 'not home', 'Automatisch nach Datum': 'Automatic by date', 'Halloween': 'Halloween', 'Weihnachten': 'Christmas', 'Silvester-Feuerwerk': 'New Year fireworks', 'nichts': 'nothing',
  // 3D tags, panels, alerts
  'Heute raus!': 'Out today!', 'Morgen': 'Tomorrow', 'Post ist da!': 'Mail is here!', 'Durst!': 'Thirsty!', 'Wärmepumpe': 'Heat pump', 'Warmwasser': 'Hot water', 'heizt': 'heating', 'bereit': 'ready', 'taut ab': 'defrosting', 'vorheizen': 'preheating', 'lädt': 'charging', 'entlädt': 'discharging', 'Ruhe': 'idle', 'ausgeglichen': 'balanced', 'Bezug': 'Import', 'Speicher': 'Storage', 'Netz': 'Grid',
  'PV heute': 'PV today', 'Speicher heute': 'Storage today', 'Verbrauch heute': 'Consumption today', 'Netz heute': 'Grid today', 'zu': 'closed', 'offen': 'open', 'Klima an': 'Climate on', 'läuft': 'playing', 'Gerät': 'Device', 'Auto': 'Car', 'Person': 'Person', 'weitere': 'more',
  'Erdgeschoss': 'Ground floor', 'Obergeschoss': 'Upper floor', 'Dachgeschoss': 'Attic', 'Kellergeschoss': 'Basement', 'Wohnzimmer': 'Living room', 'Küche': 'Kitchen', 'Flur': 'Hallway', 'Schlafzimmer': 'Bedroom', 'Kinderzimmer': 'Kids’ room', 'Bad': 'Bathroom', 'Büro': 'Office', 'Gäste-WC': 'Guest WC', 'Garten': 'Garden', 'Terrasse': 'Terrace', 'Garage': 'Garage',
  'Hauswirtschaft': 'Utility room', 'Demo-Haus': 'Demo house', 'Abstellraum': 'Storage room', 'Ankleide': 'Walk-in closet', 'Gästezimmer': 'Guest room', 'Esszimmer': 'Dining room', 'Treppe': 'Stairs', 'Balkon': 'Balcony', 'Carport': 'Carport', 'Gartenhaus': 'Shed',
  'Möbel verschieben': 'Move furniture', '✥ Möbel und Geräte mit der Maus ziehen · Mausrad dreht beim Ziehen': '✥ Drag furniture and devices with the mouse · scroll wheel rotates while dragging', 'Der Grundriss ist gesperrt – im Editor entsperren.': 'The plan is locked – unlock it in the editor.',
  'Keine Wand – offener Übergang (Licht und Blick gehen durch)': 'No wall – open passage (light and view pass through)',
  'Höhe am Ende (schräg)': 'Height at end (sloping)',
  '📐 Ecken begradigen': '📐 Straighten corners',
  '⧉ Etage kopieren': '⧉ Copy floor',
  'Etage verschieben X (m)': 'Shift floor X (m)',
  'Y (m)': 'Y (m)',
  '↔ Verschieben': '↔ Shift',
  'Etage kopiert – ohne Home-Assistant-Verknüpfungen.': 'Floor copied – without Home Assistant links.',
  'Hebeschiebetür': 'Lift-and-slide door',
  'Schiebefenster': 'Sliding window',
  'Klappfenster (oben angeschlagen)': 'Top-hung window',
  'Kontakt umkehren (meldet „an“ wenn zu)': 'Invert contact (reports “on” when closed)',
  'Geschlossen zeichnen': 'Draw closed',
  'Grün umranden, wenn geschlossen': 'Green outline when closed',
  'Kippwinkel-Sensor (°, optional)': 'Tilt angle sensor (°, optional)',
  'Smart Lock (Tippen schließt auf/zu)': 'Smart lock (tap locks/unlocks)',
  'Impuls-Taster (statt Tor-Entität)': 'Pulse button (instead of door entity)',
  'Marker in 3D': 'Marker in 3D',
  'Immer zeigen': 'Always show',
  'Nur wenn aktiv': 'Only when active',
  'Nie': 'Never',
  'Symbol': 'Icon',
  'Sichtkegel zeigen': 'Show view cone',
  'Bei Bewegung 20 Sekunden Kamerabild einblenden': 'Show the camera picture for 20 seconds on motion',
  'Geräte nur im geöffneten Raum schalten (erstes Tippen öffnet den Raum)': 'Switch devices only in the opened room (first tap opens the room)',
  '3D-Blickwinkel sperren (nur noch zoomen und verschieben)': 'Lock the 3D angle (zoom and pan only)',
  'Markise': 'Awning',
  'Wohnlich': 'Homely', 'Lichter': 'Lights', 'Szenen': 'Scenes', 'Sensoren': 'Sensors', 'Alles': 'All', 'Personen': 'People', 'Wetter': 'Weather',
};

// dynamic texts: [regex, replacement]
const EN_PATTERNS = [
  [/^in (\d+) Tagen$/, 'in $1 days'], [/^· (\d+) offen$/, '· $1 open'], [/^· (\d+) offen$/, '· $1 open'], [/^(\d+) Räume · (\d+) Licht an(.*)$/, '$1 rooms · $2 lights on$3'], [/^(.*) · (\d+) offen$/, '$1 · $2 open'], [/^noch (.+)$/, '$1 left'], [/^(\d+) Etagen · (\d+) Räume(.*)$/, '$1 floors · $2 rooms$3'], [/^\+(\d+) weitere$/, '+$1 more'],
  [/^Fenster seit (\d+) min offen bei (-?\d+) °C: (.+)$/, 'Window open for $1 min at $2 °C: $3'], [/^Fenster offen bei Regen: (.+)$/, 'Window open while raining: $1'], [/^Stromausfall: (.+)$/, 'Power outage: $1'],
  [/^Kontakt meldet sich nicht: (.+)$/, 'Contact not responding: $1'], [/^(\d+) Kontakte melden sich nicht (.+)$/, '$1 contacts not responding $2'], [/^Alarm ausgelöst: (.+)$/, 'Alarm triggered: $1'],
  [/^Rauch: (.+)$/, 'Smoke: $1'], [/^Wasser: (.+)$/, 'Water leak: $1'], [/^Gas: (.+)$/, 'Gas: $1'], [/^heute (.+)$/, 'today $1'], [/^lädt (.+)$/, 'charging $1'], [/^entlädt (.+)$/, 'discharging $1'], [/^Bezug (.+)$/, 'Import $1'], [/^Einspeisung (.+)$/, 'Feed-in $1'],
];

function humanize(k) { const s = k.replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); }
let catalogDone = false;
function addCatalog() {
  if (catalogDone) return; catalogDone = true;
  for (const [k, v] of Object.entries(FURNITURE)) if (v && v.name && !EN[v.name]) EN[v.name] = humanize(k);
  for (const tbl of [LAMP_KINDS, OPENING_KINDS, GARDEN_KINDS, DEVICE_KINDS]) for (const [k, v] of Object.entries(tbl || {})) { const n = typeof v === 'string' ? v : v && v.name; if (n && !EN[n]) EN[n] = humanize(k); }
}

let lang = 'de';
let lowerMap = null;
export function resolveLanguage(setting, client) {
  const want = setting && setting !== 'auto' ? setting : ((client && client.language) || (typeof navigator !== 'undefined' ? navigator.language : 'de'));
  return String(want || 'de').toLowerCase().startsWith('de') ? 'de' : 'en';
}
export function setLanguage(l) { lang = l === 'de' ? 'de' : 'en'; if (lang !== 'de') addCatalog(); }
export function currentLanguage() { return lang; }

const LEAD = /^([^A-Za-zÄÖÜäöüß0-9„“"(+–-]*)(.*?)([\s▾▸…:]*)$/s;
export function tr(text) {
  if (lang === 'de' || text == null) return text;
  const raw = String(text); const trimmed = raw.trim(); if (!trimmed) return raw;
  const pad = raw.slice(0, raw.indexOf(trimmed)), tail = raw.slice(raw.indexOf(trimmed) + trimmed.length);
  const hit = (s) => {
    if (EN[s] != null) return EN[s];
    for (const [re, rep] of EN_PATTERNS) if (re.test(s)) return s.replace(re, (...m) => rep.replace(/\$(\d)/g, (_, i) => tr(m[+i])));
    return null;
  };
  let out = hit(trimmed);
  if (out == null && trimmed.length > 2 && trimmed === trimmed.toUpperCase() && /[A-ZÄÖÜ]/.test(trimmed)) {
    if (!lowerMap) { lowerMap = {}; for (const k in EN) lowerMap[k.toUpperCase()] = EN[k]; }
    if (lowerMap[trimmed]) out = lowerMap[trimmed].toUpperCase();
  }
  if (out == null) {
    const m = trimmed.match(LEAD);
    if (m && m[2] && m[2] !== trimmed) { const h = hit(m[2]); if (h != null) out = m[1] + h + m[3]; }
  }
  return out == null ? raw : pad + out + tail;
}

// keep a rendered tree translated while React keeps changing it
export function translateTree(root) {
  if (!root || typeof MutationObserver === 'undefined') return () => {};
  const done = new WeakMap();
  const fixText = (n) => {
    const v = n.nodeValue; if (!v || !v.trim() || done.get(n) === v) return;
    const t = tr(v); done.set(n, t); if (t !== v) n.nodeValue = t;
  };
  const fixEl = (el) => { for (const a of ['title', 'placeholder', 'aria-label']) { const v = el.getAttribute && el.getAttribute(a); if (v) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } } };
  const walk = (n) => {
    if (n.nodeType === 3) return fixText(n);
    if (n.nodeType !== 1 || n.tagName === 'SCRIPT' || n.tagName === 'STYLE' || n.tagName === 'TEXTAREA' || n.isContentEditable) return;
    fixEl(n);
    for (let c = n.firstChild; c; c = c.nextSibling) walk(c);
  };
  if (lang === 'de') return () => {};
  walk(root);
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') fixText(m.target);
      else if (m.type === 'attributes') fixEl(m.target);
      else m.addedNodes.forEach(walk);
    }
  });
  mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label'] });
  return () => mo.disconnect();
}
