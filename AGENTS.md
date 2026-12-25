# James Massage — Project Guidelines

## Tone, UI, and Copy

- The website must **not** give off an AI feel and must **not** include unnecessary flavour text.
- Write plain, concise labels, headings, buttons, and empty states (e.g. `No appointments.`, not conversational or poetic copy).
- Do not add decorative illustrations, marketing taglines, wellness clichés, or redundant explanatory sentences to booking screens or the admin dashboard.
- Only include helper text when it communicates an actual validation rule, error, or destructive confirmation.
- Booking-card photos are free Unsplash photos (`a9pFSC8dTlo` Relaxation, `UNRW1dD2xjI` Remedial), cropped to WebP in `src/assets/photos/` and wired up in `src/photos.ts`. Decorative icons on public pages use Phosphor duotone (`@phosphor-icons/react`, `aria-hidden`); Lucide stays for arrows, ticks, chevrons and the admin pages. No icons in tinted circles.

## JLauncher parity

- JLauncher (`~/JLauncher` in WSL, `app/src/main/java/app/olauncher/helper/MassageSync.kt`, `MassageData.kt`, `ui/MassagePages.kt`) is a second admin for this site. Every admin feature or change to the website must ship in JLauncher in the same update, with full parity: same data, controls, rules and copy.
- The same goes for the assistant tool (`tools/massage`, see Assistant): every admin feature or change also ships as an assistant action in the same update, is tested end to end against production with test records only, and is listed in the Assistant section.

## Assistant

- Command (WSL on the PC): `~/james-massage/tools/massage <action> [args]`. `help` lists every action and its arguments; `--json` gives machine-readable output.
- Config: `~/.config/james-massage/assistant.json` (mode 600, never in the repo): Supabase URL, publishable key, site origin, and the login of a dedicated admin user (`assistant@jamesmassage.com.au`, a row in `public.admins`). Revoke it by deleting that row. If the file is lost, create a new Auth user with the service-role key and add it to `admins`.
- Read, no yes needed: `appointments` (a date range, or `--client`), `times` (open times), `clients`, `contact` (one client's phone and email), `vouchers`.
- No yes needed: `open` (one-off or weekly, with notice), `close`, `notice`, `note` (adds to session or client notes), `add-voucher`, `edit-voucher`.
- Need James's yes first: `book` (emails the client), `reschedule` (books the new time, emailing the client, then cancels the old one), `cancel`, `rename-client` (the client and the site can see the name), `delete-client`, `delete-voucher`.
- `book` and `reschedule` go through the public `book` function with the site's Origin, so notice, voucher, rate-limit (6 an hour per email), email and Google Calendar rules match a client booking. `--ignore-notice` sets the slot's notice to 0 first and restores it if the booking fails. A reschedule that a voucher limit refuses changes nothing.
- Never output: intake notes, focus areas, session notes, client private notes. Phone and email only from `contact`. Notes can be added, never read.
- Every dashboard action has a matching action; none are skipped.
- Closing a time only deactivates its row; after testing, delete inactive test slot rows with the management query API.

## Privacy & Security

- Never send intake notes, focus areas, phone numbers, email addresses, or private notes to third-party services (calendar links, Google Calendar API events, emails, or server logs).
- Keep `discount_codes`, `clients`, `appointments`, and `admins` inaccessible to `anon`. All public writes go through the `book` Edge Function and `service_role` RPCs.

## Verification

- Run `npm ci`, `npm test` and `npm run build` before finishing changes, on the heavy work machine (the T3 `machines` tool says which; the Mac now).

## Deploying database changes

- Supabase deploys (migrations and Edge Functions) run on the PC in WSL, which holds the access token; from the Mac, delegate them there.
- Production has no Supabase migration history, so `supabase db push` would re-run every migration. Apply only the new file, in a transaction: `supabase db query --remote --yes -f <file wrapped in begin/commit>` (CLI 3.x; `supabase link --project-ref <ref>` first).
- Apply migrations before pushing the frontend. New RPC parameters go last with defaults, so the old frontend keeps working.
- All migrations up to 202612140001 are applied to production (2026-12-14). `202612250001_rename_client.sql` (new function only) is not applied yet; until it is, `rename-client` and the phone say the booking system needs an update. The website has no rename button yet: add it after the migration.
