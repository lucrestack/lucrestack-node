# Changelog

## 0.1.0

First preview release.

- `LucreStack` client for Node.js 20 and newer, ESM and CommonJS, with TypeScript types.
- Resources: `wallets`, `transactions`, `transfers.internal`, `transfers.bank`, `funding`, `bankAccounts`, `checkout`, `misc`, plus `request()` for any other route.
- `LucreStackError` with `api_error`, `network_error`, `timeout` and `invalid_response` codes. Errors never include the API key.
- Safe reads are retried on network errors, timeouts, HTTP 429 and HTTP 5xx. Writes are never retried automatically.
- Write methods accept `idempotencyKey`, sent as `X-Idempotency-Key`.
