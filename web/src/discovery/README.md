# Curated Discovery

This is a standalone static view so the Discovery track does not change Motion's app shell. From `web/`:

- `npm run dev` → open `http://localhost:5173/src/discovery/`.
- `npm exec -- vite build src/discovery --base=./ --outDir ../../../artifacts/discovery-build` → standalone output in the repo's ignored `artifacts/discovery-build/` directory.
- `node --test src/discovery/filters.test.mjs` → filter coverage (Node 22.18+).

The catalog is fictional and bundled with the view. Distance bands are assigned relative to an illustrative town center; nothing uses the visitor's location. There is no service, live feed, or sign-in. The normal Motion build does not publish this standalone page.
