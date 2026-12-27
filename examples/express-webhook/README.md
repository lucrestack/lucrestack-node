# Express webhook receiver

Receives a LucreStack webhook, then asks the API for the transaction by `reference_code` and acts only on what the API returns. It never trusts the amount or status in the webhook body.

From the repository root:

```bash
npm ci
cd examples/express-webhook
npm install
LUCRESTACK_API_KEY=your_key PORT=3000 npm start
```

Set your webhook URL in the LucreStack dashboard to `https://your-domain/webhooks/lucrestack`. For local testing, expose port 3000 with a tunnel.

Things to change before production:

- Store processed references in your database rather than in memory, so duplicates are still skipped after a restart.
- Fulfil orders inside the verified branch, using the transaction returned by the API.
- Verification uses `transactions.list`, which does not accept secret keys yet (see [Which key works where](../../README.md#which-key-works-where)). Until it does, use a key type that route accepts.
