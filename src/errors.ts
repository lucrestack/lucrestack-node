export type LucreStackErrorCode = "api_error" | "network_error" | "timeout" | "invalid_response";

export interface LucreStackErrorInit {
  code: LucreStackErrorCode;
  httpStatus?: number;
  responseCode?: number;
  raw?: unknown;
}

/**
 * Thrown for every failed call: an API response with `status: "failed"`, an HTTP error,
 * a network failure, a timeout, or a response that is not valid JSON.
 * The message and fields never contain the API key.
 */
export class LucreStackError extends Error {
  readonly code: LucreStackErrorCode;
  readonly httpStatus: number | undefined;
  readonly responseCode: number | undefined;
  readonly raw: unknown;

  constructor(message: string, init: LucreStackErrorInit) {
    super(message);
    this.name = "LucreStackError";
    this.code = init.code;
    this.httpStatus = init.httpStatus;
    this.responseCode = init.responseCode;
    this.raw = init.raw;
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      httpStatus: this.httpStatus,
      responseCode: this.responseCode,
    };
  }
}

export function redact(text: string, secret: string): string {
  if (!secret || secret.length < 4) return text;
  return text.split(secret).join("[redacted]");
}

export function redactDeep<T>(value: T, secret: string): T {
  if (typeof value === "string") return redact(value, secret) as T;
  if (Array.isArray(value)) return value.map((item) => redactDeep(item, secret)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = redactDeep(item, secret);
    }
    return out as T;
  }
  return value;
}
