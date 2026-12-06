# James Massage

A mobile-friendly massage booking flow and private practice dashboard. Light blue with a single central booking card.

## Design and copy

The website should not give off an AI feel and should not include unnecessary flavour text:

- Keep headings, labels, empty states, and button text plain and direct (for example, `No appointments.` rather than conversational filler).
- Do not add decorative subtitles, motivational/spa copy, reassurance slogans, or redundant explanations on form screens or admin panels.
- Only include helper text when it conveys a real constraint or consequence (such as a validation error or a destructive confirmation).

## Current status

The website is connected to a Supabase Free project in Sydney. The database migration and booking Edge Function are deployed, public sign-ups are disabled, and GitHub Actions has the browser-safe connection variables. The owner account is created and allowlisted. Hosted database checks passed for owner access, Melbourne recurrence, booking prices, hiding booked slots, private notes and cancellation; all test records were rolled back. Interactive owner login and the full browser booking flow still need final verification. No real availability, clients or email service have been added. Without backend configuration, public visitors see **Bookings are opening soon** at the time-selection step. On localhost only, a labelled in-memory demo allows the full customer and admin flows to be tested. Demo records disappear on refresh and must never contain real health information.

### Included

- Relaxation: 60 minutes / A$100. Remedial: 60 minutes / A$120.
- Available dates and times, Melbourne timezone including daylight saving.
- Booking form, consent, remedial focus areas, voucher codes, on-screen confirmation.
- Google Calendar link, Apple/Outlook `.ics` calendar download, optional booking emails, and optional automatic Google Calendar sync for new appointments.
- Admin password login, upcoming/past/cancelled appointments, client history, client profile deletion, and voucher management (discount %, expiry, total/per-person use limits, massage type filter, pause/edit/delete).
- Private per-client notes and separate private per-session notes (used for both relaxation and remedial sessions).
- Individual slots or weekly series (up to 104 weeks per addition), individual exceptions, overlap prevention.
- Atomic booking, idempotent retries, server-controlled prices, rate limits and database access policies.

## Development outside a cloud-synced folder

Keep the **working copy, `node_modules`, `dist`, `.git` and secrets outside Google Drive**. A source-only mirror can be kept in a synced project folder. `.gitignore` does not prevent Google Drive syncing.

In an unsynced directory:

```sh
npm ci
npm run dev
npm test
npm run build
```

Use Node.js 22.18+ or newer. Open the localhost address printed by Vite. Admin is `#admin`.

## Hosting

`.github/workflows/pages.yml` builds/tests the static site and deploys only `dist`. Paths are relative so a repository Pages URL works without a custom domain. The private server source and tests are never included in the deployed static artifact (they may be visible as source if the repository is public).

**Hosting restriction:** GitHub Pages documents restrictions on sites primarily facilitating commercial transactions. This repository is prepared for Pages at the owner's request, but an unrestricted host should be selected before activating real business bookings. The static build can also be hosted by Cloudflare Pages. No domain DNS changes have been made.

See [backend setup](docs/BACKEND.md) and [data protection and verification](docs/SECURITY.md).
