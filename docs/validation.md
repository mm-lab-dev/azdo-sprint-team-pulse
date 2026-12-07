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
- Publication review: separate Japanese/English README files retained; language, changelog and development links removed from both. Internal investigation notes removed. Repository-name/reference scanning found no matches in the 76 tracked files or the 24 archive entries. Sample images use synthetic data.

The exact commands are maintained in [development](development.md). Package checksums and browser failure artifacts are written under ignored `artifacts/`.

## Not established by local checks

Real Azure DevOps installation, actual API responses/permissions, SDK configuration save/reload and host theme behavior remain pending. No real organization data has been fetched in this preparation. Do not interpret the mocked API tests as real-host acceptance. Complete [TESTING](../TESTING.md) before public release.
