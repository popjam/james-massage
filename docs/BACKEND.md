# Supabase setup and launch checks

The owner approved free-plan setup on 15 September 2026. A dedicated James Massage Free project is running in Sydney. The schema and book function are deployed; origin configuration, rate-limit salt, public-signup restrictions and GitHub connection variables are set. Public availability reads and private-table denial checks passed. Function preflight, input-validation and disallowed-origin checks passed. The owner account is created and allowlisted. A rolled-back hosted transaction verified owner access, two weekly slots preserving 09:00 Melbourne across DST, remedial pricing, booked-slot exclusion, private/client session note updates and cancellation. Interactive owner login, browser booking submission and the remaining full smoke tests below still need verification.

The following procedure documents setup for a new, dedicated project; do not rerun the initial migration against the existing project. Never paste passwords or secret keys into chat, source code, frontend variables or GitHub repository files.

1. With owner approval, create a project; choose an Australian region if available. Review the current free-plan limits and inactivity pausing before relying on it for live bookings.
2. Run `supabase/migrations/202609150001_bookings.sql` once in the SQL editor, or apply it with the Supabase CLI. Database tests exercise this exact migration in local PostgreSQL (PGlite), but hosted setup still needs end-to-end verification.
3. In Auth, disable public sign-ups. Create the owner's user manually with a strong password and mark the email confirmed. There is no customer registration, email confirmation workflow, or automated password-reset email in this application. The owner can manage/reset access through Supabase's dashboard.
4. Add the owner's **Auth user UUID**, not email, to the admin allowlist through the SQL editor:

   ```sql
   insert into public.admins (user_id) values ('OWNER_AUTH_USER_UUID');
   ```

5. Deploy the `book` Edge Function with JWT verification disabled as specified in `supabase/config.toml`. Public customers do not need an account. The Edge Function is the only public write path; the underlying booking RPC only permits `service_role`.
6. Set Edge Function secrets:
   - `ALLOWED_ORIGINS`: comma-separated exact origins, e.g. `https://jamesmassage.com.au,https://www.jamesmassage.com.au`. A repository URL's origin excludes its path.
   - `BOOKING_RATE_SALT`: a randomly generated secret of at least 32 bytes. Used to hash rate-limit buckets; never sent to the browser.
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are normally supplied by Supabase. The service-role key must remain on the server.
7. Set **browser-safe** deployment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable key, or legacy anon key). These are intentionally public; database policies protect records. Never substitute a secret/service-role key. In GitHub Actions these are repository **Variables** under Settings → Secrets and variables → Actions → Variables.
8. Build/deploy again. Admin uses an allowlisted Supabase password login. Browser sessions are stored in sessionStorage, not persistent localStorage, so closing the tab clears the stored session.
9. Add real availability only after production smoke tests below pass. Configure the domain only after hosting eligibility has been resolved. No email address is invented or shown as a cancellation contact; cancellation emails have been removed from scope.

## Required hosted smoke test before launch

Use only explicitly designated test records, then remove them through the dashboard:

- Public user can read open times but cannot read any clients, appointments, notes or admin membership.
- A signed-in user absent from `admins` cannot read or change records.
- Owner can sign in, create/delete slots, read appointments and save both note types.
- Two requests for one slot produce exactly one booking. A retry with the same request UUID returns the same receipt.
- Booking prices cannot be changed by the client. Cancelling can keep the slot closed or reopen it.
- Weekly slots crossing daylight saving keep the chosen Melbourne wall-clock time.
- Booking errors and rate limits return useful messages, with no contact/health details in logs.
- Validate CORS against the deployed origin, and verify any forwarded-IP rate-limit header against the actual Supabase gateway. Per-contact throttling also applies; neither replaces stronger bot protection if abuse occurs.

## Retention and portability

Agree a record retention policy with the owner before collecting real intake/health data. Arrange periodic database backups/exports outside the public repository; backup availability depends on the Supabase plan. Client identity is matched by phone number alone, with Australian +61 and domestic formats normalised to the same number. The database enforces one client per phone number. The public form never updates existing identity/private notes. Correct or merge client records through the authenticated provider dashboard as needed.

## Remedial notes

