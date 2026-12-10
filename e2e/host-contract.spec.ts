import { expect, test, type Page } from "@playwright/test";
import { defaults } from "../src/dashboard/settings";

// Exercises the SDK-facing callbacks and real repository/transport against synthetic responses.
// This is a contract simulation, not Azure DevOps installation acceptance.
async function host(
  page: Page,
  options: {
    failQuery?: () => boolean;
    blankWork?: boolean;
    extraCapacity?: boolean;
    sprintFinish?: string;
    hostTimeZone?: string;
    memberName?: string;
    performanceScenario?: boolean;
    lazyMembers?: number;
    beforeHistory?: (id: number) => Promise<void>;
    completedStage?: () => number;
    dailyScenario?: boolean;
    hostTheme?: "light" | "dark";
  } = {},
) {
  // 12 Sprint Tasks across 3 people, plus 311 unrelated updated items.
  // Item 12 leaves both the Sprint and Task type during the period.
  const histories = Array.from({ length: 323 }, (_, index) => {
    const related =
      index < (options.lazyMembers ? options.lazyMembers * 4 : 12);
    const member = String.fromCharCode(
      97 + (index % (options.lazyMembers ?? 3)),
    );
    const fields = {
      "System.ChangedDate": "2026-12-06T01:00:00Z",
      "System.WorkItemType": related ? "Task" : "Bug",
      "System.IterationPath": related ? "Project\\Sprint" : "Project\\Other",
      "System.AreaPath": "Project",
      "System.AssignedTo": {
        id: member,
        displayName: "Sample",
        uniqueName: `${member}@example.test`,
      },
      "Microsoft.VSTS.Scheduling.RemainingWork":
        options.lazyMembers && member === "j" ? 500 : 10,
      "Microsoft.VSTS.Scheduling.CompletedWork": 0,
    };
    return [
      { id: index + 1, rev: 1, fields },
      {
        id: index + 1,
        rev: 2,
        fields: {
          ...fields,
          "System.ChangedDate": "2026-12-07T01:00:00Z",
          ...(options.lazyMembers && index === 0
            ? {
                "System.AssignedTo": {
                  id: "b",
                  displayName: "Member b",
                  uniqueName: "b@example.test",
                },
              }
            : {}),
          ...(index === 11
            ? {
                "System.IterationPath": "Project\\Other",
                "System.WorkItemType": "Bug",
              }
            : {}),
        },
      },
    ];
  });
  await page.route("**/azure-devops-extension-sdk.js*", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `
      window.pulseHost={registrations:{},notifications:[]};
      window.pulseHost.applyTheme=(theme)=>{
        let style=document.getElementById('synthetic-sdk-theme');
        if(!style){style=document.createElement('style');style.id='synthetic-sdk-theme';document.head.append(style);}
        // Deliberately omit component-background-color: Pulse must provide a themed fallback.
        style.textContent=theme==='dark'
          ? ':root{--background-color:#161b22;--text-primary-color:#e6edf3;--text-secondary-color:#a4b1c5;}'
          : ':root{--background-color:#f5f7fb;--text-primary-color:#172b4d;--text-secondary-color:#65738a;}';
        window.dispatchEvent(new CustomEvent('themeApplied'));
      };
      export const init=async()=>{const theme=${JSON.stringify(options.hostTheme ?? null)};if(theme)window.pulseHost.applyTheme(theme);}, ready=async()=>{}, notifyLoadSucceeded=async()=>{}, resize=()=>{};
      export const getPageContext=()=>({globalization:{culture:'en-US',timeZoneId:${JSON.stringify(options.hostTimeZone ?? "Tokyo Standard Time")}}});
      export const getTeamContext=()=>({id:'team',name:'Synthetic Team'});
      export const getHost=()=>({id:'synthetic-host'}), getUser=()=>({id:'synthetic-user'});
      export const getService=async()=>({getProject:async()=>({id:'project',name:'Project'}),getResourceAreaLocation:async()=> 'https://dev.azure.com/synthetic'});
      export const getAccessToken=async()=> 'synthetic-token';
      export const getContributionId=()=> 'mm-lab.azdo-sprint-team-pulse.'+(location.search.includes('widget-config')?'sprint-team-pulse-configuration':'sprint-team-pulse-widget');
      export const register=(id,value)=>{window.pulseHost.registrations[id]=value;window.pulseHost.implementation=value;};
    `,
    }),
  );
  const requests: { method: string; path: string }[] = [];
  await page.route("https://dev.azure.com/synthetic/**", async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname;
    if (request.method() === "OPTIONS") {
      await route.fulfill({
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "authorization,content-type",
          "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        },
      });
      return;
    }
    requests.push({ method: request.method(), path });
    let json: unknown;
    if (path.endsWith("/teams"))
      json = {
        value: [
          { id: "team", name: "Synthetic Team" },
          { id: "team-two", name: "Other Synthetic Team" },
        ],
      };
    else if (path.endsWith("/members"))
      json = {
        value: [{ identity: { id: "a", displayName: "Sample Member" } }],
      };
    else if (path.endsWith("/iterations"))
      json = {
        value: [
          {
            id: "sprint",
            name: "Sample Sprint",
            path: "Project\\Sprint",
            attributes: {
              startDate: "2026-12-07T00:00:00Z",
              finishDate: `${options.sprintFinish ?? "2026-12-20"}T00:00:00Z`,
            },
          },
        ],
      };
    else if (path.endsWith("/teamfieldvalues"))
      json = {
        field: { referenceName: "System.AreaPath" },
        values: [{ value: "Project", includeChildren: true }],
      };
    else if (path.endsWith("/teamsettings"))
      json = {
        workingDays: ["monday", "tuesday", "wednesday", "thursday", "friday"],
      };
    else if (path.endsWith("/teamdaysoff")) json = { daysOff: [] };
    else if (path.endsWith("/capacities"))
      json = {
        teamMembers: [
          {
            teamMember: {
              id: "a",
              displayName: options.memberName ?? "Sample Member",
              uniqueName: "a@example.test",
            },
            activities: [{ capacityPerDay: 6 }],
            daysOff: [],
          },
          ...(options.performanceScenario || options.lazyMembers
            ? Array.from({ length: (options.lazyMembers ?? 3) - 1 }, (_, i) =>
                String.fromCharCode(98 + i),
              ).map((id) => ({
                teamMember: {
                  id,
                  displayName: `Member ${id}`,
                  uniqueName: `${id}@example.test`,
                },
                activities: [{ capacityPerDay: 6 }],
                daysOff: [],
              }))
            : []),
          ...(options.extraCapacity
            ? [
                {
                  teamMember: { id: "b", displayName: "Planned Member" },
                  activities: [{ capacityPerDay: 3 }],
                  daysOff: [],
                },
                {
                  teamMember: { id: "zero", displayName: "Zero Capacity" },
                  activities: [{ capacityPerDay: 0 }],
                  daysOff: [],
                },
              ]
            : []),
        ],
      };
    else if (path.endsWith("/wiql")) {
      const body = request.postDataJSON();
      if (
        options.failQuery?.() ||
        (/T\d{2}:\d{2}:\d{2}/.test(body.query) &&
          new URL(request.url()).searchParams.get("timePrecision") !== "true")
      ) {
        await route.fulfill({
          status: 400,
          json: {
            message:
              "You cannot supply a time with the date when running a query using date precision.",
          },
          headers: { "Access-Control-Allow-Origin": "*" },
        });
        return;
      }
      json = {
        workItems:
          options.performanceScenario || options.lazyMembers
            ? histories
                .filter((history) => {
                  // Apply the historical predicates to actual snapshots, including moved-out work.
                  const everSprint = /EVER \[System.IterationPath\]/.test(
                    body.query,
                  );
                  const everTask = /EVER \[System.WorkItemType\]/.test(
                    body.query,
                  );
                  const account = /EVER \[System.AssignedTo\] = '([^']+)'/.exec(
                    body.query,
                  )?.[1];
                  return (
                    (!account ||
                      history.some(
                        (r) =>
                          r.fields["System.AssignedTo"].uniqueName === account,
                      )) &&
                    (!everSprint ||
                      history.some(
                        (r) =>
                          r.fields["System.IterationPath"] ===
                          "Project\\Sprint",
                      )) &&
                    (!everTask ||
                      history.some(
                        (r) => r.fields["System.WorkItemType"] === "Task",
                      ))
                  );
                })
                .map((history) => ({ id: history[0]!.id }))
            : [{ id: 1 }],
      };
    } else if (path.endsWith("/revisions")) {
      await options.beforeHistory?.(Number(path.split("/").at(-2)));
      json = {
        value:
          options.performanceScenario || options.lazyMembers
            ? histories[Number(path.split("/").at(-2)) - 1]
            : [
                {
                  id: 1,
                  rev: 1,
                  fields: {
                    "System.ChangedDate": "2026-12-06T01:00:00Z",
                    "System.WorkItemType": "Task",
                    "System.IterationPath": "Project\\Sprint",
                    "System.AreaPath": "Project",
                    "System.AssignedTo": {
                      id: "a",
                      displayName: "Sample Member",
                    },
                    "Microsoft.VSTS.Scheduling.RemainingWork": options.blankWork
                      ? null
                      : 10,
                    "Microsoft.VSTS.Scheduling.CompletedWork": options.blankWork
                      ? null
                      : 0,
                  },
                },
              ],
      };
    } else throw new Error("Unexpected mocked API path: " + path);
    if (path.endsWith("/revisions") && options.completedStage) {
      const response = json as {
        value: { id: number; rev: number; fields: Record<string, unknown> }[];
      };
      const baseline = response.value[0]!;
      const changes = [
        [8, 0],
        [7, 2],
        [8, 0],
      ];
      for (let index = 0; index < options.completedStage(); index++) {
        response.value.push({
          ...baseline,
          rev: index + 2,
          fields: {
            ...baseline.fields,
            "System.ChangedDate": `2026-12-16T0${index + 1}:00:00Z`,
            "Microsoft.VSTS.Scheduling.RemainingWork": changes[index]![0],
            "Microsoft.VSTS.Scheduling.CompletedWork": changes[index]![1],
          },
        });
      }
    }
    if (path.endsWith("/revisions") && options.dailyScenario) {
      const response = json as {
        value: { id: number; rev: number; fields: Record<string, unknown> }[];
      };
      const baseline = response.value[0]!;
      baseline.fields["Microsoft.VSTS.Scheduling.RemainingWork"] = 30;
      for (const [index, [day, remaining]] of [
        ["07", 18],
        ["08", 13.2],
        ["09", 15.2],
        ["16", 12.2],
      ].entries()) {
        response.value.push({
          ...baseline,
          rev: index + 2,
          fields: {
            ...baseline.fields,
            "System.ChangedDate": `2026-12-${day}T01:00:00Z`,
            "Microsoft.VSTS.Scheduling.RemainingWork": remaining,
            "Microsoft.VSTS.Scheduling.CompletedWork": 7,
          },
        });
      }
    }
    await route.fulfill({
      json,
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  return requests;
}
test("member reports combine charts and compact tables with translated visual legends and hover details", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-16T12:00:00Z") });
  const requests = await host(page, { dailyScenario: true });
  await page.goto("/?view=hub");
  const card = page.locator(".burndown-card").first();
  await expect(card.locator(".member-daily-table")).toHaveCount(1);
  await expect(page.locator('[name="display"], .chart-detail')).toHaveCount(0);
  const table = card.locator(".member-daily-table");
  expect(await table.locator("thead th").allTextContents()).toEqual([
    "Date",
    "Remaining Work decrease",
    "Capacity ratio",
    "Completed Work change",
  ]);
  await expect(table.locator("tbody tr")).toHaveCount(14);
  expect(
    await table.locator('tr[data-day="2026-12-07"] td').allTextContents(),
  ).toEqual(["12.0 Updates ＋0.0 ／ −12.0", "200.0%", "7.0"]);
  const reduction = table.locator('tr[data-day="2026-12-07"] td').first();
  await expect(reduction).toHaveCSS("white-space", "nowrap");
  await expect(reduction.locator(".cell-movement")).toHaveCSS(
    "display",
    "inline",
  );
  await expect(
    table.locator('tr[data-day="2026-12-09"] .work-reduction-value'),
  ).toHaveText("-2.0");
  await expect(
    table.locator('tr[data-day="2026-12-09"] .cell-movement'),
  ).toHaveText("Updates ＋2.0 ／ −0.0");
  await expect(
    table.locator('tr[data-day="2026-12-17"] .work-reduction-value'),
  ).toHaveText("—");
  await expect(
    table.locator('tr[data-day="2026-12-17"] .cell-movement'),
  ).toHaveCount(0);
  await expect(
    table.locator('tr[data-day="2026-12-07"] td').nth(1),
  ).toHaveAttribute("title", /Daily Capacity: 6.0 h/);
  expect(await card.evaluate((node) => node.lastElementChild?.className)).toBe(
    "member-table-scroll",
  );
  await expect(page.locator(".legend-item svg")).toHaveCount(6);
  await expect(card.locator(".ideal-line")).toHaveCSS(
    "stroke-dasharray",
    "none",
  );
  await expect(page.locator(".legend-ideal .legend-stroke")).toHaveCSS(
    "stroke-dasharray",
    "none",
  );
  await expect(card.locator(".capacity-line")).not.toHaveCSS(
    "stroke-dasharray",
    "none",
  );
  const count = requests.length;
  const point = card.locator('.chart-point[data-day="2026-12-07"]');
  await point.hover();
  await expect(page.getByRole("tooltip")).toContainText(
    "Remaining Work: 18.0 h",
  );
  const tip = (await page.getByRole("tooltip").boundingBox())!;
  expect(tip.x).toBeGreaterThanOrEqual(0);
  expect(tip.x + tip.width).toBeLessThanOrEqual(1400);
  await point.focus();
  await point.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await page.locator('[name="chartStyle"]').selectOption("combined");
  await expect(page.locator(".legend-scope .legend-scope-bar")).toHaveCount(1);
  await expect(card.locator(".movement-bar")).not.toHaveCount(0);
  const movement = card.locator('.movement-point[data-day="2026-12-07"]');
  await movement.focus();
  await expect(page.getByRole("tooltip")).toContainText(
    "Remaining Work: 18.0 h",
  );
  await movement.press("Enter");
  await expect(page.locator(".intraday-dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.locator('.header-actions [name="language"]').selectOption("ja");
  await expect(page.locator(".legend-capacity")).toHaveText("残りキャパシティ");
  await expect(page.locator(".legend-day-off")).toHaveText("非稼働日");
  expect(await page.locator(".chart-legend").innerText()).not.toMatch(
    /破線|実線|Remaining Capacity/i,
  );
  await expect(table.locator("thead th").nth(3)).toHaveText("完了作業の増減");
  await expect(table.locator("thead th").nth(1)).toHaveText("残作業の減少量");
  await expect(table.locator("thead th").nth(1)).toHaveAttribute(
    "title",
    /増えた日はマイナス/,
  );
  await expect(
    table.locator('tr[data-day="2026-12-07"] .cell-movement'),
  ).toHaveText("更新 ＋0.0 ／ −12.0");
  await card.screenshot({ path: "artifacts/daily-values-inline-ja.png" });
  await page.screenshot({
    path: "artifacts/member-report-ja.png",
    fullPage: true,
  });
  await page.evaluate(() => (window as any).pulseHost.applyTheme("dark"));
  await page.screenshot({
    path: "artifacts/member-report-dark.png",
    fullPage: true,
  });
  expect(requests).toHaveLength(count);
});

test("widget detail dialogs keep their member name and X close button fixed while scrolling", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-16T12:00:00Z") });
  await page.setViewportSize({ width: 640, height: 480 });
  await host(page, { dailyScenario: true });
  await page.goto("/?view=widget");
  await page.waitForFunction(() =>
    Boolean((window as any).pulseHost?.implementation),
  );
  await page.evaluate(
    async (data) =>
      await (window as any).pulseHost.implementation.load({
        customSettings: { data },
      }),
    JSON.stringify({ ...defaults, teamId: "team", iterationId: "sprint" }),
  );
  await page.locator(".expand-chart").click();
  const dialog = page.locator(".member-chart-dialog");
  await expect(dialog.locator(".chart-detail")).toHaveCount(0);
  const header = dialog.locator(".chart-dialog-header");
  const close = header.getByRole("button", { name: "Close", exact: true });
  await expect(close).toHaveText("×");
  await expect(header.locator("h2")).toHaveText("Sample Member");
  const before = (await header.boundingBox())!;
  await dialog.evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  await expect
    .poll(() => dialog.evaluate((node) => node.scrollTop))
    .toBeGreaterThan(0);
  expect(Math.abs((await header.boundingBox())!.y - before.y)).toBeLessThan(1);
  expect(
    (await header.boundingBox())!.y - (await dialog.boundingBox())!.y,
  ).toBeLessThan(2);
  await expect(close).toBeVisible();
  await page.screenshot({
    path: "artifacts/widget-details-fixed-header.png",
    fullPage: true,
  });
  await close.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".expand-chart")).toBeFocused();
});

