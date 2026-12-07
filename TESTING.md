# Testing

Run `npm ci`, `npm run check`, `npm run test:e2e` and `npm run package:vsix` using Node 22.12 or later. See [development](docs/development.md) for browser installation and output paths.

The automated suite covers revision arithmetic, assignments/scope changes, missing data, calendar/capacity, time zones and DST, daily/hourly candles, API normalization/pagination/failure handling, settings, bilingual UI, configuration persistence and responsive widget plots.

## Azure DevOps acceptance — pending

These checks require an installed VSIX and real Azure DevOps host. Local mocks do not establish that they pass.

- Install the private candidate in a test organization. Verify Boards hub and widget catalog entries, icon and preview.
- Add an unconfigured widget; select real team/Sprint/member, preview, save, reload the dashboard and reopen configuration.
- Change team/Sprint, language, time zone, chart style and tile size. Test cancel, current-Sprint rollover, empty team and invalid saved configuration.
- Compare opening/day-end totals, increases/decreases, transfers, scope moves and Completed Work against real Task revisions. Check capacity, personal/team days off and missing effort fields.
- Test no permission, deleted/inaccessible history, throttling and upper limits. Confirm failures never appear as successful partial totals.
- Check Japanese/English host cultures, dark/light themes, keyboard navigation, dialogs and browser zoom.
- Inspect network requests: GET plus read-only WIQL POST only; no Work Item writes, external telemetry or persistent tokens.

Record the tested VSIX SHA-256, host/browser, date and results in [validation](docs/validation.md) before public release.
