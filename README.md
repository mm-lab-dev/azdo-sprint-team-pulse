# Sprint Team Pulse

A read-only Azure DevOps extension that shows each member's Sprint progress with candlesticks and closing lines. See daily increases, decreases and hourly changes alongside planned capacity.

![Member burndowns using synthetic sample data](https://raw.githubusercontent.com/mm-lab-dev/azdo-sprint-team-pulse/main/resources/readme/overview.png)

## Install and open

This is a release candidate. Before a public Marketplace release, share/install the VSIX in a test organization and complete the host acceptance checks.

1. Add **Sprint Team Pulse** to your project dashboard.
2. Open configuration and select **Azure DevOps**, a team and a Sprint, or enable **Follow the current Sprint**.
3. Choose members, table/chart, language, time zone and effort units. Preview, then save.

Open **Boards → Sprint Team Pulse** for full charts and daily tables. Select a date in a chart to see hourly candles and the recorded changes.

![Compact dashboard widget using synthetic sample data](https://raw.githubusercontent.com/mm-lab-dev/azdo-sprint-team-pulse/main/resources/readme/dashboard.png)

## Read the charts

- **Body:** previous close to today's close. Orange means an increase; teal means a decrease.
- **Wicks:** intraday high/low. **Blue line:** closing workload. **Dashed line:** ideal workload based on capacity.
- Details separate work updates from Task additions, transfers and other scope changes. Missing values stay unknown.

In tables, **Work change** is net daily Remaining Work updates, **Capacity ratio** is −work change / Cap × 100, and **Completed change** is the daily Completed Work delta. Recorded reductions are not measured working hours or individual productivity.

## Settings and requirements

Japanese and English are supported. **Automatic** follows the Azure DevOps culture, using English for other languages. Capacity uses team working days, days off and activity settings. Use the same units for effort and capacity.

Supports standard Agile Tasks in Azure DevOps Services. History covers currently readable, non-deleted work items; deleted items, cross-project moves and inaccessible history cannot be reconstructed completely. Limits: 93 Sprint days, 1,000 candidate items, 10,000 revisions per item and 50,000 revisions per report. Failed or oversized requests do not produce partial totals.

No PAT is needed. The extension does not write work items or send business data to external servers. Only widget settings are saved to the dashboard. Screenshots and DEMO views use synthetic data.

[Support](SUPPORT.md) · [MIT License](LICENSE)
