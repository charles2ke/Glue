# Contributing

## Set up

- Python 3 is required to run the site locally: `npm start`, then open
  <http://localhost:8000>.
- Node.js 24 is required for checks: `npm test` and `npm run check`.
- The project has no npm dependencies, so no install step is needed.

## Changes

Keep the app static and dependency-free where practical. Add tests for changes
to collection validation or import behavior, and run both checks above before
opening a pull request. Pull requests are checked automatically; changes to
`main` are deployed to GitHub Pages.

For security-sensitive changes, follow [SECURITY.md](SECURITY.md) rather than
opening a public issue with details.