test("host themes override OS preference and update hub, widget, configuration and dialogs without requests", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-16T12:00:00Z") });
  const requests = await host(page, { hostTheme: "dark", dailyScenario: true });
  for (const view of ["hub", "widget", "widget-config"]) {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(`/?view=${view}`);
    if (view !== "hub") {
      await page.waitForFunction(() =>
        Boolean((window as any).pulseHost?.implementation),
      );
      await page.evaluate(
        async (data) => {
          await (window as any).pulseHost.implementation.load(
            { customSettings: { data } },
            { notify: async () => {} },
          );
        },
        JSON.stringify({ ...defaults, teamId: "team", iterationId: "sprint" }),
      );
    }
    if (view === "widget-config")
      await expect(page.getByRole("status")).toContainText("Save to apply");
    else await expect(page.locator(".burndown-card")).toHaveCount(1);
    await expect(page.locator("html")).toHaveAttribute(
      "data-host-theme",
      "dark",
    );
    await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
    const surface = page
      .locator(
        view === "hub"
          ? ".control-panel"
          : view === "widget"
            ? ".burndown-card"
            : ".configuration select",
      )
      .first();
    await expect(surface).toHaveCSS("background-color", "rgb(32, 41, 56)");
    await expect(page.locator("body")).toHaveCSS("color", "rgb(230, 237, 243)");
    if (view !== "widget-config") {
      await expect(page.locator(".actual-line").first()).toHaveCSS(
        "stroke",
        "rgb(132, 186, 255)",
      );
      await expect(page.locator(".capacity-line").first()).toHaveCSS(
        "stroke",
        "rgb(114, 207, 156)",
      );
    }
    await page.screenshot({
      path: `artifacts/theme-${view}-dark.png`,
      fullPage: true,
    });
    if (view !== "widget-config") {
      await page.locator(".expand-chart").first().click();
      await expect(page.locator(".chart-dialog")).toHaveCSS(
        "background-color",
        "rgb(32, 41, 56)",
      );
      // Explicit SDK surface colors take precedence over the local fallback palette.
      await page.evaluate(() =>
        document.documentElement.style.setProperty(
          "--component-background-color",
          "#2d3744",
        ),
      );
      await expect(page.locator(".chart-dialog")).toHaveCSS(
        "background-color",
        "rgb(45, 55, 68)",
      );
      await page.evaluate(() =>
        document.documentElement.style.removeProperty(
          "--component-background-color",
        ),
      );
    }
    const count = requests.length;
    await page.emulateMedia({ colorScheme: "dark" });
    await page.evaluate(() => (window as any).pulseHost.applyTheme("light"));
    await expect(page.locator("html")).toHaveAttribute(
      "data-host-theme",
      "light",
    );
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
    await expect(surface).toHaveCSS("background-color", "rgb(255, 255, 255)");
    if (view !== "widget-config") {
      await expect(page.locator(".chart-dialog")).toHaveCSS(
        "background-color",
        "rgb(255, 255, 255)",
      );
      await expect(page.locator(".actual-line").first()).toHaveCSS(
        "stroke",
        "rgb(36, 99, 190)",
      );
      await page.keyboard.press("Escape");
    }
    expect(requests).toHaveLength(count);
    await page.screenshot({
      path: `artifacts/theme-${view}-light.png`,
      fullPage: true,
    });
    await page.evaluate(() => (window as any).pulseHost.applyTheme("dark"));
    await expect(surface).toHaveCSS("background-color", "rgb(32, 41, 56)");
    if (view === "hub") {
      await expect(page.locator('[name="display"]')).toHaveCount(0);
      await expect(page.locator("table")).toHaveCSS(
        "background-color",
        "rgb(32, 41, 56)",
      );
      await expect(page.locator("thead th").last()).toHaveCSS(
        "background-color",
        "rgb(40, 51, 69)",
      );
      await page.locator(".member-filter summary").click();
      await expect(page.locator(".member-filter fieldset")).toHaveCSS(
        "background-color",
        "rgb(32, 41, 56)",
      );
      await page.screenshot({
        path: "artifacts/theme-table-filter-dark.png",
        fullPage: true,
      });
      await page.evaluate(() => (window as any).pulseHost.applyTheme("light"));
      await expect(page.locator("table")).toHaveCSS(
        "background-color",
        "rgb(255, 255, 255)",
      );
      await expect(page.locator(".member-filter fieldset")).toHaveCSS(
        "background-color",
        "rgb(255, 255, 255)",
      );
    }
    expect(requests).toHaveLength(count);
  }
});

