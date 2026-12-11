# Inputs for a Claude project (claude.ai → Projects → Create project)

**Name:** Motion

**Description (what the project is for):**
iPhone-first app that turns "I'm already here, come join" into real hangouts. Web app on Vercel, Supabase Auth + Postgres with row-level security. Repo: colby512/Motion.

**Instructions:** paste the whole of `INSTRUCTIONS.md` (in this folder) into "Set project instructions".

**Knowledge (Add content → GitHub → colby512/Motion, branch `main`).** Select only these, so the context stays small and current:
- `CLAUDE.md` (guardrails and design rules)
- `README.md` (how it works, how to run and test)
- `docs/GOAL.md` (product brief and roadmap)
- `docs/PARALLEL_PLAN.md` (who is doing what)
- `docs/claude-project/STATUS.md` (what's live, what passed, what's next)
- `docs/SUBMISSION.md` (deadline tracker and submit checklist)
- `supabase/migrations/` (the whole folder: schema and access rules)
- `web/src/` (the whole folder: the app)
- `tests/access.test.mjs` and `tests/circles.test.mjs` (the access rules as tests)

Click "Sync" on the GitHub source after each merge so the project sees the latest code.

**Connectors to turn on in the project's chats:** GitHub, Supabase, Vercel, Mobbin. Add Dreambase (custom connector `https://app.dreambase.com/mcp`) once you've signed up.
