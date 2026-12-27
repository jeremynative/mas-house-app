# Recorded audio for the Listen button

`scripts.json` holds, for every artwork, the exact words the Listen button reads: title, artist, year, material, then the story as written on mashouse.studio. Nothing is added or reworded.

The recordings live on the `audio` branch of this repository as `<id>.mp3` (the `id` in scripts.json), with an `index.json` listing the ids that exist: `{"ids":["45234", ...]}`. The app plays a recording when its id is listed and falls back to the phone's own voice when it is not.

Rebuild scripts.json after the catalog changes: `node scripts/build-audio-scripts.mjs`.