test("daily charts and widget strips preserve candles and movement bars, use a 100% target and open details", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-16T12:00:00Z") });
  const requests = await host(page, { dailyScenario: true });
  for (const widget of [false, true]) {
    for (const style of ["candle", "combined"]) {
      await page.goto(widget ? "/?view=widget" : "/?view=hub");
      if (widget) {
        await page.waitForFunction(() =>
          Boolean((window as any).pulseHost?.implementation),
        );
        await page.evaluate(
          async (data) =>
            await (window as any).pulseHost.implementation.load({
              customSettings: { data },
            }),
          JSON.stringify({
            ...defaults,
            teamId: "team",
            iterationId: "sprint",
            chartStyle: style,
          }),
        );
      } else await page.locator('[name="chartStyle"]').selectOption(style);
      const card = page.locator(".burndown-card").first();
      await expect(card.locator(".actual-line")).toHaveCount(1);
      await expect(card.locator(".capacity-line")).toHaveCount(1);
      await expect(card.locator(".ideal-line")).toHaveCount(1);
      await expect(
        card.locator(style === "candle" ? ".candle-body" : ".movement-bar"),
      ).not.toHaveCount(0);
      const assessment = card.locator(
        widget ? ".daily-strip" : ".daily-assessment",
      );
      const days = assessment.locator(widget ? ".daily-cell" : ".daily-column");
      await expect(days).toHaveCount(14);
      await expect(days.nth(0)).toHaveAttribute("data-status", "met");
      await expect(days.nth(1)).toHaveAttribute("data-status", "short");
      await expect(days.nth(1)).toHaveAttribute("aria-label", /80.0%/);
      await expect(days.nth(2)).toHaveAttribute("aria-label", /-33.3%/);
      await expect(days.nth(5)).toHaveAttribute("data-status", "off");
      await expect(days.nth(9)).toHaveAttribute("data-status", "partial");
      await expect(days.nth(10)).toHaveAttribute("data-status", "future");
      if (widget) await expect(days.nth(10)).toBeDisabled();
      else
        await expect(assessment.locator('[data-target="100"]')).toHaveCount(1);
      const count = requests.length;
      await days.nth(1).press("Enter");
      await expect(page.locator(".intraday-dialog")).toBeVisible();
      await expect(page.locator(".intraday-dialog h2")).toContainText(
        "2026-12-08",
      );
      await page.keyboard.press("Escape");
      if (widget) {
        await expect(days.nth(1)).toBeFocused();
        expect((await card.boundingBox())!.height).toBeLessThanOrEqual(160);
        await card.locator(".expand-chart").click();
        await expect(
          page.locator('.chart-dialog .daily-assessment [data-target="100"]'),
        ).toHaveCount(1);
        await expect(
          page.locator(
            style === "candle"
              ? ".chart-dialog .candle-body"
              : ".chart-dialog .movement-bar",
          ),
        ).not.toHaveCount(0);
        await page.keyboard.press("Escape");
      }
      expect(requests).toHaveLength(count);
      await page.screenshot({
        path: `artifacts/daily-${widget ? "widget" : "hub"}-${style}.png`,
        fullPage: true,
      });
    }
  }
});

