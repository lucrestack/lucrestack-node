# Security

## Reporting a vulnerability

Please do not open a public issue for security problems. Report them privately through **GitHub Security Advisories** on this repository (Security tab, then "Report a vulnerability"). Include the version, steps to reproduce, and the impact you observed.

We aim to acknowledge reports within three working days.

## Handling API keys

- Your LucreStack **secret key** can move money. Use it only on servers you control. Never put it in a browser, a mobile app, a public repository, or a support ticket.
- Load keys from environment variables or a secrets manager. The examples in this repository read `LUCRESTACK_API_KEY`.
- Turn on the **IP allowlist** for your business in the LucreStack dashboard. A secret key presented from any other IP address is rejected.
- Use **test** keys while you build. Switch to **live** keys only in production.
- If a key leaks, rotate it in the dashboard immediately.

## What the SDK does with your key

- The key is sent only in the `Authorization` header to the LucreStack API host you configure.
- Error messages and thrown errors never include the key.
- Calls that move money are never retried automatically.
