# Sprint Team Pulse

A read-only Azure DevOps extension that shows each member's Sprint progress with candlesticks and closing lines. See daily increases, decreases and hourly changes alongside planned capacity.

![Member burndowns using synthetic sample data](https://raw.githubusercontent.com/mm-lab-dev/azdo-sprint-team-pulse/main/resources/readme/overview.png)

## Install and open

This is a release candidate. Before a public Marketplace release, share/install the VSIX in a test organization and complete the host acceptance checks.

1. Add **Sprint Team Pulse** to your project dashboard.
2. Open configuration and select a team and Sprint, or enable **Follow the current Sprint**.
3. Choose members, table/chart, language and effort units, then save. Refresh data using the widget's upper-right icon.

Each widget chart has the member name on top, with Remaining Work, capacity ratio and details on the right. The chart fills the width below; multiple members are stacked vertically.

Live chart widgets load members in view plus roughly one card ahead. Unloaded cards show a waiting state; returning to a loaded card does not fetch it again. Shared axes update as more members load. The refresh icon starts a fresh load. Table widgets and the main report still load together.

Open **Boards → Sprint Team Pulse** for each member's charts and daily table together. The toolbar selects a team and Sprint; the current host team (or first team) and current Sprint are selected automatically, falling back to the next or last Sprint. Language is in the page header; refresh is beside the Sprint controls. Filters offer member checkboxes with **Select all / Clear all** and chart styles. Effort units are under **Display options**. Filters are remembered per organization, project, user and team. Hover or focus a chart date for values; select it for hourly changes. Detail dialogs keep their title and X close button visible while scrolling.

![Compact dashboard widget using synthetic sample data](https://raw.githubusercontent.com/mm-lab-dev/azdo-sprint-team-pulse/main/resources/readme/dashboard.png)

## Azure DevOps field names

| Display                              | Source or calculation                                        |
| ------------------------------------ | ------------------------------------------------------------ |
| Remaining Work                       | Remaining Work balance at the reference time                 |
| Remaining Work decrease              | Update decreases minus increases; negative means an increase |
| Remaining Work change (widget table) | Update increases minus decreases; negative means a decrease  |
| Completed Work change                | Daily Completed Work delta, including negative corrections   |
| Capacity                             | Capacity from Azure DevOps team settings                     |

The daily table compares Remaining Work decrease with daily Capacity. The card header compares the Remaining Work balance with remaining Capacity on the reference day. The ideal line is derived from remaining Capacity and the configured percentage.

## Read the charts

- **Body:** previous close to today's close. Orange means an increase; teal means a decrease.
- **Wicks:** intraday high/low. **Blue line:** closing Remaining Work. **Green dashed line:** full remaining capacity. **Grey solid line:** the ideal load guideline, defaulting to 80% of remaining capacity and adjustable in display options/widget configuration. Grey bands mark each member's days off. Visual legend samples match the actual lines, candles, bars and bands.
- Details separate work updates from Task additions, iteration moves, transfers and other scope changes. Blank effort fields count as zero; unreadable history fails the report.

Each member's table shows date, **Remaining Work decrease** (Remaining Work decreases minus increases), **Capacity ratio** (Remaining Work decrease / daily capacity × 100), and **Completed Work change** (the independent daily Completed Work delta). Capacity is in the ratio tooltip rather than a separate column. For example, a 5h Remaining Work reduction and a 7h Completed increase are both valid. Recorded reductions are not measured working hours or individual productivity.

The daily comparison below the main charts judges each day against **100% of that day's capacity**, independently of the ideal-line setting or previous days. It shows Remaining Work decrease, capacity and the daily difference. The widget keeps its existing chart and adds a thin status strip: green = met, orange = shortfall, blue = today/in progress, grey = not applicable; future days are blank. Hover for values, select a day for hourly details, or open the member's details for the full comparison.

## Settings and requirements

Japanese and English are supported. **Automatic** follows the Azure DevOps culture, using English for other languages. Capacity uses team working days, days off and activity settings. Use the same units for effort and capacity.

The main report and widget follow the Azure DevOps user's time zone automatically, including daylight saving time. If the host zone is unavailable, the browser zone is used. This is a user setting, not a project setting. Effort units cannot be reliably inferred from project APIs: choose hours, days or units to match your team's convention. Values are never converted automatically.

Only members with a positive daily capacity configured for the selected Sprint are displayed, including members with no Tasks. Unconfigured and zero-capacity members are excluded.

Supports standard Agile Tasks in Azure DevOps Services. History covers currently readable, non-deleted work items; deleted items, cross-project moves and inaccessible history cannot be reconstructed completely. Limits: 93 Sprint days, 1,000 candidate items, 10,000 revisions per item and 50,000 revisions per report. Failed or oversized requests do not produce partial totals.

No PAT is needed. The extension does not write work items or send business data to external servers. Only widget settings are saved to the dashboard. Installed widgets use real Azure DevOps data, without a sample-data selector or LIVE tag. Documentation screenshots use synthetic development fixtures.

[Support](SUPPORT.md) · [MIT License](LICENSE)
