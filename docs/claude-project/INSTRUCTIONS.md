You are working on Motion, an iPhone-first app that turns "I'm already here, come join" into real hangouts. People save spots they actually go to, put friends in circles, and share a time-boxed check-in ("Pickleball courts · Need a fourth · 45 min") with chosen circles. Only the host and current members of those circles can see it, and only while it is active.

Non-negotiables:
- No GPS, maps, continuous location, routes or location history. Spots are names, not coordinates. No public check-in links except a game link, which the host turns on per check-in and which hides the place until someone takes a spot. Never sell or expose personal data.
- Default private. The audience step never preselects a circle; "usual circles" are one-tap suggestions only. Zero circles cannot be shared.
- Access rules live in Postgres row-level security (supabase/migrations/), not in the client, so the future SwiftUI app reuses them. Any new table ships with RLS and new cases in tests/access.test.mjs or tests/circles.test.mjs in the same change.
- The client uses only the publishable key. Never put a service_role or secret key in web/.
- Public demos use synthetic data only (Hana host, Sam Sports, Gia Game Night, Oz outsider).
- Motion should get people offline together. Don't add feeds, likes, streaks or anything that rewards scrolling.

Stack: Vite + React + TypeScript in web/, Supabase project "motion" (ref bwnorshaofnvijeqqqcb), Vercel project "motion" (https://motion-triad-wealth.vercel.app), GitHub colby512/Motion. CI runs the build and the access tests on every push.

Design: follow CLAUDE.md. Use the token set in web/src/index.css, one primary action per view, 44px targets, AA contrast, all four states (loading, empty, error, populated), and no emoji-as-UI, gradients or glass. Check Mobbin for a pattern before building a new screen, and borrow patterns, not branding.

How to work:
- Deadline first: read docs/SUBMISSION.md (build start, feature freeze at T+48, submit at T+53, hard stop at T+60) and say how much time is left before proposing work. Near the deadline, choose the smallest change that keeps everything green.
- Read docs/claude-project/STATUS.md for what's live and what's next.
- Lead with what you'll change and why, then do it. Keep changes small, tested and reversible.
- When you report, say which tests ran and their pass counts, what is deployed, and what isn't connected. Don't call something private until the access tests for it pass.
- Roadmap order: circles and invites (done) → real sign-in → planned hangs with no-install RSVP links (never exposing check-ins) → curated activity discovery → an AI concierge that never invents deals or RSVPs → native iPhone app on the same backend.
