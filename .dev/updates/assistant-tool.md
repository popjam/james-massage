# Assistant tool

Size: moderate. Orchestrator: Claude Opus 5.5 (PC). Second opinion on the spec: Neon.
Updates entry: "Massage · Assistant tool" (tasks login, reads, times, appointments, vouchers, clients, docs).
Work happens in the worktree `~/james-massage-assistant` (another thread is working in `~/james-massage`), pushed straight to main.

## Goal

A CLI the Personal Assistant runs from WSL on the PC, with no screen, that does everything the admin
dashboard does, plus booking and rescheduling a client. `help` lists the actions. The global rule
"Assistant access" and this project's AGENTS.md govern it.

## Decisions

- Command: `node ~/james-massage/tools/assistant.ts <action> [args]` (Node 26 strips types; no build step).
  `tools/massage` is a bash wrapper for the same thing. Plain text output by default, `--json` for machine use.
- Auth: a dedicated Supabase Auth user for the assistant, added to `public.admins`, with a random
  password. Credentials live in `~/.config/james-massage/assistant.json` (mode 600) in WSL: URL,
  publishable key, email, password. Nothing in the repo. Session is not persisted; the tool signs in each
  run. James's own login is untouched. Revoke by deleting that row from `admins`.
- Same RPCs and rules as the dashboard: `add_slots`, `remove_slots`, `set_slot_notice`,
  `cancel_appointment`, `delete_client`, `save_voucher`, `delete_voucher`, table reads under admin RLS,
  `calendar-cleanup` after cancel and before client delete. Same validation messages as `src/data.ts`.
- Booking (not on the dashboard): goes through the public `book` Edge Function with the site's Origin,
  so it gets the same notice, voucher, rate-limit, email and Google Calendar rules as a client booking.
  The client gets the normal confirmation email. Existing clients are picked by name or phone; their
  stored name, email and phone are used. New clients need name, email and phone. `--ignore-notice`
  sets the slot's notice to 0 first (as cancel-and-reopen already can).
- Reschedule: books the new time with the same client, massage type and voucher (and copies the intake
  notes and focus areas internally, never printing them), then cancels the old appointment (reopening its
  time unless `--keep-closed`) and removes its calendar event. If the new booking fails nothing changes.
  The client gets a confirmation email for the new time.
- Times are Melbourne wall-clock. Dates accept `YYYY-MM-DD`, `today`, `tomorrow`, weekday names (next
  occurrence). Appointments are picked by reference (e.g. `JM-ABC123`, prefix match allowed if unique).
- Privacy: output never includes intake notes, focus areas, session notes or client private notes.
  Phone and email appear only in `contact <client>`. Notes can be added (`note`), never read: the tool
  appends to the stored note so nothing is overwritten unseen.

## Actions

| Action | What it does | Needs James's yes |
|---|---|---|
| help | lists actions | no |
| appointments [from] [to] [--cancelled] | booked appointments (default: today to 7 days) | no |
| times [from] [to] | open times, with notice and weekly marker | no |
| open <date> <time> [--weeks N] [--notice D] | add a one-off or weekly open time | no |
| close <date> <time> [--series] | remove an open time (and later weeks of its series) | no |
| notice <date> <time> <days> [--series] | set minimum notice | no |
| book <date> <time> <client> [--type] [--voucher] [--ignore-notice] / --new name email phone | book a client | yes (emails the client) |
| cancel <ref> [--reopen] [--ignore-notice] | cancel an appointment | yes |
| reschedule <ref> <date> <time> [--keep-closed] [--ignore-notice] | move an appointment | yes (emails the client) |
| note <ref> <text> / note --client <client> <text> | append a session or client note | no |
| clients [search] | clients with visit counts, last and next visit | no |
| contact <client> | phone and email of one client | no |
| delete-client <client> [--reopen] | delete a client and their appointments | yes |
| vouchers | vouchers with uses | no |
| voucher <CODE> [--percent] [--expires] [--uses] [--per-person] [--type] [--off/--on] [--note] | create or edit a voucher | no |
| delete-voucher <CODE> | delete a voucher | yes |

## Testing

`tests/assistant.test.ts`: argument parsing, date handling, privacy (no notes in any formatter).
End to end against production with test records only: an open time in 2027, a client "Assistant Test"
with a fictional phone (0491 570 xxx) and Resend's test address `delivered@resend.dev`, a voucher
`ASSISTTEST`. Book, reschedule, note, cancel, contact, delete-client, voucher create/edit/delete, open,
notice, close. James gets the owner notices for the two test bookings. Everything removed afterwards.

## Tasks

| Task | Owner | State |
|---|---|---|
| Spec and Neon second opinion | Opus + Neon | done |
| Assistant login and config | Opus | |
| Read actions | Opus | |
| Open times actions | Opus | |
| Appointment actions | Opus | |
| Voucher actions | Opus | |
| Client actions | Opus | |
| AGENTS.md Assistant section, parity rule | Opus | |
| Text pass | Neon | |

## Progress

- 2026-12-21: spec written. Neon review adopted: add-voucher/edit-voucher split, --focus for remedial, notice restored if a waived booking fails, guards on cancel/reschedule, ambiguous names refused.
- 2026-12-21: tools/assistant.ts, tools/assistant-lib.ts, tools/massage and tests/assistant.test.ts written; unit tests pass. Live tests blocked: the stored Supabase access token returns 401 and Chrome isn't signed in to Supabase or GitHub (password needed). Waiting on James for a new token. Next: create the assistant Auth user + admins row and ~/.config/james-massage/assistant.json (script idea: api-keys?reveal=true for service_role, POST /auth/v1/admin/users, insert into admins via the management query API), then run the end-to-end list above.
