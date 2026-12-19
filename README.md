# NVR Surveillance Card

A Home Assistant Lovelace card with a classic NVR layout: a column of live-refreshing thumbnails on the left and one large live view on the right. Click a thumbnail to switch the main view.

[![Open your Home Assistant instance and open this repository in the Marketplace.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=pugsley21&repository=nvr-surveillance-card&category=plugin)

![NVR Surveillance Card](screenshot.gif)

*Preview uses illustrated sample scenes, not real camera footage.*

## Features

- Large panel uses Home Assistant's native camera stream, so it's real live video, not refreshing snapshots
- Thumbnail column uses lightweight polled snapshots, so it adds no extra stream load
- Works with any `camera.*` entity: Frigate, ONVIF, Generic Camera, and others
- Full visual editor: pick cameras from a dropdown, reorder, rename, and adjust display options without touching YAML
- Optional overlays for camera name, clock and thumbnail labels (handy to turn off if your cameras already burn these in)
- Dark NVR-style theme

## Installation

### Marketplace (Home Assistant 2026.11 and later, recommended)

Click the button to open the card in your Home Assistant, then install it:

[![Open your Home Assistant instance and open this repository in the Marketplace.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=pugsley21&repository=nvr-surveillance-card&category=plugin)

Or add it by hand:

1. Go to **Settings > Marketplace**
2. Select **Add from link** and enter `https://github.com/pugsley21/nvr-surveillance-card`
3. Install **NVR Surveillance Card**
4. Hard refresh your browser (Ctrl+Shift+R)

The Marketplace adds the dashboard resource for you, so there's no need to add it manually.

### HACS (Home Assistant 2026.10 and earlier)

The button above also works with HACS. Or add it by hand:

1. In HACS, open the menu (top right) and choose **Custom repositories**
2. Add `https://github.com/pugsley21/nvr-surveillance-card` with type **Dashboard**
3. Search for **NVR Surveillance Card** in HACS and download it
4. Hard refresh your browser (Ctrl+Shift+R)

If you installed the card through HACS and later upgrade to 2026.11, it moves to the Marketplace automatically and keeps getting updates.

### Manual

1. Download `nvr-surveillance-card.js` from the latest release
2. Copy it to `/config/www/` on your Home Assistant instance
3. Go to **Settings > Dashboards > (menu) > Resources > Add Resource**
   - URL: `/local/nvr-surveillance-card.js`
   - Resource type: **JavaScript Module**
4. Hard refresh your browser (Ctrl+Shift+R)

When updating manually, add a version to the resource URL (e.g. `/local/nvr-surveillance-card.js?v=2`) so browsers and the mobile app pick up the new file.

## Usage

Edit your dashboard, add a card, and search for **NVR Surveillance Card**. It will pre-fill with your camera entities, and everything can be configured from the visual editor.

### YAML example

```yaml
type: custom:nvr-surveillance-card
thumb_width: 220
thumbnail_interval_ms: 1000
show_name: true
show_time: true
show_thumb_labels: true
height: auto
cameras:
  - entity: camera.driveway
    name: Driveway
  - entity: camera.front_door
    name: Front Door
  - entity: camera.backyard
```

### Full screen camera wall

For an NVR-style screen, put the card on its own dashboard view using the **Panel** layout, which shows a single card at full width, and set the card height to **Fill screen**.

[![Open your Home Assistant instance and show your dashboards.](https://my.home-assistant.io/badges/lovelace_dashboards.svg)](https://my.home-assistant.io/redirect/lovelace_dashboards/)

1. Edit your dashboard, then add a new view (the **+** next to your existing tabs)
2. Set **View type** to **Panel (single card)**
3. Add the NVR Surveillance Card to that view and set **Card height** to **Fill screen**

Or in YAML:

```yaml
views:
  - title: Cameras
    path: cameras
    icon: mdi:cctv
    type: panel
    cards:
      - type: custom:nvr-surveillance-card
        height: fill
        cameras:
          - entity: camera.driveway
          - entity: camera.front_door
```

Tip: on a wall-mounted tablet, open the view directly (e.g. `/lovelace/cameras`) and use the browser or Home Assistant app in full screen mode.

### Options

| Option | Type | Default | Description |
|---|---|---|---|
| `cameras` | list | required | Cameras to show, in order. The first one is selected by default |
| `cameras[].entity` | string | required | A `camera.*` entity |
| `cameras[].name` | string | entity name | Display name for overlays and thumbnail labels |
| `thumb_width` | number | `220` | Width of the thumbnail column in pixels |
| `thumbnail_interval_ms` | number | `1000` | How often thumbnails refresh, in milliseconds |
| `height` | string | `auto` | `auto` sizes the card to fit the thumbnails, `fill` fills the screen below the header, or use any CSS height such as `720px` or `80vh`. Thumbnails scroll if they don't fit |
| `show_name` | boolean | `true` | Show the camera name over the main view |
| `show_time` | boolean | `true` | Show a clock over the main view |
| `show_thumb_labels` | boolean | `true` | Show a name label on each thumbnail |

## Notes

- Thumbnails come from each camera's `entity_picture`. Lowering the refresh interval looks smoother but uses more bandwidth. The main live view isn't affected by this setting.
- Live view quality depends on what your camera integration provides to Home Assistant. With Frigate, that's whatever stream go2rtc serves for the camera.

## License

MIT
