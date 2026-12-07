import { expect, test, type Page } from "@playwright/test";

// Exercises the SDK-facing callbacks and real repository/transport against synthetic responses.
// This is a contract simulation, not Azure DevOps installation acceptance.
async function host(page: Page) {
  await page.route("**/azure-devops-extension-sdk.js*", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `
      window.pulseHost={registrations:{},notifications:[]};
      export const init=async()=>{}, ready=async()=>{}, notifyLoadSucceeded=async()=>{}, resize=()=>{};
      export const getPageContext=()=>({globalization:{culture:'en-US'}});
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
      json = { value: [{ id: "team", name: "Synthetic Team" }] };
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
              finishDate: "2026-12-20T00:00:00Z",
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
            teamMember: { id: "a", displayName: "Sample Member" },
            activities: [{ capacityPerDay: 6 }],
            daysOff: [],
          },
        ],
      };
    else if (path.endsWith("/wiql")) json = { workItems: [{ id: 1 }] };
    else if (path.endsWith("/revisions"))
      json = {
        value: [
          {
            id: 1,
            rev: 1,
            fields: {
              "System.ChangedDate": "2026-12-06T01:00:00Z",
              "System.WorkItemType": "Task",
              "System.IterationPath": "Project\\Sprint",
              "System.AreaPath": "Project",
              "System.AssignedTo": { id: "a", displayName: "Sample Member" },
              "Microsoft.VSTS.Scheduling.RemainingWork": 10,
              "Microsoft.VSTS.Scheduling.CompletedWork": 0,
            },
          },
        ],
      };
    else throw new Error("Unexpected mocked API path: " + path);
    await route.fulfill({
      json,
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  });
  return requests;
}
test("host configuration notifies wrapped custom settings, validates save and reloads a LIVE widget", async ({
  page,
}) => {
  const requests = await host(page);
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
  const saved = await page.evaluate(
    async () => await (window as any).pulseHost.implementation.onSave(),
  );
  expect(saved.isValid).toBe(true);
  expect(JSON.parse(saved.customSettings.data)).toMatchObject({
    source: "azure",
    teamId: "team",
    iterationId: "sprint",
  });
  const notification = await page.evaluate(() =>
    (window as any).pulseHost.notifications.at(-1),
  );
  expect(JSON.parse(notification.args.data.data)).toMatchObject({
    source: "azure",
    teamId: "team",
  });
  await page
    .getByRole("button", { name: "Configuration preview", exact: true })
    .click();
  await expect(page.locator(".configuration-preview .demo-badge")).toHaveText(
    "LIVE",
  );
  await expect(
    page.locator(".configuration-preview .burndown-card"),
  ).toHaveCount(1);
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
  await expect(page.locator(".demo-badge")).toHaveText("LIVE");
  await expect(page.locator(".widget-subtitle")).toContainText(
    "Synthetic Team",
  );
  await page.evaluate(
    async (raw) =>
      await (window as any).pulseHost.implementation.reload({
        customSettings: { data: raw },
      }),
    saved.customSettings.data,
  );
  expect(
    requests.every(
      (r) =>
        r.method === "GET" || (r.method === "POST" && r.path.endsWith("/wiql")),
    ),
  ).toBe(true);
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
