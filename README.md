# Oceanus Archive

An editable catalogue of Casio Oceanus watches, seeded from the
"Casio Oceanus Lineup (2004–2026)" spreadsheet (Master Lineup tab).

Live at https://casio-oceanus.vercel.app (Vercel + Postgres + Vercel Blob).
Locally it needs Node 22.5 or newer and uses SQLite, no services required.

```sh
npm install
EDIT_PASSWORD=pick-something node server.js
# open http://localhost:3000
```

The first run creates `data/oceanus.db` (SQLite) and fills it from
`seed/lineup.json`. Photos uploaded through the site go to `data/uploads/`.
Back up the `data/` folder and you have backed up everything.
To start over from the spreadsheet, delete `data/oceanus.db`.

## How it's organised

- **Line** (Classic, Manta, GPS Hybrid, Cachalot, Ladies & Dress)
- **Model family**: one row of the spreadsheet, e.g. `OCW-S7000 / S400`,
  with year, module and notes
- **Reference**: each individual code, e.g. `OCW-S7000-1AJF`. The
  spreadsheet's shorthand (`OCW-T100TD-1AJF/7AJF`) is expanded into separate
  references on import (`src/references.js`). Photos can go on a model or on
  any single reference.

Watches without a photo get a drawn dial. Its dial colour comes from the
reference code (`-1` black, `-2` blue, `-5` brown, `-7` white) and the case
from the suffix (`B`/`TB` black IP, `G`/`PG` gold), so it stays informative.

## Editing

Anyone can browse. "Log in to edit" asks for a name (shown in each entry's
history) and the `EDIT_PASSWORD`. Editors can add, change and delete models
and references and upload photos (resized in the browser before upload).

Layout: toggle **List / Tiles** at the top right. The choice is remembered,
and `?view=tiles` or `?view=list` in the URL forces one.

## Hosting

**Vercel (current):** `api/index.js` serves `/api/*` (see `vercel.json`);
`public/` is served as static files. Environment variables in the Vercel
project:

- `DATABASE_URL` (or `POSTGRES_URL`): Postgres connection string, e.g. Neon
  from the Vercel Marketplace or Supabase. Tables are created and seeded from
  `seed/lineup.json` on the first request.
- `BLOB_READ_WRITE_TOKEN`: added automatically when a Vercel Blob store is
  connected to the project. Photos are stored there.
- `EDIT_PASSWORD`: the password for editing. Without it, the site is read-only.
- `SESSION_SECRET`: any long random string; signs login cookies.

Deploy with `npx vercel deploy --prod`.

**Own Linux server:** copy the folder, `npm install`, run
`EDIT_PASSWORD=… PORT=3000 node server.js` under systemd or pm2, with Caddy or
nginx in front for HTTPS. Without `DATABASE_URL` it uses SQLite in `data/`
(`DATA_DIR=/var/lib/oceanus` moves it); without a Blob token, photos go to
`data/uploads/`.

Code map: `src/api.js` (routes, login), `src/db.js` (SQLite),
`src/store-pg.js` (Postgres), `src/photos.js` (Blob or local photos),
`src/references.js` (shorthand expansion).
