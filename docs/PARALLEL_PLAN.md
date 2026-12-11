# Running the Motion sprint in parallel (Claude Code + Devin)

Rule of thumb: give each agent a slice that touches different files, make CI the referee, and keep one owner for the database.

## Guardrails (already in the repo)
- `.github/workflows/ci.yml` builds the app and runs `tests/access.test.mjs` (39 RLS checks) on every push and PR. No PR merges red.
- Schema changes go only in a new file under `supabase/migrations/` with a later timestamp. Never edit an applied migration.
- Every new table needs RLS enabled, policies, and new cases in `tests/access.test.mjs` in the same PR.
- No service_role or secret keys anywhere in `web/`. Publishable key only.
- Fake data only on the public demo project.

## Who does what

| Track | Agent | Scope | Touches |
|---|---|---|---|
| A. Circles + invites (**done**) | Claude Code | Create and rename circles, invite by link or code, accept, remove member, leave circle. Per-spot default circles (suggested, never preselected). | Migration `circle_invites`, `CheckInSheet.tsx`, new `Circles.tsx` |
| B. Planned hangs | Devin session 1 | `events`, `event_rsvps`, optional `event_options` votes. Public RSVP page at `/e/:token` served by a SECURITY DEFINER RPC that returns only that event. Never joins check-ins. | Own migration, `web/src/events/*` |
| C. Real sign-in | Devin session 2 | Email magic link and Sign in with Apple via Supabase Auth, onboarding (name, first spot, first circle). Keep demo accounts behind a "Try the demo" button. | `App.tsx` sign-in only, Auth URL config |
| D. Discovery (curated) | Devin session 3 | Static curated listings (`web/src/discovery/listings.json`) with interest, time, distance band and skill filters. No scraping, no feed, no DB. | `web/src/discovery/*` only |
| Review | Claude Code | Reviews every Devin PR against the access rules, runs access and e2e tests, and resolves migration order. | n/a |

Order of merges: A first (it adds the tables B and C build on), then C, then B, with D at any time.

## Brief to paste into each Devin session
> Repo colby512/Motion. Read README.md and docs/GOAL.md first. Work only in the files listed for your track in docs/PARALLEL_PLAN.md. Open a PR against `main`; CI must pass. Any new table needs RLS and new cases in tests/access.test.mjs. Don't edit existing migrations, don't add keys other than the publishable key, and don't add location tracking.

## Later
- SwiftUI app (track E): starts once A–C have merged. It reuses the same tables, RPCs and RLS.
- A Supabase branch per PR (Supabase Branching) would stop parallel agents from sharing one demo database. Turn it on before more than two agents write migrations at once.
