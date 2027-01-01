# GHOST — Project Context

## Overview
- **Product:** GHOST — precision location simulation and coordinate testing PWA (iPhone Safari + desktop).
- **Stack:** React 19, TypeScript (strict), Vite 7, Tailwind CSS v4, MapLibre GL JS 5, `vite-plugin-pwa`, IndexedDB + localStorage boot prefs.
- **Zero paid APIs:** CARTO Positron / Dark Matter GL vector styles with OpenStreetMap raster fallback; Photon + Nominatim geocoding; `routing.openstreetmap.de` / OSRM with local Haversine fallback.
- **Honesty contract:** Web app simulates in-app coordinates only; never claims to override iOS system GPS or external apps (Find My / Life360). Device GPS is strictly opt-in comparison. GPX export enables legitimate native testing (e.g., Xcode Simulator).

## Design System
- **Themes:** Dark (`#0B0C0E` bg, `#121417` surface, `#181B20` elevated) default + Light (`#F6F6F3` bg, `#FFFFFF` surface, `#EEEDE8` elevated) + System.
- **Accent:** Signal Amber (`#E8A838` dark / `#B96F04` light) reserved exclusively for simulated state, active route, and primary simulation affordances.
- **Type:** Variable Inter (UI) + Variable JetBrains Mono (coordinates, timers, distances, speeds — tabular numerals).
- **Logo:** Minimal geometric broken concentric aperture with offset horizon tick (`public/favicon.svg`, `src/components/GhostLogo.tsx`, supersampled PNG icons via `scripts/generate_icons.py`).

## Status
- [x] Phase 1: Environment inspected (`Node v24.18.0`, `npm 11.16.0`, `Git 2.56.1`, `Python 3.13`, `26.8 GB` free).
- [x] Phase 2: Complete app built — Overview, Map, Routes, Saved, Settings, simulation engine, GPX/JSON export, PWA icons & service worker.
- [x] Phase 3: Typecheck + production build + browser QA (`1280×800` & `390×844`) — 0 console errors, 0 failed requests.
- [x] Phase 4: Visual design audit & targeted fixes verified (solid opaque headers/mobile tab bar, stale route camera fix, toast positioning, tablet widths, mobile button wrapping, reverse-geocode history update).
- [~] Phase 5: Cloudflare Pages config ready (`wrangler.toml`, `public/_headers`, `public/_redirects`); live deploy awaits user Cloudflare authentication.

## Key Commands
- Dev: `npm run dev`
- Typecheck: `npm run typecheck`
- Build: `npm run build`
- Preview: `npm run preview`
- Deploy (Cloudflare Pages): `npx wrangler login` then `npx wrangler pages deploy dist --project-name ghost-location`

## Decisions & Notes
- `maplibre-gl` split into separate vendor chunk.
- Only one WebGL `MapCanvas` mounts at a time (`useGhost` view switching + media query check in `RoutesView`).
- `vite-plugin-pwa` caches app shell + variable fonts offline; caches map styles/tiles opportunistically.
- `public/_headers` sets CSP, `Permissions-Policy: geolocation=(self)`, `X-Frame-Options: DENY`, and cache rules.
- `MapCanvas` initializes `lastCameraIdRef` to `cameraRequest?.id ?? 0` so switching views never replays stale route bounds.
