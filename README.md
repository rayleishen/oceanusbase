# Oceanus Archive

A catalogue of Casio Oceanus watches, first imported from the
"Casio Oceanus Lineup (2004–2026)" spreadsheet (Master Lineup tab).

Live at https://casio-oceanus.vercel.app (Vercel project `oceanusbase`).

**To add or change watches and photos, see [EDITING.md](EDITING.md).**

## How it works

- `content/watches/<line>/*.md`: one file per watch family (Model, Year,
  Module, References, Notes). `_line.md` in each folder describes the line
  and its position (`Order`).
- `content/photos/`: photos, matched by file name to a reference code
  (`OCW-S7000-1AJF.jpg`) or a watch file (`OCW-S7000-S400.jpg`).
- `build.js` reads `content/` and writes `public/data/catalog.json` and
  `public/photos/`. It stops with a clear message if a file is unreadable,
  so a bad edit never replaces the live site.
- `public/` is a static site (vanilla JS, no framework): list and tile
  layouts, search, a drawn dial for watches without a photo (colour from the
  reference code: `-1` black, `-2` blue, `-5` brown, `-7` white; case from the
  suffix: `B`/`TB` black IP, `G`/`PG` gold).

Vercel runs `node build.js` on every push to `main` and serves `public/`
(see `vercel.json`). There's no server, database or login: editing access is
whoever can push to this repo.

## Preview locally

Node 22+, nothing to install:

```sh
node server.js   # builds, then serves http://localhost:3000
```
