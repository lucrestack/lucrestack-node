# LucreStack Node.js SDK

[![CI](https://github.com/lucrestack/lucrestack-node/actions/workflows/ci.yml/badge.svg)](https://github.com/lucrestack/lucrestack-node/actions/workflows/ci.yml)

The official Node.js and TypeScript library for the [LucreStack](https://lucrestack.co) API: wallets, bank transfers, bank accounts, funding and checkout.

- ESM and CommonJS, full TypeScript types
- No runtime dependencies; uses the built-in `fetch`
- Node.js 20 or newer

Building an AI assistant integration? See [lucrestack/lucrestack-mcp](https://github.com/lucrestack/lucrestack-mcp).

[![npm](https://img.shields.io/npm/v/@lucrestack/node)](https://www.npmjs.com/package/@lucrestack/node)

> **Status: 0.1.0 preview.** The API surface may still change before 1.0.

## Install

```bash
npm install @lucrestack/node
```

You need a LucreStack **test secret key** from the dashboard (Developer tools, then API management).

## Usage

```ts
import { LucreStack, LucreStackError } from "@lucrestack/node";
// CommonJS: const { LucreStack, LucreStackError } = require("@lucrestack/node");

const lucrestack = new LucreStack({
  apiKey: process.env.LUCRESTACK_API_KEY!, // secret key, server-side only
  environment: "test",                    // "live" in production
  // baseUrl: "http://localhost/api/v1",  // optional override
  // timeoutMs: 30000,                    // per attempt
  // maxRetries: 2,                       // safe reads only
});

try {
  const account = await lucrestack.transfers.bank.resolveAccount("ngn", { code: "058", number: "0123456789" });
  console.log(account.data);
} catch (error) {
  if (error instanceof LucreStackError) console.error(error.message, error.responseCode);
}
```

## Run the examples

```bash
git clone https://github.com/lucrestack/lucrestack-node.git
cd lucrestack-node
npm ci
cd examples/node-quickstart
npm install
LUCRESTACK_API_KEY=your_test_secret_key npm start
```

The quickstart lists the banks you can send NGN to and shows your NGN bank account. [`examples/express-webhook`](examples/express-webhook) shows how to verify a webhook.

## Test and live

| Environment | Base URL | Keys |
| --- | --- | --- |
| `test` (default) | `https://dev.lucrestack.co/v1` | Test keys. No real money moves. |
| `live` | `https://api.lucrestack.co/v1` | Live keys. Real money. |

## Keys and security

- The **secret key** can move money. Keep it on your server and load it from an environment variable.
- Turn on the **IP allowlist** in the dashboard. Calls with a secret key from any other IP address are rejected.
- Errors thrown by the SDK never contain your key.

See [SECURITY.md](SECURITY.md) for details and how to report a vulnerability.

## Responses and errors

Every LucreStack call returns the same envelope:

```json
{ "status": "success", "message": "Fetched successfully", "response_code": 200, "data": {} }
```

The SDK returns that envelope when `status` is `success`. Anything else throws a `LucreStackError`:

| `error.code` | Meaning |
| --- | --- |
| `api_error` | LucreStack answered with `status: "failed"` or an HTTP error. `error.message` is the API's message. |
| `network_error` | The request did not reach LucreStack, or the connection dropped. |
| `timeout` | No answer within `timeoutMs` (30 seconds by default). |
| `invalid_response` | The answer was not valid JSON. |

**Retries.** Safe read calls are retried up to twice on network errors, timeouts, HTTP 429 and HTTP 5xx. Calls that move money or create something are **never** retried automatically. If one fails with `network_error` or `timeout`, the outcome is unknown: check `transactions.list({ reference_code })` or your dashboard before trying again.

## Methods

"Retried" means the method is retried automatically on network errors, timeouts, HTTP 429 and HTTP 5xx.

### Wallets

| Method | Route | Retried |
| --- | --- | --- |
| `wallets.create({ currency })` | `wallet/manager/create` | No |
| `wallets.retrieve({ currency, wallet_id? })` | `wallet/manager/details` | Yes |

### Transactions

| Method | Route | Retried |
| --- | --- | --- |
| `transactions.list({ wallet_id?, reference_code?, status?, type?, date_filter_from?, date_filter_to?, page?, limit?, ... })` | `transactions/view` | Yes |
| `transactions.statement({ ...same filters })` | `transactions/generate-statement` | Yes |

### Transfers to LucreStack wallets

| Method | Route | Retried |
| --- | --- | --- |
| `transfers.internal.lookupRecipient(currency, { identifier })` | `wallet/transfer/internal/{currency}/recipient/lookup` | Yes |
| `transfers.internal.create(currency, { identifier, wallet_id, amount, remark?, authorization_pin }, { idempotencyKey? })` | `wallet/transfer/internal/{currency}/initiate/single-direct` | **Never** |

### Transfers to other banks

| Method | Route | Retried |
| --- | --- | --- |
| `transfers.bank.institutions(currency, { country_code? })` | `wallet/transfer/external/{currency}/recipient/institutions` | Yes |
| `transfers.bank.resolveAccount(currency, { code, number })` | `wallet/transfer/external/{currency}/recipient/lookup` | No (calls the bank network) |
| `transfers.bank.create(currency, { code, number, wallet_id, amount, remark?, authorization_pin }, { idempotencyKey? })` | `wallet/transfer/external/{currency}/initiate/single-direct` | **Never** |

```ts
const banks = await lucrestack.transfers.bank.institutions("ngn");
const holder = await lucrestack.transfers.bank.resolveAccount("ngn", { code: "058", number: "0123456789" });
// Show holder.data to your user and get their approval first.
const transfer = await lucrestack.transfers.bank.create(
  "ngn",
  { code: "058", number: "0123456789", wallet_id: 12, amount: 2500, remark: "Invoice 1001", authorization_pin: process.env.LUCRESTACK_PIN! },
  { idempotencyKey: "invoice-1001-payout" },
);
```

### Funding

| Method | Route | Retried |
| --- | --- | --- |
| `funding.initiate({ wallet_id, amount, method: ["card", "dynamic_virtual_account", "ussd"], bearer?, ... })` | `wallet/fund/initiate` | No |
| `funding.calculate({ wallet_id, amount, selected_method })` | `wallet/fund/calculator` | Yes |

`static_virtual_account` and `dynamic_virtual_account` are the API's method values for paying into a static or dynamic bank account.

### Bank accounts

Bank accounts your business uses to receive deposits.

| Method | Route | Retried |
| --- | --- | --- |
| `bankAccounts.supportedCurrencies()` | `service/bankaccount/supported-currencies` | Yes |
| `bankAccounts.supportedInstitutions({ currency, deposit_currency? })` | `service/bankaccount/supported-institutions` | Yes |
| `bankAccounts.generate({ currency, deposit_currency? }, { idempotencyKey? })` | `service/bankaccount/generate` | No |
| `bankAccounts.retrieve({ currency })` | `service/bankaccount/details` | Yes |

### Checkout

| Method | Route | Retried |
| --- | --- | --- |
| `checkout.retrieveSession(referenceCode)` | `GET checkout/session?reference_code=` | Yes |
| `checkout.institutions(referenceCode)` | `checkout/institutions` | Yes |

### Reference data and files

| Method | Route | Retried |
| --- | --- | --- |
| `misc.countries()` | `misc/country` | Yes |
| `misc.states({ country_code })` | `misc/state` | Yes |
| `misc.uploadFile(blob, filename)` | `misc/file-upload` (multipart, PDF/JPEG/PNG/CSV/MP4, up to 10 MB) | No |

### Any other route

```ts
await lucrestack.request("service/bankaccount/resubscribe", { channel_id: "..." });
```

`request(path, body?, { method?, query?, idempotencyKey?, retry?, timeoutMs?, signal? })` is not retried unless you pass `retry: true`. Only do that for calls that are safe to repeat.

## Idempotency

Write methods accept `{ idempotencyKey }` and send it as `X-Idempotency-Key`. Today the API honours that header on card funding, card issue and withdrawal, and linked bank account charges. Transfers protect against double submission on the server with a wallet lock and a transaction idempotency check, but they do not yet read your key. Either way, never retry a write automatically. If the outcome is unknown, check `transactions.list({ reference_code })` first.

## Verifying webhooks

Treat a webhook as a hint, not as proof of payment. When one arrives, read its `reference_code`, then ask LucreStack for the transaction and act only on what the API returns. [`examples/express-webhook`](examples/express-webhook) shows the pattern, including skipping duplicates.

## Which key works where

The API accepts two kinds of bearer credential: a business **secret key**, for server-to-server use, and a business **session token** from a dashboard sign-in. Today, some routes accept only one of them:

| SDK area | Secret key | Session token |
| --- | --- | --- |
| `transfers.bank` (institutions, resolve, send) | Yes | Yes |
| `bankAccounts` | Yes | Yes |
| `funding.initiate` | Yes | Yes |
| `checkout` | Not needed | Not needed |
| `wallets`, `transactions`, `transfers.internal`, `funding.calculate` | Not yet | Yes |

Until the API accepts secret keys on the routes marked "Not yet", calling them with a secret key returns an `api_error`. This table will be updated as that changes.

## Development

```bash
npm ci          # installs and builds
npm run check   # typecheck, tests and build
```

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
