# atlas

A minimalist, pure-white spinning 3D Earth travel tracker. Zoom seamlessly from orbit down into towns and streets, drop pinmarks for places you've traveled with attached photos, dates, times, and notes, and watch a great-circle connecting line trace your journey across the globe.

Live at: **https://landrcy.github.io/atlas/**

## Features
- **Spinning 3D Earth on a Clean White Canvas**: Built with MapLibre GL JS v5 native globe projection — gently auto-rotates at globe scale and pauses smoothly the moment you drag, zoom, or search.
- **Zoom Into Real Towns & Streets**: Switch effortlessly between **Earth** (photorealistic satellite imagery with progressive town/road labels as you zoom in) and **Map** (minimalist OpenFreeMap vector cartography on the 3D globe), plus live town/city/country search.
- **Pinmarks with Photos, Dates, Times & Notes**: Click **Drop Pin** (or right-click anywhere on Earth) to auto-detect the town name via reverse geocoding, attach multiple photos (compressed & stored locally in IndexedDB with a full-screen lightbox), set exact date & time, pick a pin ink color, and write a travel blurb.
- **Connected Great-Circle Journey Line & Replay**: Pins sort chronologically and connect automatically via smooth antimeridian-safe great-circle arcs, calculating leg-by-leg and total distance (`mi` / `km`) with an animated **Trace** flight along your route.
- **Private & Portable**: Stored locally per browser with 1-click `.json` export/import backups (including photos).

## Running Locally
Serve the directory over HTTP (`python3 -m http.server 8000`) and open `index.html`.
- Automated verification: `python3 tests/verify.py`
