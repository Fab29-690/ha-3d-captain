# Captain Connect

[Deutsch](CAPTAIN-CONNECT.de.md) · [Back to 3D Captain](../README.md)

Captain Connect links 3D Captain, Light Captain, Shutter Captain and Heating Captain inside Home Assistant. There is no extra server, no broker and no cloud. Every plugin also works alone.

## Set up

1. Install at least two Captains.
2. In the editor of 3D Captain, assign every room its Home Assistant area. Each area may be used only once.
3. Open menu → **Captain Connect**. The top shows which Captains are connected.
4. **Share** rooms one by one. "Share including geometry and device positions" adds room height, window orientation and where devices stand.
5. Switch on sharing in the other Captains too.

Only administrators see and change what is shared. You can revoke it at any time, and it never allows control.

## What is exchanged

| From | Data |
|---|---|
| 3D Captain, normal sharing | Floor area, temperature of the chosen sensor, window area, room of the sensor and shutters |
| 3D Captain, with geometry | Also room height, window orientation, window contact, room of placed devices |
| Heating Captain | For example temperature, target and heating demand |
| Light Captain | For example light state, brightness, presence and measured light level |
| Shutter Captain | For example position and the next planned movement |

User names and complete device states are not passed on. In the plan you show the values as layers under menu → **Building twin**.

## House mode

The house mode is at the top centre. You choose between Home, Away, Holiday at home, Travelling, Guests, Home office and your own modes. All users may choose, administrators edit.

- 3D Captain passes the choice on only if sharing it is switched on. It changes nothing by itself.
- Each Captain decides whether it follows, and which of its own modes belongs to which house mode.
- A Captain follows only if its mode still matched the previous choice. Otherwise 3D Captain shows the difference and lets you adopt the new mode or leave it.
- For automations the house mode is available as a select entity.
- For Travelling you can enter the return. 3D Captain passes it on as `until`, and at that time the house goes back to Home by itself. Heating Captain answers with `start`, when it expects to begin heating. Older Captains ignore both fields.

## Differences

Captain Connect compares what several plugins have stored: room and floor, window orientation, assigned thermostat, window contact, room temperature, vacation and house mode.

If they differ, you get a notice with both values. For contradictions that matter to an automation, only the joint automation for that device pauses. Align the value in one plugin or choose **This is intended**.

## For developers

An integration takes part when its loaded config entry offers `entry.runtime_data.captain_connect`. The adapter runs in the event loop and must not block it.

| Method | Result |
|---|---|
| `get_manifest()` | `plugin_id`, `plugin_version`, `connect_version`, `status`, `capabilities` |
| `get_snapshot(area_id=None)` | Shared rooms in format 3.0 |
| `get_snapshot_v31(area_id=None)` | Shared rooms in format 3.1, optionally with `house` |

- `rooms` holds a list of values per capability for each area, for example `room.temperature`. Every value names its unit, kind, quality, time of measurement in UTC and source. Missing values are `null`.
- Rooms and devices are matched by their Home Assistant ids, never by name.
- A snapshot may be five minutes old at most. Partners have three seconds to answer.
- A change is followed by the event `captain_connect_updated` with `source`, `area_ids` and `changed_capabilities`, without readings. A new house mode is announced by `captain_house_mode`.
- No control may be derived from an event. Connect is a channel for reading.
- An error in one partner does not affect the others.

Format 3.0 is described by the [JSON schema](../contracts/3.0/connect.schema.json) with [examples](../contracts/3.0/fixture.json). Format 3.1 is in [`captain_contract.py`](../custom_components/fab3d/captain_contract.py). That file, `captain_exchange.py` and `captain-deviations.js` are the same in all Captains.
