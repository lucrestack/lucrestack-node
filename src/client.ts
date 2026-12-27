import { LucreStackError, redact, redactDeep } from "./errors.js";
import type { Environment, LucreStackResponse } from "./types.js";
import { VERSION } from "./version.js";

export const BASE_URLS: Record<Environment, string> = {
  test: "https://dev.lucrestack.co/v1",
  live: "https://api.lucrestack.co/v1",
};

export interface LucreStackOptions {
  /** Your LucreStack secret key (server-side only) or a business session token. */
  apiKey: string;
  /** Defaults to `"test"`. */
  environment?: Environment;
  /** Overrides the environment's base URL, for example a local API. */
  baseUrl?: string;
  /** Per-attempt timeout in milliseconds. Defaults to 30000. */
  timeoutMs?: number;
  /** Retries for safe read calls only. Defaults to 2. Write calls are never retried. */
  maxRetries?: number;
  /** Custom fetch implementation, mainly for tests. Defaults to the global `fetch`. */
  fetch?: typeof fetch;
}

export interface RequestOptions {
  method?: "GET" | "POST";
  query?: Record<string, string | number | undefined>;
  /** Sent as `X-Idempotency-Key`. Only some LucreStack routes honour it; see the README. */
  idempotencyKey?: string;
  /**
   * Retry on network errors, timeouts, HTTP 429 and HTTP 5xx.
   * Only set this for calls that are safe to repeat. Defaults to false.
   */
  retry?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

export class HttpClient {
  readonly baseUrl: string;
  readonly environment: Environment;
  readonly #apiKey: string;
  readonly #timeoutMs: number;
  readonly #maxRetries: number;
  readonly #fetch: typeof fetch;

  constructor(options: LucreStackOptions) {
    if (!options || typeof options.apiKey !== "string" || options.apiKey.trim() === "") {
      throw new TypeError("LucreStack: apiKey is required.");
    }
    const environment = options.environment ?? "test";
    if (environment !== "test" && environment !== "live") {
      throw new TypeError('LucreStack: environment must be "test" or "live".');
    }
    const fetchImpl = options.fetch ?? globalThis.fetch;
    if (typeof fetchImpl !== "function") {
      throw new TypeError("LucreStack: no fetch implementation found. Use Node.js 20 or newer, or pass options.fetch.");
    }
    this.environment = environment;
    this.baseUrl = (options.baseUrl ?? BASE_URLS[environment]).replace(/\/+$/, "");
    this.#apiKey = options.apiKey.trim();
    this.#timeoutMs = options.timeoutMs ?? 30_000;
    this.#maxRetries = Math.max(0, Math.floor(options.maxRetries ?? 2));
    this.#fetch = fetchImpl;
  }

  async request<T = unknown>(
    path: string,
    body?: Record<string, unknown> | FormData,
    options: RequestOptions = {},
  ): Promise<LucreStackResponse<T>> {
    const method = options.method ?? "POST";
    const url = this.#buildUrl(path, options.query);
    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Bearer ${this.#apiKey}`,
      "User-Agent": `lucrestack-node/${VERSION}`,
    };
    let payload: string | FormData | undefined;
    if (method === "POST") {
      if (body instanceof FormData) {
        payload = body;
      } else {
        headers["Content-Type"] = "application/json";
        payload = JSON.stringify(body ?? {});
      }
    }
    if (options.idempotencyKey) headers["X-Idempotency-Key"] = options.idempotencyKey;

    const attempts = options.retry ? this.#maxRetries + 1 : 1;
    let lastError: LucreStackError | undefined;
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (attempt > 0) await sleep(backoffMs(attempt));
      try {
        const response = await this.#send(url, { method, headers, body: payload }, options);
        if (options.retry && RETRYABLE_STATUS.has(response.status) && attempt < attempts - 1) {
          lastError = new LucreStackError(`LucreStack returned HTTP ${response.status}`, {
            code: "api_error",
            httpStatus: response.status,
          });
          continue;
        }
        return await this.#parse<T>(response);
      } catch (error) {
        const wrapped = this.#wrap(error);
        if (wrapped.code === "api_error" || wrapped.code === "invalid_response") throw wrapped;
        lastError = wrapped;
        if (attempt >= attempts - 1) throw wrapped;
      }
    }
    throw lastError ?? new LucreStackError("Request failed", { code: "network_error" });
  }

  #buildUrl(path: string, query?: RequestOptions["query"]): string {
    const cleanPath = path.replace(/^\/+/, "");
    if (!/^[A-Za-z0-9._~\-/]+$/.test(cleanPath) || cleanPath.includes("..")) {
      throw new TypeError(`LucreStack: invalid path "${cleanPath}".`);
    }
    const url = new URL(`${this.baseUrl}/${cleanPath}`);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    return url.toString();
  }

  async #send(url: string, init: RequestInit, options: RequestOptions): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new TimeoutSignal()), options.timeoutMs ?? this.#timeoutMs);
    const onAbort = () => controller.abort(options.signal?.reason);
    options.signal?.addEventListener("abort", onAbort, { once: true });
    try {
      return await this.#fetch(url, { ...init, signal: controller.signal });
    } catch (error) {
      if (controller.signal.reason instanceof TimeoutSignal) {
        throw new LucreStackError("The request to LucreStack timed out.", { code: "timeout" });
      }
      throw error;
    } finally {
      clearTimeout(timeout);
      options.signal?.removeEventListener("abort", onAbort);
    }
  }

  async #parse<T>(response: Response): Promise<LucreStackResponse<T>> {
    const text = await response.text();
    let json: unknown;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      throw new LucreStackError(`LucreStack returned a response that is not JSON (HTTP ${response.status}).`, {
        code: "invalid_response",
        httpStatus: response.status,
      });
    }
    if (!json || typeof json !== "object") {
      throw new LucreStackError(`LucreStack returned an empty response (HTTP ${response.status}).`, {
        code: "invalid_response",
        httpStatus: response.status,
      });
    }
    const envelope = redactDeep(json as Record<string, unknown>, this.#apiKey);
    const responseCode = typeof envelope.response_code === "number" ? envelope.response_code : undefined;
    if (envelope.status !== "success" || !response.ok) {
      const message =
        typeof envelope.message === "string" && envelope.message.trim()
          ? envelope.message.trim()
          : `LucreStack request failed (HTTP ${response.status}).`;
      throw new LucreStackError(message, {
        code: "api_error",
        httpStatus: response.status,
        responseCode,
        raw: envelope,
      });
    }
    return envelope as LucreStackResponse<T>;
  }

  #wrap(error: unknown): LucreStackError {
    if (error instanceof LucreStackError) return error;
    const detail = error instanceof Error ? error.message : String(error);
    return new LucreStackError(redact(`Unable to reach LucreStack: ${detail}`, this.#apiKey), { code: "network_error" });
  }
}

class TimeoutSignal extends Error {}

function backoffMs(attempt: number): number {
  const base = 300 * 2 ** (attempt - 1);
  return base + Math.floor(Math.random() * 100);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
