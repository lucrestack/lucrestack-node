import { LucreStack, LucreStackError } from "@lucrestack/node";

const apiKey = process.env.LUCRESTACK_API_KEY;
if (!apiKey) {
  console.error("Set LUCRESTACK_API_KEY to your LucreStack test secret key.");
  process.exit(1);
}

const lucrestack = new LucreStack({
  apiKey,
  environment: process.env.LUCRESTACK_ENVIRONMENT === "live" ? "live" : "test",
});

console.log(`Using ${lucrestack.environment} (${lucrestack.baseUrl})`);

try {
  const banks = await lucrestack.transfers.bank.institutions("ngn");
  const list = Array.isArray(banks.data) ? banks.data : [];
  console.log(`Banks available for NGN transfers: ${list.length}`);

  const account = await lucrestack.bankAccounts.retrieve({ currency: "ngn" });
  console.log("NGN bank account:", account.data);
} catch (error) {
  if (error instanceof LucreStackError) {
    console.error(`LucreStack error: ${error.message}`);
    console.error(`code=${error.code} responseCode=${error.responseCode ?? "-"} httpStatus=${error.httpStatus ?? "-"}`);
    process.exit(1);
  }
  throw error;
}
