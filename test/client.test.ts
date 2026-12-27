import { describe, expect, it } from "vitest";
import { LucreStack, LucreStackError } from "../src/index.js";

const KEY = "sk_test_FAKE_unit_test_key_0001";

type Call = { url: string; init: RequestInit };

function fakeFetch(responses: Array<Response | Error | (() => Response | Error)>) {
  const calls: Call[] = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    const next = responses.shift();
    const value = typeof next === "function" ? next() : next;
    if (!value) throw new Error("no more fake responses");
    if (value instanceof Error) throw value;
    return value;
  }) as typeof fetch;
  return { impl, calls };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function client(fetchImpl: typeof fetch, extra: Partial<ConstructorParameters<typeof LucreStack>[0]> = {}) {
  return new LucreStack({ apiKey: KEY, fetch: fetchImpl, ...extra });
}

function headersOf(call: Call): Record<string, string> {
  return call.init.headers as Record<string, string>;
}

describe("configuration", () => {
  it("requires an api key without echoing input", () => {
    expect(() => new LucreStack({ apiKey: "" })).toThrow("apiKey is required");
  });

  it("uses the test base URL by default and live when asked", () => {
    const { impl } = fakeFetch([]);
    expect(client(impl).baseUrl).toBe("https://dev.lucrestack.co/v1");
    expect(client(impl, { environment: "live" }).baseUrl).toBe("https://api.lucrestack.co/v1");
    expect(client(impl, { baseUrl: "http://localhost/api/v1/" }).baseUrl).toBe("http://localhost/api/v1");
  });

  it("rejects an unknown environment", () => {
    const { impl } = fakeFetch([]);
    expect(() => client(impl, { environment: "prod" as never })).toThrow('"test" or "live"');
  });
});

