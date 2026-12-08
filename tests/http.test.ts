import { expect, it, vi } from "vitest";
import { ReadOnlyHttp } from "../src/data/http";
it("shares concurrent reads, keeps distinct queries separate and fetches fresh data afterwards", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const fetcher = vi.fn(async () => {
    await gate;
    return Response.json({ value: [] });
  });
  const http = new ReadOnlyHttp(
    "https://example.test",
    async () => "",
    fetcher,
  );
  const reads = [http.request("/items"), http.request("/items")];
  const query = { query: "SELECT [System.Id] FROM WorkItems" };
  const queries = [
    http.request("/_apis/wit/wiql", query),
    http.request("/_apis/wit/wiql", { ...query }),
    http.request("/_apis/wit/wiql", {
      query: query.query + " WHERE [System.Id] = 1",
    }),
  ];
  await Promise.resolve();
  expect(fetcher).toHaveBeenCalledTimes(3);
  release();
  await Promise.all([...reads, ...queries]);
  await http.request("/items");
  expect(fetcher).toHaveBeenCalledTimes(4);
});
it("discards failed in-flight requests so a later refresh can retry", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response("", { status: 403 }))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  const http = new ReadOnlyHttp(
    "https://example.test",
    async () => "",
    fetcher,
  );
  const failed = await Promise.allSettled([
    http.request("/items"),
    http.request("/items"),
  ]);
  expect(failed.every((value) => value.status === "rejected")).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(await http.request("/items")).toEqual({ ok: true });
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("sends GET and read-only WIQL POST with ephemeral bearer authentication", async () => {
  const fetcher = vi.fn(async () => Response.json({ value: [] }));
  const http = new ReadOnlyHttp(
    "https://dev.azure.com/example/",
    async () => "test-token",
    fetcher,
  );
  await http.request("/project/_apis/work/teamsettings");
  await http.request("/project/_apis/wit/wiql?$top=1001", {
    query: "SELECT [System.Id] FROM WorkItems",
  });
  expect(fetcher.mock.calls).toHaveLength(2);
  const [url, init] = (
    fetcher.mock.calls as unknown as [string, RequestInit][]
  )[1]!;
  expect(url).toContain("&api-version=7.1");
  expect(init.method).toBe("POST");
  expect(init.credentials).toBe("omit");
  expect(init.headers).toMatchObject({ Authorization: "Bearer test-token" });
  await expect(
    http.request("/project/_apis/wit/workitems/1", {}),
  ).rejects.toThrow("read-only");
  for (const path of ["https://other.test/", "/../secret"])
    await expect(http.request(path)).rejects.toThrow();
  expect(() => new ReadOnlyHttp("http://example.test", async () => "")).toThrow(
    "HTTPS",
  );
});
it("retries throttling within bounds and does not retry access failures", async () => {
  const sleep = vi.fn(async () => {});
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      new Response("", { status: 429, headers: { "Retry-After": "2" } }),
    )
    .mockResolvedValueOnce(Response.json({ ok: true }));
  expect(
    await new ReadOnlyHttp(
      "https://example.test",
      async () => "",
      fetcher,
      sleep,
    ).request("/_apis/projects"),
  ).toEqual({ ok: true });
  expect(sleep).toHaveBeenCalledWith(2000);
  const denied = vi.fn(async () => new Response("", { status: 403 }));
  await expect(
    new ReadOnlyHttp(
      "https://example.test",
      async () => "",
      denied,
      sleep,
    ).request("/_apis/projects"),
  ).rejects.toThrow("403");
  expect(denied).toHaveBeenCalledTimes(1);
});
