---
'@asyncapi/cli': patch
---

fix: use undici `ProxyAgent` via `dispatcher` in `Specification.fromURL()` so `--proxyHost`/`--proxyPort` actually route requests through the configured proxy instead of being ignored by Node's built-in `fetch()`.
