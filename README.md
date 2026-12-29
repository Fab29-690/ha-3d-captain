# 3D Captain

**Your home as a live 3D floor plan in Home Assistant.** Draw your rooms, place your devices, and see and control lights, climate, shutters, media and cameras right in the house.

[Deutsch](README.de.md) · [Captain Connect](docs/CAPTAIN-CONNECT.md) · [Changes](CHANGELOG.md)

![The example house in the Living studio view](docs/images/day-en.png)

All pictures show an invented example house.

## Video

A two-minute tour with sound and captions, including Captain Connect. The voice is computer generated. No video here, for example in HACS? [It plays on GitHub](https://github.com/Fab29-690/ha-3d-captain#video).

https://github.com/user-attachments/assets/27794eb5-e040-4ad2-9bda-7590927fd7c8

## What it does

- **Three views.** *Living studio* is a bright 3D view, *Evening mode* a dark one with warm light, *Room plan* a fixed top view with a room list. *Automatic* follows the sun.
- **Control.** Tap a room for its lights, heating, shutters, media and scenes. The bar at the bottom lists the same by device type.
- **Editor.** Draw rooms, doors, windows, storeys and roofs, or create them from your Home Assistant areas. The library holds several hundred pieces of furniture, lamps, cars and garages. You can also import plans, for example from Sweet Home 3D.
- **Household.** Bins with their pickup date, mail in the mailbox, washing machine and dryer with remaining time.
- **Overview.** Clock, calendar, weather, status chips, favourites and cameras.
- **Every screen.** Sidebar panel, dashboard card, phone and wall tablet, in German and English.
- **Rights.** Only administrators edit and set up. Everybody else views and operates.

| Evening mode | Room plan |
|---|---|
| ![Evening mode](docs/images/night-en.png) | ![Room plan](docs/images/plan-en.png) |
| **A room** | **Editor** |
| ![A room with its lights](docs/images/room-en.png) | ![The editor](docs/images/editor-en.png) |

## Captain Connect

Captain Connect is the interface between the Captain plugins. 3D Captain knows your rooms, windows and where devices stand. [Light Captain](https://github.com/Fab29-690/ha-light-captain), [Shutter Captain](https://github.com/Fab29-690/ha-shutter-captain) and [Heating Captain](https://github.com/Fab29-690/heating-captain) know what light, shutters and heating are doing. Captain Connect brings both together.

![Captain Connect shows a difference between two plugins](docs/images/connect-en.png)

- **One house mode for all.** Choose Home, Away, Guests or Travelling once. Each Captain follows if you switched that on there. If somebody changed a Captain by hand, 3D Captain asks first. For Travelling you enter when you come back, and the heating starts in time.
- **Shared data.** 3D Captain provides floor area, window area and window orientation. The others provide temperature, heating demand, light and shutter positions, which appear in the plan.
- **It spots contradictions.** If a window faces west in one plugin and south in another, you get a notice. Only the joint automation for that device pauses. No plugin overwrites another.
- **You decide.** Sharing is off at first and granted room by room. Everything stays inside your Home Assistant, without an extra server or cloud.

Every Captain also works alone. More in the [description of Captain Connect](docs/CAPTAIN-CONNECT.md), including the part for developers.

![One house mode for all Captains](docs/images/house-mode-en.png)

## Installation

You need Home Assistant 2024.4 or newer.

**With HACS**

1. HACS → three dots → *Custom repositories*. Enter `https://github.com/Fab29-690/ha-3d-captain` and choose *Integration*.
2. Open *3D Captain*, download it and restart Home Assistant.
3. *Settings → Devices & services → Add integration → 3D Captain*.

**By hand**

Copy `custom_components/fab3d` into the `custom_components` folder of your configuration, restart Home Assistant and continue with step 3.

Everything the 3D view needs comes with the integration, three.js included. It loads nothing from the internet. After an update, open 3D Captain pages show a notice with a button that loads the new version.

## First steps

1. Open **3D Captain** in the sidebar, then menu → **Editor**.
2. Create storeys and rooms from Home Assistant, or draw them yourself.
3. Assign the matching Home Assistant area to every room. Its devices then appear in the room.
4. Place doors, windows, lamps and furniture, and link them to entities.
5. Go back to **3D** and choose your view at the top right.

## Dashboard card

*Add card* → **3D Captain** opens a visual editor. In YAML:

```yaml
type: custom:fab3d-card
floor: floor_eg     # start on this storey
room: room_ab12     # or open this room
height: 420
header: true        # storey and room chips
kiosk: false        # for wall tablets
```

## Services

| Service | Effect |
|---|---|
| `fab3d.show` | Show a storey, room, device or camera, on all screens or one |
| `fab3d.set_style` | Change the style |
| `fab3d.announce` | Show and speak a message on the screens |
| `fab3d.ask` | Send a request in words, for administrators and automations only |
| `fab3d.reload_screens` | Reload the screens |

## Development

The sources of the panel are in `src`. `npm install` and `npm run build` create everything in `custom_components/fab3d/frontend` from them: `fab3d.js`, `version.json` and the copy of three.js in `vendor`.

```
npm install
npx playwright install chromium
npm run build
npm run test:unit
npm run test:python      # needs Python 3
npm run pictures         # the pictures above
```

## Licence

[MIT](LICENSE). 3D Captain is modelled on [NeonPlan 3D](https://github.com/Mastershort/neonplan3d) by Mastershort, see the [third-party notices](THIRD_PARTY_NOTICES.md).
