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

## Releases (planned, same pattern as On This Site)

- **Android beta (APK + Obtainium):** build a signed APK with `eas build -p android --profile preview` (or a local Gradle build),
  attach it to a GitHub release, and add that repository in Obtainium on the admin's phone so each new release shows up as an update.
  Every app change adds a plain line at the top of `WHATS_NEW.md` with an indented `Test:` line under it; that text is the release note Obtainium shows.
  Needs: a GitHub repository for this app and one signing key that is kept and reused for every build (a new key means uninstalling first).
- **iOS (App Store / TestFlight):** `eas build -p ios` then `eas submit`. Needs an Apple Developer account ($99 a year) and an Expo account.
- **Google Play:** optional, later; needs a Google Play developer account ($25 once).
- **Web (mashouse.studio):** `npx expo export -p web` makes the site files in `dist/`.

None of these is set up yet.
