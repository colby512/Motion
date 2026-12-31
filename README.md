# Motion

Turn "I'm already here, come join" into real hangouts. Save the spots you actually go to, share a time-boxed check-in with chosen circles, and only those friends see it. No GPS and no location history. Short of players? A game link lets a friend with no account take an open spot, and hides the place until they do.

- **Web app:** `web/` (Vite + React + TypeScript, iPhone-first)
- **Backend:** Supabase Auth + Postgres. All visibility rules live in RLS (`supabase/migrations/`), so a future SwiftUI app reuses them unchanged.
- **Demo:** `docs/motion-demo.mp4` (30 s). Demo accounts are synthetic: Hana (host), Sam (Sports), Gia (Game Night), Oz (outsider).

## Run locally

```bash
cd web && npm install && npm run dev
```

Open http://localhost:5173, choose **Try the demo**, and tap a demo person. With no env set the app uses the public demo project's URL and publishable key.

### Enable real sign-in

Use a separate Supabase project for real users. Apply the repo's migrations there, but don't load demo accounts or seed data. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for that project (see `web/.env.example`). The app shows email and Apple sign-in on that project and demo personas only on the public demo. Disable new-user signups in the public demo's Auth settings; seeded users can still sign in.

In the real project's Supabase dashboard:

1. In **Authentication → URL Configuration**, set **Site URL** to your canonical app URL (for example, `https://motion.example.com/`). In **Redirect URLs**, allow the root and `/join/*` on each origin you'll sign in from, such as `http://localhost:5173/` and `http://localhost:5173/join/*` for local development. Motion returns users to the same origin that started sign-in and preserves pending circle invites.
2. Enable the **Email** provider and allow new users to sign up. Keep `{{ .ConfirmationURL }}` in the **Magic Link** email template, and configure custom SMTP before sending links to real users.
3. In Apple Developer, configure Sign in with Apple for a primary App ID and create a web **Services ID** associated with it. Register the Supabase Auth domain and the Supabase callback return URL shown in the Apple provider settings (normally `https://<project-ref>.supabase.co/auth/v1/callback`). In **Authentication → Sign In / Providers → Apple**, enable Apple, enter the Services ID and generated Apple client secret, and rotate the secret before it expires. Keep Apple credentials in Supabase, never in `web/`.

On first sign-in, Motion asks for a display name, a saved spot (name only), and an empty circle. None of these steps starts a check-in or shares a spot.

## Tests

```bash
node tests/access.test.mjs          # 39 checks: direct API reads/writes as host, friends, outsider, anon
node tests/circles.test.mjs         # 36 checks: circles, invite links, leave/remove, per-spot usual circles
node tests/game-link.test.mjs       # 57 checks: spots, late taps, races, what a guest can and can't read
cd web && npm run build && npx vite preview --port 4173 &
node tests/e2e.mjs                  # check-in flow on an iPhone viewport (needs Playwright)
node tests/e2e-circles.mjs          # 13 checks: create circle → invite link → join → leave → delete
node tests/e2e-game-link.mjs        # 22 checks: host opens a game link → guest takes the spot with no account → full → remove
```

## Data model

`profiles`, `spots`, `circles`, `circle_members`, `circle_invites`, `spot_usual_circles`, `check_ins`, `check_in_audiences`, `check_in_responses` ("I'm coming"), `game_links`, `game_guests`.
Invites: `rpc('preview_circle_invite', { p_code })` and `rpc('accept_circle_invite', { p_code })`. Links are `/join/<code>`: single-use, 7 days, revocable.
Game links: `/g/<code>`. The host calls `open_game_link`, `game_link_code`, `close_game_link`, `remove_game_guest`; a guest with no account calls `preview_game_link`, `take_game_spot`, `leave_game_spot`. Guests never read a table.
Share through `rpc('share_check_in', { p_spot_id, p_circle_ids, p_message, p_invite_note, p_minutes })` (security invoker, so RLS still applies).

## Access rules (enforced in Postgres)

- An active check-in and its spot name are readable only by the host and current members of the selected circles, and by a guest who holds a spot through a game link (below).
- Hosts can share only at their own spots, only with their own circles, and edit only their own check-ins (host_id is immutable).
- Stop sharing, expiry, or removal from a circle cuts access on the next read.
- Invite codes are 128-bit random and single-use. Invitees never read the invites table, and a preview shows only the circle name and inviter.
- A game link is off until the host opens one for a live check-in. Before a guest takes a spot it shows only the host's first name, the spots left and the end time. The place and note appear only to a guest who holds a spot, and stop when the host removes them, the check-in ends or time runs out.
- Spots are taken one at a time under a row lock, so a link for one spot can't let in two. Friends who tap "I'm coming" use the same count.
- Usual circles per spot are suggestions only: the audience step never preselects.
- `anon` has no table access. RLS helpers live in a non-exposed `private` schema.
