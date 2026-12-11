Build Motion: an iPhone-first app that turns "I'm already here, come join" into real hangouts. Ship a working, tested mobile web app tonight, not a plan. Inspect the folder first; reuse the existing Motion repo and its Supabase project, else start fresh. Never touch unrelated projects.

PRODUCT
Users save spots they really go to and create circles. At a spot they share "Here 45 min, need a fourth" with chosen circles. Those friends see the spot name, time left and why to join; everyone else sees nothing. No GPS, continuous location, routes, history of whereabouts, or data selling. Goal: more time with friends offline, not another feed.

STACK
Vite + React + TypeScript mobile web, Supabase Auth + Postgres, hosted on Vercel. Every access rule lives in Postgres (RLS + SQL functions) so a future SwiftUI app reuses it unchanged. One client only. Commit migrations and seed to the repo.

MVP
- Thumb-friendly Home: "Happening now", my spots, one big "Check in".
- Flow: spot → circle(s) → optional invite → duration (45 min default) → preview exactly who can see it → Share. Then show a countdown and "Stop sharing". Nothing preselected; zero circles can't be shared.
- Real sign-in and DB reads/writes. Tables: profiles, spots, circles, circle_members, check_ins, check_in_audiences. One generic model.
- Seed fake users: host, Sports friend, Game Night friend, outsider. Demos: "Pickleball courts · Need a fourth · 45 min" (Sports); "Mahjong night · One seat open · Beginners welcome" (Game Night).

ACCESS RULES (server-side, incl. direct API calls)
- Only the host and current members of selected circles can read an active check-in or its spot.
- Hosts share only with their own circles and edit only their own check-ins; host_id is immutable.
- Ending, expiring or removing someone from a circle cuts access on the next read.
- Anon reads nothing. No public check-in links, no service_role key in the client, fake data only in public demos.

ORDER (about 90 min)
1. Scaffold, Supabase schema + RLS, first page.
2. One full host → friend check-in through the real DB.
3. Scripted access tests via the API as host, each friend, outsider and anon: reads, cross-owner writes, stop, expiry, membership removal. Don't call it private or show real data until they all pass. Re-run them against the deployed preview.
4. Deploy to Vercel. If blocked, keep local working and name the exact missing access. If auth or deploy stalls, ship a clearly labeled fake-data preview.
5. Then the top stretch item you can finish, phone-layout polish, and a 30-second demo recording. Cut maps, realtime and animation before access tests.

NEXT, IN ORDER
1. "I'm coming" on a check-in, visible only to the host and its audience. Then create circles, invite members, and per-spot default circles.
2. Planned hangs: simple event, no-install RSVP link, optional time/place vote. Event links never reveal check-ins.
3. Discovery: curated pickup games, run-club coffee, language exchange, coworking, jam sessions, FPV/videography meetups, filtered by interest, time, distance and skill. No scraping, no feed.
4. AI concierge ("free at 6, want something new") returns a few real options with source, time, price and eligibility. Never invent deals or RSVPs, and never share presence automatically.
5. Native iPhone app on the same backend: manual check-ins, then opt-in circle push, then optional on-device arrival prompts for explicitly enabled spots. A geofence never checks anyone in by itself.

DONE MEANS
Report the live URL (or local run steps), the commands to run app and tests, which flows passed (with test output), anything not connected, and the next priority. Start with the smallest real check-in.
