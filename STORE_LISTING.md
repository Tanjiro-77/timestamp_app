# Store Listing Kit — GridProof (Google Play & PhonePe Indus Appstore)

## App Identity
- **App Name:** GridProof
- **Package Name:** `com.arnavkhari.gridproof`
- **Version:** `1.0.0`
- **Category:** Photography (or Productivity / Tools)
- **Price:** Free (No Ads, No In-App Purchases)
- **Support Email:** `arnavkhari.77@gmail.com`

## Short Description (79 chars — max 80)
Free ad-free GPS timestamp & field-inspection camera with EXIF, logs & QR scan.

## Full Description
GridProof is a fast, 100% free, ad-free enterprise timestamp and field-inspection camera built for engineers, field teams, substation O&M, line patrolling, audits, and everyday proof-of-work photography.

### Key Features
- **Live Timestamp & GPS Watermark:** 61 timestamp formats, coordinates (Decimal/DMS), reverse-geocoded address, altitude, speed, accuracy, compass dial, spirit level, and optional Open-Meteo weather.
- **Real EXIF Metadata:** Embeds GPS latitude/longitude/altitude, capture date/time, and audit descriptions directly into saved JPEG photos.
- **Quick Fields (`⋮`) Right on the Stamp Box:** Edit location overrides, asset/bay/tower IDs, PTW numbers, substation readings (`SF6`, `OTI/WTI`, `IR ΔT`, `LA mA`, `LOAD`, `EARTH Ω`), defect priority (`CAT-I/II/III`, `OK`), notes, and custom logos without digging through menus.
- **Photo & Video + QR Scanner:** Capture photos and 1080p videos, scan asset QR/barcodes directly into the stamp, align Before/After shots with Ghost overlay, and play videos in-app.
- **CSV Inspection Logs & Sharing:** Export UTF-8 `.csv` logs and share photos/videos directly from the in-app gallery.
- **Tamper Awareness:** Optional network clock verification, clock-drift warning, Mock-GPS alert badge, and `ID-XXXXXX` verify hash.
- **100% Private & Local:** No ads, no subscriptions, no trackers, no login required. Everything stays on your device.

## Release Notes (v1.0.0)
- Initial release of GridProof.
- Live customizable timestamp & GPS camera with 11-row reordering and custom logo support.
- Built-in QR/barcode asset scanner, video playback, real JPEG EXIF embedding, CSV log export, and 3-dot Quick Fields editor.

## Data Safety Answers (Play Console / Indus)
- **Does the app collect or share user data?** No (no developer backend/analytics/ads).
- **Optional external calls:** OpenStreetMap/OpenTopoMap (map tiles), Open-Meteo (weather), HTTP `HEAD` Date check (network clock).
- **Ads:** No.
- **In-app purchases:** No.

## Build Commands
- **Google Play Store (`.aab`):**
  ```powershell
  npx eas-cli@latest build -p android --profile production
  ```
- **PhonePe Indus Appstore (`.apk`):**
  ```powershell
  npx eas-cli@latest build -p android --profile production-apk
  ```
