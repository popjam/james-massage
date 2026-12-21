# Real assets instead of generated-looking icons

Size: moderate. Orchestrator: Claude Opus 5.5 (PC). Second opinion on the spec: Neon.

## Decisions (quiz with James, 2026-12-21)

- Massage cards (booking step 1): photo banners replace the leaf and sparkle circles.
  - Relaxation: Unsplash `a9pFSC8dTlo` (hands on back). Remedial: Unsplash `UNRW1dD2xjI` (therapist at table). Unsplash License, no credit required; no credit shown on the site.
  - Layout: stacked, short photo strip (~96px tall on a 320px phone), full card width, rounded top corners. Stacked on desktop too. Mockup: `real-assets-mockups/cards.png`.
  - Picked card: blue border, pale blue background, ticked circle (as today) and the card not picked fades back. Mockup: `real-assets-mockups/cards-selected.png`.
- Logo: drop the Flower2 mark; header shows only "james massage." Mockup: `real-assets-mockups/logo-name-only.png`.
- Booking summary (step 4) and confirmation receipt: the leaf beside the massage name becomes a tiny rounded crop of that massage's photo. Mockup: `real-assets-mockups/summary-photo.png`.
- Remaining decorative icons on the public booking pages switch from Lucide to Phosphor duotone (`@phosphor-icons/react`, MIT): Duration card clock, pay-in-person wallet, no-times calendar, confirmation calendar/clock/pin/wallet, summary calendar, add-to-calendar icons. Mockup: `real-assets-mockups/phosphor-duotone.png`.
- Out of scope: admin pages, login shield and padlocks, "James' login" link, the "Local preview" banner, tab icon. Arrows, ticks and chevrons stay Lucide.

## Implementation notes

- Photos self-hosted in `public/photos/` as WebP (~800px wide for 2x on the 540px desktop card, plus small thumbs for the summary), with width/height set to avoid layout shift. No hotlinking to Unsplash.
- Alt text: the photos are decorative next to the visible name, so `alt=""`.
- JLauncher parity: no admin change, so nothing to ship there.
- No new user-visible text.

## Tasks

| Task | Owner | State |
|---|---|---|
| Pick assets with James | Opus | done |
| Spec and second opinions | Opus + Neon | in progress |
| Swap booking page graphics | Opus | |
| Swap other icons | Opus | |
| Text pass | Neon | |
| Test and push | Opus | |

## Progress

- 2026-12-21: quiz finished, spec written.
