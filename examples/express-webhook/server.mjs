import express from "express";
import { LucreStack, LucreStackError } from "@lucrestack/node";

const apiKey = process.env.LUCRESTACK_API_KEY;
if (!apiKey) {
  console.error("Set LUCRESTACK_API_KEY before starting the webhook server.");
  process.exit(1);
}

const lucrestack = new LucreStack({
  apiKey,
  environment: process.env.LUCRESTACK_ENVIRONMENT === "live" ? "live" : "test",
});

// Use your database in production. A Set is lost on restart.
const processed = new Set();

const app = express();
app.use(express.json({ limit: "100kb" }));

app.post("/webhooks/lucrestack", async (req, res) => {
  const reference = typeof req.body?.reference_code === "string" ? req.body.reference_code.trim() : "";
  if (!reference || reference.length > 128) {
    return res.status(400).json({ received: false });
  }
  if (processed.has(reference)) {
    return res.status(200).json({ received: true, duplicate: true });
  }

  try {
    // Never trust the webhook body for amounts or status. Ask LucreStack directly.
    const result = await lucrestack.transactions.list({ reference_code: reference, limit: 1 });
    const rows = Array.isArray(result.data) ? result.data : [];
    const transaction = rows.find((row) => row?.reference_code === reference);
    if (!transaction) {
      return res.status(404).json({ received: false });
    }

    processed.add(reference);
    console.log(`Verified ${reference}: status=${transaction.status} amount=${transaction.amount} ${transaction.currency ?? ""}`);
    // Fulfil the order here, using the verified transaction, not req.body.
    return res.status(200).json({ received: true });
  } catch (error) {
    const message = error instanceof LucreStackError ? error.message : "verification failed";
    console.error(`Could not verify ${reference}: ${message}`);
    return res.status(502).json({ received: false });
  }
});

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => {
  console.log(`Listening on http://localhost:${port}/webhooks/lucrestack`);
});
