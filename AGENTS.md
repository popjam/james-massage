# James Massage — Project Guidelines

## Tone, UI, and Copy

- The website must **not** give off an AI feel and must **not** include unnecessary flavour text.
- Write plain, concise labels, headings, buttons, and empty states (e.g. `No appointments.`, not conversational or poetic copy).
- Do not add decorative illustrations, marketing taglines, wellness clichés, or redundant explanatory sentences to booking screens or the admin dashboard.
- Only include helper text when it communicates an actual validation rule, error, or destructive confirmation.
- Booking-card photos are free Unsplash photos (`a9pFSC8dTlo` Relaxation, `UNRW1dD2xjI` Remedial), cropped to WebP in `src/assets/photos/` and wired up in `src/photos.ts`. Decorative icons on public pages use Phosphor duotone (`@phosphor-icons/react`, `aria-hidden`); Lucide stays for arrows, ticks, chevrons and the admin pages. No icons in tinted circles.

## JLauncher parity

- JLauncher (`~/JLauncher` in WSL, `app/src/main/java/app/olauncher/helper/MassageSync.kt`, `MassageData.kt`, `ui/MassagePages.kt`) is a second admin for this site. Every admin feature or change to the website must ship in JLauncher in the same update, with full parity: same data, controls, rules and copy.

## Privacy & Security

- Never send intake notes, focus areas, phone numbers, email addresses, or private notes to third-party services (calendar links, Google Calendar API events, emails, or server logs).
- Keep `discount_codes`, `clients`, `appointments`, and `admins` inaccessible to `anon`. All public writes go through the `book` Edge Function and `service_role` RPCs.

## Verification

- Run `npm ci`, `npm test` and `npm run build` before finishing changes, on the heavy work machine (the T3 `machines` tool says which; the Mac now).

## Deploying database changes

- Supabase deploys (migrations and Edge Functions) run on the PC in WSL, which holds the access token; from the Mac, delegate them there.
- Production has no Supabase migration history, so `supabase db push` would re-run every migration. Apply only the new file, in a transaction: `supabase db query --remote --yes -f <file wrapped in begin/commit>` (CLI 3.x; `supabase link --project-ref <ref>` first).
- Apply migrations before pushing the frontend. New RPC parameters go last with defaults, so the old frontend keeps working.
- All migrations up to 202612140001 are applied to production (2026-12-14).
