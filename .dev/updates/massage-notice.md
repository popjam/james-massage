# Minimum booking notice (goosepipe slug: massage-notice)

## Goal
Each available slot can require a minimum notice period. Once a slot is closer than that to its start time, clients can no longer see or book it. Example: weekly Wednesday slots that must be booked at least 7 days ahead.

## Decisions (agreed with James in a grill session, 2026-12-14)
- Rule: a minimum notice in **whole days, 0–14**. A blank field or 0 means no limit. Booking closes at exactly `starts_at - notice_days × 24h` (an absolute instant; Melbourne time zone and daylight saving don't change it).
- Stored **per slot**: `slots.notice_days smallint not null default 0 check (0..14)`. Existing slots get 0.
- Set on the admin "Add availability" form, as a new field "Minimum notice (days)" that starts empty. It applies to every slot the form creates (one-off or weekly).
- Editable afterwards: each row in "Available to book" gets an edit button that opens a dialog. The dialog has the notice field plus, for series slots, "Also change later slots in this series." (the same pattern as the remove dialog).
- Public: a slot past its cutoff is **hidden** (`available_slots()` filters it out). There is no text explaining the rule.
- Enforced server-side: `create_booking` rejects with `P0002` (`Slot unavailable`) when `now() >= cutoff`. The `book` function's 409 message changes from "That time has just been booked…" to "That time is no longer available. Please go back and choose another time.", because it now covers both cases.
- Admin list: an unbooked active future slot past its cutoff stays listed with a plain **"Closed"** tag.
- Cancel and reopen: in the appointment drawer's cancel area, when "Reopen this time slot" is ticked **and** the slot is past its cutoff, an extra checkbox appears: **"Ignore notice period"** (unticked by default). Ticking it sets that slot's `notice_days` to 0 when reopening.
- Admins cannot book manually (there's no such feature), so there's no bypass to design.
- Delete-client "reopen slots" keeps each slot's notice as it is (unchanged behaviour).

## Implementation
### Migration `supabase/migrations/202612140001_min_notice.sql`
- `alter table public.slots add column notice_days smallint not null default 0 check (notice_days between 0 and 14);`
- `available_slots()`: `create or replace`, adding `and s.starts_at - s.notice_days * interval '24 hours' > now()`.
- `create_booking(...)` (10 args): `create or replace` with the full latest body (from 202612060001), adding the same cutoff to the new-booking branch's unavailable check. Idempotent retries of an existing request are unaffected.
- `add_slots(date, time, integer, integer default 0)`: drop the 3-arg version, create a 4-arg version that validates `p_notice_days between 0 and 14` and inserts it. Revoke from public/anon; grant to authenticated.
- New `set_slot_notice(p_slot_id uuid, p_notice_days integer, p_series boolean default false)`: admin only, validates the range, and updates the target plus (if `p_series`) active slots in the same series with `starts_at >= target.starts_at`. Booked slots are updated too (harmless).
- `cancel_appointment(uuid, boolean, boolean default false)`: drop the 2-arg version, create a 3-arg version. When reopening with `p_ignore_notice`, set `notice_days = 0`.
### Frontend
- `src/domain.ts`: `Slot.notice_days?: number`; `bookingCutoff(slot)` and `isPastNotice(slot, now = Date.now())`, with unit tests.
- `src/data.ts`: `addSlots(date, time, weeks, noticeDays)`, `setSlotNotice(id, days, series)`, `cancelAppointment(id, reopen, ignoreNotice)`, all with demo-mode parity. The demo `availableSlots` filter uses `isPastNotice`.
- `src/Admin.tsx`: form field, Closed tag, edit button and dialog, cancel-area checkbox.
- `supabase/functions/book/index.ts`: the 409 message.
### Tests
- `tests/domain.test.ts`: cutoff helper.
- New `tests/notice.test.ts` (PGlite, all migrations in order): add_slots with notice; available_slots hides slots past the cutoff; create_booking rejects past the cutoff and accepts before it; set_slot_notice for one slot or a series, admin only, range checked; cancel_appointment with ignore_notice clears the notice.

## Tasks
- t1 DB migration + DB tests: orchestrator
- t2 domain/data layer + tests: orchestrator
- t3 add form + edit dialog: orchestrator
- t4 Closed tag + cancel checkbox: orchestrator
- t5 book function message + deploy (migration push, function deploy): orchestrator

## Progress
- Spec written; Astra and Neon reviewed it. Adopted: clock_timestamp() for the cutoff after the row lock; ordered locks and an inactive-target check in set_slot_notice; counts use bookable slots only; the row shows "N days' notice"; the checkbox reads "Ignore N-day notice", shown only for future slots past their cutoff, and resets; placeholder "None"; demo parity.
- Built and tested: npm test (36 pass), build, demo preview at Jelly/phone/desktop (add series with notice, Closed tag, edit series, cancel+reopen with ignore, public list hides closed days).
- Production: migration applied by hand (the remote has no migration history; the CLI db push would re-run everything). book function deployed.
- Found: production is missing 202612080001_remove_history_form.sql (clients.history_profile still exists). Not part of this update.

## Needs James
- Decide whether to apply 202612080001_remove_history_form.sql to production (it drops the history-form columns; it refuses if saved forms exist).