Migrations `202609210001_remedial_history.sql` and `202609210002_all_essentials.sql` added `history_profile` and `remedial_form` columns, which remain in the database for backwards compatibility. In the admin UI, remedial appointments currently use the same simple side panel and session/client note boxes as relaxation appointments.

## Vouchers and client deletion

Migration `202612060001_vouchers_delete_client_gcal.sql` extends `public.discount_codes` with expiry (`expires_at`), total use cap (`max_uses`), per-person use cap (`max_uses_per_client`, matched by normalized phone number), massage type filter (`treatment`), and private `note`. It adds admin-only RPCs `save_voucher`, `delete_voucher`, and `delete_client`, plus admin-only `SELECT` RLS on `discount_codes` (`anon` remains denied). Usage counts count `confirmed` appointments so cancelling a booking frees that use. `delete_client` permanently deletes the client and their appointments and optionally reopens future booked slots.

Migration `202612250001_rename_client.sql` adds the admin-only RPC `rename_client(p_client_id, p_name)`: it trims the name, needs 2 to 100 characters, changes only `clients.name` and returns the name it saved. Existing Google Calendar events keep the old name.

## Keeping the free project awake

Supabase pauses free projects after a week without activity. Two independent daily pings read one open time with the public key (no private data, no secrets):

- GitHub Actions: `.github/workflows/keep-alive.yml`. A failed run means the database is unreachable, and GitHub emails the repo owner. GitHub disables scheduled workflows in public repos after 60 days without commits; re-enable it under Actions if that happens.
- The always-on PC: Windows scheduled task “James Massage keep database awake” (daily).

If the project pauses anyway, restore it from the Supabase dashboard (possible for about 90 days after pausing).

## Booking emails

The `book` function sends a plain-text confirmation to the client and, if `OWNER_EMAIL` is set, a notice to James through Resend. Emails contain only the massage type, time, location note, price, discount and reference; the owner notice adds the client's name. Intake notes, focus areas, phone numbers and email addresses are never included, and the function logs only Resend's status code. `appointments.confirmation_emailed_at` (migration `202612050001_confirmation_email.sql`) is claimed before sending so a retried booking never emails twice. A failed email never fails the booking.

Emails are off until these Edge Function secrets are set:

- `RESEND_API_KEY`: a Resend API key with sending access only.
- `EMAIL_FROM`: e.g. `James Massage <bookings@mail.jamesmassage.com.au>`, on a domain verified in Resend.
- `OWNER_EMAIL` (optional): where new-booking notices go. Kept as a secret so it never appears in this public repository.

## Automatic Google Calendar sync

When configured, the `book` Edge Function automatically inserts each new appointment into James's Google Calendar using a Google Cloud Service Account (no OAuth refresh-token expiry).

Calendar events contain only the massage type, client name, start/end time (`Australia/Melbourne`), price/discount, and booking reference. Intake notes, focus areas, phone numbers, and email addresses are never sent to Google. `appointments.google_calendar_synced_at` (migration `202612060001_vouchers_delete_client_gcal.sql`) is claimed before inserting so retried bookings never create duplicate events. A failed sync never fails the booking.

To enable it:

1. In [Google Cloud Console](https://console.cloud.google.com/), create (or select) a project and enable the **Google Calendar API**.
2. Go to **IAM & Admin → Service Accounts**, create a service account (e.g. `james-massage-calendar`), open the **Keys** tab, and create a **JSON** key file.
3. Open **Google Calendar** on the web, open **Settings and sharing** for the calendar you want bookings added to (your primary calendar or a dedicated "James Massage" calendar):
   - Under **Share with specific people or groups**, add the service account's `client_email` (ends in `.iam.gserviceaccount.com`) with **Make changes to events** permission.
   - Under **Integrate calendar**, copy the **Calendar ID** (your Gmail address for your primary calendar, or the `...@group.calendar.google.com` ID for a dedicated calendar).
4. Set these two Supabase Edge Function secrets (never commit the JSON key to git):
   - `GOOGLE_CALENDAR_ID`: the Calendar ID from step 3.
   - `GOOGLE_SERVICE_ACCOUNT_JSON`: the contents of the downloaded JSON key file (at minimum `client_email` and `private_key`).
5. Apply migration `202612060001_vouchers_delete_client_gcal.sql` and redeploy the `book` Edge Function (`supabase functions deploy book`).

