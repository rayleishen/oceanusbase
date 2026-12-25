# How to add or change a watch

Everything on the website comes from the files in this GitHub repository.
When you save a change on GitHub, the website updates by itself about a
minute later. You only need a web browser and your GitHub account.

If you ever make a mistake, nothing is lost. GitHub keeps every earlier
version, and Raymond can undo any change.

## Where things are

- **`content/watches/`** has one folder for each line: `early`, `classic`, `manta`,
  `gps`, `cachalot`, `ladies` and `pair` (Pair Models: matching sets, with each
  watch also kept in its own line).
- Inside each folder there is **one file per watch family**, for example
  `content/watches/manta/OCW-S4000.md`.
- **`content/photos/`** holds the pictures.

A watch file looks like this:

```
Model: OCW-S4000
Year: 2018
Module: 5542

## References

- OCW-S4000-1AJF
- OCW-S4000C-1AJF (Edo Kiriko)
- OCW-S4000S-1AJR

## Notes

First Manta with Bluetooth and hand-cut Edo Kiriko sapphire glass bezels.
```

- The first lines are **Model**, **Year** and **Module**. Keep the word, the
  colon, then the value. Model is the only one that must be filled in.
- When you know the month, write it in front of the year, for example
  `Year: June 2009` or `- OCW-S1300-1A (June 2009)`. The Series page shows only
  the year (2009); the watch and reference pages show the month too.
  Spell the month out in full (February, not Feb); the website also shows
  any short form in full.
- Module numbers on the website are links: clicking one lists every reference
  with that module, grouped by model number, then by release date. For a watch with two modules write
  `Module: 4766 / 5012`; a `?` after a number is ignored for the link.
- **Pair** entries (in `pair/`) need no Year or Module line: the website takes
  both from the two watches' own pages. Same year: one date (the more exact
  one); different years: both, men's first ("March 2014 / March 2012").
- Every watch page also shows a **Manual** row under Module, linking to Casio's
  English, Japanese (日本語) and Chinese (中文) manuals for each module number.
  It is made from the Module line, so there is nothing to add. A language Casio
  has no manual for shows grey; those are listed in `content/manuals.md`.
- A reference can have its own module when it differs within a series: add
  `Mod. 3731` inside its brackets, for example `- OCW-500TDJ-1A (2004, Mod. 3731)`.
  Its own module is shown on its page and decides which module page lists it.
  List all the series' modules on the `Module:` line, e.g. `Module: 3731 / 3732`.
- **Case and bezel, Band and Crystal** show as three rows under Manual. They
  are worked out from the rules in `content/materials.md` (Titanium or
  Stainless Steel by series, Leather when the letters after the model number
  contain an L, the crystal by module number), so a new watch needs nothing
  extra. To set one differently, write `Band: Titanium` under Module (whole
  series) or inside a reference's brackets: `- OCW-T2600L-1A (2018, Band: Titanium)`.
  The Crystal row is still written `Glass:` in the files.
- **Case size and Weight** show as two rows after Band. Put them in the header,
  under Module, in Casio's own units: `Size: 47.5 × 42.8 × 9.5 mm` and
  `Weight: 83 g` (the website shows it in mm too). Every reference in the
  series uses these. A reference that differs (a leather band is lighter, a
  limited edition can be thicker) gets its own inside its brackets, for example
  `- OCW-T2600L-1A (2023, Size 48.2 × 42.8 × 10.7 mm, Weight 56 g)`.
  When only the diameter is known, write it alone: `Size 37 mm`.
  Leave a line out when you do not know it: the page shows "—".
- **Lug width** shows under Weight (not on Vintage or Ladies watches). Put it
  in the header as `Lug width: 22 mm`. A reference with a different band gets
  its own inside its brackets: `- OCW-T2600L-1A (2023, Lug width 21 mm)`.
  A watch with fixed lugs whose band cannot be changed gets `Lug width: Integrated`.
  Casio does not publish lug width, so the first values came from dealer
  listings (mostly Mastersintime) and are worth checking with a ruler.
- Years are links too: clicking one lists every reference released that year,
  by month. A reference without its own year isn't listed on any year page.
- References are always listed in this order: model number first (the plain
  number before ones with letters), then the letters A–Z, then the colour code
  by its digit 1–9 (-1A, -1A2, -2A, -7A). The order in the file doesn't matter,
  except in Pair entries, which keep the order you write.
- Section names (Early Era, Manta, 3 Hands …) are links too: each section has
  its own page at `#/section/<folder name>`, for example `#/section/early`.
- Under **References**, put one reference per line, each starting with `- `.
  You can add a short note in brackets after the code.
- Under **Notes**, write anything you like. Blank lines are fine.

## The website's pages

The menu at the top (and the ☰ button on a phone) has: Search, Series (the
list of every watch), Module, Manual, Release (by year), Limited Edition,
Compare (two references side by side) and About. They are all built from the
watch files, so there is nothing extra to keep up to date:

- **Home page:** the big pictures at the top (up to four) and the photos on the
  series cards (and the order of the cards) are chosen in `content/home.md`; change a photo name there to
  swap one. Each big picture opens its own section. A series card not listed
  there uses the photo of the newest watch in that series. "Latest releases"
  are the newest dated references that have a photo.
- **Banner cut-outs:** the big banner watches sit straight on the blue
  background, without their white photo background. For that, each one needs
  a cut-out copy: a PNG with a see-through background, named after the
  reference (`OCW-G2000S-1A.png`) and uploaded to `content/photos/home/`.
  On a Mac, open the photo in Preview, choose Tools > Remove Background, then
  File > Export as PNG. Without a cut-out, the banner shows the normal photo
  on a white card.
