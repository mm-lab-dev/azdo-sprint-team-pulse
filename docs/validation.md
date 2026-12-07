# Release-candidate validation

Date: 2026-12-07 (Japan). Environment: Windows, Node 22.23.4, npm 10.9.9.

## Local verification

- 106 automated unit/integration tests: revision arithmetic, capacity and calendars, missing data, daily/hourly candles, scope changes, API normalization and pagination, request failures, settings and language resolution.
- TypeScript checking and production build.
- Five Chromium browser tests passed: dependent configuration validation, preview, save/restore, Japanese/English display, hourly drill-down, table rendering and responsive widget plots, including the SDK contract checks below.
- SDK contract simulation: configuration-change payload, valid/invalid save, repair of malformed settings and live repository load/reload using synthetic API responses. This caught and fixed a browser-native fetch binding error.
- Synthetic-only README screenshots and listing PNG assets.
- Public-listing VSIX packaging (`public: true`) with `mm-lab` publisher, matching package/manifest version and allowlisted content. Marketplace upload/publication has not been performed.
- Dependency audit: zero reported vulnerabilities, including development dependencies.
- Listing review: separate Japanese/English README files retained. Overview, dashboard, configuration and hourly screenshots were visually reviewed and use synthetic data.

## Candidate verified on 2026-12-07

- Version: `0.1.0`; publisher: `mm-lab`; extension ID: `azdo-sprint-team-pulse`; public-listing manifest.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.0.vsix` (391,721 bytes, 20 files).
- SHA-256: `081f00ef5e7de340327146bf7726f20d35552ca3fb93bf0c7d2358502f4f2277`.
- `npm run check`: 106 tests passed, TypeScript checking and production build passed.
- `npm run test:e2e`: 5 Chromium tests passed. The initial run could not launch because the repository-local browser was absent; `npx playwright install chromium` installed it under `.cache/playwright`, then the complete suite passed.
- `npm run format:check`: passed.
- `npm audit --json`: zero reported vulnerabilities across production and development dependencies.
- `npm run package:vsix`: passed; all 20 archive files matched the allowlisted source content, required metadata was present and the package identity matched the manifest.
- `Get-FileHash` independently matched the inspection report SHA-256.

The application code and version are unchanged. CI now retains the inspection report alongside the VSIX; publishing instructions include archive-hash verification and candidate handoff.

## Real-host acceptance record

Status: **pending**. No Marketplace upload or publication was performed.

Before public release, record the tester, test date, exact candidate SHA-256, Azure DevOps host, browser/version and results for every check in [TESTING](../TESTING.md). Include failures and their resolutions; a rebuilt archive needs a new hash and acceptance record.

The exact commands are maintained in [development](development.md). Package checksums and browser failure artifacts are written under ignored `artifacts/`.

## Not established by local checks

Real Azure DevOps installation, actual API responses/permissions, SDK configuration save/reload and host theme behavior remain pending. No real organization data has been fetched in this preparation. Do not interpret the mocked API tests as real-host acceptance. Complete [TESTING](../TESTING.md) before public release.
