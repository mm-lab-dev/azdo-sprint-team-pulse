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

Status: **updated candidate awaiting real-host retest**. The user supplied the WIQL and an HTTP 400 response stating that a time cannot be supplied when querying with date precision. This confirms the WIQL time-precision mismatch in the original candidate. No Marketplace upload or publication was performed by this agent.

Before public release, record the tester, test date, exact candidate SHA-256, Azure DevOps host, browser/version and results for every check in [TESTING](../TESTING.md). Include failures and their resolutions; a rebuilt archive needs a new hash and acceptance record.

## 0.1.1 candidate — WIQL time precision

Prepared on 2026-12-07. The candidate WIQL contains a UTC timestamp but previously omitted `timePrecision=true`. The request now enables time precision as documented by [Microsoft](https://learn.microsoft.com/en-us/rest/api/azure/devops/wit/wiql/query-by-wiql?view=azure-devops-rest-7.1). The timestamp boundary and report calculation remain unchanged. The user's subsequent server-response screenshot confirms this mismatch as the cause of the reported HTTP 400.

- `npm run check`: 107 tests passed, TypeScript checking and production build passed. The new regression test failed before the request parameter was added and passed afterward.
- `npm run test:e2e`: all 5 tests passed. The synthetic host now returns HTTP 400 when timestamp WIQL omits time precision, exercising configuration preview and widget load/reload against this condition.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.1.vsix`; package identity and all 20 packaged files verified.
- SHA-256: `81062aa3e0f3487ee3cb95bfe26c6cfd544dd5191cce59cbd839a7165ac626f7`.
- Real-host confirmation: pending. Update the installed extension to this candidate and repeat the configuration preview and saved widget load. If HTTP 400 persists, identify the failing API and response message before attributing the error to WIQL.

## 0.1.2 candidate — Boards hub correction

Prepared on 2026-12-07. The Boards hub previously opened the shared widget configuration form. It now opens the full report with inline team, Sprint, member, chart/table, language, time-zone and unit controls. The host team is selected when available (or the only available team); exactly one current Sprint is selected automatically. When none is current, the report waits for an explicit Sprint selection. No widget save or preview is required to use the hub. Report errors retain the toolbar and allow retry; changing the team clears the previous report and dependent Sprint selection. The WIQL time-precision fix is included.

- `npm run check`: 107 tests passed, TypeScript checking and production build passed.
- `npm run test:e2e`: 8 tests passed, including three hub tests for startup and chart/table/language changes, clearing/reselecting the team, report-error retry and manual Sprint selection when none is current.
- `npm run format:check`: passed.
- Synthetic host screenshots visually reviewed: `artifacts/hub-report.png` and `artifacts/hub-error.png`.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.2.vsix`; identity and all 20 packaged files verified.
- SHA-256: `10d92dd6fda096e7c875512d69d0e0b48cd20b5ede14bb1190e24b3df329bef5`.
- Real-host verification of the updated hub and WIQL request remains pending.

## 0.1.3 candidate — Capacity roster, effort and filters

Prepared on 2026-12-07 following user reports about configuration preview, unexpected members, ideal-line origin, unknown totals and iteration moves.

- Configuration preview removed from the panel; direct validation/save and widget load/reload tested.
- Display roster and configuration member choices come from positive daily activities in the selected Sprint's capacity settings. Members without Tasks remain visible; unconfigured and all-zero profiles are excluded.
- Ideal values are total Sprint capacity minus cumulative daily capacity. Tests cover working days, leave, weekends, zero capacity, future Sprints and independence from missing or changing actual workload.
- Blank effort in full API revisions becomes zero; invalid values and unavailable history remain failures. Regression coverage verifies blank-to-value arithmetic without turning the member's entire report unknown.
- Historical iteration entry, exit and re-entry are replayed from API revision fixtures and explicitly labeled. Moves are separate from work reduction; moved-out Tasks remain candidates through the project change query.
- Timeline was read as a reference only. The hub separates team/Sprint controls from display filters, uses checkbox member selection with select/clear all, restores filters by host/project/user/team and selects the current, next or last Sprint. Storage-blocked and malformed-preference behavior is covered by unit tests.
- `npm run check`: 114 tests passed, TypeScript checking and production build passed.
- `npm run test:e2e`: 9 tests passed, including blank totals, positive-capacity roster, filter selection, reload and team isolation.
- `npm run format:check`: passed.
- Synthetic README/listing screenshots regenerated and visually reviewed. Hub/filter screenshots: `artifacts/hub-report.png` and `artifacts/hub-capacity-filter.png`.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.3.vsix`; identity and all 20 packaged files verified.
- SHA-256: `51563d2c7a809dc5fce02c091cff3b0c5a3689dad0ad944a8117b7a03880604c` (rebuilt after simplifying the changelog).
- Real-host retest against the user's Tasks and capacity settings remains pending. No upload or publication was performed.

## 0.1.4 candidate — Main-screen chart sizing and dates

- Main-screen member cards are capped at 560px. Expanded charts retain their separate larger dialog width; widgets continue to follow tile dimensions.
- Full charts use measured width and a 280px plot height, preserving readable font sizes. Date labels keep at least 56px between anchors and reserve space for the last date.
- `npm run check`: 114 tests passed; type checking and production build passed. `npm run test:e2e`: 10 tests passed, including a 19-day Sprint at 2100px, 760px and 390px viewports, date-label bounding-box checks and expanded-chart width greater than the normal chart.
- Screenshots reviewed: `artifacts/hub-single-member-wide.png`, `artifacts/hub-single-member-expanded.png` and regenerated README overview.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.4.vsix`; all 20 packaged files verified. SHA-256: `e8e114ae6fa114cda783195f9740651a539487fe22c4ca15ee6aee9575f38341`.
- The user clarified that the reported screenshot concerned date labels and that Remaining Work was blank or zero. No change to effort arithmetic was made in this candidate. Real-host retest remains pending.

## 0.1.5 candidate — Main report and dashboard cleanup

- Modern main-screen header and controls following Timeline placement: language at the upper right, refresh beside team/Sprint controls. Removed the live-data notice, repeated iteration summary and future-day plot label. Chart help and calculation notes are collapsed; narrow-screen filters wrap without overlap.
- Main report and widget follow the SDK user's time zone, using the bundled CLDR 48 mapping for Windows IDs. Tests cover all 139 mappings, IANA IDs, fallback and DST date boundaries. Old stored zones do not override the host setting.
- Effort units remain explicit (h/d/units): project APIs do not reliably expose the team's unit convention. No numeric conversion or guessed unit is applied.
- Widget rows capped at 160px. Removed LIVE tag and configuration heading, source selector, timezone selector and refresh button. An accessible refresh icon reloads the actual widget. Legacy demo configurations require real-data setup; production sample entry routes are blocked.
- `npm run check`: 118 tests passed; type checking/build passed. `npm run test:e2e`: 11 tests passed, covering automatic-zone save/load, refresh requests, row-height cap, header placement, removed controls and narrow-screen overflow.
- Production-browser smoke check: root, `?demo=widget` and `?demo=config` show the Azure DevOps entry message without sample screens.
- Screenshots reviewed: `artifacts/hub-modern.png`, `artifacts/hub-modern-narrow.png`, `artifacts/widget-single-member.png`, `artifacts/widget-configuration.png` and refreshed README assets. Unicode license included in generated notices.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.5.vsix`; 20 files verified. SHA-256: `61d64327007fa418798348fa64286e8c1acf19242d7f551906548db98bca7c58`.
- Real-host acceptance remains pending; no upload or publication performed.

## 0.1.6 candidate — Widget member header above chart

Prepared on 2026-12-08. Each widget member now has the name on the upper left and remaining work, ideal value and details button on the upper right, followed by a full-width plot. Long names wrap. Member blocks retain the 160px height cap and use a 96px minimum before scrolling; the main screen and table layout are unchanged.

- `npm run check`: 118 tests passed; type checking/build passed. `npm run test:e2e`: 12 tests passed, including one/four-member layouts at 360px and 640px, header/plot bounding boxes, row-height cap, long names and details opening.
- Screenshots reviewed: `artifacts/widget-single-member.png`, `artifacts/widget-name-above-aki.png`, `artifacts/widget-name-above-all.png` and refreshed dashboard listing assets.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.6.vsix`; 20 files verified. SHA-256: `35498d20e5848d991e2444b9776eafd4b78dfb13becd387420b524db26e4cd75`.
- Real-host confirmation remains pending; no upload or publication performed.

## 0.1.7 candidate — Single-line widget values

- Remaining work and ideal values now share one baseline in the member header. Verified visually with one/four members and long names, and with bounding-box assertions at 360px and 640px.
- `npm run check`: 118 tests passed; build passed. `npm run test:e2e`: 12 tests passed. README/widget assets regenerated.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.7.vsix`; 20 files verified. SHA-256: `ed7342866aae36467743c35cb0f22894040b7fb3f3c4ca6746e5b2ff11d3a3fc`. Real-host confirmation pending.

## 0.1.8 candidate — Reduce report requests

- WIQL now requires historical Sprint membership and Task type, preserving moved-out/type-changed work while excluding unrelated project updates. Overlapping widget load/reload callbacks and identical HTTP reads share the running request; completed and failed requests are not cached.
- Synthetic browser scenario: 3 capacity members, 14 days, 12 Sprint Tasks (one moved out and converted to Bug), 311 unrelated updated Bugs. API calls decrease from 330 with the previous query plan (7 metadata/query + 323 histories) to 19 (7 + 12). Simultaneous load/reload/load still uses 19; a later reload fetches 19 new requests. Member balances remain 40/40/30. Counts exclude SDK messages, assets and CORS preflights; real-host latency has not been measured.
- `npm run check`: 120 tests passed; type checking/build passed. `npm run test:e2e`: 13 tests passed.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.8.vsix`; 20 packaged files verified. SHA-256: `919ab4d682e31887580eca2796627d4b683ccc5faeb990ab66ba75b2a24a40ea`. No upload or publication performed.

## 0.1.9 candidate — Member cards and ideal comparison

- Widget members have rounded borders and 8px gaps; stable scrollbar space and 4px end padding preserve chart width when overflow changes. The 96–160px member height range remains. Daily and hourly closing lines share a 1.8px stroke.
- Main and widget headers show the same remaining/previous-day-ideal percentage, without an Ideal label. Tooltips explain the date, denominator and formula. The reference follows the report's local `asOf` day, updating on reload after midnight; it does not change against a stale balance. Zero denominators show a dash.
- `npm run check`: 123 tests passed; type checking/build passed. `npm run test:e2e`: 14 tests passed. Coverage includes local midnight, time zones, first day, weekends, zero/missing values, matching header ratios, stable widths with/without overflow, and daily/hourly stroke consistency.
- Synthetic screenshots reviewed: `artifacts/widget-name-above-all.png`, `artifacts/widget-name-above-aki.png`, `artifacts/widget-scroll-gutter.png`, `artifacts/hub-report.png`. Real-host confirmation remains pending.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.9.vsix`; 20 packaged files verified. SHA-256: `5efc27981e214853b787d93b7c6cc87096fbdba0d61d5e92dfda3fcc4161c06d`. No upload or publication performed.

## 0.1.10 candidate — Separate remaining capacity and ideal target

- Headers compare current remaining work against full remaining capacity as of the previous local day. The ideal line is independent and defaults to 80% of remaining capacity, configurable from 0 to 100 in hub display options and widget configuration. Old settings use 80; hub preferences preserve the selected target per team.
- `npm run check`: 125 tests passed; type checking/build passed. `npm run test:e2e`: 16 tests passed. Tests verify midnight/weekend/zero-capacity behavior, 0/50/80/100 targets, unchanged capacity ratios when the ideal target changes, setting persistence, widget save/reload, and no additional API calls for a target change.
- Local synthetic browser checks only; real Azure DevOps acceptance remains pending.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.10.vsix`; 20 packaged files verified. SHA-256: `c5e8b2a62ac5aba6ac242b30edef4022835d810947ba1d1ba6544e818061f493`. No upload or publication performed.

## 0.1.11 candidate — Completed Work selects the reporting day

- Headers now use the previous day's balance and capacity until that member records a positive Completed Work update today. They then use current balance and today's end-of-day capacity, displaying Previous day/Today labels. Corrections do not revert the day's selection; the next local day resets it. Creation, transfers and scope changes do not trigger a switch. Incomplete Completed history shows an unavailable basis.
- `npm run check`: 130 tests passed; type checking/build passed. `npm run test:e2e`: 17 tests passed. Coverage includes member isolation, remaining-only updates, zero-net corrections, initial values, transfers/scope exits, time zones/cutoffs, unknown history and hub/widget refresh behavior.
- Synthetic screenshots reviewed: `artifacts/widget-name-above-all.png`, `artifacts/widget-completed-today.png`. Real-host acceptance remains pending.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.11.vsix`; 20 packaged files verified. SHA-256: `3c129a42cdc44a2a9e67c94a8c2fcdb50826634824e5d675faf8855e9e12c448`. No upload or publication performed.

## 0.1.12 candidate — Full remaining capacity and day-off bands

- Added a separate green dashed remaining-capacity series alongside the existing percentage-based ideal line. The shared y axis includes full capacity, including when the ideal target is zero. Member-specific non-working weekdays, team days off and member leave are shaded grey, including known future days off; zero/missing activities alone do not imply a day off.
- `npm run check`: 132 tests passed; type checking/build passed. `npm run test:e2e`: 18 tests passed. Coverage includes custom working weekdays, inclusive leave, full-capacity scale bounds, member-specific bands, and the main/widget/expanded charts in both styles.
- Lower daily-comparison charts remain a visual proposal, not part of this release. Their daily target is 100% of that day's capacity, independent of the upper ideal-line percentage.
- Synthetic screenshots reviewed: `artifacts/widget-name-above-all.png`. Real-host acceptance remains pending.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.12.vsix`; 20 packaged files verified. SHA-256: `49e1797f0bc4347707240387b4d59dc80df121c7fc657fa742ebf5c83f379ad7`. No upload or publication performed.

## 0.1.13 candidate — Independent daily capacity assessment

- Main and expanded member charts now append a net-reduction/capacity plot with a 100% target frame, shared positive/negative percentage axis and daily differences. Widget cards append a 14px status strip, retaining their 160px maximum and using a 112px minimum. Existing candles, closing lines, movement bars, capacity/ideal lines and hourly details remain available in both styles.
- Daily assessments exclude scope/assignee movements and initial creation, net increases against reductions, do not carry surpluses across days and ignore the upper ideal-line percentage. Today is always in progress; off/zero-capacity, unknown and future days remain distinct. Keyboard/click opens existing hourly details and the widget detail button also includes the full daily plot.
- `npm run check`: 138 tests passed; type checking/build passed. `npm run test:e2e`: 19 tests passed. Coverage includes a 200% day followed by an 80% shortfall, negative reduction, scope exclusion, missing history, time zones, both original chart styles, compact/full/expanded displays, focus return and no additional API calls.
- Synthetic screenshots reviewed: `artifacts/daily-hub-candle.png`, `artifacts/daily-hub-combined.png`, `artifacts/daily-widget-candle.png`, and `artifacts/widget-name-above-all.png`. Real-host acceptance remains pending.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.13.vsix`; 20 packaged files verified. SHA-256: `222b62df23aa15cb0e4bc7eff5149e437ef992b5d83b1976b091fd1d9436bc1e`. No upload or publication performed.

## 0.1.14 candidate — Monochrome navigation icon

- The Boards hub contribution now supplies separate transparent light/dark navigation PNGs: a compact single-color burndown outline rendered at 32px for 16px display. Synthetic light/dark preview reviewed at `artifacts/hub-icon-preview.png`; actual Azure DevOps navigation/theme acceptance remains pending.
- `npm run check`: 138 tests passed; type checking/build passed. The package includes both theme assets. Native host menu rendering cannot be established by the iframe browser tests.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.14.vsix`; 22 packaged files verified. SHA-256: `e44df334a6d8d850b654b983e72c9e0263b79081440387c139c0638236424930`. No upload or publication performed.

## 0.1.15 candidate — Host theme switching

- Registered host theme tracking before SDK initialization and applied it again after readiness, following Timeline's `themeApplied` approach. Host appearance overrides OS preference; SDK-free previews follow the OS. Shared surfaces, controls, text and semantic chart/status colors now have light/dark fallbacks while preserving explicit SDK colors.
- `npm run check`: 138 tests passed; type checking/build passed. `npm run test:e2e`: 21 tests passed. Host contract simulations cover initial dark theme under a light OS, switching back to light under a dark OS, live hub/widget/configuration/dialog/table/filter changes, SDK surface overrides, system-themed previews and no additional API requests.
- Synthetic screenshots reviewed: `artifacts/theme-hub-dark.png`, `artifacts/theme-widget-dark.png`, `artifacts/theme-widget-config-dark.png`, and `artifacts/theme-table-filter-dark.png`. Real Azure DevOps acceptance remains pending.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.15.vsix`; 22 packaged files verified. SHA-256: `773ebfb8c463ee056d0563db138828c6af248a72dc65e7ec03e5c804b322a72e`. No upload or publication performed.

## 0.1.16 candidate — Visual legends and combined member reports

- Translated remaining-capacity labels and replaced textual style descriptions with matching line/candle/bar/band swatches. Ideal lines are now solid. Main reports always include a compact per-member daily table below the original charts and daily comparison, omitting the Cap column but retaining its value in the ratio tooltip. Net reduction and Completed delta have distinct labels and values.
- Removed static detail panels from normal and expanded charts; hover/focus tooltips retain the full breakdown and keyboard/click hourly navigation. Member/hourly dialogs use a sticky name/X-close header. Legacy hub table preferences no longer hide charts; widget table mode remains supported.
- `npm run check`: 138 tests passed; type checking/build passed. `npm run test:e2e`: 23 tests passed. Coverage includes bilingual legends, solid versus dashed samples, simultaneous charts/tables, a 12h net reduction versus 7h Completed delta, hover/focus/Escape, sticky header/close geometry, both original chart styles, dark/light themes and unchanged API request counts.
- Synthetic screenshots reviewed: `artifacts/member-report-ja.png`, `artifacts/member-report-dark.png`, `artifacts/widget-details-fixed-header.png`. Real-host acceptance remains pending.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.16.vsix`; all 22 packaged files verified. SHA-256: `6af49eeb25ff204b83635f36259bfe17f317cfc2a0259f08571e2f6863de5a4c`, independently matched with `Get-FileHash`. Formatting and screenshot generation passed. No upload or publication performed.

The exact commands are maintained in [development](development.md). Package checksums and browser failure artifacts are written under ignored `artifacts/`.

## Not established by local checks

Real Azure DevOps installation, actual API responses/permissions, SDK configuration save/reload and host theme behavior remain pending. No real organization data has been fetched in this preparation. Do not interpret the mocked API tests as real-host acceptance. Complete [TESTING](../TESTING.md) before public release.

## 項目名との対応整理（2026-12-08）

- Remaining Workの残量・減少量・増減と、Completed Workの増減を区別して日本語／英語の見出し・凡例・詳細・ウィジェット・設定説明を更新。Capacityの略称を展開し、比率の比較対象を説明。
- 更新内訳の1行表示と既存の計算式・符号・期間・保存設定を維持。単体138件・E2E24件が成功。日本語の日別表と英語のウィジェット画像を目視確認。
- この作業ではバージョン変更・VSIX生成・公開・コミットを行っていません。

## 0.1.17 candidate — Azure DevOps field names and inline update breakdown

- Remaining Work balances, decreases, and signed changes are named distinctly across Japanese/English charts, tables, dialogs, widgets, and configuration. Completed Work changes and team Capacity are identified explicitly. Formulas, signs, units, history scope, and saved settings are preserved.
- Daily work-reduction cells retain update increases/decreases on one line. Member popups close on outside clicks or Escape and remain open through selection redraws.
- Release checks: 138 unit tests, type checking, production build, and formatting pass. The latest application E2E run passed all 24 tests. English overview, hourly, dashboard, configuration, and catalog-preview images are regenerated; overview/dashboard are visually reviewed.
- Archive: artifacts/mm-lab.azdo-sprint-team-pulse-0.1.17.vsix; 22 packaged files verified byte-for-byte against the allowlist. Version, publisher, extension ID, read-only scopes, contribution URIs, exclusions, and SHA-256 are checked. SHA-256: 91450a3d195ed2cb695d70f07b222397967442d795592dc3fde3f0b7334c8574.
- Real-host acceptance, Marketplace upload/publication, and committing these changes remain pending.

## 0.1.18 candidate — Member card spacing

- Use fixed available grid columns so two selected member cards remain adjacent instead of leaving expanded gaps beside width-capped cards. The regression reproduced a 117px gap before the fix and now verifies 18px spacing at viewport widths of 390, 760, 1400, 1920, and 2100px, including narrow-screen wrapping and overflow checks.
- Release checks: 138 unit tests, type checking, production build, and all 25 application E2E tests pass. English listing screenshots are regenerated; overview and dashboard are visually reviewed. Widget samples retain varied daily assessments.
- Real Azure DevOps acceptance, Marketplace upload/publication, and commit remain pending.
- Archive: artifacts/mm-lab.azdo-sprint-team-pulse-0.1.18.vsix; 22 packaged files verified against the source allowlist. Version, publisher, extension ID, read-only scopes, and independent archive hash are checked. SHA-256: 11f93f6c278770e209f6e9505c042611ad2df5c3319bf85f03f56002f474b248.

## 0.1.19 candidate — Visible-member widget loading

Prepared on 2026-12-09 (Japan). Live chart widgets fetch metadata first, then histories for members entering the scroller plus 120px lookahead. Unloaded cards show a waiting state. Full historical assignments and iteration transitions are retained, overlapping Task reads are shared in memory, and one session-wide pool limits concurrency to four. Main reports and widget table mode retain eager loading. Account names missing from Capacity cause a broad-query fallback rather than an ambiguous display-name filter.

- Synthetic browser comparison: 10 capacity members, 40 Task histories, 640×320 viewport. Initial charts load three members (two visible and one ahead), using 6 metadata calls + 3 member queries + 12 unique histories = **21 requests**, versus **47** measured on the same widget's eager table path (6 + 1 + 40). This measures request counts, not real-host latency. A shared transfer Task is fetched once, off-screen middle members stay unloaded, and scrolling back does not re-fetch histories. With all three members visible in the previous 12-Task fixture, total calls increase from 19 to 21 because there are three member queries instead of one; subsequent refresh fetches fresh data.
- `npm run check`: 141 tests passed; TypeScript and production build passed. All 28 E2E tests passed, including a slow member allowing other graphs to appear, disposal of queued work, late-result suppression after settings change, per-member retry, immutable cutoff, shared histories across duplicate display names, common-axis expansion, original candles/bars, details and sticky dialogs. The updated request-comparison test also passed after adding the measured eager baseline.
- Formatting and package inspection passed. Synthetic screenshot reviewed: `artifacts/lazy-widget-initial.png`; request metrics attached to the visible-member browser test. No completed business data or credentials are persisted.
- Archive: `artifacts/mm-lab.azdo-sprint-team-pulse-0.1.19.vsix`; all 22 files verified against the allowlist. SHA-256: `722008039d4636fd74945425a4416ca6cb3a2528c06d57bafac9206a8140c464`, independently matched with `Get-FileHash`.
- Real Azure DevOps identity-query behavior, actual latency, installation acceptance and publication remain unverified. No upload, publication or commit performed.