test("a three-member two-week widget avoids unrelated histories and duplicate host loads", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-16T12:00:00Z") });
  const requests = await host(page, { performanceScenario: true });
  await page.goto("/?view=widget");
  await page.waitForFunction(() =>
    Boolean((window as any).pulseHost?.implementation),
  );
  const data = JSON.stringify({
    ...defaults,
    teamId: "team",
    iterationId: "sprint",
  });
  await page.evaluate(async (data) => {
    const widget = { customSettings: { data } };
    const implementation = (window as any).pulseHost.implementation;
    await Promise.all([
      implementation.load(widget),
      implementation.reload(widget),
      implementation.load(widget),
    ]);
  }, data);
  await expect(page.locator(".burndown-card")).toHaveCount(3);
  await expect(page.locator(".compact-value").nth(0)).toContainText("40.0 h");
  await expect(page.locator(".compact-value").nth(1)).toContainText("40.0 h");
  await expect(page.locator(".compact-value").nth(2)).toContainText("30.0 h");
  // All three are visible: 6 metadata + 3 member queries + 12 shared histories.
  expect(requests).toHaveLength(21);
  const histories = requests.filter((r) => r.path.endsWith("/revisions"));
  expect(histories).toHaveLength(12);
  expect(histories.some((r) => r.path.includes("/workitems/12/"))).toBe(true);
  expect(histories.some((r) => r.path.includes("/workitems/13/"))).toBe(false);
  // Explicit refresh still fetches fresh values; only overlapping loads are shared.
  await page.evaluate(async (data) => {
    await (window as any).pulseHost.implementation.reload({
      customSettings: { data },
    });
  }, data);
  await expect(page.locator(".compact-value")).toHaveCount(3);
  expect(requests).toHaveLength(42);
  await expect(page.locator(".burndown-card")).toHaveCount(3);
});
test("widget fetches visible members and a small lookahead, shares transfers and preserves charts on scrolling back", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 640, height: 320 });
  await page.clock.install({ time: new Date("2026-12-16T12:00:00Z") });
  const requests = await host(page, { lazyMembers: 10 });
  await page.goto("/?view=widget");
  await page.waitForFunction(() =>
    Boolean((window as any).pulseHost?.implementation),
  );
  const data = JSON.stringify({
    ...defaults,
    teamId: "team",
    iterationId: "sprint",
  });
  await page.evaluate(
    async (data) =>
      (window as any).pulseHost.implementation.load({
        customSettings: { data },
      }),
    data,
  );
  const slot = (id: string) =>
    page.locator(`.lazy-member-slot[data-member-id="${id}"]`);
  await expect(slot("a").locator(".compact-value")).toContainText("30.0 h");
  await expect(slot("b").locator(".compact-value")).toContainText("40.0 h");
  await expect(slot("c").locator(".compact-value")).toContainText("40.0 h");
  await expect(page.locator('.lazy-member-slot[aria-busy="true"]')).toHaveCount(
    0,
  );
  await expect(slot("j").locator(".member-placeholder")).toContainText(
    "Loads when in view",
  );
  await expect(slot("j").locator(".actual-line, .compact-value")).toHaveCount(
    0,
  );
  const initialHistories = requests.filter((r) =>
    r.path.endsWith("/revisions"),
  );
  expect(initialHistories).toHaveLength(12); // full report needs all 40 Task histories
  expect(requests).toHaveLength(21); // eager path: 6 metadata + 1 query + 40 histories = 47
  const initialRequests = requests.length;
  expect(initialHistories.some((r) => r.path.includes("/workitems/10/"))).toBe(
    false,
  );
  const firstLine = slot("a").locator(".actual-line");
  const before = await firstLine.getAttribute("d");
  await page.screenshot({ path: "artifacts/lazy-widget-initial.png" });
  await page.locator(".widget-content").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect(slot("j").locator(".compact-value")).toContainText("2000.0 h");
  await expect(page.locator(".lazy-burndowns > .compact-axis")).toContainText(
    "2000",
  );
  expect(await firstLine.getAttribute("d")).not.toBe(before);
  expect(
    requests.filter((r) => r.path.includes("/workitems/1/revisions")),
  ).toHaveLength(1);
  await page.locator(".widget-content").evaluate((el) => {
    el.scrollTop = 0;
  });
  await expect(slot("a").locator(".compact-value")).toContainText("30.0 h");
  await slot("a").locator(".expand-chart").click();
  await expect(page.locator(".member-chart-dialog")).toBeVisible();
  await expect(
    page.locator(".member-chart-dialog .member-daily-table"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  // No repeated histories when returning to previously loaded cards.
  const paths = requests
    .filter((r) => r.path.endsWith("/revisions"))
    .map((r) => r.path);
  expect(new Set(paths).size).toBe(paths.length);
  const beforeRefresh = requests.filter((r) =>
    r.path.includes("/workitems/1/revisions"),
  ).length;
  await page.locator(".widget-refresh").click();
  await expect(slot("a").locator(".compact-value")).toContainText("30.0 h");
  expect(
    requests.filter((r) => r.path.includes("/workitems/1/revisions")),
  ).toHaveLength(beforeRefresh + 1);
  await expect(slot("j").locator(".member-placeholder")).toHaveCount(1);
  // The widget's unchanged eager table path supplies a measured full-load baseline.
  const beforeEager = requests.length;
  await page.evaluate(
    async (data) =>
      (window as any).pulseHost.implementation.reload({
        customSettings: { data },
      }),
    JSON.stringify({
      ...defaults,
      teamId: "team",
      iterationId: "sprint",
      display: "table",
    }),
  );
  await expect(page.locator(".widget-content tbody tr")).toHaveCount(10);
  const eagerRequests = requests.length - beforeEager;
  expect(eagerRequests).toBe(47);
  await testInfo.attach("lazy-request-metrics", {
    body: JSON.stringify({
      viewport: "640x320",
      members: 10,
      tasks: 40,
      initialMembers: 3,
      initialHistories: initialHistories.length,
      initialRequests,
      eagerRequests,
    }),
    contentType: "application/json",
  });
});

