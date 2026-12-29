# Postmark

A small, browser-based digital stamp collection.

**Postmark** is the name of the app. **Glue** is only the name of this repository
and its web address, kept so that existing links and saved collections (which
browsers tie to the address) keep working.

Live site: <https://charles2ke.github.io/glue/>. Pushes to `main` are deployed to
GitHub Pages by `.github/workflows/pages.yml`.

![Postmark's My collection page, showing collection totals, search and grouping controls, and example stamps](docs/screenshots/collection.png)

## Run locally

Run `npm start` (requires Python 3), then open <http://localhost:8000>.
Node.js 24 is needed to run the automated checks. No account, server-side
storage, or installation of dependencies is required.

## Architecture and deployment

Postmark is a static site: `index.html`, `app.js`, and `collection.js` implement
the collection, while `rare.html` and `rare.js` implement the reference gallery.
`sw.js` and `manifest.webmanifest` make the site installable and usable offline;
when adding a file the site needs, also add it to the list in `sw.js`.
Collection data and photos are stored in the browser's local storage; there is
no application server, account system, or external service.

The GitHub Pages workflow publishes the site when changes reach `main`. There
are no environment-specific settings or secrets. Pull requests run
`npm test` and `npm run check`; run the same commands locally before submitting
a change. See [CONTRIBUTING.md](CONTRIBUTING.md) and
[docs/production-readiness.md](docs/production-readiness.md).

## Using your collection

- Add a stamp with a photo from your device or camera, a country, a quantity, and
  an estimated value. The initial collection contains removable examples.
- Optionally record condition and faults, Scott, SG, Michel and Yvert numbers,
  denomination, colour, perforation, watermark, theme, set, purchase details, and
  notes. Use **Edit** to change a stamp later.
- Values are approximate estimates or catalogue benchmarks that you enter, not
  offers. If you add mint, unused, or used benchmarks, the one matching the stamp's
  state is used in totals. Each currency is totalled separately, without conversion.
- Search across all of these details, or group by them. Grouping by set shows
  progress such as "7 of 12". Use **Show** to see duplicates, stamps for swap, your
  want list, or the trash. Wanted stamps need no photo and are not counted in totals.
- Catalogue search links in the add form open a Google search containing the
  country, year, and denomination you entered. Nothing is sent until you select one.
- Removing a stamp moves it to the trash for 30 days, and you can undo it.
- Download the whole collection, or only your swap, want, or duplicates list, as a
  Postmark file (JSON) or a CSV spreadsheet. The whole collection includes purchase
  details and notes; the other lists leave them out. CSV files have no photos.
- Import a Postmark file by merging it into your collection or replacing it.
  Merging lists possible duplicates and lets you choose what to do with each. A
  **Keep mine** prevents another import from replacing that record; a separate
  **Add to my quantity** choice can still increase its quantity. A backup of your
  current collection downloads first unless you turn that off.
- **Print album pages** prints the stamps currently shown, without purchase details
  or notes.

### Keeping your collection safe

Data is saved in this browser's local storage; clearing browser data or switching
devices will remove access to it. Photos are resized when added, and the page shows
approximately how much of a typical 5 MB limit is used. The real limit depends on
the browser. Postmark reminds you to download a backup after many changes, after
two weeks with changes that are not backed up, or when storage is nearly full. The trash is not
included in backups.

### Using it offline

After one visit, Postmark opens without a connection. Your browser may also offer
to install it as an app.

### Requesting a stamp

- Use **Request physical** to prepare an email to a seller of your choice with
  your delivery details. Postmark does not sell stamps, process payments, or
  arrange shipping; confirm those details directly with the seller.

## Browsing the rarest stamps

Open **Rarest stamps** from the sidebar (or **Browse the rarest stamps** on the
home page) to explore a reference gallery of some of the world's rarest stamps,
such as the British Guiana 1c Magenta and the Inverted Jenny. Search by name,
country, or year, filter by region, and sort by rarity, age, or name. The gallery
is for browsing only and is separate from your collection. Illustrations are
decorative, and known-copy counts and sale figures are approximate.

## Screenshots

### Adding a stamp

<img src="docs/screenshots/add-stamp.png" width="584" alt="The Add a stamp dialog with a photo chosen, stamp details filled in, and catalogue search links">

### Rarest stamps

![The Rarest stamps page, listing rare stamps from around the world sorted from rarest first](docs/screenshots/rare.png)

### Grouping by price

![Example stamps grouped by price into Under $25 and $25 to under $100](docs/screenshots/group-by-price.png)

### Sharing a collection

<img src="docs/screenshots/share.png" width="584" alt="The Share your collection dialog, with a privacy note, list and file type choices, and a Download button">

### Importing a collection

<img src="docs/screenshots/import.png" width="584" alt="The Import a collection dialog, with merge and replace choices, possible duplicates, and a backup option">

### Requesting a physical stamp

<img src="docs/screenshots/request-physical.png" width="584" alt="The Request a physical stamp dialog for Mount Fuji, with fields for the seller's email and delivery details">

### On small screens

<img src="docs/screenshots/mobile.png" width="300" alt="Postmark's My collection page on a 390-pixel-wide screen">
