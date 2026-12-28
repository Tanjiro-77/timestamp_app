<div align="center">
  <img src="./assets/icon.png" alt="GridProof Icon" width="112" height="112" />
  <h1>GridProof</h1>
  <p><strong>Free, ad-free enterprise timestamp & field-inspection camera built with Expo and React Native.</strong></p>
  <p>Designed for high-voltage utility &amp; substation O&amp;M teams (including 765kV / 400kV / 220kV workflows), transmission line patrolling, PTW/LOTO safety documentation, and condition monitoring.</p>
</div>

---

## Features

### Camera & Capture
- **Photo & Video Capture** — Full-bleed viewfinder, `1×` / `2×` / `3×` / `5×` zoom presets, pinch-to-zoom, self-timer (`OFF` / `3S` / `5S` / `10S`), torch/flash mutual exclusion (prevents CameraX deadlock), front-camera screen flash, rule-of-thirds grid, and battery-saver mode.
- **Aspect Ratio & Sharpness Control** — Supports `4:3`, `16:9`, and `1:1` export ratios with orientation locking (`portrait` stays portrait, `landscape` stays landscape) and `high` (`1600px`) / `max` (`2200px`) / `ultra` (`2800px`) export presets.
- **Built-In QR / Barcode Asset Scanner** — Scans QR, Code128, Code39, EAN-13, and DataMatrix asset tags directly into the stamp.
- **Before / After Ghost Overlay** — Align repeat inspection photos over a previous capture live in the viewfinder (guide only, never burned into the saved photo).
- **Auto-Save & Permanent Storage** — Honors the **Auto-Save to Phone Gallery** toggle in Settings, writes to the device Gallery via `expo-media-library`, and keeps persistent URIs for the in-app gallery and custom logos.
- **Video Playback & Native File Sharing** — Built-in video playback in preview via `expo-video` and real `.jpg` / `.mp4` attachment sharing on Android & iOS via `expo-sharing`.