test("a slow member does not block the first graph and refreshed sessions ignore its late response", async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 400 });
  await page.clock.install({ time: new Date("2026-12-16T12:00:00Z") });
  let release: (() => void) | undefined;
  let block = true;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await host(page, {
    performanceScenario: true,
    beforeHistory: async (id) => {
      if (block && id === 2) await gate;
    },
  });
  await page.goto("/?view=widget");
  await page.waitForFunction(() =>
    Boolean((window as any).pulseHost?.implementation),
  );
  const data = JSON.stringify({
    ...defaults,
    teamId: "team",
    iterationId: "sprint",
  });
  await page.evaluate(
    async (data) =>
      (window as any).pulseHost.implementation.load({
        customSettings: { data },
      }),
    data,
  );
  await expect(
    page.locator('.lazy-member-slot[data-member-id="a"] .compact-value'),
  ).toContainText("40.0 h");
  await expect(
    page.locator('.lazy-member-slot[data-member-id="b"]'),
  ).toHaveAttribute("aria-busy", "true");
  // Replace the session with one selected member before the old response arrives.
  await page.evaluate(
    async (data) =>
      (window as any).pulseHost.implementation.reload({
        customSettings: { data },
      }),
    JSON.stringify({
      ...defaults,
      teamId: "team",
      iterationId: "sprint",
      memberId: "c",
    }),
  );
  await expect(page.locator(".lazy-member-slot")).toHaveCount(1);
  await expect(page.locator(".compact-value")).toContainText("30.0 h");
  block = false;
  release!();
  await expect(page.locator(".lazy-member-slot")).toHaveAttribute(
    "data-member-id",
    "c",
  );
  await expect(page.locator(".compact-value")).toContainText("30.0 h");
});

