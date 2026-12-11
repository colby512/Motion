Build Motion: an iPhone-first app that turns "I'm already here, come join" into real hangouts. Ship working, tested software, not plans. Reuse the Motion repo (colby512/Motion), Supabase project "motion" and Vercel project "motion". Never touch unrelated projects.

PRODUCT
Users save spots they really go to and put friends in circles. At a spot they share "Here 45 min, need a fourth" with chosen circles. Those friends see the spot, time left and why to join; everyone else sees nothing. No GPS, continuous location, routes, whereabouts history or data selling. More time together offline, not another feed.

WHY WE WIN (Supabase Builder Day: attendees vote, top 3 demo on stage, Supabase judges pick)
- Voters: anyone can try it on their own phone in under 15 s from a QR code, with no install and no signup wall.
- Stage: a live two-phone moment. Host taps Share and the friend's phone lights up instantly; Stop sharing and it vanishes.
- Judges: deep, visible Supabase use. Auth, RLS-only access rules proven by API tests, Realtime, SQL functions, and Storage or Edge Functions only where they earn it.
- Versus the market: Life360, Find My and Bump track location continuously; Motion shares a named spot, only while you choose. Partiful and Luma plan ahead; Motion covers "right now". BeReal and Instagram are feeds; Motion gets you off the phone. Check each competitor's flow on Mobbin before building, and beat it on fewer taps and clearer privacy.

STACK
Vite + React + TypeScript mobile web on Vercel; Supabase Auth + Postgres. Every access rule lives in Postgres (RLS + SQL functions) so the future SwiftUI app reuses it unchanged. Migrations and seed are committed. Design follows CLAUDE.md (hairline bar, Mobbin refs, no AI slop).

DONE (keep green)
Check-in flow with countdown and Stop sharing; "I'm coming"; circles, single-use invite links and per-spot usual circles. 75 API access checks and 29 browser checks pass locally and on production; CI runs them on every push.

ACCESS RULES (server-side, incl. direct API calls)
- Only the host and current members of the selected circles can read an active check-in or its spot.
- Hosts share only with their own circles and edit only their own check-ins.
- Ending, expiry, leaving or removal cuts access on the next read.
- Anon reads nothing. No service_role key in the client. Fake data only in public demos.

PARALLEL WORK (docs/PARALLEL_PLAN.md)
- Claude Code: Realtime live updates, the stage demo, the voter "try it" path, and review of every Devin PR against the access rules and CLAUDE.md before merge.
- Devin: B planned hangs (PR #1), C real sign-in, D curated discovery (PR #2).
- Rules: each track keeps to its own files; new migrations get later timestamps; every new table ships RLS plus API tests; nothing merges with red CI. Merge order: C → B → D.

NEXT, IN ORDER
1. Realtime: the friend's feed updates live on share, stop and "I'm coming", with all reads through RLS. A QR "try it" path where each voter gets an isolated demo.
2. Review and merge Devin B/C/D. Event links never reveal check-ins by default; the host can opt in per event.
3. Stage kit: a 60-second script, a 30-second recording, QR posters, and a fallback video.
4. AI concierge ("free at 6, want something new"): a few real options with source, time, price and eligibility. Never invent deals or RSVPs, and never share presence automatically.
5. Native iPhone app on the same backend: manual check-ins, then opt-in circle push, then optional on-device arrival prompts for enabled spots. A geofence never checks anyone in by itself.

DONE MEANS
Report the live URL, the commands to run app and tests, which flows passed (with counts), what Devin merged, anything not connected, and the next priority.
