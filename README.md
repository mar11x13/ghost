# GHOST

Precision location simulation and coordinate testing workspace built as a Progressive Web App (PWA) for iPhone Safari and desktop.

> **Platform scope:** GHOST runs strictly as an in-app simulation sandbox. No web application or PWA can override iOS system GPS or modify external apps such as Find My or Life360. For legitimate native iOS location testing, export any saved pin or route as a `.gpx` file and load it in Xcode Simulator.

## Features

- **Overview:** Active target status, coordinates (DD/DMS), live session timer, quick simulation controls, opt-in device GPS comparison, saved shortcuts, and session history.
- **Map:** Full-bleed MapLibre GL JS canvas using free OpenStreetMap-compatible vector tiles (CARTO Dark Matter / Positron) with automatic OSM raster fallback, address search (Photon + Nominatim), instant coordinate jump, tap-to-place, and draggable pins.
- **Routes:** Multi-stop route builder with stop reordering, walking/cycling/driving road routing (`routing.openstreetmap.de` / OSRM with direct Haversine fallback), distance and ETA preview, live playback slider, bearing indicator, speed presets (`0.5×`–`20×`), auto-timeout, loop, and signal jitter toggle.
- **Saved:** Editable bookmarks (`Home`, `Work`, `School`, `Library`, and custom locations) with filtering, search, quick simulate, and GPX export.
- **Settings:** Dark/Light/System themes, map styles, units, coordinate privacy masking, local IndexedDB storage with JSON export/import, and offline app-shell caching.

## Local Development

```bash
npm install
npm run dev
```

Build and typecheck:

```bash
npm run typecheck
npm run build
npm run preview
```

## Deploy Free with GitHub Pages

A GitHub Actions workflow is included at `.github/workflows/deploy.yml`.

1. Push the project to the GitHub repository named `ghost` on the `main` branch.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Open the **Actions** tab and monitor **Deploy GHOST to GitHub Pages**. It also supports manual runs via **Run workflow**.
5. For the repository `mar11x13/ghost`, the expected site URL is `https://mar11x13.github.io/ghost/` once deployment succeeds.

The workflow builds with `VITE_BASE=/ghost/`, which is required for a GitHub Pages project site. The normal local build uses `/` as its base, so it also works on a root-domain host such as Cloudflare Pages.

## Deploy Free with Cloudflare Pages

1. In the Cloudflare Dashboard, go to **Workers & Pages → Create → Pages → Connect to Git**.
2. Select this repository (`ghost`).
3. Configure:
   - **Framework preset:** Vite
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Deploy. Security headers and SPA routing are preconfigured in `public/_headers` and `public/_redirects`.

Or deploy directly via Wrangler:

```bash
npx wrangler login
npx wrangler pages deploy dist --project-name ghost-location
```

## Install on iPhone

1. Open your deployed HTTPS URL in **Safari**.
2. Tap **Share → Add to Home Screen**.
3. Confirm **GHOST** to install it as a standalone app with offline shell support.

## Data Attribution

Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors · Vector tiles by [CARTO](https://carto.com/).