test("a failed lazy member retries locally while other charts remain usable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 400 });
  await page.clock.install({ time: new Date("2026-12-16T12:00:00Z") });
  const requests = await host(page, { performanceScenario: true });
  let fail = true;
  await page.route("**/workitems/2/revisions?*", (route) =>
    fail
      ? route.fulfill({
          status: 403,
          json: {},
          headers: { "Access-Control-Allow-Origin": "*" },
        })
      : route.fallback(),
  );
  await page.goto("/?view=widget");
  await page.waitForFunction(() =>
    Boolean((window as any).pulseHost?.implementation),
  );
  await page.evaluate(
    async (data) =>
      (window as any).pulseHost.implementation.load({
        customSettings: { data },
      }),
    JSON.stringify({ ...defaults, teamId: "team", iterationId: "sprint" }),
  );
  const a = page.locator('.lazy-member-slot[data-member-id="a"]');
  const b = page.locator('.lazy-member-slot[data-member-id="b"]');
  await expect(a.locator(".compact-value")).toContainText("40.0 h");
  await expect(b.getByRole("alert")).toContainText("403");
  await expect(b.locator(".actual-line, .compact-value")).toHaveCount(0);
  const aRequests = requests.filter((r) =>
    r.path.includes("/workitems/1/revisions"),
  ).length;
  fail = false;
  await b.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(b.locator(".compact-value")).toContainText("40.0 h");
  expect(
    requests.filter((r) => r.path.includes("/workitems/1/revisions")),
  ).toHaveLength(aRequests);
});

test("host configuration saves automatic time zones and the widget reloads with a capped plot and refresh icon", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-16T12:00:00Z") });
  const requests = await host(page, {
    hostTimeZone: "Eastern Standard Time",
    memberName: "Sample Member With A Long Display Name",
  });
  await page.goto("/?view=widget-config");
  await page.waitForFunction(() =>
    Boolean((window as any).pulseHost?.implementation),
  );
  await page.evaluate(async () => {
    const state = (window as any).pulseHost;
    await state.implementation.load(
      { customSettings: { data: "" } },
      {
        notify: async (event: string, args: unknown) => {
          state.notifications.push({ event, args });
        },
      },
    );
  });
  await expect(
    page.locator('[name="teamId"] option[value="team"]'),
  ).toHaveCount(1);
  await expect(
    page.locator(
      '.configuration h1, .configuration [name="source"], .configuration [name="timeZone"]',
    ),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Refresh", exact: true }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(async () => {
      try {
        await (window as any).pulseHost.implementation.onSave();
        return true;
      } catch {
        return false;
      }
    }),
  ).toBe(false);
  await page.locator('[name="teamId"]').selectOption("team");
  await page.locator('[name="iterationId"]').selectOption("sprint");
  await expect(page.locator('[name="idealCapacityPercent"]')).toHaveValue("80");
  await page.locator('[name="idealCapacityPercent"]').selectOption("50");
  await expect(page.getByRole("status")).toHaveText(
    "Save to apply these settings to the widget.",
  );
  await page.screenshot({
    path: "artifacts/widget-configuration.png",
    fullPage: true,
  });
  const saved = await page.evaluate(
    async () => await (window as any).pulseHost.implementation.onSave(),
  );
  expect(saved.isValid).toBe(true);
  expect(JSON.parse(saved.customSettings.data)).toMatchObject({
    source: "azure",
    teamId: "team",
    iterationId: "sprint",
    timeZone: "America/New_York",
    idealCapacityPercent: 50,
  });
  const notification = await page.evaluate(() =>
    (window as any).pulseHost.notifications.at(-1),
  );
  expect(JSON.parse(notification.args.data.data)).toMatchObject({
    source: "azure",
    teamId: "team",
  });
  await expect(
    page.getByRole("button", { name: "Configuration preview", exact: true }),
  ).toHaveCount(0);
  await page.goto("/?view=widget");
  await page.waitForFunction(() =>
    Boolean((window as any).pulseHost?.implementation),
  );
  await page.evaluate(
    async (raw) =>
      await (window as any).pulseHost.implementation.load({
        customSettings: { data: raw },
      }),
    saved.customSettings.data,
  );
  await expect(page.locator(".demo-badge")).toHaveCount(0);
  await expect(page.locator(".widget-subtitle")).toContainText(
    "Synthetic Team",
  );
  await expect(page.locator(".widget-subtitle")).toHaveAttribute(
    "title",
    /America\/New_York/,
  );
  await page.evaluate(
    async (raw) =>
      await (window as any).pulseHost.implementation.reload({
        customSettings: { data: raw },
      }),
    saved.customSettings.data,
  );
  await page.setViewportSize({ width: 640, height: 800 });
  const plot = page.locator(".compact-plot svg").first();
  await expect(plot).toBeVisible();
  const memberHeading = page
    .locator(".compact-burndowns .chart-header h2")
    .first();
  await expect(memberHeading).toHaveText(
    "Sample Member With A Long Display Name",
  );
  expect(
    await memberHeading.evaluate(
      (node) => node.scrollWidth <= node.clientWidth,
    ),
  ).toBe(true);
  await expect
    .poll(async () => (await plot.boundingBox())!.height)
    .toBeLessThanOrEqual(160);
  const queryCount = requests.filter((r) => r.path.endsWith("/wiql")).length;
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect
    .poll(() => requests.filter((r) => r.path.endsWith("/wiql")).length)
    .toBeGreaterThan(queryCount);
  await expect(page.locator(".burndown-card")).toHaveCount(1);
  await page.screenshot({
    path: "artifacts/widget-single-member.png",
    fullPage: true,
  });
  expect(
    requests.every(
      (r) =>
        r.method === "GET" || (r.method === "POST" && r.path.endsWith("/wiql")),
    ),
  ).toBe(true);
});

