export const groups = { living: 'Wohnbereich', sleep: 'Schlafbereich', children: 'Kinderbereich' };
const valid = state => state && !['unknown', 'unavailable'].includes(state.state);
const stop = reason => ({reason});

// Heating Captain publishes a schedule per thermostat. Never infer a group from
// a translated room name, and never fall back to Shutter Captain's "all".
export function advise(states, room, devices, group) {
  const plans = Object.entries(states).filter(([id, s]) =>
    id.startsWith('sensor.heating_captain_') && s.attributes?.climate_entity &&
    (devices.includes(s.attributes.climate_entity) || (room.area && s.attributes.area_id === room.area)));
  if (!plans.length) return stop('Kein Heating-Captain-Zeitplan für diesen Raum.');
  const readings = [];
  for (const [,plan] of plans) {
    const attr = plan.attributes;
    const thermostat = states[attr.climate_entity];
    if (!valid(plan) || !valid(thermostat) || attr.unit_of_measurement !== '°C' ||
        (thermostat.attributes.temperature_unit || '°C') !== '°C') return stop('Temperaturdaten fehlen oder sind nicht in °C.');
    const {current_temperature: actual, temperature: target, hvac_action: activity} = thermostat.attributes;
    const scheduled = parseFloat(plan.state);
    if (![actual, target, scheduled].every(Number.isFinite)) return stop('Ist- oder Solltemperatur fehlt.');
    if (attr.mode !== 'auto' || !['auto','heat'].includes(thermostat.state) ||
        Math.abs(target - scheduled) > 0.1) return stop('Heizplan pausiert oder Sollwert manuell geändert.');
    readings.push({actual, scheduled, activity});
  }
  const info = readings.map(r => r.actual + ' °C · Soll ' + r.scheduled + ' °C').join(' / ');
  const hold = reason => ({reason, info});
  if (states['switch.heating_captain_automatik']?.state !== 'on') return hold('Heizautomatik nicht aktiv.');
  const hub = states['sensor.shutter_captain_status'];
  const a = hub?.attributes;
  if (!valid(hub) || a?.shutter_captain !== 'hub' || a.master !== true || a.vacation !== false ||
      a.emergency !== false || a.frost_locked !== false || !Array.isArray(a.alarms) || a.alarms.length)
    return hold('Rollladenautomatik, Urlaub, Alarm oder Frostschutz prüfen.');
  if (!Number.isFinite(a.sun_elevation) || a.sun_elevation < 10 || !['sunny','partlycloudy'].includes(a.weather))
    return hold('Sonne zu tief oder Wetter nicht ausreichend sonnig.');
  const hot = readings.every(r => r.actual >= Math.max(24, r.scheduled + 1.5) && r.activity !== 'heating');
  const cold = readings.every(r => r.actual <= r.scheduled - 0.5);
  if (!hot && !cold) return hold('Keine gemeinsame Anforderung der Thermostate.');
  const action = hot ? 'sun_protect' : 'open';
  const reason = hot ? 'Überwärmung begrenzen' : 'Sonnenwärme nutzen';
  if (!Object.hasOwn(groups, group)) return hold(reason + ' · Gruppe wählen.');
  if (a.areas?.[group]?.auto !== true) return hold('Gruppenautomatik aus oder unbekannt.');
  return {info, action, reason, group, label: hot ? 'Sonnenschutz' : 'Öffnen'};
}
