# Motion

Turn "I'm already here, come join" into real hangouts. Save the spots you actually go to, share a time-boxed check-in with chosen circles, and only those friends see it. No GPS, no location history, no public links.

- **Web app:** `web/` (Vite + React + TypeScript, iPhone-first)
- **Backend:** Supabase Auth + Postgres. All visibility rules live in RLS (`supabase/migrations/`), so a future SwiftUI app reuses them unchanged.
- **Demo:** `docs/motion-demo.mp4` (30 s). Demo accounts are synthetic: Hana (host), Sam (Sports), Gia (Game Night), Oz (outsider).

## Run locally

```bash
cd web && npm install && npm run dev
```

Open http://localhost:5173 and tap a demo person. `web/.env.example` shows how to point at another Supabase project; with no env set it uses the demo project's public URL and publishable key.

## Tests

```bash
node tests/access.test.mjs          # 39 checks: direct API reads/writes as host, friends, outsider, anon
node tests/circles.test.mjs         # 36 checks: circles, invite links, leave/remove, per-spot usual circles
cd web && npm run build && npx vite preview --port 4173 &
node tests/e2e.mjs                  # 16 checks: check-in flow on an iPhone viewport (needs Playwright)
node tests/e2e-circles.mjs          # 13 checks: create circle → invite link → join → leave → delete
```

## Data model

`profiles`, `spots`, `circles`, `circle_members`, `circle_invites`, `spot_usual_circles`, `check_ins`, `check_in_audiences`, `check_in_responses` ("I'm coming").
Invites: `rpc('preview_circle_invite', { p_code })` and `rpc('accept_circle_invite', { p_code })`. Links are `/join/<code>`: single-use, 7 days, revocable.
Share through `rpc('share_check_in', { p_spot_id, p_circle_ids, p_message, p_invite_note, p_minutes })` (security invoker, so RLS still applies).

## Access rules (enforced in Postgres)

- An active check-in and its spot name are readable only by the host and current members of the selected circles.
- Hosts can share only at their own spots, only with their own circles, and edit only their own check-ins (host_id is immutable).
- Stop sharing, expiry, or removal from a circle cuts access on the next read.
- Invite codes are 128-bit random and single-use. Invitees never read the invites table, and a preview shows only the circle name and inviter.
- Usual circles per spot are suggestions only: the audience step never preselects.
- `anon` has no table access. RLS helpers live in a non-exposed `private` schema.