test("hub and widget switch their header snapshot only after a Completed Work increase", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-16T12:00:00Z") });
  let stage = 0;
  await host(page, { completedStage: () => stage });
  for (const view of ["hub", "widget"]) {
    stage = 0;
    await page.clock.setFixedTime(new Date("2026-12-16T12:00:00Z"));
    await page.goto(`/?view=${view}`);
    if (view === "widget") {
      await page.waitForFunction(() =>
        Boolean((window as any).pulseHost?.implementation),
      );
      await page.evaluate(
        async (data) =>
          await (window as any).pulseHost.implementation.load({
            customSettings: { data },
          }),
        JSON.stringify({ ...defaults, teamId: "team", iterationId: "sprint" }),
      );
    }
    const value = page.locator(".chart-value").first();
    const label = value.locator(".comparison-basis");
    const ratio = value.locator(".capacity-ratio");
    await expect(label).toHaveText("Previous day");
    await expect(value).toContainText("10.0 h");
    await expect(ratio).toHaveText("55.6%");
    for (stage = 1; stage <= 3; stage++) {
      await page.getByRole("button", { name: "Refresh", exact: true }).click();
      await expect(label).toHaveText(stage === 1 ? "Previous day" : "Today");
      await expect(value).toContainText(
        stage === 1 ? "10.0 h" : stage === 2 ? "7.0 h" : "8.0 h",
      );
      await expect(ratio).toHaveText(
        stage === 1 ? "55.6%" : stage === 2 ? "58.3%" : "66.7%",
      );
      await expect(ratio).toHaveAttribute(
        "title",
        stage === 1 ? /2026-12-15/ : /2026-12-16/,
      );
    }
    stage = 3;
    if (view === "widget")
      await page.screenshot({
        path: "artifacts/widget-completed-today.png",
        fullPage: true,
      });
    await page.clock.setFixedTime(new Date("2026-12-17T12:00:00Z"));
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(label).toHaveText("Previous day");
    await expect(ratio).toHaveText("66.7%");
  }
});

test("ideal-line settings persist without changing the capacity percentage or fetching new data", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-16T00:00:00Z") });
  const requests = await host(page);
  await page.goto("/?view=hub");
  const ratio = page.locator(".capacity-ratio").first();
  await expect(ratio).toHaveText("55.6%");
  await expect(ratio).toHaveAttribute("title", /remaining Capacity.*18.0 h/);
  const before = await page.locator(".ideal-line").first().getAttribute("d");
  const count = requests.length;
  await page.locator(".display-options summary").click();
  await expect(page.locator('[name="idealCapacityPercent"]')).toHaveValue("80");
  await page.locator('[name="idealCapacityPercent"]').selectOption("50");
  await expect(page.locator(".legend-ideal")).toContainText("50%");
  await expect(ratio).toHaveText("55.6%");
  expect(await page.locator(".ideal-line").first().getAttribute("d")).not.toBe(
    before,
  );
  expect(requests).toHaveLength(count);
  await page.reload();
  await expect(ratio).toHaveText("55.6%");
  await expect(page.locator('[name="idealCapacityPercent"]')).toHaveValue("50");
});

test("Boards hub opens the current team's full report with inline controls", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-16T00:00:00Z") });
  await host(page);
  await page.goto("/?view=hub");
  await expect(page.locator('.toolbar [name="teamId"]')).toHaveValue("team");
  await expect(page.locator('.toolbar [name="iterationId"]')).toHaveValue(
    "sprint",
  );
  await expect(page.locator(".burndown-card")).toHaveCount(1);
  await expect(
    page.locator(
      ".configuration, .save-settings, .configuration-preview, .widget",
    ),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Settings", exact: true }),
  ).toHaveCount(0);
  await expect(page.locator(".notice")).toHaveCount(0);
  await page.screenshot({ path: "artifacts/hub-report.png", fullPage: true });
  await expect(page.locator('.toolbar [name="display"]')).toHaveCount(0);
  await expect(page.locator("tbody tr")).toHaveCount(14);
  await page.locator('.header-actions [name="language"]').selectOption("ja");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page.locator('.toolbar [name="teamId"]')).toHaveValue("team");
  await page.locator('.toolbar [name="teamId"]').selectOption("team-two");
  await expect(page.locator('.toolbar [name="iterationId"]')).toHaveValue(
    "sprint",
  );
  await expect(page.locator(".burndown-card")).toHaveCount(1);
  await page.locator('.toolbar [name="teamId"]').selectOption("team");
  await expect(page.locator("tbody tr")).toHaveCount(14);
});

