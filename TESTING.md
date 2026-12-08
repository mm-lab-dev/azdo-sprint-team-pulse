# Testing

## Current candidate: 0.1.18

- 138 unit tests, type checking, and production build pass. The latest application E2E run passed all 25 tests, including bilingual field-aligned labels, signed changes, inline update breakdowns, filter dismissal, host themes, dialogs, and responsive charts/widgets. Two-member layouts retain an 18px card gap at viewport widths from 390 to 2100px.
- README screenshots and widget catalog preview use English synthetic data views and reflect current terminology.
- VSIX inventory, identity, asset hashes, and SHA-256 are recorded in artifacts/release-inspection.json. Real Azure DevOps acceptance and publication remain pending.

Run `npm ci`, `npm run check`, `npm run test:e2e` and `npm run package:vsix` using Node 22.12 or later. See [development](docs/development.md) for browser installation and output paths.

The automated suite covers revision arithmetic, assignments/scope changes, missing data, calendar/capacity, time zones and DST, daily/hourly candles, API normalization/pagination/failure handling, settings, bilingual UI, configuration persistence and responsive widget plots.

## Azure DevOps acceptance — pending

These checks require an installed VSIX and real Azure DevOps host. Local mocks do not establish that they pass.

- Install the private candidate in a test organization. Verify Boards hub and widget catalog entries, icon and preview.
- Add an unconfigured widget; select real team/Sprint/member, save, reload the dashboard and reopen configuration. Confirm no configuration preview is shown.
- Change team/Sprint, language, time zone, chart style and tile size. Test cancel, current-Sprint rollover, empty team and invalid saved configuration.
- Compare opening/day-end totals, increases/decreases, transfers, scope moves and Completed Work against real Task revisions. Check capacity, personal/team days off and missing effort fields.
- Confirm only members with positive daily Sprint capacity appear, even when current Tasks are absent. Check blank Remaining/Completed Work as zero separately from failed or inaccessible history. Verify the ideal starts at total Sprint capacity, decreases by daily capacity and stays flat on days off.
- In the Boards hub, test member checkbox selection, select/clear all, reload persistence and independent choices per team. Compare moved-out, moved-in and re-entered Tasks against their revision dates; confirm moves do not count as delivered work.
- Test no permission, deleted/inaccessible history, throttling and upper limits. Confirm failures never appear as successful partial totals.
- Check Japanese/English host cultures, dark/light themes, keyboard navigation, dialogs and browser zoom.
- Change the Azure DevOps user's time zone (including a DST zone), reload the extension and confirm the main report, widget, configuration save and date boundaries follow it. Verify old saved zones do not override the current user setting. Set effort units explicitly to match project conventions.
- Verify configuration has no redundant heading, data source, timezone picker, preview or refresh button. Use the widget's upper-right refresh icon; confirm no LIVE tag and a maximum member row height of 160px.
- Inspect network requests: GET plus read-only WIQL POST only; no Work Item writes, external telemetry or persistent tokens.

Record the tested VSIX SHA-256, host/browser, date and results in [validation](docs/validation.md) before public release.
