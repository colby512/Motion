# Motion: rules for agents (Claude Code, Devin, anyone)

**Deadline first:** read `docs/SUBMISSION.md` and run `node scripts/deadline.mjs` at the start of every session and before any merge. After feature freeze, only fix, test and deploy.

## Product guardrails
- No GPS, maps, routes or location history. Spots are names, not coordinates.
- No public check-in links, with one exception: a **game link** (`/g/<code>`). It is off until the host makes one for a live check-in, never shows the place, message or note to anyone who hasn't taken a spot, and closes when the spots are gone or the check-in ends. Don't widen it.
- Nothing is preselected in the audience step. Zero circles cannot be shared.
- Every access rule lives in Postgres RLS (`supabase/migrations/`). New table means RLS plus new cases in `tests/access.test.mjs` in the same PR.
- Publishable key only in `web/`. Never service_role or secret keys.

## Run
- App: `cd web && npm install && npm run dev`
- Access tests: `node tests/access.test.mjs` (149 checks). Browser: `node tests/e2e.mjs` with BASE_URL set (16 checks).

## Design (hairline-design bar)
- Tokens only, from `web/src/index.css`: neutrals (bg, surface, raised), text, text-2, text-3, line, control, one accent (cobalt #2F5BEA light / #7C9BFF dark), success, danger. Text pairs are AA in both themes (ratios noted in the file).
- System font stack plus mono for countdowns. Sizes are 12/14/16/20/28/34 only.
- One primary button per view: the docked "Check in" on Home, Next/Share in the sheet. Friend cards use secondary.
- No emoji as UI, gradients, glass, or colored left-border cards. Use initials badges.
- 44px minimum targets, visible focus ring, and loading, empty, error and populated states on every list.
- Mobbin references for the audience step: Instagram "Share with" sheet (https://mobbin.com/screens/fa87fb47-7ec4-4ac6-bb7c-3c9fe241f198), BeReal audience sheet (https://mobbin.com/screens/6603693a-e64f-446b-990f-028e2a0a522b), How We Feel "shared with" (https://mobbin.com/screens/450fb51c-6f50-4911-a5f8-d03dd953379c). Borrowed: a one-line "who this reaches" under each option, and plain copy about what friends do not see. No branding borrowed.
