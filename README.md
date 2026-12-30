# Postmark

[![Sponsor](https://img.shields.io/badge/Sponsor-charles2ke-ea4aaa?logo=githubsponsors)](https://github.com/sponsors/charles2ke)

A small, browser-based digital stamp collection.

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
Collection data and photos are stored in the browser's local storage; there is
no application server, account system, or external service.

The GitHub Pages workflow publishes the site when changes reach `main`. There
are no environment-specific settings or secrets. Pull requests run
`npm test` and `npm run check`; run the same commands locally before submitting
a change. See [CONTRIBUTING.md](CONTRIBUTING.md) and
[docs/production-readiness.md](docs/production-readiness.md).

## Using your collection

- Add a stamp with a photo from your device or camera, a country, and an estimated
  value in US dollars. The initial collection contains removable examples.
- Search the collection or group it by country or price. Data is saved in this
  browser's local storage; clearing browser data or switching devices will remove
  access to it. Storage space depends on the browser.
- Share a collection by downloading its JSON file and sending it to someone you
  trust. They can import it into Postmark; importing replaces their current
  collection. The file includes photos and stamp details.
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

<img src="docs/screenshots/add-stamp.png" width="584" alt="The Add a stamp dialog with a photo chosen and the name, country, estimated value, and year filled in">

### Rarest stamps

![The Rarest stamps page, listing rare stamps from around the world sorted from rarest first](docs/screenshots/rare.png)

### Grouping by price

![Example stamps grouped by price into Under $25 and $25 to $99.99](docs/screenshots/group-by-price.png)

### Sharing a collection

<img src="docs/screenshots/share.png" width="584" alt="The Share your collection dialog, with a privacy note and a Download collection button">

### Requesting a physical stamp

<img src="docs/screenshots/request-physical.png" width="584" alt="The Request a physical stamp dialog for Mount Fuji, with fields for the seller's email and delivery details">

### On small screens

<img src="docs/screenshots/mobile.png" width="300" alt="Postmark's My collection page on a 390-pixel-wide screen">
