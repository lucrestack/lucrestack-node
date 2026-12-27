# Node quickstart

Lists the banks you can send NGN to and shows your NGN bank account. Both calls are read-only and accept a secret key.

From the repository root:

```bash
npm ci
cd examples/node-quickstart
npm install
LUCRESTACK_API_KEY=your_test_secret_key npm start
```

Set `LUCRESTACK_ENVIRONMENT=live` to use the live API.

If the key is wrong or your IP address is not on the allowlist, you will see a clean `LucreStack error:` line with the API's message instead of a crash, for example:

```
LucreStack error: Invalid token provided
code=api_error responseCode=401 httpStatus=200
```

The example then exits with code 1, so npm also prints a `Lifecycle script start failed` block. That is expected.