describe("requests", () => {
  it("posts JSON with bearer auth to the right route", async () => {
    const { impl, calls } = fakeFetch([json({ status: "success", message: "ok", data: { balance: "10.00" } })]);
    const result = await client(impl).wallets.retrieve({ currency: "ngn", wallet_id: 7 });

    expect(result.data).toEqual({ balance: "10.00" });
    expect(calls).toHaveLength(1);
    const call = calls[0]!;
    expect(call.url).toBe("https://dev.lucrestack.co/v1/wallet/manager/details");
    expect(call.init.method).toBe("POST");
    expect(JSON.parse(String(call.init.body))).toEqual({ currency: "ngn", wallet_id: 7 });
    expect(headersOf(call).Authorization).toBe(`Bearer ${KEY}`);
    expect(headersOf(call)["Content-Type"]).toBe("application/json");
    expect(headersOf(call)["User-Agent"]).toMatch(/^lucrestack-node\//);
  });

  it("puts the currency in the transfer path and validates it", async () => {
    const { impl, calls } = fakeFetch([json({ status: "success", message: "ok", data: {} })]);
    await client(impl).transfers.bank.resolveAccount("ngn", { code: "058", number: "0123456789" });
    expect(calls[0]!.url).toBe("https://dev.lucrestack.co/v1/wallet/transfer/external/ngn/recipient/lookup");

    expect(() => client(impl).transfers.bank.institutions("ngn/../x" as never)).toThrow("invalid currency");
  });

  it("sends checkout session as GET with a query string", async () => {
    const { impl, calls } = fakeFetch([json({ status: "success", message: "ok", data: {} })]);
    await client(impl).checkout.retrieveSession("ref 1&x");
    const call = calls[0]!;
    expect(call.init.method).toBe("GET");
    expect(call.init.body).toBeUndefined();
    expect(call.url).toBe("https://dev.lucrestack.co/v1/checkout/session?reference_code=ref+1%26x");
  });

  it("sends the idempotency key on writes", async () => {
    const { impl, calls } = fakeFetch([json({ status: "success", message: "queued", data: {} })]);
    await client(impl).transfers.bank.create(
      "ngn",
      { code: "058", number: "0123456789", wallet_id: 1, amount: 500, authorization_pin: "1234" },
      { idempotencyKey: "order-42" },
    );
    expect(headersOf(calls[0]!)["X-Idempotency-Key"]).toBe("order-42");
  });

  it("uploads files as multipart without forcing a content type", async () => {
    const { impl, calls } = fakeFetch([json({ status: "success", message: "ok", data: { file_url: "https://x/files/a.pdf" } })]);
    const result = await client(impl).misc.uploadFile(new Blob(["%PDF-1.4"], { type: "application/pdf" }), "a.pdf");
    expect(result.data.file_url).toBe("https://x/files/a.pdf");
    expect(calls[0]!.init.body).toBeInstanceOf(FormData);
    expect(headersOf(calls[0]!)["Content-Type"]).toBeUndefined();
  });

  it("validates required fields before calling the API", () => {
    const { impl, calls } = fakeFetch([]);
    expect(() =>
      client(impl).transfers.internal.create("ngn", { identifier: "ada", wallet_id: 1, amount: 10, authorization_pin: "" }),
    ).toThrow("authorization_pin is required");
    expect(calls).toHaveLength(0);
  });

  it("rejects unsafe custom paths", async () => {
    const { impl } = fakeFetch([]);
    await expect(client(impl).request("../etc/passwd")).rejects.toThrow("invalid path");
    await expect(client(impl).request("https://evil.example/x")).rejects.toThrow("invalid path");
  });
});

describe("errors", () => {
  it("turns status failed into LucreStackError with the API message", async () => {
    const { impl } = fakeFetch([json({ status: "failed", message: "Insufficient balance", response_code: 400 })]);
    const error = await client(impl).transactions.list().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LucreStackError);
    expect((error as LucreStackError).message).toBe("Insufficient balance");
    expect((error as LucreStackError).code).toBe("api_error");
    expect((error as LucreStackError).responseCode).toBe(400);
    expect((error as LucreStackError).httpStatus).toBe(200);
  });

  it("reports a non-JSON response clearly", async () => {
    const { impl } = fakeFetch([new Response("<html>Bad gateway</html>", { status: 502 })]);
    const error = await client(impl).wallets.create({ currency: "ngn" }).catch((e: unknown) => e);
    expect((error as LucreStackError).code).toBe("invalid_response");
    expect((error as LucreStackError).httpStatus).toBe(502);
  });

  it("never leaks the api key in messages or raw payloads", async () => {
    const { impl } = fakeFetch([
      json({ status: "failed", message: `Invalid token ${KEY}`, echo: { token: KEY } }),
      new Error(`connect ECONNREFUSED while sending ${KEY}`),
    ]);
    const apiError = (await client(impl).transactions.list().catch((e: unknown) => e)) as LucreStackError;
    expect(apiError.message).not.toContain(KEY);
    expect(JSON.stringify(apiError.raw)).not.toContain(KEY);
    expect(JSON.stringify(apiError)).not.toContain(KEY);

    const networkError = (await client(impl, { maxRetries: 0 }).transactions.list().catch((e: unknown) => e)) as LucreStackError;
    expect(networkError.code).toBe("network_error");
    expect(networkError.message).not.toContain(KEY);
  });

  it("times out slow requests", async () => {
    const slow = (async (_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      })) as typeof fetch;
    const error = await new LucreStack({ apiKey: KEY, fetch: slow, timeoutMs: 20, maxRetries: 0 })
      .wallets.create({ currency: "ngn" })
      .catch((e: unknown) => e);
    expect((error as LucreStackError).code).toBe("timeout");
  });
});

describe("retries", () => {
  it("retries safe reads on 5xx and network errors", async () => {
    const { impl, calls } = fakeFetch([
      json({ status: "failed", message: "busy" }, 503),
      new Error("socket hang up"),
      json({ status: "success", message: "ok", data: [] }),
    ]);
    const result = await client(impl).transactions.list({ page: 1 });
    expect(result.status).toBe("success");
    expect(calls).toHaveLength(3);
  });

  it("never retries writes", async () => {
    const { impl, calls } = fakeFetch([new Error("socket hang up"), json({ status: "success", message: "ok", data: {} })]);
    const error = await client(impl)
      .transfers.bank.create("ngn", { code: "058", number: "0123456789", wallet_id: 1, amount: 500, authorization_pin: "1234" })
      .catch((e: unknown) => e);
    expect((error as LucreStackError).code).toBe("network_error");
    expect(calls).toHaveLength(1);
  });

  it("does not retry bank account lookups", async () => {
    const { impl, calls } = fakeFetch([json({ status: "failed", message: "busy" }, 503)]);
    await client(impl).transfers.bank.resolveAccount("ngn", { code: "058", number: "0123456789" }).catch(() => undefined);
    expect(calls).toHaveLength(1);
  });

  it("does not retry API-level failures on reads", async () => {
    const { impl, calls } = fakeFetch([json({ status: "failed", message: "Unauthorized access" })]);
    await client(impl).transactions.list().catch(() => undefined);
    expect(calls).toHaveLength(1);
  });
});
