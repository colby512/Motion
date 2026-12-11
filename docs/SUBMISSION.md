# Submission tracker (read this first, every session)

Event: Supabase Builder Day. Attendees vote, the top 3 per city demo on stage, judges pick; Supabase picks the global winners.

| Mark | Time (UTC) | Local (CST, UTC−6) | What happens |
|---|---|---|---|
| T0 build start | 2026-12-11 00:22 | 6:22 pm | ASSUMPTION: repo's first commit. Change this row if the official start differs. |
| T+48 feature freeze | 01:10 | 7:10 pm | No new features. Fix, test, deploy only. |
| T+53 **submit** | 01:15 | 7:15 pm | Submit with the checklist below green. |
| T+60 hard stop | 01:22 | 7:22 pm | Last safe moment. Never submit after this. |

Run `node scripts/deadline.mjs` for the time left and the next action.

## Submit checklist
- [x] Live URL loads on a phone: https://motion-triad-wealth.vercel.app
- [x] CI green on `main` (build + API access tests)
- [x] Production browser suites pass (`BASE_URL=https://motion-triad-wealth.vercel.app node tests/e2e.mjs`)
- [x] Demo video: `docs/motion-demo.mp4`
- [x] Repo public link: https://github.com/colby512/Motion (README explains run + tests)
- [x] One-line pitch: "Share where you already are, only with the friends you choose, only while you're there."

## Rules for agents near the deadline
- After feature freeze, merge nothing that hasn't passed CI and the production suites.
- An unmerged Devin PR stays unmerged; mention it as "in progress".
- If production breaks, roll back on Vercel to the last good deployment before anything else.
