export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`Azure DevOps request failed (${status})`);
  }
}

/** Only GET and read-only WIQL POST are permitted. No tokens are persisted. */
export class ReadOnlyHttp {
  // Share only requests that are still running. Refreshes always read Azure
  // again; failures and business data are never retained as a completed cache.
  private pending = new Map<string, Promise<unknown>>();
  constructor(
    private base: string,
    private token: () => Promise<string>,
    private fetcher: typeof fetch = fetch.bind(globalThis),
    private sleep = (ms: number) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {
    const url = new URL(base);
    if (url.protocol !== "https:") throw new Error("HTTPS is required");
  }
  async request<T>(path: string, body?: unknown): Promise<T> {
    if (
      !path.startsWith("/") ||
      path.includes("://") ||
      path.includes("..") ||
      (body !== undefined && !/\/_apis\/wit\/wiql(?:\?|$)/i.test(path))
    )
      throw new Error("Unsupported read-only operation");
    const key = JSON.stringify([path, body]);
    const existing = this.pending.get(key);
    if (existing) return existing as Promise<T>;
    const pending = this.fetchRequest<T>(path, body);
    this.pending.set(key, pending);
    try {
      return await pending;
    } finally {
      this.pending.delete(key);
    }
  }
  private async fetchRequest<T>(path: string, body?: unknown): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20_000);
      let response: Response;
      try {
        response = await this.fetcher(
          this.base.replace(/\/$/, "") +
            path +
            (path.includes("?") ? "&" : "?") +
            "api-version=7.1",
          {
            method: body === undefined ? "GET" : "POST",
            credentials: "omit",
            redirect: "error",
            signal: controller.signal,
            headers: {
              Authorization: `Bearer ${await this.token()}`,
              Accept: "application/json",
              ...(body === undefined
                ? {}
                : { "Content-Type": "application/json" }),
            },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          },
        );
        if (response.ok) return (await response.json()) as T;
      } finally {
        clearTimeout(timer);
      }
      if (attempt >= 3 || ![429, 500, 502, 503, 504].includes(response.status))
        throw new ApiError(response.status);
      const retry = response.headers.get("Retry-After");
      const wait = retry
        ? Number.isFinite(Number(retry))
          ? Number(retry) * 1000
          : Date.parse(retry) - Date.now()
        : 1000 * 2 ** attempt;
      if (!Number.isFinite(wait) || wait > 60_000)
        throw new ApiError(response.status);
      await this.sleep(Math.max(0, wait));
    }
  }
}