- **Wording on the site:** no apostrophes (write "Casio Oceanus", "is not",
  "the Casio manuals").
- **Limited Edition:** any reference whose note contains the word "Limited",
  e.g. `- OCW-S5000C-1A (2021, Worldwide Limited 1,500 pieces)`.
- **Anniversary Models** (in the ☰ menu, under Limited Edition): any reference
  whose note contains the word "Anniversary". Write it before the edition,
  e.g. `- OCW-T6000SG-2A (November 2024, Oceanus 20th Anniversary, Worldwide Limited 500 pieces)`.
  The reference page shows "Oceanus 20th Anniversary | Worldwide 500 pieces";
  cards show each part on its own line. Do not repeat it in the description.
  Baselworld and FIFA World Cup work the same way, after the anniversary if there is one, e.g.
  `- OCW-S5000S-2A (June 2019, Oceanus 15th Anniversary, Baselworld 2019, Worldwide Limited 200 pieces)`.
  If the count is unknown, write `Limited edition` instead, so it still appears in the Limited Edition list.

## Change an existing watch

The quickest way: open the watch on the website and click
**"Edit this page on GitHub"** at the bottom of its description.

Or on GitHub:

1. Go to `content/watches/`, open the line's folder, then click the watch file.
2. Click the **pencil icon** (top right of the file).
3. Make your changes.
4. Click **Commit changes…** (green button). In the box, write a few words
   about what you changed, for example "Added S4000 Edo Kiriko note".
   Leave "Commit directly to the main branch" selected, then click
   **Commit changes**.

## Add a new watch

1. Go to the line's folder, for example `content/watches/manta/`.
2. Click **Add file → Create new file**.
3. Name the file after the model, ending in `.md`, for example
   `OCW-S8000.md`. Use letters, numbers and dashes, no spaces or slashes.
4. Copy the example above into the box and fill it in.
5. Click **Commit changes…**, then **Commit changes**.

Watches are listed by year automatically, so it doesn't matter what order
the files are in.

## Change the order of watches

Watches in a line are shown oldest first, by their Year (the month counts too; a year without a month comes before that year's months). When two watches
have the same year, you can add a line such as `Sort: 1` under `Module:`.
Lower numbers come first; watches without it count as 50. To put a watch at the very top of its line
whatever its year, use a negative number such as `Sort: -1`.
To place a watch right after another one whatever the years, add a line such as
`After: OCW-T2600-T2610` (the other watch's file name, without `.md`).

Classic and Manta are different: they are listed by module number, lowest first, because
their `_line.md` has the line `Model order: module`. Watches with the same module stay
oldest first, and there `After:` still works; between different modules it is ignored.
For a one-off exception to the module order, use `Always after:` instead (OCW-T2600 has
`Always after: OCW-T2500`).

To show a watch in a second line as well (for example the 3 Hands section), add a
line such as `Also in: three-hands` under `Model:`. The watch stays in its own line too.

## Add a description to one reference

Every reference has its own page on the website (click it on the watch page).
To write a description for it:

1. On GitHub, open the `content/references` folder, click **Add file →
   Create new file** and name it after the reference, for example
   `OCW-500TDJ-1A.md`.
2. Type the description. Plain text is fine, and blank lines make paragraphs.
3. Click **Commit changes**.

Once a description exists, the same link says **"Edit this description on
GitHub"**. The file name must match the reference code exactly as it is
written in the watch file.

The year shown on a reference page is the number in brackets after the code
in the watch file, for example `- OCW-500TDJ-1A (2005)`.
Anything after the year, separated by a comma, appears as an extra line under
it, for example `- OCW-S340H-1A (2019, Worldwide Limited 500 pieces)`. If
there is no year, just write the note: `- OCW-S340H-1A (Worldwide Limited 500 pieces)`.

## Add a photo

The website finds a photo by its **file name**, so name the photo after the
reference code it shows:

- `OCW-S4000C-1AJF.jpg` appears on reference OCW-S4000C-1AJF, and is
  used as the main picture for that watch family if it has none of its own.
- To set the main picture of a family, name the photo like the watch file:
  `OCW-S4000.jpg` for `OCW-S4000.md`.

Photos can be `.jpg`, `.png` or `.webp`. Smaller is better: under 1 MB is
ideal. Phone photos are usually fine.

To upload:

1. Rename the photo on your computer, for example to `OCW-S4000C-1AJF.jpg`.
2. On GitHub, open the `content/photos/` folder.
3. Click **Add file → Upload files**, drag the photo in, then click
   **Commit changes**.

To add more photos of a reference (for example the caseback), upload them as
`<REF>-2.jpg`, `<REF>-3.jpg`… such as `OCW-511LJ-1A-2.jpg`. They show side by
side in a row under the main photo on that reference's page only, in number
order, and a click opens them full size.

A pair takes extra photos the same way, named after its watch file, such as
`OCW-T150-OCW-70PJ-2.jpg`. They show on that pair's page, where
a click opens them full size.

For a sharper picture, also upload a high resolution version with the same name
to `content/photos/large/`. It is used on the reference page, in the photo viewer
and on Compare. Lists and cards keep using the small photo in `content/photos/`.

To replace a photo, upload a new one with the same name. To remove one,
open it in `content/photos/`, click the **…** menu, then **Delete file**.

## Delete a watch

Open its file, click the **…** menu (top right), then **Delete file**, and
commit.

## If the website doesn't update

Wait two minutes and refresh. If it still hasn't changed, the most likely
cause is a watch file whose first line isn't `Model: ...`. The website
keeps showing the previous version until that is fixed, so nothing breaks.
Raymond can see the exact message in Vercel.
