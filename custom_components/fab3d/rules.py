"""Captain coordination. Pure rules, no Home Assistant dependencies."""
from datetime import datetime
from math import isfinite

GROUPS = ("living", "sleep", "children")


def number(value):
    return type(value) in (float, int) and isfinite(value)


def validate(rule):
    if not isinstance(rule, dict) or set(rule) != {
        "mode", "plans", "covers", "contacts", "azimuth", "hot", "cold", "season"
    }:
        raise ValueError("Ungültige Regel")
    if rule["mode"] not in ("off", "test", "live") or rule["season"] not in ("both", "shade", "heat"):
        raise ValueError("Ungültiger Betriebsmodus")
    for key, lo, hi in (("azimuth", 0, 360), ("hot", 20, 32), ("cold", 0.5, 4)):
        if not number(rule[key]) or not lo <= rule[key] <= hi:
            raise ValueError("Grenzwert prüfen")
    for key, prefix in (("plans", "sensor.heating_captain_"), ("covers", "cover."), ("contacts", "binary_sensor.")):
        ids = rule[key]
        if not isinstance(ids, list) or len(ids) > 100 or any(
            not isinstance(i, str) or not i.startswith(prefix) for i in ids
        ):
            raise ValueError("Geräteauswahl prüfen")
        if rule["mode"] != "off" and not ids and key != "contacts":
            raise ValueError("Heizplan und Rollläden auswählen")


def decide(get, group, rule, now):
    """Return a scoped command or an explanation. Unknown inputs block motion."""
    def read(key):
        s = get(key)
        if s is None or s.state in ("unavailable", "unknown") or s.attributes.get("restored"):
            raise ValueError(key)
        return s

    if group not in GROUPS or rule["mode"] == "off":
        return None, "Aus"
    hub = read("sensor.shutter_captain_status")
    a = hub.attributes
    area = a.get("areas", {}).get(group, {})
    age = now - getattr(hub, "last_reported", hub.last_updated).timestamp()
    if not 0 <= age < 900 or a.get("shutter_captain") != "hub":
        return None, "Status veraltet oder unbekannt"
    if (a.get("master") is not True or area.get("auto") is not True or
            a.get("vacation") is not False or a.get("emergency") is not False or
            a.get("frost_locked") is not False or a.get("alarms") != []):
        return None, "Automatik aus, Schutzmeldung oder Urlaub"
    if read("switch.heating_captain_automatik").state != "on":
        return None, "Heizautomatik aus"
    # Shutter Captain publishes the next opening and closing times.
    closing = datetime.fromisoformat(area["close"])
    opening = datetime.fromisoformat(area["open"])
    if not closing.tzinfo or not opening.tzinfo or not now + 1800 < closing.timestamp() < opening.timestamp():
        return None, "Außerhalb der Öffnungszeit oder baldige Schließung"
    az, el = a.get("sun_azimuth"), a.get("sun_elevation")
    if (not number(az) or not number(el) or not 10 <= el <= 90 or
            abs((az - rule["azimuth"] + 180) % 360 - 180) > 65 or
            a.get("weather") not in ("sunny", "partlycloudy")):
        return None, "Kein passender Sonnenstand oder Wetter"
    if any(read(i).state != "off" for i in rule["contacts"]):
        return None, "Fenster oder Tür offen"
    hot = cold = True
    values = []
    for key in rule["plans"]:
        plan = read(key)
        p = plan.attributes
        if not p["climate_entity"].startswith("climate.") or p.get("unit_of_measurement") != "°C":
            return None, "Heizplan prüfen"
        unit = read(p["climate_entity"])
        u = unit.attributes
        actual, target, scheduled = u.get("current_temperature"), u.get("temperature"), float(plan.state)
        if (p.get("mode") != "auto" or unit.state not in ("auto", "heat") or
                u.get("temperature_unit", "°C") != "°C" or not all(map(number, (actual, target, scheduled))) or
                abs(target - scheduled) > 0.1 or not 5 <= actual <= 45 or not 5 <= target <= 35):
            return None, "Handbetrieb oder abweichender Heizwert"
        values.append(f"{actual:g}/{target:g} °C")
        hot &= actual >= max(rule["hot"], target + 1.5) and u.get("hvac_action") != "heating"
        cold &= actual <= target - rule["cold"]
    detail = ", ".join(values)
    shade = hot and rule["season"] != "heat"
    warm = cold and rule["season"] != "shade"
    if not values or not (shade or warm):
        return None, "Kein gemeinsamer Bedarf · " + detail
    positions = []
    for key in rule["covers"]:
        cover = read(key)
        pos = cover.attributes.get("current_position")
        if (cover.state != "open" or cover.attributes.get("device_class") != "shutter"
                or not number(pos) or not 0 < pos <= 100):
            return None, "Rollladen geschlossen, bewegt sich oder Status unklar"
        positions.append(pos)
    if not positions or (shade and min(positions) < 100) or (warm and min(positions) == 100):
        return None, "Position beibehalten"
    return ("sun_protect", "Sonnenschutz · " + detail) if shade else ("open", "Sonnenwärme · " + detail)


class Gate:
    """Require five stable minutes. Latch a decision until conditions change."""
    def __init__(self):
        self.pending = None
        self.since = self.until = 0
        self.sent = None

    def pause(self, now):
        self.until = now + 1800
        self.pending = None

    def step(self, action, reason, now):
        if now < self.until:
            return None, f"Fahrpause · {int((self.until-now)/60)+1} min"
        if not action:
            self.pending = self.sent = None
            return None, reason
        if action == self.sent:
            return None, "Bereits geprüft · " + reason
        if action != self.pending:
            self.pending, self.since = action, now
        if now - self.since < 300:
            return None, "Bedarf prüfen · " + reason
        self.sent = action
        self.pause(now)
        return action, reason
