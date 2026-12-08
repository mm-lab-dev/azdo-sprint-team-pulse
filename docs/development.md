# Development

Host screens follow SDK `themeApplied` events using the same background-luminance detection as Timeline. `data-host-theme` overrides OS appearance and sets the native controls' color scheme. Shared Pulse color tokens honor supplied SDK colors and provide readable light/dark fallbacks for missing surface and chart colors. SDK-free demos use `prefers-color-scheme`. Theme changes do not rerender or refetch reports. Listing screenshots explicitly use the light scheme.

Use Node 22.12+ and npm 10+. From the Git root:

```powershell
$env:TEMP = Join-Path $PWD '.cache/tmp'
$env:TMP = $env:TEMP
New-Item -ItemType Directory -Force $env:TEMP | Out-Null
npm ci
npm run start:mock -- --port 5175
```

On Unix, create `.cache/tmp` and set `TMPDIR` to its absolute path. `.npmrc` keeps npm's cache inside `.cache/npm`.

Vite development routes use synthetic data and do not initialize the host SDK. Production builds require a host `view` route and never open these sample screens:

| Route              | View                                             |
| ------------------ | ------------------------------------------------ |
| `/`                | Full charts and daily table                      |
| `/?demo=dashboard` | Widget size preview                              |
| `/?demo=widget`    | Compact widget                                   |
| `/?demo=config`    | Shared configuration panel and save/restore demo |

Append `&lang=en` or `&lang=ja` (or `?lang=…` on the root). Widget examples also accept `display=table`, `member=aki`, and `chartStyle=combined`. Browser storage contains preferences only, never work item data or tokens. Hub member exclusions and display options are scoped by host, project, user and team, with an in-memory fallback when storage is blocked.

Host routes follow the SDK user's `globalization.timeZoneId`, overriding legacy stored zones. `src/data/windows-timezones.ts` contains the CLDR 48 territory-001 mapping; its Unicode-3.0 license is included in `docs/licenses/` and generated third-party notices. No runtime timezone lookup or external network request is added. Effort units remain explicit because project APIs do not expose a reliable unit; h/d/units are labels without numeric conversion.

README screenshots are generated in English, including the dashboard example and catalog preview.

## Checks and assets

`npm run assets:navigation` regenerates the transparent 32px (2×) monochrome navigation PNGs and `artifacts/hub-icon-preview.png` without a demo server. The hub manifest selects dark ink for light themes and light ink for dark themes. The colorful listing/widget-catalog icon is a separate asset.

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $PWD '.cache/playwright'
npx playwright install chromium
npm run check
npm run test:e2e
npm run format:check
npm run package:vsix
```

An existing Chromium can be read using `PLAYWRIGHT_CHROMIUM_EXECUTABLE`; no browser installation outside this repository is required. With the demo server running, `npm run assets:readme` regenerates screenshots and the code-drawn PNG icon. It accepts loopback URLs only. Review every image before committing it.

## Structure

- `src/domain`: revision arithmetic, capacities, daily and hourly candles.
- `src/data`: synthetic fixtures, read-only HTTP transport and Azure DevOps normalization.
- `src/dashboard`: versioned settings, shared configuration, SDK registration and compact view.
- `src/charts`, `src/features`: rendering and drill-down.
- `src/i18n.ts`: Japanese source messages and English translations; values use named placeholders.
- `tests`, `e2e`: unit/integration and browser regression tests.

Host routes are `?view=hub`, `?view=widget` and `?view=widget-config`. The SDK obtains short-lived access tokens and the Work Item Tracking resource location. Only GET and read-only WIQL POST are allowed. No PAT, telemetry or backend is used. Reports remain in memory.

The candidate query includes current Sprint Tasks plus project items changed since before the Sprint start, with WIQL time precision enabled. This intentionally includes candidates moved out of the team Area, iteration or Task type. Complete revisions establish historic membership and assignments; iteration moves are separate scope events. The display roster comes only from positive daily capacities configured for the selected Sprint, including members without Tasks. Blank effort fields in retrieved full revisions normalize to zero; missing history and invalid values fail the report. The team Area configuration and capacities are the current settings, since their full configuration history is unavailable. Busy projects may hit the candidate limit even when the selected team is small. Limits fail the whole report rather than silently truncating it.

`glob` and `minimatch` are pinned through npm overrides to patched versions used by the packaging tool. Recheck `npm audit` and a complete VSIX build when updating them.

All generated output stays in `dist/`, `artifacts/`, `.cache/` or `resources/`. Publication and real-host acceptance are separate from local checks: see [TESTING](../TESTING.md) and [PUBLISHING](../PUBLISHING.md).