### Timestamp, Telemetry & Tamper Guard
- **61 Timestamp Formats** — Prefix/suffix editing, optional milliseconds, and optional HTTP `HEAD` `Date` network clock verification with clock-drift detection (`>2 min`).
- **Live GPS, Reverse Geocoding & Mock-GPS Warning** — Decimal or DMS coordinates, altitude (`m` / `ft`), speed (`km/h` / `mph` / `m/s`), accuracy, and automatic `MOCK GPS` alert badge when location spoofing is reported.
- **Compass Dial & Spirit Level** — Fused heading dial (`Location.watchHeadingAsync` with magnetometer fallback) and isolated accelerometer horizon level.
- **Live Weather** — Optional keyless [Open-Meteo](https://open-meteo.com/) ambient temperature and condition labels (`°C` / `°F`).
- **Live Mini-Map** — Optional keyless OpenStreetMap / OpenTopoMap / dark mono tiles centered on current GPS coordinates.
- **Real JPEG EXIF Injection** — Zero-dependency pure TypeScript EXIF APP1 injector ([`src/utils/exif.ts`](./src/utils/exif.ts)) re-embeds `GPSLatitude`, `GPSLongitude`, `GPSAltitude`, `DateTimeOriginal`, `ImageDescription`, `UserComment`, and `Software: GridProof` back into stamped JPEGs.
- **Deterministic Verification Code** — Compact `ID-XXXXXX` stamp hash for audit trail checks.

### POWERGRID & Industrial Customization
- **Full Stamp Studio (`SETTINGS`)** — Solid high-contrast opaque modal with live preview stage across 6 tabs: `LAYERS`, `TIME`, `DATA`, `STYLE`, `MARK`, and `OPTICS`.
- **11-Row Live Reordering** — Move stamp rows up/down (`header`, `project`, `asset`, `readings`, `datetime`, `divider`, `address`, `coords`, `meta`, `note`, `footer`).
- **Editable Field Text & Prefixes** — Override address, coordinates, footer text, `ASSET`/`BAY`/`TOWER` prefix, `EMP`/`ID` prefix, sequence prefix, and `PTW #`.
- **Substation Readings & Defect Tags** — Quick presets (`SF6`, `OTI/WTI`, `IR ΔT`, `LA mA`, `LOAD`, `EARTH Ω`), `CAT-I` / `CAT-II` / `CAT-III` / `OK` defect priority badges, and `BEFORE` / `AFTER` / `DEFECT` / `READING` phase tags.
- **Logos & Saved Profiles** — Optional corner emblem/wordmark/custom uploaded logo (stored persistently via `expo-file-system`), saved named profiles, and full show/hide toggles for viewfinder controls.
- **CSV Log Export** — Exports a UTF-8 BOM `.csv` file with sequence numbers, timestamps, addresses, coordinates, resolutions, sync status, and audit summaries via `expo-sharing`.

### UI, Privacy & Cost
- **Liquid Glass Dark Enterprise UI** — Custom queued modal alert box ([`src/components/AppAlert.tsx`](./src/components/AppAlert.tsx)), GPU-only spring animations ([`src/components/GlassPressable.tsx`](./src/components/GlassPressable.tsx)), and memoized overlay components (`MiniMapOverlay`, `CompassDial`).
- **100% Free & Local** — Zero ads, zero subscriptions, zero tracking, zero account required. Photos, settings, profiles, and gallery history stay on your device.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Expo `~58.1.5` |
| UI Runtime | React `19.3.0`, React Native `0.88.2` |
| Language | TypeScript `~6.0.3` |
| Camera & Media | `expo-camera`, `expo-media-library`, `expo-video`, `expo-image-picker`, `react-native-view-shot` |
| Sensors & Location | `expo-location`, `expo-sensors`, `expo-brightness` |
| Files & Sharing | `expo-file-system`, `expo-sharing`, `@react-native-async-storage/async-storage` |
| Utilities | `date-fns`, `@expo/vector-icons`, custom pure-TS EXIF writer |

---

## Getting Started

### Prerequisites
- Node.js (LTS recommended)
- **Expo Go** on Android or iOS (matching Expo SDK 58), or a simulator/emulator

### Install & Run
```bash
git clone https://github.com/Tanjiro-77/timestamp_app.git
cd timestamp_app
npm install
npx expo start
```

Scan the QR code with **Expo Go** on your phone.

### Type Check
```bash
npx tsc --noEmit
```

---

## Project Structure

```text
├── App.tsx                       # Root shell + custom AlertHost
├── app.json                      # Expo app config & permission plugins
├── assets/                       # App icon, splash, developer portrait & logos
└── src/
    ├── components/
    │   ├── CameraScreen.tsx      # Full-bleed camera, capture compositor, QR scanner
    │   ├── WatermarkOverlay.tsx  # Dynamic 11-row stamp renderer
    │   ├── SettingsSheet.tsx     # Solid 6-tab Stamp Studio settings modal
    │   ├── CapturePreviewModal.tsx # Photo preview, expo-video player & file sharing
    │   ├── GalleryModal.tsx      # Filterable in-app gallery & CSV file export
    │   ├── MiniMapOverlay.tsx    # Memoized OSM / OpenTopoMap mini-map
    │   ├── CompassDial.tsx       # Memoized rotating azimuth dial
    │   ├── SpiritLevel.tsx       # Isolated accelerometer horizon level
    │   ├── AppAlert.tsx          # Custom Liquid Glass queued alert modal
    │   ├── GlassPressable.tsx    # Native-driver spring pressable
    │   └── AboutModal.tsx        # Developer bio, architecture overview & feedback
    ├── hooks/                    # Clock, location, compass, level, weather & safe insets
    ├── theme/tokens.ts           # Design tokens & typography scale
    ├── types/watermark.ts        # Config types, defaults & presets
    └── utils/
        ├── exif.ts               # Pure-TS JPEG EXIF APP1 injector
        ├── formats.ts            # 61 timestamp & telemetry formatters + verify code
        ├── logos.ts              # Bundled emblem & wordmark imports
        └── storage.ts            # AsyncStorage persistence helpers
```

---

## Known Limitations (Expo Go)
- **Video watermark burn-in** is not included because burning overlays onto `.mp4` video requires native encoding (`ffmpeg` / MediaCodec) in a custom development build.
- **Coordinate-based tap-to-focus** is not exposed by `expo-camera` SDK 58 (the tap reticle is visual feedback while Android CameraX uses continuous autofocus).
- **Live mini-map tiles & weather** require an internet connection; there is no offline tile cache.
- **Cloud Sync / Google Drive backup** is intentionally not included — all data remains local on the device.

---

## Author

**Arnav Khari**
- GitHub: [@Tanjiro-77](https://github.com/Tanjiro-77)
- Email: [arnavkhari.77@gmail.com](mailto:arnavkhari.77@gmail.com)

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for details.
