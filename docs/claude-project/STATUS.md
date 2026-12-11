# Motion status

Live: https://motion-triad-wealth.vercel.app (demo accounts only, synthetic data)

## Done and tested
- Check-in flow: spot → circles (nothing preselected) → why and invite note → duration (45 min default) → preview of exactly who sees it → share, with countdown and Stop sharing.
- "I'm coming", visible only to the host and the check-in's audience.
- Circles: create, rename, delete; members can leave; owners remove members.
- Invite links (`/join/<code>`): single-use, 7-day, revocable, 128-bit random. The invitee signs in, sees "Hana invited you to Sports", and joins.
- Per-spot usual circles, offered as a one-tap suggestion and never preselected.
- Realtime: friends' feeds update in about 1 s on share, stop and "I'm coming". The database sends empty pings on private channels, authorized by RLS on realtime.messages, and every read still goes through RLS.

## Test counts (all passing)
- tests/access.test.mjs: 39 (API, as host, friends, outsider and anon)
- tests/circles.test.mjs: 36 (API)
- tests/e2e.mjs: 16 (browser, iPhone viewport, local and production)
- tests/e2e-circles.mjs: 13 (browser)
- tests/e2e-live.mjs: 4 (browser, realtime)

## Not done
- Real sign-in (magic link or Sign in with Apple). Only demo accounts exist, so anyone can post as Hana on the public demo.
- Leaked-password protection is off in Supabase Auth (dashboard setting).
- Dreambase isn't connected yet.

## Next
1. Real sign-in and onboarding (track C).
2. Planned hangs with RSVP links (track B).
3. Curated discovery (track D).