test("Boards hub keeps selection and retries a failed report without opening widget configuration", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-16T00:00:00Z") });
  let fail = true;
  await host(page, { failQuery: () => fail });
  await page.goto("/?view=hub");
  await expect(page.getByRole("alert")).toContainText("400");
  await expect(page.locator('.toolbar [name="teamId"]')).toHaveValue("team");
  await expect(page.locator('.toolbar [name="iterationId"]')).toHaveValue(
    "sprint",
  );
  await expect(page.locator(".burndown-card, .configuration")).toHaveCount(0);
  fail = false;
  await page.screenshot({ path: "artifacts/hub-error.png", fullPage: true });
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(page.locator(".burndown-card")).toHaveCount(1);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("Boards hub selects the last Sprint like Timeline when none is current or upcoming", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2027-01-15T00:00:00Z") });
  await host(page);
  await page.goto("/?view=hub");
  await expect(page.locator('.toolbar [name="iterationId"]')).toHaveValue(
    "sprint",
  );
  await expect(page.locator(".burndown-card")).toHaveCount(1);
});
test("hub uses the capacity roster, zeroes blank effort and remembers member checkboxes per team", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-16T00:00:00Z") });
  await host(page, { blankWork: true, extraCapacity: true });
  await page.goto("/?view=hub");
  await expect(page.locator(".burndown-card")).toHaveCount(2);
  await expect(page.locator(".missing-label")).toHaveCount(0);
  await page.locator('.chart-point[data-day="2026-12-16"]').first().focus();
  await expect(page.getByRole("tooltip")).toContainText(
    "Remaining Work: 0.0 h",
  );
  await expect(page.getByRole("tooltip")).toContainText(
    "Ideal Remaining Work: 9.6 h",
  );
  const filter = page.locator("details.member-filter");
  await filter.locator("summary").click();
  await expect(filter.getByRole("checkbox")).toHaveCount(2);
  await expect(
    filter.getByRole("checkbox", { name: "Member Zero Capacity", exact: true }),
  ).toHaveCount(0);
  await filter
    .getByRole("checkbox", { name: "Member Sample Member", exact: true })
    .uncheck();
  await expect(page.locator(".burndown-card")).toHaveCount(1);
  await expect(page.locator(".chart-header")).toContainText("Planned Member");
  await page.reload();
  await expect(page.locator(".burndown-card")).toHaveCount(1);
  await expect(page.locator(".chart-header")).toContainText("Planned Member");
  await page.getByLabel("Team", { exact: true }).selectOption("team-two");
  await expect(page.locator(".burndown-card")).toHaveCount(2);
  await page.getByLabel("Team", { exact: true }).selectOption("team");
  await expect(page.locator(".burndown-card")).toHaveCount(1);
  await filter.locator("summary").click();
  await filter.getByRole("button", { name: "Clear all", exact: true }).click();
  await expect(page.locator(".burndown-card")).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Nothing to display");
  await page.reload();
  await expect(page.getByRole("status")).toContainText("Nothing to display");
  await filter.locator("summary").click();
  await filter.getByRole("button", { name: "Select all", exact: true }).click();
  await expect(page.locator(".burndown-card")).toHaveCount(2);
  await page.screenshot({
    path: "artifacts/hub-capacity-filter.png",
    fullPage: true,
  });
});

test("one member keeps a bounded chart height and readable non-overlapping dates on wide and narrow screens", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-16T00:00:00Z") });
  await page.setViewportSize({ width: 2100, height: 1000 });
  await host(page, { sprintFinish: "2026-12-25" });
  await page.goto("/?view=hub");
  const drawing = page.locator(".full-plot-host svg").first();
  await expect(drawing).toBeVisible();
  for (const width of [2100, 760, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect
      .poll(async () =>
        drawing.evaluate((svg) =>
          Math.abs(
            svg.getBoundingClientRect().width -
              (svg as SVGSVGElement).viewBox.baseVal.width,
          ),
        ),
      )
      .toBeLessThan(1);
    const box = await drawing.boundingBox();
    expect(box!.height).toBeLessThanOrEqual(300);
    expect(
      (await page.locator(".burndown-card").first().boundingBox())!.width,
    ).toBeLessThanOrEqual(560);
    const labels = await drawing
      .locator('[data-axis="date"]')
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const rect = node.getBoundingClientRect();
          return { left: rect.left, right: rect.right, height: rect.height };
        }),
      );
    expect(labels.length).toBeGreaterThanOrEqual(2);
    for (let index = 1; index < labels.length; index++)
      expect(labels[index]!.left).toBeGreaterThan(labels[index - 1]!.right + 2);
    expect(labels.every((label) => label.height < 20)).toBe(true);
  }
  await page.setViewportSize({ width: 2100, height: 1000 });
  await expect
    .poll(async () =>
      drawing.evaluate((svg) =>
        Math.abs(
          svg.getBoundingClientRect().width -
            (svg as SVGSVGElement).viewBox.baseVal.width,
        ),
      ),
    )
    .toBeLessThan(1);
  await page.screenshot({
    path: "artifacts/hub-single-member-wide.png",
    fullPage: true,
  });
  const normalWidth = (await drawing.boundingBox())!.width;
  await page.locator(".expand-chart").first().click();
  const expanded = page.locator(".chart-dialog .full-plot-host svg");
  await expect(expanded).toBeVisible();
  await expect
    .poll(async () => (await expanded.boundingBox())!.width)
    .toBeGreaterThan(normalWidth);
  await page.screenshot({
    path: "artifacts/hub-single-member-expanded.png",
    fullPage: true,
  });
  await page.keyboard.press("Escape");
});

test("main report follows the host time zone, keeps language in the header and removes redundant labels", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-16T12:00:00Z") });
  await host(page, { hostTimeZone: "Eastern Standard Time" });
  await page.addInitScript(() => {
    localStorage.setItem(
      'azdo-sprint-team-pulse.filters.v1:["synthetic-host","project","synthetic-user","team"]',
      JSON.stringify({
        version: 1,
        excludedMembers: [],
        timeZone: "Asia/Tokyo",
        display: "table",
        chartStyle: "candle",
        unit: "units",
      }),
    );
  });
  await page.goto("/?view=hub");
  await expect(page.locator("table caption")).toHaveAttribute(
    "title",
    "America/New_York",
  );
  await expect(page.locator("table caption")).toContainText("units");
  await expect(page.locator('.header-actions [name="language"]')).toBeVisible();
  await expect(
    page.locator(".control-panel > .toolbar:first-child .refresh-report"),
  ).toBeVisible();
  await expect(page.locator('[name="timeZone"], .notice')).toHaveCount(0);
  await expect(
    page.getByText("Synthetic Team · Sample Sprint", { exact: false }),
  ).toHaveCount(0);
  await expect(page.getByLabel("Display", { exact: true })).toHaveCount(0);
  await expect(page.locator(".burndown-card")).toHaveCount(1);
  await expect(
    page.locator("svg text").filter({ hasText: /^Future$/ }),
  ).toHaveCount(0);
  await page.getByLabel("Language", { exact: true }).selectOption("ja");
  await page.screenshot({ path: "artifacts/hub-modern.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 900 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: "artifacts/hub-modern-narrow.png",
    fullPage: true,
  });
});

test("a broken saved configuration can be repaired", async ({ page }) => {
  await host(page);
  await page.goto("/?view=widget-config");
  await page.waitForFunction(() =>
    Boolean((window as any).pulseHost?.implementation),
  );
  await page.evaluate(
    async () =>
      await (window as any).pulseHost.implementation.load(
        { customSettings: { data: "broken JSON" } },
        { notify: async () => {} },
      ),
  );
  await expect(page.locator('[name="teamId"]')).toBeVisible();
  await expect(
    page.locator('[name="teamId"] option[value="team"]'),
  ).toHaveCount(1);
});
