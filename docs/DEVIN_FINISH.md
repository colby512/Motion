# Prompt for each Devin thread: finish and hand off

You are finishing your Motion branch for review. Repo colby512/Motion; base is `main`. Read CLAUDE.md first and follow it.

1. Rebase your branch on the latest `main`. Keep every existing test passing: `node tests/access.test.mjs`, `node tests/circles.test.mjs`, `node tests/realtime.test.mjs` (with NODE_USE_ENV_PROXY=1 if behind a proxy).
2. Migrations: never reuse a timestamp already in `supabase/migrations/`. Planned hangs: rename yours to `20261211040000_planned_hangs.sql`. Do not apply migrations yourself; the reviewer applies them.
3. Every new table: RLS on, column-level grants, and new cases in `tests/access.test.mjs` for host, member, outsider and anon (reads and cross-owner writes). Event links never reveal check-ins.
4. On-screen wording says "gang" where it said "circle"; DB names stay `circles`.
5. UI: use tokens and classes from `web/src/index.css` and `Icon`/`Avatar` from `web/src/ui.tsx`. One primary button per view, 44px targets, loading/empty/error/populated states, no emoji as UI. Nothing may be wider than a 390px screen.
6. Planned hangs only: add an event audience with no default: "Friends" (chosen gangs), "Friend of a friend" (1 to 3 steps, required RSVP limit), "Public". Enforce visibility and the RSVP limit in Postgres, not the client.
7. Open or update a PR to `main` with: what changed, the migration name, and the exact test output. Do not merge.
