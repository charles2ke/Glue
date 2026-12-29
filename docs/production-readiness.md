# Production-readiness checklist

Postmark is a browser-only static site deployed on GitHub Pages, not a hosted
application service. The distinctions below are intentional: requirements for
servers, accounts, or package releases do not apply to this architecture.

| Area | Status | Notes |
| --- | --- | --- |
| Dependency updates | N/A | The app has no third-party npm dependencies. Dependabot checks GitHub Actions weekly and monitors npm dependencies if any are added. |
| Vulnerability remediation | Partial | There are no npm packages to audit. GitHub CodeQL analysis is enabled and the latest PR analysis completed successfully. The security-alert APIs were inaccessible during this review, so repository-wide open alert status still needs an owner check. |
| Pinning and lockfiles | N/A | There is no npm dependency graph to lock. Workflow actions use version tags and are covered by weekly Dependabot updates; immutable commit-SHA pinning is not configured. |
| CI | Done | Pull requests and pushes to `main` run the collection tests and JavaScript syntax checks. The site has no compilation/build step. |
| Core tests | Partial | Node's built-in test runner covers collection validation, defaults for older data, merging, totals, CSV export, trash, backup reminders, image-data restrictions, and duplicate imported IDs. There are no automated browser end-to-end tests. |
| Secrets | N/A for runtime | The site has no server credentials or secret-backed configuration. The changed files were scanned for secrets; historical secret-scanning status could not be verified because the alert API was inaccessible. |
| Authentication and authorization | N/A | There are no accounts, server APIs, or shared server-side collections. Each collection belongs to its browser profile. |
| Input validation | Done | Stamp fields and imported image data are validated; imports also reject duplicate IDs. |
| Code scanning | Done | GitHub CodeQL analysis runs for pull requests; the latest PR analysis completed successfully. |
| Observability and health checks | N/A | GitHub Pages serves static files; there is no application process, API, or service health endpoint to instrument. |
| Environments and configuration | N/A | There are no runtime environment variables or server environments. Local use and the `main`-branch Pages deployment are documented in the README. |
| Documentation | Done | README setup, architecture, and deployment guidance; contribution instructions; Apache-2.0 license; and security reporting guidance are present. |
| Releases, changelog, reproducible builds | N/A | The project deploys source files directly and has no compiled artifact or formal versioned release process. The Git revision is the deployed source. |
| Timeouts, retries, graceful shutdown | N/A | The app makes no application-server or remote API requests and has no long-running process to shut down. |
| Load testing | N/A | GitHub Pages serves static assets; there is no application backend or runtime service to load test. Image uploads are resized in the browser before storage. |
