# Ma's House app

One codebase for iPhone, Android and the desktop website (Expo / React Native).

## What is in it

| Area | Where | Status |
|---|---|---|
| Art search and number lookup (same inventory numbers as Airtable) | `src/app/(tabs)/index.tsx` | Works. Catalog comes from the public mashouse.studio store feed (185 artworks today). |
| Artwork page with story, details, Listen (read aloud), Buy | `src/app/artwork/[id].tsx` | Works. Checkout opens the product page on mashouse.studio. |
| Camera scan to identify an artwork | `src/app/(tabs)/scan.tsx` + `server/station.js` | Works against the station; not yet tried on real walls. |
| Admin: add a scanned work to Airtable | `src/app/admin/add.tsx` | Built. Needs `AIRTABLE_TOKEN` in `server/.env`; not yet run against Airtable. |
| Admin: print a label, any size, any printer on the house PC | `src/app/admin/print.tsx` + `server/print-label.ps1` | Preview tested. No label has been physically printed yet. |
| Artists, shows and events, news | `src/app/(tabs)/artists.tsx` | Works, live from mashouse.studio. |
| Chat channels, studio visits and archive | `src/app/(tabs)/community.tsx`, `src/app/chat/[id].tsx` | Preview works on one device. Shared, live version is written (`src/lib/store.ts`) and switches on when the Supabase project exists; not yet run against one. |
| Sign-in and roles, alumni page editing, show/news submissions, admin review and repost | `src/app/login.tsx`, `artist/[slug].tsx`, `submit.tsx`, `admin/review.tsx`, `admin/people.tsx` | Same: preview works; hosted sign-in is an emailed code, and admins set who is alumni or admin under Account > People and roles. |
| Shop | `src/app/(tabs)/shop.tsx` | Works. |

"Preview" means the data stays on the device. The app switches to shared, hosted data by itself when
`.env.local` holds the Supabase project's two public settings:

    EXPO_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>

The Supabase project exists: "Ma's House App" (ref `ahuxkeddkddjwmdsvylw`, free plan, organization Ma's House & BIPOC Art Studio, Inc.).
`supabase/schema.sql` has been run in it, and its Site URL and redirect list point at `http://localhost:8081` for now.

Sign-in email today is Supabase's built-in sender with its fixed template: a sign-in link only, so it works in a web browser
but not inside the phone app. Phones need the 6-digit code, which needs a custom SMTP sender (Auth > Emails > SMTP Settings),
then `{{ .Token }}` added to the "Magic link or OTP" template. When the web version gets a real address, add it to Auth > URL Configuration.

## Run it

    npm run station     # on the house PC: recognition, Airtable, printing (prints its address and admin key)
    npm run web         # desktop browser
    npm start           # then scan the QR code with the Expo Go app on a phone on the same Wi-Fi

In the app: Account, then enter the station address. Admins also enter the station key.

`npm run catalog` refreshes the catalog snapshot bundled with the app.

## The station (`server/`)

Runs on the PC at the house. The image model (DINOv2 small) runs locally, so photos never leave the house.
Settings go in `server/.env`:

    AIRTABLE_TOKEN=...   # optional: a token for base "Ma's House Stuff" with data.records read + write.
                         # Adds works that are not in the store to lookup and scanning, and turns on "Add to Airtable".
    PORT=8790

`node test-station.js` (in `server/`) checks a running station end to end.

## Not done yet

- A custom email sender for sign-in codes (needed for phone sign-in and for more than a few sign-ups an hour).
- App Store / Google Play builds (`eas build`), which need Apple and Google developer accounts.
- Recorded audio per artwork (Airtable has no audio field yet; Listen reads the story aloud).
- Putting the web version on mashouse.studio.

## Releases

- **Android beta (APK + Obtainium):** every push to `main` on github.com/jeremynative/mas-house-app runs
  `.github/workflows/build-apk.yml`, which builds a signed APK and publishes it as a release tagged `apk-N`
  with the file `mas-house-latest.apk`. In Obtainium, add the app by that repository address.
  Every app change adds a plain line at the top of `WHATS_NEW.md` with an indented `Test:` line under it; that entry becomes the release note.
  The signing key lives in the repository's secrets, with a backup on the house PC in `C:\Users\JD\.mas-house-signing`.
  Every update must be signed with that same key, so keep the backup.
- **Phone sign-in:** the emailed link opens the installed app (`mashouse://login`), which signs you in.
- **iOS (App Store / TestFlight):** not set up. Needs an Apple Developer account and an Expo account (`eas build -p ios`, `eas submit`).
- **Google Play:** not set up; optional.
- **Web (mashouse.studio):** not set up. `npx expo export -p web` makes the site files in `dist/`.

## Status, 2026-12-27 (handoff)

Live pieces outside this repository:
- **Supabase** project "Ma's House App": tables in `supabase/schema.sql` (run by hand in the SQL editor; the file is the record). Added today: `app_settings`, `on_view`, `messages.as_house`, `artist_pages.statement`.
- **Station** runs on the house PC (`node server/station.js`, port 8790) and is reachable from the internet through Tailscale Funnel at `https://desktop-fq0r894.tail879e61.ts.net` (turn off: `tailscale funnel --https=443 off`). That address is the `station_url` row in `app_settings`, which every app reads. The station is started by hand; it does not start with Windows yet.
- **Recorded audio** for Listen: `audio` branch (`<id>.mp3` + `index.json`), words in `audio/scripts.json`. The recordings are made on the Mac mini with the Qwen3-TTS narration tool in Jeremy's voice; requested 2026-12-27, none published yet.
- **On view**: an admin marks artworks from the artwork page; nothing is marked yet. Airtable's own "On View" value is not read.

Open: iOS build, email sender for sign-in codes, Airtable token for the station (Add to Airtable), web version on mashouse.studio, merging duplicate artists that have two site pages.

### Scan update, 2026-12-27 (later)
- Scan screen has a framing guide; the camera photo is cropped to the frame before it is sent. Light button turns on the flashlight.
- Station also tries the middle of a visitor photo (`fingerprints(buf, { query: true })`).
- `cd server && node bench-scan.js 60` measures recognition on simulated hard photos (station must be running). Result on this date: 59/60 right with the frame, 44/60 without.
- Known limit: works from one series by one artist can be mistaken for each other, and an artwork with no record can be reported as its nearest sibling.
- Fixed: apps were not reading the shared station address (swapped query results in `store.ts` load), so Scan said "not switched on" unless an address was typed on the device. Releases apk-2 and apk-3 had this bug.
- Not done: station does not start with Windows; no Airtable token (only store-listed works are scannable); not tried with a real camera at the house.

### Artwork status
`data/status.json` is a snapshot of the Airtable "Available" column (inventory number to status), taken 2026-12-27 for artworks in the store. The app reads the newest copy from GitHub, so updating that file on main updates every app without a new release. It does not update by itself: it needs re-exporting from Airtable, or an Airtable token in the station (then the station supplies status live). Terms shown and hidden are in `src/lib/status.ts`.
