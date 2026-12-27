# Contributing

Thanks for helping improve the LucreStack Node.js SDK.

## Set up

Requires Node.js 20 or newer.

```bash
npm ci
npm run check
```

`npm run check` runs the type checker, the tests, and the build.

## Layout

| Path | What it is |
| --- | --- |
| `src/` | The SDK source |
| `test/` | Tests, with a fake `fetch` |
| `examples/` | Small runnable examples |

## Guidelines

- Add or change an API method only when the route exists on the LucreStack API. Link the route in your pull request.
- Write calls (anything that moves money or creates a resource) must never be retried automatically.
- Never log, print, or return API keys or authorization PINs, including in test snapshots.
- Tests must not call the real API. Pass a fake `fetch` to the client instead.
- Keep pull requests small and describe how you verified the change.
