# James Massage — Project Guidelines

## Tone, UI, and Copy

- The website must **not** give off an AI feel and must **not** include unnecessary flavour text.
- Write plain, concise labels, headings, buttons, and empty states (e.g. `No appointments.`, not conversational or poetic copy).
- Do not add decorative illustrations, marketing taglines, wellness clichés, or redundant explanatory sentences to booking screens or the admin dashboard.
- Only include helper text when it communicates an actual validation rule, error, or destructive confirmation.

## Privacy & Security

- Never send intake notes, focus areas, phone numbers, email addresses, or private notes to third-party services (calendar links, Google Calendar API events, emails, or server logs).
- Keep `discount_codes`, `clients`, `appointments`, and `admins` inaccessible to `anon`. All public writes go through the `book` Edge Function and `service_role` RPCs.

## Verification

- Run `npm test` and `npm run build` before finishing changes.
